import type { PrismaClient, PrismaPromise } from '@prisma/client'
import {
  standardizePlatform,
  detectSourceHeadhunter,
  extractPlatformCompanyProfile,
  extractLiepinCompanyFromJobRaw,
  extractPlatformJobDetailPatch,
  buildJobDetailUpdateFields,
  filter51JobSkillTags,
  extractTagArray,
  stringifyTagArray,
  isValidJobDesc,
  mergeCompanyProfiles
} from './parsers'
import { buildCompanyProfileUpdate, cleanCompanyName, safeUpdateCompany } from './companyProcessors/types'
import { parseSalaryRange, parseExperienceYears } from './jobDataParser'
import { computeCanonicalGoldenUpdate } from './canonicalCompany'

export type ReparsePhase = 'all' | 'jobs' | 'companies' | 'canonicals'

export interface ReparseStats {
  phase: ReparsePhase
  mergedLegacy51Companies: number
  jobsScanned: number
  jobsUpdated: number
  jobPayloadsUpdated: number
  liepinHeadhunterCompanyIdCleared: number
  salaryRepaired51job: number
  companiesScanned: number
  companiesUpdated: number
  canonicalsScanned: number
  canonicalsRecomputed: number
  durationMs: number
}

function safeJsonParse(raw?: string | null): any | null {
  if (!raw || typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed || trimmed === '{}' || trimmed === '[]') return null
  try {
    return JSON.parse(trimmed)
  } catch {
    return null
  }
}

async function runTxChunks(
  prisma: PrismaClient,
  ops: PrismaPromise<any>[],
  chunkSize = 150
): Promise<void> {
  for (let i = 0; i < ops.length; i += chunkSize) {
    const chunk = ops.slice(i, i + chunkSize)
    if (chunk.length > 0) {
      await prisma.$transaction(chunk)
    }
  }
}

function hasCanonicalFieldChanged(current: Record<string, any>, next: Record<string, any>): boolean {
  const keys = [
    'canonicalName', 'companyFullName', 'brandName', 'creditCode', 'entityType', 'isVerified',
    'industry', 'industries', 'scale', 'stage', 'companyType', 'logo', 'welfareList',
    'address', 'legalPerson', 'registeredCapital', 'establishmentDate', 'businessStatus',
    'description', 'workTime', 'activeJobsCount'
  ]
  for (const k of keys) {
    if (!(k in next)) continue
    const a = current[k] ?? null
    const b = next[k] ?? null
    if (a !== b) return true
  }
  return false
}

/**
 * 全量历史数据按平台重新解析与结构化回填（流式分批 + 事务合并提交，100% 保留原始 Raw JSON）：
 * 1. 归一化 Company 历史脏平台名（如 '前程无忧' -> '51job'）并安全去重合并；
 * 2. 分批扫描 Job + 关联 job_details + job_detail_payloads：
 *    - 回填 isSourceHeadhunter / hasDetail / detailFetchedAt；
 *    - 修复 51job 缺失薪资（8千-1.2万 / 7-9千）与技能标签；
 *    - 清理猎聘猎头岗误绑的甲方 companyId；
 *    - 将 job_details 中的地址/技能/福利/HR活跃度/薪资/经验/更新时间完整回写到 Job；
 *    - 顺带收集 Boss brandLogo 与猎聘 supplementalDomData 企业简介/工商信息反哺 Company；
 * 3. 分批扫描 Company，按四大平台专属解析器从 rawData/rawData2/rawData3 重解析全部 15 个结构化字段；
 * 4. 批量重算 CanonicalCompany 黄金档案（零 Raw JSON 传输、批量 groupBy + 事务落盘，同步融合 8 个新增字段）。
 */
export async function reparseHistoricalData(
  prisma: PrismaClient,
  options: { batchSize?: number; skipCanonical?: boolean; phase?: ReparsePhase } = {}
): Promise<ReparseStats> {
  const startTs = Date.now()
  const batchSize = Math.max(50, Math.min(1000, options.batchSize || 300))
  const phase: ReparsePhase = options.phase || 'all'
  const runJobs = phase === 'all' || phase === 'jobs'
  const runCompanies = phase === 'all' || phase === 'companies'
  const runCanonicals = !options.skipCanonical && (phase === 'all' || phase === 'canonicals')

  const stats: ReparseStats = {
    phase,
    mergedLegacy51Companies: 0,
    jobsScanned: 0,
    jobsUpdated: 0,
    jobPayloadsUpdated: 0,
    liepinHeadhunterCompanyIdCleared: 0,
    salaryRepaired51job: 0,
    companiesScanned: 0,
    companiesUpdated: 0,
    canonicalsScanned: 0,
    canonicalsRecomputed: 0,
    durationMs: 0
  }

  // 在扫描 Job 时顺带收集反哺给 Company 的补充线索（Boss brandLogo / 猎聘 supplementalDomData）
  const bossLogoByCompanyKey = new Map<string, string>()
  const liepinProfileByCompanyKey = new Map<string, ReturnType<typeof extractLiepinCompanyFromJobRaw>>()
  // 在扫描 Company 时缓存源精细度，供 Step 4 批量融合复用而无需加载数百 MB Raw JSON
  const richnessByCompanyId = new Map<string, number>()

  // =========================================================================
  // Step 1: 合并 Company.sourcePlatform = '前程无忧' -> '51job'
  // =========================================================================
  if (runCompanies) {
    const legacy51Companies = await prisma.company.findMany({
      where: { sourcePlatform: '前程无忧' }
    })

    for (const legacy of legacy51Companies) {
      const existing51 = await prisma.company.findFirst({
        where: {
          sourcePlatform: '51job',
          OR: [
            ...(legacy.companyId ? [{ companyId: legacy.companyId }] : []),
            { companyName: legacy.companyName },
            ...(legacy.companyFullName ? [{ companyFullName: legacy.companyFullName }] : [])
          ]
        }
      })

      if (existing51) {
        const mergeData: Record<string, any> = {}
        if (!existing51.rawData2 && legacy.rawData2) mergeData.rawData2 = legacy.rawData2
        if (!existing51.rawData3 && legacy.rawData3) mergeData.rawData3 = legacy.rawData3
        if (!existing51.rawData && legacy.rawData) mergeData.rawData = legacy.rawData
        if (!existing51.companyId && legacy.companyId) mergeData.companyId = legacy.companyId
        if (!existing51.companyFullName && legacy.companyFullName) mergeData.companyFullName = legacy.companyFullName
        if (Object.keys(mergeData).length > 0) {
          await safeUpdateCompany(prisma, existing51.id, { ...mergeData, updatedAt: new Date() })
        }
        await prisma.company.delete({ where: { id: legacy.id } })
      } else {
        await safeUpdateCompany(prisma, legacy.id, {
          sourcePlatform: '51job',
          updatedAt: new Date()
        })
      }
      stats.mergedLegacy51Companies++
    }
  }

  // =========================================================================
  // Step 2: 分批扫描 Job + 匹配 job_details + job_detail_payloads
  // =========================================================================
  if (runJobs) {
    let lastJobId: string | undefined = undefined
    while (true) {
      const jobsBatch = await prisma.job.findMany({
        take: batchSize,
        ...(lastJobId ? { skip: 1, cursor: { id: lastJobId } } : {}),
        orderBy: { id: 'asc' },
        select: {
          id: true,
          jobId: true,
          platform: true,
          companyName: true,
          companyFullName: true,
          companyId: true,
          salary: true,
          salaryMin: true,
          salaryMax: true,
          salaryAvg: true,
          salaryMonths: true,
          experience: true,
          expMinYears: true,
          expMaxYears: true,
          address: true,
          skills: true,
          welfareList: true,
          hrName: true,
          hrPosition: true,
          hrActiveStatus: true,
          hrActiveLevel: true,
          isHeadhunter: true,
          isSourceHeadhunter: true,
          hasDetail: true,
          detailFetchedAt: true,
          clientCompanyName: true,
          platformPublishTime: true,
          platformUpdateTime: true,
          detailPayload: {
            select: {
              id: true,
              jobDesc: true,
              jobUrl: true,
              rawData: true,
              rawData2: true
            }
          }
        }
      })

      if (jobsBatch.length === 0) break
      lastJobId = jobsBatch[jobsBatch.length - 1].id

      const batchJobIds = jobsBatch.map(j => j.jobId)
      const matchedDetails = await prisma.jobDetail.findMany({
        where: { jobId: { in: batchJobIds } },
        select: {
          jobId: true,
          platform: true,
          rawData: true,
          updatedAt: true
        }
      })
      const detailMap = new Map<string, { rawData: string; updatedAt: Date }>()
      for (const d of matchedDetails) {
        detailMap.set(`${standardizePlatform(d.platform)}::${d.jobId}`, {
          rawData: d.rawData,
          updatedAt: d.updatedAt
        })
      }

      const txOps: PrismaPromise<any>[] = []

      for (const job of jobsBatch) {
        stats.jobsScanned++
        const stdPlatform = standardizePlatform(job.platform)
        const rawCandidate = (job.detailPayload?.rawData && job.detailPayload.rawData !== '{}')
          ? job.detailPayload.rawData
          : (job.detailPayload?.rawData2 || job.detailPayload?.rawData || null)
        const parsedRaw = safeJsonParse(rawCandidate)
        const detailRec = detailMap.get(`${stdPlatform}::${job.jobId}`)
        const parsedDetail = detailRec ? safeJsonParse(detailRec.rawData) : null

        const jobUpdate: Record<string, any> = {}

        // 2.1 源平台猎头/代招真值标记
        const isSourceHh = detectSourceHeadhunter(stdPlatform, parsedRaw, parsedDetail)
        if (job.isSourceHeadhunter !== isSourceHh) {
          jobUpdate.isSourceHeadhunter = isSourceHh
        }

        // 2.2 猎聘猎头岗：清理误绑的甲方 companyId
        if (stdPlatform === '猎聘' && (job.isHeadhunter || isSourceHh) && job.companyId) {
          jobUpdate.companyId = null
          stats.liepinHeadhunterCompanyIdCleared++
        }

        // 2.3 智联猎头岗：补齐 proxyModel.proxiedOrgName
        if (stdPlatform === '智联' && (job.isHeadhunter || isSourceHh) && !job.clientCompanyName) {
          const proxied = String(parsedRaw?.proxyModel?.proxiedOrgName || '').trim()
          if (proxied) jobUpdate.clientCompanyName = proxied
        }

        // 2.4 51job 缺失薪资修复（含 8千-1.2万 / 7-9千 / 3-4.5千）与技能标签补齐
        if (job.salaryMin == null && job.salary) {
          const ps = parseSalaryRange(job.salary)
          if (ps.salaryMin != null) {
            jobUpdate.salaryMin = ps.salaryMin
            jobUpdate.salaryMax = ps.salaryMax
            jobUpdate.salaryAvg = ps.salaryAvg
            if (ps.salaryMonths) jobUpdate.salaryMonths = ps.salaryMonths
            if (stdPlatform === '51job') stats.salaryRepaired51job++
          }
        }
        if (stdPlatform === '51job' && (!job.skills || job.skills === '[]') && parsedRaw) {
          const rawTags = extractTagArray([parsedRaw.jobTags, parsedRaw.jobTagsList], { objectKeys: ['jobTagName', 'text', 'label', 'name'] })
          const existingWelfare = extractTagArray([job.welfareList, parsedRaw.welfare])
          const filteredSkills = filter51JobSkillTags(rawTags, existingWelfare)
          const skJson = stringifyTagArray(filteredSkills)
          if (skJson) jobUpdate.skills = skJson
        }

        // 2.5 从 job_details 回写全部结构化字段（仅补缺或升级，不降级）
        let payloadDesc = job.detailPayload?.jobDesc || null
        let payloadUrl = job.detailPayload?.jobUrl || null
        let needPayloadUpsert = false

        if (parsedDetail) {
          const detailPatch = extractPlatformJobDetailPatch(stdPlatform, parsedDetail, parsedRaw)
          const detailFields = buildJobDetailUpdateFields(detailPatch, detailRec?.updatedAt || new Date())

          if (detailFields.address && (!job.address || detailFields.address.length > job.address.length)) {
            jobUpdate.address = detailFields.address
          }
          if (detailFields.skills && (!job.skills || job.skills === '[]')) {
            jobUpdate.skills = detailFields.skills
          }
          if (detailFields.welfareList && (!job.welfareList || job.welfareList === '[]')) {
            jobUpdate.welfareList = detailFields.welfareList
          }
          if (detailFields.hrName && !job.hrName) jobUpdate.hrName = detailFields.hrName
          if (detailFields.hrPosition && !job.hrPosition) jobUpdate.hrPosition = detailFields.hrPosition
          if (detailFields.hrActiveStatus && !job.hrActiveStatus) jobUpdate.hrActiveStatus = detailFields.hrActiveStatus
          if (detailFields.hrActiveLevel && (!job.hrActiveLevel || job.hrActiveLevel === 'unknown')) {
            jobUpdate.hrActiveLevel = detailFields.hrActiveLevel
          }
          if (typeof detailFields.salaryMin === 'number' && job.salaryMin == null && jobUpdate.salaryMin == null) {
            jobUpdate.salaryMin = detailFields.salaryMin
            jobUpdate.salaryMax = detailFields.salaryMax
            jobUpdate.salaryAvg = detailFields.salaryAvg
            if (typeof detailFields.salaryMonths === 'number') jobUpdate.salaryMonths = detailFields.salaryMonths
            if (stdPlatform === '51job') stats.salaryRepaired51job++
          }
          if (detailFields.experience && !job.experience) {
            jobUpdate.experience = detailFields.experience
            const pe = parseExperienceYears(detailFields.experience)
            jobUpdate.expMinYears = pe.expMinYears
            jobUpdate.expMaxYears = pe.expMaxYears
          }
          if (detailFields.platformPublishTime && !job.platformPublishTime) {
            jobUpdate.platformPublishTime = detailFields.platformPublishTime
          }
          if (detailFields.platformUpdateTime && !job.platformUpdateTime) {
            jobUpdate.platformUpdateTime = detailFields.platformUpdateTime
          }
          if (detailPatch.jobDesc && !isValidJobDesc(payloadDesc)) {
            payloadDesc = detailPatch.jobDesc
            needPayloadUpsert = true
          }
          if (detailPatch.jobUrl && !payloadUrl) {
            payloadUrl = detailPatch.jobUrl
            needPayloadUpsert = true
          }
        }

        // 2.6 更新 hasDetail / detailFetchedAt 标记（兼容智联/猎聘列表自带 JD）
        const finalHasDetail = isValidJobDesc(payloadDesc)
        if (job.hasDetail !== finalHasDetail) {
          jobUpdate.hasDetail = finalHasDetail
        }
        if (finalHasDetail && !job.detailFetchedAt) {
          jobUpdate.detailFetchedAt = detailRec?.updatedAt || new Date()
        }

        // 2.7 顺带收集 Boss brandLogo 与 猎聘 supplementalDomData 反哺给 Company 表
        if (stdPlatform === 'Boss直聘' && !job.isHeadhunter && !isSourceHh && parsedRaw?.brandLogo) {
          const logoUrl = String(parsedRaw.brandLogo).trim()
          if (logoUrl.startsWith('http')) {
            const cid = job.companyId || parsedRaw.encryptBrandId || ''
            const cname = cleanCompanyName(job.companyName || '')
            if (cid && !bossLogoByCompanyKey.has(`id:${cid}`)) bossLogoByCompanyKey.set(`id:${cid}`, logoUrl)
            if (cname && !bossLogoByCompanyKey.has(`name:${cname}`)) bossLogoByCompanyKey.set(`name:${cname}`, logoUrl)
          }
        } else if (stdPlatform === '猎聘' && !job.isHeadhunter && !isSourceHh && parsedRaw?.jobDetailJson?.supplementalDomData) {
          const lpProfile = extractLiepinCompanyFromJobRaw(parsedRaw)
          if (lpProfile.description || lpProfile.registeredCapital || lpProfile.establishmentDate || lpProfile.address) {
            const cid = job.companyId || ''
            const cname = cleanCompanyName(job.companyName || '')
            const cfull = cleanCompanyName(job.companyFullName || '')
            for (const key of [cid ? `id:${cid}` : '', cfull ? `full:${cfull}` : '', cname ? `name:${cname}` : '']) {
              if (!key) continue
              const prev = liepinProfileByCompanyKey.get(key)
              liepinProfileByCompanyKey.set(key, prev ? mergeCompanyProfiles(prev, lpProfile) : lpProfile)
            }
          }
        }

        if (Object.keys(jobUpdate).length > 0) {
          txOps.push(
            prisma.job.update({
              where: { id: job.id },
              data: jobUpdate
            })
          )
          stats.jobsUpdated++
        }

        if (needPayloadUpsert) {
          txOps.push(
            prisma.jobDetailPayload.upsert({
              where: { jobRecordId: job.id },
              update: {
                ...(payloadDesc ? { jobDesc: payloadDesc } : {}),
                ...(payloadUrl ? { jobUrl: payloadUrl } : {})
              },
              create: {
                jobRecordId: job.id,
                jobDesc: payloadDesc,
                jobUrl: payloadUrl
              }
            })
          )
          stats.jobPayloadsUpdated++
        }
      }

      if (txOps.length > 0) {
        await runTxChunks(prisma, txOps, 150)
      }
    }
  }

  // =========================================================================
  // Step 3: 分批扫描 Company，按四大平台专属解析器从 rawData/rawData2/rawData3 补齐全部 15 列
  // =========================================================================
  if (runCompanies) {
    let lastCompanyId: string | undefined = undefined
    const nowTs = new Date()

    while (true) {
      const compBatch = await prisma.company.findMany({
        take: batchSize,
        ...(lastCompanyId ? { skip: 1, cursor: { id: lastCompanyId } } : {}),
        orderBy: { id: 'asc' },
        select: {
          id: true,
          companyName: true,
          companyFullName: true,
          companyId: true,
          sourcePlatform: true,
          isAgency: true,
          canonicalId: true,
          industry: true,
          scale: true,
          stage: true,
          companyType: true,
          creditCode: true,
          logo: true,
          welfareList: true,
          address: true,
          legalPerson: true,
          registeredCapital: true,
          establishmentDate: true,
          businessStatus: true,
          description: true,
          workTime: true,
          activeJobsCount: true,
          rawData: true,
          rawData2: true,
          rawData3: true
        }
      })

      if (compBatch.length === 0) break
      lastCompanyId = compBatch[compBatch.length - 1].id

      const txOps: PrismaPromise<any>[] = []

      for (const comp of compBatch) {
        stats.companiesScanned++
        const richness = (comp.rawData2 && comp.rawData2.length > 2) ? 3
          : (comp.rawData3 && comp.rawData3.length > 2) ? 2
          : (comp.rawData && comp.rawData.length > 2) ? 1 : 0
        richnessByCompanyId.set(comp.id, richness)

        const stdPlatform = standardizePlatform(comp.sourcePlatform)
        const r1 = safeJsonParse(comp.rawData)
        const r2 = safeJsonParse(comp.rawData2)
        const r3 = safeJsonParse(comp.rawData3)

        let parsedProfile = extractPlatformCompanyProfile(stdPlatform, r1, r2, r3)

        // 合并从 Job 表收集到的平台补充线索（Boss brandLogo / 猎聘 supplementalDomData）
        if (stdPlatform === 'Boss直聘' && !comp.isAgency && !parsedProfile.logo) {
          const cname = cleanCompanyName(comp.companyName || '')
          const logoFromJob = (comp.companyId ? bossLogoByCompanyKey.get(`id:${comp.companyId}`) : null) ||
            (cname ? bossLogoByCompanyKey.get(`name:${cname}`) : null) || null
          if (logoFromJob) parsedProfile.logo = logoFromJob
        } else if (stdPlatform === '猎聘' && !comp.isAgency) {
          const cname = cleanCompanyName(comp.companyName || '')
          const cfull = cleanCompanyName(comp.companyFullName || '')
          const jobHint = (comp.companyId ? liepinProfileByCompanyKey.get(`id:${comp.companyId}`) : null) ||
            (cfull ? liepinProfileByCompanyKey.get(`full:${cfull}`) : null) ||
            (cname ? liepinProfileByCompanyKey.get(`name:${cname}`) : null) || null
          if (jobHint) {
            parsedProfile = mergeCompanyProfiles(parsedProfile, jobHint)
          }
        }

        // 猎头机构保持元数据隔离（行业固定人力资源服务，不污染 scale/stage）
        if (comp.isAgency) {
          parsedProfile.industry = '人力资源服务'
          parsedProfile.scale = null
          parsedProfile.stage = null
        }

        // 若是猎聘已有相对路径 logo（非 http 开头），允许用补全 CDN URL 覆盖
        const patch = buildCompanyProfileUpdate(parsedProfile, comp, true)
        if (stdPlatform === '猎聘' && comp.logo && !/^https?:\/\//i.test(comp.logo) && parsedProfile.logo) {
          patch.logo = parsedProfile.logo
        }

        // Step 3 仅更新画像列，不触碰 unique([companyName, sourcePlatform, companyId])，可直接批量事务落盘
        if (Object.keys(patch).length > 0) {
          txOps.push(
            prisma.company.update({
              where: { id: comp.id },
              data: {
                ...patch,
                updatedAt: nowTs
              }
            })
          )
          stats.companiesUpdated++
        }
      }

      if (txOps.length > 0) {
        await runTxChunks(prisma, txOps, 150)
      }
    }
  }

  // =========================================================================
  // Step 4: 批量重算 CanonicalCompany 黄金档案（零 Raw JSON 读取 + groupBy + 事务提交）
  // =========================================================================
  if (runCanonicals) {
    let lastCanonicalId: string | undefined = undefined
    const canonicalBatchSize = Math.min(400, Math.max(150, batchSize))

    while (true) {
      const canonicals = await prisma.canonicalCompany.findMany({
        take: canonicalBatchSize,
        ...(lastCanonicalId ? { skip: 1, cursor: { id: lastCanonicalId } } : {}),
        orderBy: { id: 'asc' },
        select: {
          id: true,
          canonicalName: true,
          companyFullName: true,
          brandName: true,
          creditCode: true,
          entityType: true,
          isVerified: true,
          isLocked: true,
          lockedFields: true,
          industry: true,
          industries: true,
          scale: true,
          stage: true,
          companyType: true,
          logo: true,
          welfareList: true,
          address: true,
          legalPerson: true,
          registeredCapital: true,
          establishmentDate: true,
          businessStatus: true,
          description: true,
          workTime: true,
          activeJobsCount: true,
          sourceRecords: {
            select: {
              id: true,
              companyName: true,
              companyFullName: true,
              sourcePlatform: true,
              isAgency: true,
              industry: true,
              scale: true,
              stage: true,
              companyType: true,
              creditCode: true,
              logo: true,
              welfareList: true,
              address: true,
              legalPerson: true,
              registeredCapital: true,
              establishmentDate: true,
              businessStatus: true,
              description: true,
              workTime: true,
              activeJobsCount: true,
              updatedAt: true
            }
          }
        }
      })

      if (canonicals.length === 0) break
      lastCanonicalId = canonicals[canonicals.length - 1].id

      const batchIds = canonicals.map(c => c.id)
      // 一次 groupBy 拿到整批所有主档的直招/猎头职位数（消除 2*N 次 count 查询）
      const jobCountRows = await prisma.job.groupBy({
        by: ['canonicalId', 'isHeadhunter'],
        where: {
          canonicalId: { in: batchIds },
          status: { not: 'deleted' }
        },
        _count: { _all: true }
      })

      const countsByCanonical = new Map<string, { directJobsCount: number; headhunterJobsCount: number }>()
      for (const row of jobCountRows) {
        if (!row.canonicalId) continue
        const cur = countsByCanonical.get(row.canonicalId) || { directJobsCount: 0, headhunterJobsCount: 0 }
        if (row.isHeadhunter) {
          cur.headhunterJobsCount += row._count._all
        } else {
          cur.directJobsCount += row._count._all
        }
        countsByCanonical.set(row.canonicalId, cur)
      }

      // 先在内存中计算整批候选更新及潜在新增 creditCode
      const planned: Array<{
        canonical: typeof canonicals[number]
        updateData: Record<string, any>
        candidateCreditCode: string | null
      }> = []
      const newCreditCodes: string[] = []

      for (const c of canonicals) {
        stats.canonicalsScanned++
        const sources = c.sourceRecords || []
        if (sources.length === 0) continue

        const jobCounts = countsByCanonical.get(c.id) || { directJobsCount: 0, headhunterJobsCount: 0 }
        const { updateData, bestCreditCode } = computeCanonicalGoldenUpdate(
          c,
          sources,
          jobCounts,
          richnessByCompanyId
        )

        const candidateCreditCode = (bestCreditCode && bestCreditCode !== c.creditCode) ? bestCreditCode : null
        if (candidateCreditCode) newCreditCodes.push(candidateCreditCode)
        planned.push({ canonical: c, updateData, candidateCreditCode })
      }

      // 一次批量查询校验 creditCode 唯一性冲突
      const takenCreditCodes = new Set<string>()
      if (newCreditCodes.length > 0) {
        const existingConflicts = await prisma.canonicalCompany.findMany({
          where: { creditCode: { in: Array.from(new Set(newCreditCodes)) } },
          select: { creditCode: true }
        })
        for (const row of existingConflicts) {
          if (row.creditCode) takenCreditCodes.add(row.creditCode)
        }
      }

      const txOps: PrismaPromise<any>[] = []
      for (const item of planned) {
        if (item.candidateCreditCode && !takenCreditCodes.has(item.candidateCreditCode)) {
          item.updateData.creditCode = item.candidateCreditCode
          takenCreditCodes.add(item.candidateCreditCode) // 防止同批内两条主档重复占用同一信用代码
        }
        if (hasCanonicalFieldChanged(item.canonical, item.updateData)) {
          txOps.push(
            prisma.canonicalCompany.update({
              where: { id: item.canonical.id },
              data: item.updateData
            })
          )
          stats.canonicalsRecomputed++
        }
      }

      if (txOps.length > 0) {
        await runTxChunks(prisma, txOps, 150)
      }
    }
  }

  stats.durationMs = Date.now() - startTs
  return stats
}
