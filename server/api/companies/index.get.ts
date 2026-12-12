import { getPrisma } from '#prisma'
import { cleanCompanyName } from '../../utils/companyProcessors/types'
import {
  getSourceRichnessLabel,
  getSourceRichnessLevel,
  normalizeCreditCode,
  parseJsonStringArray,
  type CanonicalEntityType
} from '../../utils/canonicalCompany'

export default defineEventHandler(async (event) => {
  const prisma = getPrisma(event)

  const query = getQuery(event)

  // 轻量选项模式：供前端「合并企业」弹窗按关键词搜索候选目标标准企业
  if (query.mode === 'options') {
    const keyword = String(query.query || '').trim()
    const excludeId = String(query.excludeId || '').trim()
    const limit = Math.min(50, Math.max(5, parseInt(String(query.limit || '30'), 10) || 30))

    try {
      const where: any = {}
      if (excludeId) {
        where.id = { not: excludeId }
      }
      if (keyword) {
        where.OR = [
          { canonicalName: { contains: keyword } },
          { companyFullName: { contains: keyword } },
          { brandName: { contains: keyword } },
          { creditCode: { contains: keyword } },
          { aliases: { some: { aliasName: { contains: keyword } } } }
        ]
      }

      const candidates = await prisma.canonicalCompany.findMany({
        where,
        take: limit,
        orderBy: [
          { isVerified: 'desc' },
          { updatedAt: 'desc' }
        ],
        select: {
          id: true,
          canonicalName: true,
          companyFullName: true,
          brandName: true,
          creditCode: true,
          entityType: true,
          isVerified: true,
          isLocked: true,
          industry: true,
          scale: true,
          stage: true,
          _count: {
            select: {
              sourceRecords: true,
              publishedJobs: true
            }
          }
        }
      })

      return {
        success: true,
        data: candidates
      }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }

  const status = (query.status as string) || 'normal'
  const viewTab = (query.viewTab as string) || '' // 'recommended' | 'active' | 'all' | ''
  const showBlacklisted = query.showBlacklisted === 'true'
  const includeTabCounts = query.includeTabCounts === 'true'
  const sortBy = (query.sortBy as string) || (viewTab === 'recommended' ? 'maxAiScore' : (viewTab === 'active' ? 'activeJobs' : 'totalJobs'))

  let jobWhere: any = {
    status: {
      not: 'deleted'
    }
  }

  if (viewTab === 'all') {
    // 全部历史企业：加载全部未物理删除职位用于完整聚合
  } else if (status === 'normal' || viewTab === 'recommended' || viewTab === 'active') {
    jobWhere.isHidden = false
    jobWhere.status = 'normal'
  }

  try {
    // 1. 加载职位、AI 评分、黑名单、标准企业主表与源明细表（仅取轻量结构化字段）
    const [jobs, aiResults, blacklisted, canonicals, companiesData] = await Promise.all([
      prisma.job.findMany({
        where: jobWhere,
        select: {
          id: true,
          jobId: true,
          title: true,
          companyName: true,
          companyFullName: true,
          companyId: true,
          canonicalId: true,
          clientCanonicalId: true,
          salary: true,
          location: true,
          education: true,
          platform: true,
          tags: true,
          updatedAt: true,
          firstSeen: true,
          lastSeen: true,
          descHash: true,
          hrActiveStatus: true,
          hrActiveLevel: true,
          city: true,
          cityCode: true,
          area: true,
          businessDistrict: true,
          address: true,
          experience: true,
          skills: true,
          welfareList: true,
          hrName: true,
          hrPosition: true,
          isHeadhunter: true,
          clientCompanyName: true,
          clientIndustry: true,
          clientScale: true,
          clientStage: true,
          dataSource: true,
          platformPublishTime: true,
          platformUpdateTime: true,
          status: true,
          isHidden: true,
          isFavorited: true,
          applyStatus: true,
          salaryAvg: true
        }
      }),
      prisma.aiJobResult.findMany({
        select: {
          jobId: true,
          score: true,
          matchLevel: true,
          resultText: true
        }
      }),
      prisma.blacklistedCompany.findMany({
        select: { companyName: true }
      }),
      prisma.canonicalCompany.findMany({
        include: {
          aliases: {
            select: {
              aliasName: true,
              aliasType: true
            }
          }
        }
      }),
      prisma.company.findMany({
        select: {
          id: true,
          companyName: true,
          companyFullName: true,
          companyId: true,
          sourcePlatform: true,
          canonicalId: true,
          isAgency: true,
          industry: true,
          scale: true,
          stage: true,
          companyType: true,
          creditCode: true,
          logo: true,
          welfareList: true,
          updatedAt: true
        }
      })
    ])

    const aiResultMap = Object.fromEntries(aiResults.map(a => [a.jobId, a]))
    const blacklistedSet = new Set(blacklisted.map(b => b.companyName))

    // 2. 构建 CanonicalCompany 主索引、别名反查索引与未归并历史数据统计
    const canonicalById = new Map<string, any>()
    const canonicalIdByAlias = new Map<string, string>()
    const canonicalIdByCreditCode = new Map<string, string>()

    for (const cc of canonicals) {
      canonicalById.set(cc.id, cc)
      const code = normalizeCreditCode(cc.creditCode)
      if (code) canonicalIdByCreditCode.set(code, cc.id)

      for (const name of [cc.canonicalName, cc.companyFullName, cc.brandName]) {
        const cleaned = cleanCompanyName(name || '')
        if (cleaned && !canonicalIdByAlias.has(cleaned)) {
          canonicalIdByAlias.set(cleaned, cc.id)
        }
      }
      for (const alias of cc.aliases || []) {
        const cleaned = cleanCompanyName(alias.aliasName)
        if (cleaned) canonicalIdByAlias.set(cleaned, cc.id)
      }
    }

    // 统计尚未归并的源企业记录数量，供前端提示一键回填
    let unlinkedCompaniesCount = 0
    const sourceRecordIdsByCanonical = new Map<string, string[]>()
    const legacyCompanyMap = new Map<string, any>()

    for (const c of companiesData) {
      if (c.canonicalId && canonicalById.has(c.canonicalId)) {
        if (!sourceRecordIdsByCanonical.has(c.canonicalId)) {
          sourceRecordIdsByCanonical.set(c.canonicalId, [])
        }
        sourceRecordIdsByCanonical.get(c.canonicalId)!.push(c.id)
        continue
      }

      unlinkedCompaniesCount++
      const cleanFull = cleanCompanyName(c.companyFullName)
      const cleanName = cleanCompanyName(c.companyName)
      const code = normalizeCreditCode(c.creditCode)
      const fallbackKey = code || cleanFull || cleanName
      if (!fallbackKey || fallbackKey === '未知公司') continue

      if (!legacyCompanyMap.has(fallbackKey)) {
        legacyCompanyMap.set(fallbackKey, {
          _recordIds: [c.id],
          companyName: cleanFull || cleanName,
          companyFullName: cleanFull || cleanName,
          brandName: (cleanName && cleanName !== cleanFull) ? cleanName : '',
          sourcePlatform: c.sourcePlatform,
          companyId: c.companyId,
          isAgency: c.isAgency,
          industry: c.industry,
          scale: c.scale,
          stage: c.stage,
          companyType: c.companyType,
          creditCode: code,
          logo: c.logo,
          welfareList: parseJsonStringArray(c.welfareList)
        })
      } else {
        const existing = legacyCompanyMap.get(fallbackKey)
        existing._recordIds.push(c.id)
        if (c.isAgency) existing.isAgency = true
        if (!existing.creditCode && code) existing.creditCode = code
        if (!existing.industry && c.industry) existing.industry = c.industry
        if (!existing.scale && c.scale) existing.scale = c.scale
        if (!existing.stage && c.stage) existing.stage = c.stage
        if (!existing.companyType && c.companyType) existing.companyType = c.companyType
        if (!existing.logo && c.logo) existing.logo = c.logo
        const mergedWelfare = new Set<string>([...(existing.welfareList || []), ...parseJsonStringArray(c.welfareList)])
        existing.welfareList = Array.from(mergedWelfare)
      }
      if (cleanName && cleanName !== fallbackKey && !legacyCompanyMap.has(cleanName)) {
        legacyCompanyMap.set(cleanName, legacyCompanyMap.get(fallbackKey))
      }
    }

    // 3. 聚合节点容器：统一以 CanonicalCompany.id 为主键（兼容未回填的 legacy key）
    const resultNodes = new Map<string, any>()

    const ensureNodeForCanonical = (canonicalId: string, fallbackPlatform = '') => {
      if (resultNodes.has(canonicalId)) return resultNodes.get(canonicalId)
      const cc = canonicalById.get(canonicalId)
      if (!cc) return null

      const entityType = (cc.entityType || 'employer') as CanonicalEntityType
      const isAgency = entityType === 'agency'
      const recordIds = [...(sourceRecordIdsByCanonical.get(canonicalId) || [])]
      const node = {
        canonicalId: cc.id,
        _recordIds: recordIds,
        companyName: cc.canonicalName,
        companyFullName: cc.companyFullName || cc.canonicalName,
        brandName: isAgency ? '' : (cc.brandName || ''),
        sourcePlatform: fallbackPlatform,
        entityType,
        isAgency,
        isVerified: Boolean(cc.isVerified),
        isLocked: Boolean(cc.isLocked),
        lockedFields: parseJsonStringArray(cc.lockedFields),
        industry: isAgency ? '人力资源服务' : (cc.industry || null),
        industries: parseJsonStringArray(cc.industries),
        scale: cc.scale || null,
        stage: cc.stage || null,
        companyType: cc.companyType || null,
        creditCode: cc.creditCode || null,
        logo: cc.logo || null,
        welfareList: parseJsonStringArray(cc.welfareList),
        aliases: (cc.aliases || []).map((a: any) => a.aliasName),
        platformProfiles: [] as any[],
        rawData: null as any,
        rawData2: null as any,
        rawData3: null as any,
        jobs: [] as any[],
        headhunterChannelJobs: [] as any[],
        platformSources: new Set<string>(),
        platformStats: {} as Record<string, { total: number; headhunter: number; direct: number }>,
        clientCompanies: new Set<string>(),
        clientIndustriesMap: new Map<string, number>(),
        clientScalesMap: new Map<string, number>(),
        cityMap: new Map<string, number>(),
        headhunterJobsCount: 0,
        directJobsCount: 0
      }
      resultNodes.set(canonicalId, node)
      return node
    }

    const ensureLegacyNode = (nodeKey: string, cleanFull: string, cleanBrand: string, platform: string) => {
      const mapKey = `legacy:${nodeKey}`
      if (resultNodes.has(mapKey)) return resultNodes.get(mapKey)
      const baseCompany = legacyCompanyMap.get(nodeKey) || legacyCompanyMap.get(cleanBrand) || {
        _recordIds: [],
        companyName: nodeKey,
        companyFullName: cleanFull || nodeKey,
        brandName: (cleanBrand && cleanBrand !== nodeKey) ? cleanBrand : '',
        sourcePlatform: platform,
        isAgency: false,
        industry: null,
        scale: null,
        stage: null,
        companyType: null,
        creditCode: null,
        logo: null,
        welfareList: []
      }
      const node = {
        canonicalId: null,
        _recordIds: [...(baseCompany._recordIds || [])],
        companyName: baseCompany.companyFullName || nodeKey,
        companyFullName: cleanFull || baseCompany.companyFullName || nodeKey,
        brandName: (cleanBrand && cleanBrand !== nodeKey) ? cleanBrand : (baseCompany.brandName || ''),
        sourcePlatform: baseCompany.sourcePlatform || platform,
        entityType: (baseCompany.isAgency ? 'agency' : 'employer') as CanonicalEntityType,
        isAgency: Boolean(baseCompany.isAgency),
        isVerified: Boolean(baseCompany.creditCode),
        isLocked: false,
        lockedFields: [] as string[],
        industry: baseCompany.industry || null,
        industries: baseCompany.industry ? [baseCompany.industry] : [],
        scale: baseCompany.scale || null,
        stage: baseCompany.stage || null,
        companyType: baseCompany.companyType || null,
        creditCode: baseCompany.creditCode || null,
        logo: baseCompany.logo || null,
        welfareList: Array.isArray(baseCompany.welfareList) ? baseCompany.welfareList : [],
        aliases: [] as string[],
        platformProfiles: [] as any[],
        rawData: null as any,
        rawData2: null as any,
        rawData3: null as any,
        jobs: [] as any[],
        headhunterChannelJobs: [] as any[],
        platformSources: new Set<string>(),
        platformStats: {} as Record<string, { total: number; headhunter: number; direct: number }>,
        clientCompanies: new Set<string>(),
        clientIndustriesMap: new Map<string, number>(),
        clientScalesMap: new Map<string, number>(),
        cityMap: new Map<string, number>(),
        headhunterJobsCount: 0,
        directJobsCount: 0
      }
      resultNodes.set(mapKey, node)
      return node
    }

    const formatJobEntry = (job: any, node: any, extra: Record<string, any> = {}) => {
      const parsedTags = parseJsonStringArray(job.tags)
      const parsedSkills = parseJsonStringArray(job.skills)
      const parsedWelfare = parseJsonStringArray(job.welfareList)

      const normalizedData = {
        jobUrl: '',
        publishDate: job.platformPublishTime || '',
        updateDate: job.platformUpdateTime || '',
        spiderDate: '',
        companyIndustry: node.industry || '',
        companyStage: node.stage || '',
        companyScale: node.scale || '',
        brandName: node.companyName,
        companyFullName: job.companyFullName || job.companyName,
        companyId: job.companyId || '',
        hrName: job.hrName || '',
        hrPosition: job.hrPosition || '',
        hrCompanyName: job.companyName,
        welfareList: parsedWelfare,
        skills: parsedSkills,
        jobId: job.jobId,
        jobName: job.title,
        salaryRange: job.salary,
        jobDesc: '',
        experience: job.experience || job.education || '经验不限',
        degree: job.education || '学历不限',
        positionType: '',
        jobTags: parsedSkills.length > 0 ? parsedSkills : parsedTags,
        city: job.city || '',
        area: job.area || '',
        businessDistrict: job.businessDistrict || '',
        address: job.address || '',
        isHeadhunter: !!job.isHeadhunter,
        clientCompanyName: job.clientCompanyName || '',
        dataSource: job.dataSource || '',
        jobStatus: job.status || '',
        hrActiveStatus: job.hrActiveStatus || '',
        hrActiveLevel: job.hrActiveLevel || 'unknown'
      }

      const { tags: _tags, ...jobWithoutRawData } = job as any
      const companySummary = {
        canonicalId: node.canonicalId,
        companyName: node.companyName,
        companyFullName: node.companyFullName,
        brandName: node.brandName,
        entityType: node.entityType,
        isAgency: node.isAgency,
        industry: node.industry,
        scale: node.scale,
        stage: node.stage,
        companyType: node.companyType,
        creditCode: node.creditCode
      }

      return {
        ...jobWithoutRawData,
        ...extra,
        tags: parsedTags,
        normalizedData,
        aiResult: aiResultMap[job.jobId] || null,
        company: companySummary,
        isBlacklisted:
          blacklistedSet.has(job.companyName) ||
          (job.companyFullName ? blacklistedSet.has(job.companyFullName) : false) ||
          (job.clientCompanyName ? blacklistedSet.has(job.clientCompanyName) : false) ||
          blacklistedSet.has(node.companyName)
      }
    }

    let unlinkedJobsCount = 0

    // 4. 遍历职位：挂载至发布方主档 + 将猎头代招岗位反向汇聚至真实甲方主档
    for (const job of jobs) {
      const cleanFull = cleanCompanyName(job.companyFullName)
      const cleanBrand = cleanCompanyName(job.companyName)
      const fallbackKey = cleanFull || cleanBrand
      const platform = job.platform
      if (!fallbackKey && !job.canonicalId) continue
      if (fallbackKey === '未知公司' && !job.canonicalId) continue
      if (!platform) continue

      let publisherCanonicalId = (job.canonicalId && canonicalById.has(job.canonicalId)) ? job.canonicalId : null
      if (!publisherCanonicalId) {
        unlinkedJobsCount++
        publisherCanonicalId =
          (cleanFull ? canonicalIdByAlias.get(cleanFull) : null) ||
          (cleanBrand ? canonicalIdByAlias.get(cleanBrand) : null) ||
          null
      }

      const node = publisherCanonicalId
        ? ensureNodeForCanonical(publisherCanonicalId, platform)
        : ensureLegacyNode(fallbackKey, cleanFull, cleanBrand, platform)

      if (!node) continue

      const jobCity = job.city || (job.location ? job.location.split(/[\s·-]/)[0] : '')
      if (jobCity && typeof jobCity === 'string' && jobCity.trim() && jobCity !== '未知') {
        const c = jobCity.trim()
        node.cityMap.set(c, (node.cityMap.get(c) || 0) + 1)
      }

      if (job.platform) {
        node.platformSources.add(job.platform)
        if (!node.platformStats[job.platform]) {
          node.platformStats[job.platform] = { total: 0, headhunter: 0, direct: 0 }
        }
        node.platformStats[job.platform].total++
        if (job.isHeadhunter) {
          node.platformStats[job.platform].headhunter++
        } else {
          node.platformStats[job.platform].direct++
        }
      }

      if (job.isHeadhunter) {
        node.headhunterJobsCount++
        if (job.clientCompanyName && typeof job.clientCompanyName === 'string' && job.clientCompanyName.trim()) {
          node.clientCompanies.add(job.clientCompanyName.trim())
        }
        if (job.clientIndustry && typeof job.clientIndustry === 'string' && job.clientIndustry.trim()) {
          const ind = job.clientIndustry.trim()
          node.clientIndustriesMap.set(ind, (node.clientIndustriesMap.get(ind) || 0) + 1)
        }
        if (job.clientScale && typeof job.clientScale === 'string' && job.clientScale.trim()) {
          const sc = job.clientScale.trim()
          node.clientScalesMap.set(sc, (node.clientScalesMap.get(sc) || 0) + 1)
        }
      } else {
        node.directJobsCount++
      }

      node.jobs.push(formatJobEntry(job, node))

      // 双主体反向汇聚：若为猎头代招且识别出真实甲方，反向挂到甲方的 headhunterChannelJobs
      if (job.isHeadhunter) {
        let clientCid = (job.clientCanonicalId && canonicalById.has(job.clientCanonicalId))
          ? job.clientCanonicalId
          : null
        if (!clientCid && job.clientCompanyName) {
          const cleanClient = cleanCompanyName(job.clientCompanyName)
          if (cleanClient) {
            clientCid = canonicalIdByAlias.get(cleanClient) || null
          }
        }
        if (clientCid && clientCid !== node.canonicalId) {
          const clientNode = ensureNodeForCanonical(clientCid, platform)
          if (clientNode && clientNode.entityType !== 'agency') {
            clientNode.headhunterChannelJobs.push(
              formatJobEntry(job, clientNode, {
                isViaHeadhunter: true,
                publisherCompanyName: node.companyName || job.companyFullName || job.companyName,
                publisherCanonicalId: node.canonicalId || null
              })
            )
            if (jobCity && typeof jobCity === 'string' && jobCity.trim() && jobCity !== '未知') {
              const c = jobCity.trim()
              if (!clientNode.cityMap.has(c)) clientNode.cityMap.set(c, 0)
            }
          }
        }
      }
    }

    // 5. 计算聚合指标与三态判定（对 legacy 节点应用相同 80% / 20% 阈值）
    const nowTs = Date.now()
    const ms30d = 30 * 24 * 60 * 60 * 1000

    let finalArray = Array.from(resultNodes.values()).map(c => {
      // 对尚未归并到 CanonicalCompany 的 legacy 节点实时计算三态
      if (!c.canonicalId) {
        const totalTyped = c.directJobsCount + c.headhunterJobsCount
        if (totalTyped > 0) {
          const ratio = c.headhunterJobsCount / totalTyped
          if (ratio >= 0.8) c.entityType = 'agency'
          else if (ratio > 0.2) c.entityType = 'mixed'
          else c.entityType = 'employer'
        }
        c.isAgency = c.entityType === 'agency'
        if (c.isAgency) {
          c.industry = '人力资源服务'
          c.brandName = ''
        }
      }

      const sortedCitiesWithCount = Array.from((c.cityMap as Map<string, number>).entries())
        .filter(([, count]) => count > 0)
        .sort((a, b) => b[1] - a[1])
        .map(([city, count]) => ({ city, count }))
      const cities = sortedCitiesWithCount.map(item => item.city)

      const sortedClientIndustries = Array.from((c.clientIndustriesMap as Map<string, number>).entries())
        .sort((a, b) => b[1] - a[1])
        .map(([industry, count]) => ({ industry, count }))

      const sortedClientScales = Array.from((c.clientScalesMap as Map<string, number>).entries())
        .sort((a, b) => b[1] - a[1])
        .map(([scale, count]) => ({ scale, count }))

      let maxAiScore: number | null = null
      let aiScoreSum = 0
      let aiScoreCount = 0
      let activeJobsCount = 0
      let highMatchActiveCount = 0
      let salarySum = 0
      let salaryCount = 0
      let favoritedCount = 0
      let latestUpdateTime = 0

      // 决策指标以直招/自身职位为主，若企业仅有猎头代招渠道职位也纳入评分参考
      const metricJobs = c.jobs.length > 0 ? c.jobs : c.headhunterChannelJobs

      for (const j of metricJobs) {
        const score = typeof j.aiResult?.score === 'number' ? j.aiResult.score : null
        if (score !== null) {
          if (maxAiScore === null || score > maxAiScore) maxAiScore = score
          aiScoreSum += score
          aiScoreCount++
        }

        const lastSeenTs = j.lastSeen ? new Date(j.lastSeen).getTime() : (j.updatedAt ? new Date(j.updatedAt).getTime() : 0)
        if (lastSeenTs > latestUpdateTime) latestUpdateTime = lastSeenTs

        const isActiveJob = j.status === 'normal' && !j.isHidden && (nowTs - lastSeenTs <= ms30d) && j.hrActiveLevel !== 'zombie'
        if (isActiveJob) {
          activeJobsCount++
          if (score !== null && score >= 65) {
            highMatchActiveCount++
          }
        }

        if (typeof j.salaryAvg === 'number' && j.salaryAvg > 0) {
          salarySum += j.salaryAvg
          salaryCount++
        }

        if (j.isFavorited || (j.applyStatus && j.applyStatus !== 'none')) {
          favoritedCount++
        }
      }

      const sortJobList = (list: any[]) => {
        list.sort((a: any, b: any) => {
          const aLast = a.lastSeen ? new Date(a.lastSeen).getTime() : 0
          const bLast = b.lastSeen ? new Date(b.lastSeen).getTime() : 0
          const aActive = (a.status === 'normal' && !a.isHidden && (nowTs - aLast <= ms30d) && a.hrActiveLevel !== 'zombie') ? 1 : 0
          const bActive = (b.status === 'normal' && !b.isHidden && (nowTs - bLast <= ms30d) && b.hrActiveLevel !== 'zombie') ? 1 : 0
          if (bActive !== aActive) return bActive - aActive
          const aScore = a.aiResult?.score ?? -1
          const bScore = b.aiResult?.score ?? -1
          if (bScore !== aScore) return bScore - aScore
          return bLast - aLast
        })
      }

      sortJobList(c.jobs)
      sortJobList(c.headhunterChannelJobs)

      const isBlacklisted =
        blacklistedSet.has(c.companyName) ||
        (c.companyFullName ? blacklistedSet.has(c.companyFullName) : false) ||
        (c.brandName ? blacklistedSet.has(c.brandName) : false) ||
        (c.aliases || []).some((al: string) => blacklistedSet.has(al))

      const { cityMap, clientIndustriesMap, clientScalesMap, ...rest } = c

      return {
        ...rest,
        cities,
        citiesWithCount: sortedCitiesWithCount,
        platformSources: Array.from(c.platformSources),
        clientCompanies: Array.from(c.clientCompanies || []),
        clientIndustriesWithCount: sortedClientIndustries,
        clientScalesWithCount: sortedClientScales,
        platformStats: c.platformStats || {},
        headhunterChannelCount: c.headhunterChannelJobs.length,
        maxAiScore,
        avgAiScore: aiScoreCount > 0 ? Math.round(aiScoreSum / aiScoreCount) : null,
        activeJobsCount,
        highMatchActiveCount,
        avgSalary: salaryCount > 0 ? Math.round((salarySum / salaryCount) * 10) / 10 : 0,
        favoritedCount,
        latestUpdateTime,
        isBlacklisted
      }
    })

    // 6. 查询过滤
    const page = parseInt(query.page as string) || 1
    const pageSize = parseInt(query.pageSize as string) || 20
    const searchStr = ((query.query as string) || '').toLowerCase()
    const agencyFilter = (query.agencyFilter as string) || 'direct' // 'direct' | 'employer' | 'mixed' | 'agency' | 'all'
    const platformFilter = (query.platformFilter as string) || 'all'
    const cityFilter = (query.city as string) || (query.cityFilter as string) || 'all'

    if (agencyFilter === 'direct') {
      finalArray = finalArray.filter(c => c.entityType !== 'agency')
    } else if (agencyFilter === 'employer') {
      finalArray = finalArray.filter(c => c.entityType === 'employer')
    } else if (agencyFilter === 'mixed') {
      finalArray = finalArray.filter(c => c.entityType === 'mixed')
    } else if (agencyFilter === 'agency') {
      finalArray = finalArray.filter(c => c.entityType === 'agency')
    }

    if (!showBlacklisted) {
      finalArray = finalArray.filter(c => !c.isBlacklisted)
    }

    if (platformFilter !== 'all') {
      finalArray = finalArray.filter(c =>
        c.platformSources.some((p: string) => p.includes(platformFilter)) ||
        c.headhunterChannelJobs.some((j: any) => j.platform && j.platform.includes(platformFilter))
      )
    }

    if (cityFilter !== 'all') {
      finalArray = finalArray.filter(c => c.cities && c.cities.includes(cityFilter))
    }

    if (searchStr) {
      finalArray = finalArray.filter(c =>
        (c.companyName && c.companyName.toLowerCase().includes(searchStr)) ||
        (c.companyFullName && c.companyFullName.toLowerCase().includes(searchStr)) ||
        (c.brandName && c.brandName.toLowerCase().includes(searchStr)) ||
        (c.creditCode && c.creditCode.toLowerCase().includes(searchStr)) ||
        (c.aliases && c.aliases.some((al: string) => al.toLowerCase().includes(searchStr))) ||
        (c.cities && c.cities.some((ct: string) => ct.toLowerCase().includes(searchStr))) ||
        (c.clientCompanies && c.clientCompanies.some((cli: string) => cli.toLowerCase().includes(searchStr))) ||
        c.jobs.some((j: any) =>
          (j.title && j.title.toLowerCase().includes(searchStr)) ||
          (j.companyName && j.companyName.toLowerCase().includes(searchStr)) ||
          (j.companyFullName && j.companyFullName.toLowerCase().includes(searchStr)) ||
          (j.clientCompanyName && j.clientCompanyName.toLowerCase().includes(searchStr)) ||
          (j.city && j.city.toLowerCase().includes(searchStr))
        ) ||
        c.headhunterChannelJobs.some((j: any) =>
          (j.title && j.title.toLowerCase().includes(searchStr)) ||
          (j.publisherCompanyName && j.publisherCompanyName.toLowerCase().includes(searchStr))
        )
      )
    }

    const tabCounts = includeTabCounts
      ? {
          recommended: finalArray.filter(c => c.highMatchActiveCount > 0).length,
          active: finalArray.filter(c => c.activeJobsCount > 0).length,
          all: finalArray.length
        }
      : undefined

    if (viewTab === 'recommended') {
      finalArray = finalArray.filter(c => c.highMatchActiveCount > 0)
    } else if (viewTab === 'active') {
      finalArray = finalArray.filter(c => c.activeJobsCount > 0)
    }

    if (sortBy === 'maxAiScore') {
      finalArray.sort((a, b) => {
        const scoreDiff = (b.maxAiScore ?? -1) - (a.maxAiScore ?? -1)
        if (scoreDiff !== 0) return scoreDiff
        const activeDiff = b.highMatchActiveCount - a.highMatchActiveCount
        if (activeDiff !== 0) return activeDiff
        return b.activeJobsCount - a.activeJobsCount
      })
    } else if (sortBy === 'activeJobs') {
      finalArray.sort((a, b) => {
        const diff = b.activeJobsCount - a.activeJobsCount
        if (diff !== 0) return diff
        return (b.maxAiScore ?? -1) - (a.maxAiScore ?? -1)
      })
    } else if (sortBy === 'avgSalary') {
      finalArray.sort((a, b) => b.avgSalary - a.avgSalary)
    } else if (sortBy === 'latestUpdate') {
      finalArray.sort((a, b) => b.latestUpdateTime - a.latestUpdateTime)
    } else {
      finalArray.sort((a, b) => (b.jobs.length + b.headhunterChannelCount) - (a.jobs.length + a.headhunterChannelCount))
    }

    const total = finalArray.length
    const startIndex = (page - 1) * pageSize
    const paginatedArray = finalArray.slice(startIndex, startIndex + pageSize)

    // 7. 仅为当前分页的 20 家企业按需加载多平台原始明细档案（platformProfiles）与原始 JSON 快照
    const pagedCompanyRecordIds: string[] = []
    for (const company of paginatedArray) {
      if (Array.isArray(company._recordIds)) {
        pagedCompanyRecordIds.push(...company._recordIds)
      }
    }

    if (pagedCompanyRecordIds.length > 0) {
      const sourceDetails = await prisma.company.findMany({
        where: {
          id: { in: pagedCompanyRecordIds }
        },
        select: {
          id: true,
          sourcePlatform: true,
          companyId: true,
          companyName: true,
          companyFullName: true,
          industry: true,
          scale: true,
          stage: true,
          companyType: true,
          creditCode: true,
          welfareList: true,
          isAgency: true,
          updatedAt: true,
          rawData: true,
          rawData2: true,
          rawData3: true
        }
      })
      const detailMap = new Map(sourceDetails.map(r => [r.id, r]))

      for (const company of paginatedArray) {
        const profiles: any[] = []
        if (Array.isArray(company._recordIds)) {
          const recs = company._recordIds
            .map((recId: string) => detailMap.get(recId))
            .filter(Boolean)
            .sort((a: any, b: any) => getSourceRichnessLevel(b) - getSourceRichnessLevel(a))

          for (const rawRec of recs) {
            const richnessLevel = getSourceRichnessLevel(rawRec)
            profiles.push({
              id: rawRec.id,
              platform: rawRec.sourcePlatform,
              companyId: rawRec.companyId || '',
              companyName: rawRec.companyName,
              companyFullName: rawRec.companyFullName || '',
              industry: rawRec.industry || '',
              scale: rawRec.scale || '',
              stage: rawRec.stage || '',
              companyType: rawRec.companyType || '',
              creditCode: rawRec.creditCode || '',
              welfareList: parseJsonStringArray(rawRec.welfareList),
              isAgency: Boolean(rawRec.isAgency),
              richnessLevel,
              richnessLabel: getSourceRichnessLabel(richnessLevel),
              updatedAt: rawRec.updatedAt
            })

            if (!company.rawData2 && rawRec.rawData2) {
              try { company.rawData2 = JSON.parse(rawRec.rawData2) } catch {}
            }
            if (!company.rawData3 && rawRec.rawData3) {
              try { company.rawData3 = JSON.parse(rawRec.rawData3) } catch {}
            }
            if (!company.rawData && rawRec.rawData) {
              try { company.rawData = JSON.parse(rawRec.rawData) } catch {}
            }
          }
        }
        company.platformProfiles = profiles
        delete company._recordIds
      }
    } else {
      for (const company of paginatedArray) {
        delete company._recordIds
      }
    }

    // 8. 仅为当前分页返回的企业直招职位与猎头代招渠道职位按需加载 jobDesc / jobUrl
    const pagedJobRecordIds: string[] = []
    for (const company of paginatedArray) {
      for (const j of [...(company.jobs || []), ...(company.headhunterChannelJobs || [])]) {
        if (j.id) pagedJobRecordIds.push(j.id)
      }
    }

    if (pagedJobRecordIds.length > 0) {
      const uniqueJobIds = Array.from(new Set(pagedJobRecordIds))
      const payloads = await prisma.jobDetailPayload.findMany({
        where: {
          jobRecordId: { in: uniqueJobIds }
        },
        select: {
          jobRecordId: true,
          jobDesc: true,
          jobUrl: true
        }
      })
      const payloadMap = new Map(payloads.map(p => [p.jobRecordId, p]))
      for (const company of paginatedArray) {
        for (const j of [...(company.jobs || []), ...(company.headhunterChannelJobs || [])]) {
          const payload = payloadMap.get(j.id)
          if (payload) {
            if (j.normalizedData) {
              j.normalizedData.jobDesc = payload.jobDesc || ''
              j.normalizedData.jobUrl = payload.jobUrl || ''
            }
            j.jobUrl = payload.jobUrl || ''
            j.jobDesc = payload.jobDesc || ''
          }
        }
      }
    }

    return {
      success: true,
      data: paginatedArray,
      total,
      unlinkedCount: unlinkedCompaniesCount + unlinkedJobsCount,
      ...(tabCounts ? { tabCounts } : {})
    }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
})
