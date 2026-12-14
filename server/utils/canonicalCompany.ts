import type { PrismaClient } from '@prisma/client'
import { cleanCompanyName, chooseBestCompanyFullName, isCorporateName } from './companyProcessors/types'

export type CanonicalEntityType = 'employer' | 'mixed' | 'agency'

export const VALID_ENTITY_TYPES: readonly CanonicalEntityType[] = ['employer', 'mixed', 'agency'] as const

const CREDIT_CODE_REGEX = /^[0-9A-HJ-NPQRTUWXY]{2}\d{6}[0-9A-HJ-NPQRTUWXY]{10}$/i

// 工商客观字段平台权重：猎聘/智联/51job 主页工商信息更全，Boss 多为品牌简称
const REGISTRY_PLATFORM_WEIGHT: Record<string, number> = {
  '猎聘': 4,
  '智联': 4,
  '51job': 3,
  'Boss直聘': 2
}

// 动态经营字段平台权重：Boss/猎聘 在融资与新近规模更新更及时
const DYNAMIC_PLATFORM_WEIGHT: Record<string, number> = {
  'Boss直聘': 4,
  '猎聘': 4,
  '智联': 3,
  '51job': 3
}

// 主行业字段平台权重
const INDUSTRY_PLATFORM_WEIGHT: Record<string, number> = {
  '猎聘': 4,
  'Boss直聘': 4,
  '51job': 3,
  '智联': 3
}

/**
 * 规范化 18 位统一社会信用代码
 */
export function normalizeCreditCode(code?: string | null): string | null {
  if (!code || typeof code !== 'string') return null
  const cleaned = code.trim().toUpperCase()
  if (CREDIT_CODE_REGEX.test(cleaned)) return cleaned
  return null
}

/**
 * 判断代招甲方名称是否为模糊占位词（如“某知名互联网公司”、“知名大厂”等）
 * 这类名称不能作为真实企业进入 CanonicalCompany，避免污染主表
 */
export function isGenericPlaceholderClientName(name?: string | null): boolean {
  if (!name || typeof name !== 'string') return true
  const trimmed = cleanCompanyName(name)
  if (!trimmed || trimmed.length < 2) return true
  if (trimmed === '未知公司' || trimmed === '未知' || trimmed === '保密' || trimmed === '暂无') return true
  // 以“某”开头，或包含“知名/大型/头部/一线/国内/某上市”等泛指描述且不含具体专有名词特征
  if (/^某/.test(trimmed)) return true
  if (/^(国内|国际|全球|业内|行业)?(知名|著名|大型|头部|一线|领先|top|世界500强|500强|外资|美资|日资|欧资|国企|央企|上市|独角兽)/i.test(trimmed)) {
    return true
  }
  return false
}

/**
 * 解析融资阶段单向推进序（数值越大代表融资轮次越靠后）
 * 返回 null 表示“不需要融资”等非单向融资轨道，交由来源精细度与更新时间裁决
 */
export function getFundingStageRank(stage?: string | null): number | null {
  if (!stage || typeof stage !== 'string') return null
  const s = stage.trim()
  if (!s) return null
  if (/不需要融资|无需融资|自负盈亏|国企|事业单位|政府/.test(s)) return null
  if (/已上市|上市|IPO|主板|科创板|创业板|港股|美股/i.test(s)) return 70
  if (/D轮|E轮|F轮|Pre-IPO|战略融资|并购/i.test(s)) return 60
  if (/C轮|C\+轮/i.test(s)) return 50
  if (/B轮|B\+轮/i.test(s)) return 40
  if (/A轮|A\+轮|Pre-A/i.test(s)) return 30
  if (/天使轮|种子轮/i.test(s)) return 20
  if (/未融资/i.test(s)) return 10
  return null
}

/**
 * 计算单条源记录的精细度等级：
 * 3 = 含公司主页全景工商快照 (rawData2)
 * 2 = 含职位详情页企业快照 (rawData3)
 * 1 = 仅含列表页基础快照 (rawData)
 * 0 = 无原始快照
 */
export function getSourceRichnessLevel(source: {
  rawData?: string | null
  rawData2?: string | null
  rawData3?: string | null
}): number {
  if (source.rawData2 && source.rawData2.length > 2) return 3
  if (source.rawData3 && source.rawData3.length > 2) return 2
  if (source.rawData && source.rawData.length > 2) return 1
  return 0
}

export function getSourceRichnessLabel(level: number): string {
  if (level >= 3) return '主页工商全景'
  if (level === 2) return '详情页快照'
  if (level === 1) return '列表页摘要'
  return '手动/基础'
}

export function parseJsonStringArray(raw?: string | null): string[] {
  if (!raw || typeof raw !== 'string') return []
  try {
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) {
      return parsed.map(x => String(x || '').trim()).filter(Boolean)
    }
  } catch {}
  return []
}

export function parseLockedFields(raw?: string | null): Set<string> {
  return new Set(parseJsonStringArray(raw))
}

export function isFieldLocked(
  canonical: { isLocked?: boolean | null; lockedFields?: string | null },
  field: string
): boolean {
  if (canonical.isLocked) return true
  const set = parseLockedFields(canonical.lockedFields)
  return set.has(field)
}

/**
 * 注册或升级企业别名（唯一约束容错）
 */
export async function registerCompanyAlias(
  prisma: PrismaClient,
  canonicalId: string,
  rawAlias?: string | null,
  aliasType: 'full_name' | 'brand' | 'manual' | 'auto' = 'auto',
  forceReassign = false
): Promise<void> {
  const aliasName = cleanCompanyName(rawAlias || '')
  if (!aliasName || aliasName === '未知公司' || aliasName.length < 2) return

  const existing = await prisma.companyAlias.findUnique({
    where: { aliasName }
  })

  if (!existing) {
    try {
      await prisma.companyAlias.create({
        data: {
          aliasName,
          aliasType,
          canonicalId
        }
      })
    } catch (err: any) {
      if (err?.code !== 'P2002') throw err
    }
    return
  }

  if (existing.canonicalId === canonicalId) {
    if (aliasType === 'manual' && existing.aliasType !== 'manual') {
      await prisma.companyAlias.update({
        where: { id: existing.id },
        data: { aliasType: 'manual' }
      }).catch(() => {})
    }
    return
  }

  if (forceReassign) {
    await prisma.companyAlias.update({
      where: { id: existing.id },
      data: {
        canonicalId,
        aliasType
      }
    }).catch(() => {})
  }
}

export interface CanonicalResolveInput {
  companyName?: string | null
  companyFullName?: string | null
  creditCode?: string | null
  isAgency?: boolean
  industry?: string | null
  scale?: string | null
  stage?: string | null
  companyType?: string | null
  logo?: string | null
  welfareList?: string | null
  address?: string | null
  legalPerson?: string | null
  registeredCapital?: string | null
  establishmentDate?: string | null
  businessStatus?: string | null
  description?: string | null
  workTime?: string | null
  activeJobsCount?: number | null
  allowCreate?: boolean
  onMerge?: (fromId: string, toId: string) => void
}

/**
 * 四级实体对齐：查找或创建唯一企业主档 (CanonicalCompany)
 * L1: 18位统一社会信用代码 (creditCode)
 * L2: 规范化法定全称 (isCorporateName 校验)
 * L3: 别名映射表 (CompanyAlias) / 精确主名称匹配
 * L4: 创建新主档并沉淀别名；若多级命中不同主档，自动向上合并
 */
export async function resolveOrCreateCanonicalCompany(
  prisma: PrismaClient,
  input: CanonicalResolveInput
) {
  const cleanName = cleanCompanyName(input.companyName || '')
  const cleanFull = cleanCompanyName(input.companyFullName || '')
  const validCode = normalizeCreditCode(input.creditCode)

  const effectiveFull = isCorporateName(cleanFull)
    ? cleanFull
    : (isCorporateName(cleanName) ? cleanName : '')
  const effectiveBrand = (cleanName && cleanName !== effectiveFull) ? cleanName : ''
  const primaryDisplayName = effectiveFull || cleanFull || cleanName

  if (!primaryDisplayName && !validCode) return null

  // L1: 信用代码强锚点
  let matchedByCode = null
  if (validCode) {
    matchedByCode = await prisma.canonicalCompany.findUnique({
      where: { creditCode: validCode }
    })
  }

  // L2: 法定全称匹配
  let matchedByFull = null
  if (effectiveFull) {
    matchedByFull = await prisma.canonicalCompany.findFirst({
      where: {
        OR: [
          { companyFullName: effectiveFull },
          { canonicalName: effectiveFull }
        ]
      }
    })
  }

  // L3: 别名表匹配（收集全称与简称命中的所有不同主档，支撑“桥接记录”自动触发向上合并）
  const matchedByAliases: any[] = []
  const aliasCandidates = Array.from(new Set([effectiveFull, cleanFull, cleanName].filter(Boolean)))
  for (const candidate of aliasCandidates) {
    const aliasRow = await prisma.companyAlias.findUnique({
      where: { aliasName: candidate },
      include: { canonical: true }
    })
    if (aliasRow?.canonical && !matchedByAliases.some(c => c.id === aliasRow.canonical.id)) {
      matchedByAliases.push(aliasRow.canonical)
    }
  }

  // L3.5: 兜底按主表 canonicalName / companyFullName 精确匹配
  let matchedByDisplayName = null
  if (!matchedByCode && !matchedByFull && matchedByAliases.length === 0 && primaryDisplayName) {
    matchedByDisplayName = await prisma.canonicalCompany.findFirst({
      where: {
        OR: [
          { canonicalName: primaryDisplayName },
          { companyFullName: primaryDisplayName }
        ]
      }
    })
  }

  // 收集命中的所有不同主档，如果同时命中了两个不同主档（例如原先用简称建了临时档，现在同步到了同时含简称+全称/信用代码的桥接记录），自动合并
  const candidates: any[] = []
  for (const m of [matchedByCode, matchedByFull, ...matchedByAliases, matchedByDisplayName]) {
    if (m && !candidates.some(c => c.id === m.id)) {
      candidates.push(m)
    }
  }

  let target = candidates[0] || null

  if (candidates.length > 1) {
    // 胜出策略：人工锁定 > 有信用代码 > 已认证(isVerified) > 创建时间更早
    candidates.sort((a, b) => {
      if (Boolean(b.isLocked) !== Boolean(a.isLocked)) return b.isLocked ? 1 : -1
      if (Boolean(b.creditCode) !== Boolean(a.creditCode)) return b.creditCode ? 1 : -1
      if (Boolean(b.isVerified) !== Boolean(a.isVerified)) return b.isVerified ? 1 : -1
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    })
    target = candidates[0]
    for (let i = 1; i < candidates.length; i++) {
      // 仅当两方没有互相冲突的不同信用代码时自动合并
      const other = candidates[i]
      if (target.creditCode && other.creditCode && target.creditCode !== other.creditCode) {
        continue
      }
      await mergeCanonicalCompanies(prisma, other.id, target.id)
      input.onMerge?.(other.id, target.id)
    }
    target = await prisma.canonicalCompany.findUnique({ where: { id: target.id } })
  }

  // L4: 未命中则按需创建
  if (!target) {
    if (input.allowCreate === false) return null

    const entityType: CanonicalEntityType = input.isAgency ? 'agency' : 'employer'
    const isVerified = Boolean(validCode || effectiveFull)

    try {
      target = await prisma.canonicalCompany.create({
        data: {
          canonicalName: primaryDisplayName || validCode!,
          companyFullName: effectiveFull || (cleanFull || null),
          brandName: effectiveBrand || null,
          creditCode: validCode,
          entityType,
          isVerified,
          industry: input.isAgency ? '人力资源服务' : (input.industry || null),
          industries: input.industry ? JSON.stringify([input.industry]) : null,
          scale: input.scale || null,
          stage: input.stage || null,
          companyType: input.companyType || null,
          logo: input.logo || null,
          welfareList: input.welfareList || null,
          address: input.address || null,
          legalPerson: input.legalPerson || null,
          registeredCapital: input.registeredCapital || null,
          establishmentDate: input.establishmentDate || null,
          businessStatus: input.businessStatus || null,
          description: input.description || null,
          workTime: input.workTime || null,
          activeJobsCount: typeof input.activeJobsCount === 'number' ? input.activeJobsCount : null
        }
      })
    } catch (err: any) {
      if (err?.code === 'P2002' && validCode) {
        target = await prisma.canonicalCompany.findUnique({
          where: { creditCode: validCode }
        })
      } else {
        throw err
      }
    }
  }

  if (!target) return null

  // 沉淀别名
  if (effectiveFull) {
    await registerCompanyAlias(prisma, target.id, effectiveFull, 'full_name')
  }
  if (cleanFull && cleanFull !== effectiveFull) {
    await registerCompanyAlias(prisma, target.id, cleanFull, 'auto')
  }
  if (cleanName && cleanName !== effectiveFull && cleanName !== cleanFull) {
    await registerCompanyAlias(prisma, target.id, cleanName, 'brand')
  }

  return target
}

export interface CanonicalGoldenResult {
  updateData: Record<string, any>
  bestCreditCode: string | null
  bestFullName: string
  bestBrandName: string
}

/**
 * 纯内存计算 CanonicalCompany 黄金档案字段（供单条 recomputeCanonicalProfile 与批量 reparse 复用，零数据库 I/O）
 */
export function computeCanonicalGoldenUpdate(
  canonical: {
    id: string
    canonicalName: string
    companyFullName?: string | null
    brandName?: string | null
    creditCode?: string | null
    entityType?: string | null
    isVerified?: boolean | null
    isLocked?: boolean | null
    lockedFields?: string | null
    industry?: string | null
    industries?: string | null
    scale?: string | null
    stage?: string | null
    companyType?: string | null
    logo?: string | null
    welfareList?: string | null
    address?: string | null
    legalPerson?: string | null
    registeredCapital?: string | null
    establishmentDate?: string | null
    businessStatus?: string | null
    description?: string | null
    workTime?: string | null
    activeJobsCount?: number | null
  },
  sources: Array<{
    id: string
    companyName: string
    companyFullName?: string | null
    sourcePlatform: string
    isAgency?: boolean | null
    industry?: string | null
    scale?: string | null
    stage?: string | null
    companyType?: string | null
    creditCode?: string | null
    logo?: string | null
    welfareList?: string | null
    address?: string | null
    legalPerson?: string | null
    registeredCapital?: string | null
    establishmentDate?: string | null
    businessStatus?: string | null
    description?: string | null
    workTime?: string | null
    activeJobsCount?: number | null
    rawData?: string | null
    rawData2?: string | null
    rawData3?: string | null
    updatedAt?: Date | string | null
  }>,
  jobCounts: { directJobsCount: number; headhunterJobsCount: number },
  richnessBySourceId?: Map<string, number>
): CanonicalGoldenResult {
  const { directJobsCount, headhunterJobsCount } = jobCounts
  const totalTypedJobs = directJobsCount + headhunterJobsCount
  const anyManualAgencySource = sources.some(s => s.isAgency)

  // 计算三态 entityType
  let computedEntityType: CanonicalEntityType = (VALID_ENTITY_TYPES.includes(canonical.entityType as CanonicalEntityType)
    ? canonical.entityType
    : 'employer') as CanonicalEntityType

  if (!isFieldLocked(canonical, 'entityType')) {
    if (totalTypedJobs > 0) {
      const hhRatio = headhunterJobsCount / totalTypedJobs
      if (hhRatio >= 0.8) {
        computedEntityType = 'agency'
      } else if (hhRatio > 0.2) {
        computedEntityType = 'mixed'
      } else {
        computedEntityType = 'employer'
      }
    } else if (anyManualAgencySource) {
      computedEntityType = 'agency'
    } else {
      computedEntityType = 'employer'
    }
  }

  // 为每条源记录附加排序评分上下文
  const enrichedSources = sources.map(s => {
    const richness = richnessBySourceId?.has(s.id)
      ? richnessBySourceId.get(s.id)!
      : getSourceRichnessLevel(s)
    const validCode = normalizeCreditCode(s.creditCode)
    const cleanFull = cleanCompanyName(s.companyFullName || '')
    const cleanName = cleanCompanyName(s.companyName || '')
    const updatedTs = s.updatedAt ? new Date(s.updatedAt).getTime() : 0
    return {
      ...s,
      richness,
      validCode,
      cleanFull,
      cleanName,
      updatedTs,
      registryWeight: REGISTRY_PLATFORM_WEIGHT[s.sourcePlatform] || 1,
      dynamicWeight: DYNAMIC_PLATFORM_WEIGHT[s.sourcePlatform] || 1,
      industryWeight: INDUSTRY_PLATFORM_WEIGHT[s.sourcePlatform] || 1
    }
  })

  // 1. 工商客观字段：creditCode / companyFullName / companyType
  const registrySorted = [...enrichedSources].sort((a, b) => {
    const aHasCode = a.validCode ? 1 : 0
    const bHasCode = b.validCode ? 1 : 0
    if (bHasCode !== aHasCode) return bHasCode - aHasCode
    if (b.richness !== a.richness) return b.richness - a.richness
    if (b.registryWeight !== a.registryWeight) return b.registryWeight - a.registryWeight
    return b.updatedTs - a.updatedTs
  })

  let bestCreditCode = normalizeCreditCode(canonical.creditCode)
  if (!isFieldLocked(canonical, 'creditCode')) {
    const foundCode = registrySorted.find(s => s.validCode)?.validCode || null
    if (foundCode) bestCreditCode = foundCode
  }

  let bestFullName = cleanCompanyName(canonical.companyFullName || '')
  if (!isFieldLocked(canonical, 'companyFullName')) {
    for (const s of registrySorted) {
      const candidate = s.cleanFull || s.cleanName
      if (!candidate || candidate === '未知公司') continue
      bestFullName = chooseBestCompanyFullName(candidate, bestFullName, s.cleanName)
    }
  }

  let bestBrandName = cleanCompanyName(canonical.brandName || '')
  if (!isFieldLocked(canonical, 'brandName')) {
    if (computedEntityType === 'agency') {
      bestBrandName = ''
    } else {
      const brandCandidates = [...enrichedSources]
        .sort((a, b) => b.dynamicWeight - a.dynamicWeight || b.updatedTs - a.updatedTs)
        .map(s => s.cleanName)
        .filter(n => n && n !== '未知公司' && n !== bestFullName && !isCorporateName(n))
      if (brandCandidates.length > 0) {
        bestBrandName = brandCandidates[0]
      } else if (bestBrandName === bestFullName) {
        bestBrandName = ''
      }
    }
  }

  let bestCanonicalName = canonical.canonicalName
  if (!isFieldLocked(canonical, 'canonicalName')) {
    bestCanonicalName = bestFullName || bestBrandName || canonical.canonicalName
  }

  let bestCompanyType = canonical.companyType
  if (!isFieldLocked(canonical, 'companyType')) {
    const foundType = registrySorted.find(s => s.companyType && s.companyType.trim())?.companyType?.trim() || null
    if (foundType) bestCompanyType = foundType
  }

  // 2. 动态经营字段：scale / stage
  const dynamicSorted = [...enrichedSources].sort((a, b) => {
    if (b.richness !== a.richness) return b.richness - a.richness
    if (b.updatedTs !== a.updatedTs) return b.updatedTs - a.updatedTs
    return b.dynamicWeight - a.dynamicWeight
  })

  let bestScale = canonical.scale
  if (!isFieldLocked(canonical, 'scale')) {
    const foundScale = dynamicSorted.find(s => s.scale && s.scale.trim())?.scale?.trim() || null
    if (foundScale) bestScale = foundScale
  }

  let bestStage = canonical.stage
  if (!isFieldLocked(canonical, 'stage')) {
    const stageCandidates = dynamicSorted
      .filter(s => s.stage && s.stage.trim())
      .map(s => ({
        stage: s.stage!.trim(),
        rank: getFundingStageRank(s.stage),
        richness: s.richness,
        updatedTs: s.updatedTs,
        weight: s.dynamicWeight
      }))

    if (stageCandidates.length > 0) {
      const ranked = stageCandidates.filter(c => c.rank !== null)
      const nonRanked = stageCandidates.filter(c => c.rank === null)

      if (ranked.length > 0) {
        ranked.sort((a, b) => {
          if (b.rank! !== a.rank!) return b.rank! - a.rank!
          if (b.richness !== a.richness) return b.richness - a.richness
          return b.updatedTs - a.updatedTs
        })
        const topRanked = ranked[0]
        if (topRanked.rank === 10 && nonRanked.length > 0) {
          bestStage = nonRanked[0].stage
        } else {
          bestStage = topRanked.stage
        }
      } else {
        bestStage = nonRanked[0].stage
      }
    }
  }

  // 3. 标签与分类字段：welfareList / industries / industry / logo
  const welfareSet = new Set<string>(parseJsonStringArray(canonical.welfareList))
  const industrySet = new Set<string>(parseJsonStringArray(canonical.industries))

  for (const s of enrichedSources) {
    for (const w of parseJsonStringArray(s.welfareList)) {
      welfareSet.add(w)
    }
    const ind = s.industry?.trim()
    if (ind && !/^\d+$/.test(ind)) {
      industrySet.add(ind)
    }
  }

  const industrySorted = [...enrichedSources].sort((a, b) => {
    if (b.richness !== a.richness) return b.richness - a.richness
    if (b.industryWeight !== a.industryWeight) return b.industryWeight - a.industryWeight
    return b.updatedTs - a.updatedTs
  })

  let bestIndustry = canonical.industry
  if (!isFieldLocked(canonical, 'industry')) {
    if (computedEntityType === 'agency') {
      bestIndustry = '人力资源服务'
    } else {
      const foundInd = industrySorted.find(s => s.industry && s.industry.trim() && !/^\d+$/.test(s.industry.trim()))?.industry?.trim() || null
      if (foundInd) bestIndustry = foundInd
    }
  }

  let bestLogo = canonical.logo
  if (!isFieldLocked(canonical, 'logo')) {
    const foundLogo = dynamicSorted.find(s => s.logo && s.logo.trim())?.logo?.trim() || null
    if (foundLogo) bestLogo = foundLogo
  }

  // 4. 工商详情、简介与作息字段：优先采纳高权重工商源 / 最完整文本
  let bestLegalPerson = canonical.legalPerson
  if (!isFieldLocked(canonical, 'legalPerson')) {
    const found = registrySorted.find(s => s.legalPerson && s.legalPerson.trim())?.legalPerson?.trim() || null
    if (found) bestLegalPerson = found
  }

  let bestRegisteredCapital = canonical.registeredCapital
  if (!isFieldLocked(canonical, 'registeredCapital')) {
    const found = registrySorted.find(s => s.registeredCapital && s.registeredCapital.trim())?.registeredCapital?.trim() || null
    if (found) bestRegisteredCapital = found
  }

  let bestEstablishmentDate = canonical.establishmentDate
  if (!isFieldLocked(canonical, 'establishmentDate')) {
    const found = registrySorted.find(s => s.establishmentDate && s.establishmentDate.trim())?.establishmentDate?.trim() || null
    if (found) bestEstablishmentDate = found
  }

  let bestBusinessStatus = canonical.businessStatus
  if (!isFieldLocked(canonical, 'businessStatus')) {
    const found = registrySorted.find(s => s.businessStatus && s.businessStatus.trim())?.businessStatus?.trim() || null
    if (found) bestBusinessStatus = found
  }

  let bestAddress = canonical.address
  if (!isFieldLocked(canonical, 'address')) {
    const addrCandidates = registrySorted
      .map(s => (s.address || '').trim())
      .filter(Boolean)
    if (addrCandidates.length > 0) {
      addrCandidates.sort((a, b) => b.length - a.length)
      bestAddress = addrCandidates[0]
    }
  }

  let bestDescription = canonical.description
  if (!isFieldLocked(canonical, 'description')) {
    const descCandidates = enrichedSources
      .map(s => (s.description || '').trim())
      .filter(Boolean)
    if (descCandidates.length > 0) {
      descCandidates.sort((a, b) => b.length - a.length)
      bestDescription = descCandidates[0]
    }
  }

  let bestWorkTime = canonical.workTime
  if (!isFieldLocked(canonical, 'workTime')) {
    const found = dynamicSorted.find(s => s.workTime && s.workTime.trim())?.workTime?.trim() || null
    if (found) bestWorkTime = found
  }

  let bestActiveJobsCount = canonical.activeJobsCount
  if (!isFieldLocked(canonical, 'activeJobsCount')) {
    const counts = enrichedSources
      .map(s => s.activeJobsCount)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0)
    if (counts.length > 0) {
      bestActiveJobsCount = Math.max(...counts)
    }
  }

  const isVerified = Boolean(
    canonical.isVerified ||
    canonical.isLocked ||
    bestCreditCode ||
    isCorporateName(bestFullName)
  )

  const updateData: Record<string, any> = {
    canonicalName: bestCanonicalName,
    companyFullName: bestFullName || null,
    brandName: bestBrandName || null,
    entityType: computedEntityType,
    isVerified,
    industry: bestIndustry || null,
    industries: industrySet.size > 0 ? JSON.stringify(Array.from(industrySet)) : null,
    scale: bestScale || null,
    stage: bestStage || null,
    companyType: bestCompanyType || null,
    logo: bestLogo || null,
    welfareList: welfareSet.size > 0 ? JSON.stringify(Array.from(welfareSet)) : null,
    address: bestAddress || null,
    legalPerson: bestLegalPerson || null,
    registeredCapital: bestRegisteredCapital || null,
    establishmentDate: bestEstablishmentDate || null,
    businessStatus: bestBusinessStatus || null,
    description: bestDescription || null,
    workTime: bestWorkTime || null,
    activeJobsCount: typeof bestActiveJobsCount === 'number' ? bestActiveJobsCount : null,
    updatedAt: new Date()
  }

  return {
    updateData,
    bestCreditCode,
    bestFullName,
    bestBrandName
  }
}

/**
 * 基于已挂载的全部源记录 + 职位代招占比，重新计算并落盘 CanonicalCompany 的黄金档案
 * 严格遵循：
 * 1. 工商客观字段（全称/信用代码/企业性质）：主页工商快照 > 猎聘/智联/51job > Boss，且防降级
 * 2. 动态经营字段（融资阶段/规模）：融资按阶段推进序优先；规模按主页快照 > 最新更新时间 > 平台权重
 * 3. 标签并集字段（福利/行业集合）：多平台去重并集；主行业按 猎聘/Boss > 51job/智联
 * 4. 猎头三态判定：代招占比 >= 80% -> agency；20% < 占比 < 80% -> mixed；<= 20% -> employer
 * 5. 人工锁定保护：lockedFields / isLocked 中的字段绝不覆盖
 */
export async function recomputeCanonicalProfile(
  prisma: PrismaClient,
  canonicalId: string
) {
  const canonical = await prisma.canonicalCompany.findUnique({
    where: { id: canonicalId },
    include: {
      sourceRecords: true
    }
  })
  if (!canonical) return null

  const sources = canonical.sourceRecords || []

  // 查询关联的有效职位代招/直招数量
  const [directJobsCount, headhunterJobsCount] = await Promise.all([
    prisma.job.count({
      where: {
        canonicalId,
        status: { not: 'deleted' },
        OR: [{ isHeadhunter: false }, { isHeadhunter: null }]
      }
    }),
    prisma.job.count({
      where: {
        canonicalId,
        status: { not: 'deleted' },
        isHeadhunter: true
      }
    })
  ])

  const { updateData, bestCreditCode, bestFullName, bestBrandName } = computeCanonicalGoldenUpdate(
    canonical,
    sources,
    { directJobsCount, headhunterJobsCount }
  )

  // 安全更新 creditCode（如果另一个主档已占用该信用代码则跳过冲突字段）
  if (bestCreditCode && bestCreditCode !== canonical.creditCode) {
    const conflict = await prisma.canonicalCompany.findUnique({
      where: { creditCode: bestCreditCode },
      select: { id: true }
    })
    if (!conflict) {
      updateData.creditCode = bestCreditCode
    }
  }

  const updated = await prisma.canonicalCompany.update({
    where: { id: canonicalId },
    data: updateData
  })

  // 确保最新全称与简称也在别名表中
  if (bestFullName) {
    await registerCompanyAlias(prisma, canonicalId, bestFullName, 'full_name')
  }
  if (bestBrandName) {
    await registerCompanyAlias(prisma, canonicalId, bestBrandName, 'brand')
  }

  return updated
}

/**
 * 将单条源平台 Company 记录归口到 CanonicalCompany 并重算黄金档案
 */
export async function syncSourceCompanyToCanonical(
  prisma: PrismaClient,
  companyOrId: string | {
    id: string
    companyName: string
    companyFullName?: string | null
    creditCode?: string | null
    isAgency?: boolean
    industry?: string | null
    scale?: string | null
    stage?: string | null
    companyType?: string | null
    logo?: string | null
    welfareList?: string | null
    address?: string | null
    legalPerson?: string | null
    registeredCapital?: string | null
    establishmentDate?: string | null
    businessStatus?: string | null
    description?: string | null
    workTime?: string | null
    activeJobsCount?: number | null
    sourcePlatform?: string | null
    companyId?: string | null
    canonicalId?: string | null
  }
): Promise<string | null> {
  const company = typeof companyOrId === 'string'
    ? await prisma.company.findUnique({ where: { id: companyOrId } })
    : companyOrId

  if (!company) return null

  const resolved = await resolveOrCreateCanonicalCompany(prisma, {
    companyName: company.companyName,
    companyFullName: company.companyFullName,
    creditCode: company.creditCode,
    isAgency: company.isAgency,
    industry: company.industry,
    scale: company.scale,
    stage: company.stage,
    companyType: company.companyType,
    logo: company.logo,
    welfareList: company.welfareList,
    address: company.address,
    legalPerson: company.legalPerson,
    registeredCapital: company.registeredCapital,
    establishmentDate: company.establishmentDate,
    businessStatus: company.businessStatus,
    description: company.description,
    workTime: company.workTime,
    activeJobsCount: company.activeJobsCount
  })

  if (!resolved) return null

  const prevCanonicalId = company.canonicalId || null
  let finalCanonicalId = resolved.id

  // 如果原记录挂载在另一个主档上，将其合并到最新命中的权威主档
  if (prevCanonicalId && prevCanonicalId !== resolved.id) {
    const prevExists = await prisma.canonicalCompany.findUnique({
      where: { id: prevCanonicalId },
      select: { id: true, creditCode: true, isLocked: true }
    })
    if (prevExists) {
      if (prevExists.creditCode && resolved.creditCode && prevExists.creditCode !== resolved.creditCode) {
        // 信用代码互斥时仅改绑当前源记录
        await prisma.company.update({
          where: { id: company.id },
          data: { canonicalId: resolved.id }
        })
      } else if (prevExists.isLocked && !resolved.isLocked) {
        await mergeCanonicalCompanies(prisma, resolved.id, prevCanonicalId)
        finalCanonicalId = prevCanonicalId
      } else {
        await mergeCanonicalCompanies(prisma, prevCanonicalId, resolved.id)
      }
    } else {
      await prisma.company.update({
        where: { id: company.id },
        data: { canonicalId: resolved.id }
      })
    }
  } else if (prevCanonicalId !== resolved.id) {
    await prisma.company.update({
      where: { id: company.id },
      data: { canonicalId: resolved.id }
    })
  }

  await recomputeCanonicalProfile(prisma, finalCanonicalId)
  return finalCanonicalId
}

/**
 * 为一条入库职位解析发布方 canonicalId（单一发布者归属：直招=用人方，代招=猎头发布方）
 */
export async function resolveJobCanonicalLinks(
  prisma: PrismaClient,
  params: {
    companyName?: string | null
    companyFullName?: string | null
    companyId?: string | null
    platform: string
    isHeadhunter?: boolean | null
    existingCompanyCanonicalId?: string | null
  }
): Promise<{ canonicalId: string | null }> {
  let canonicalId = params.existingCompanyCanonicalId || null

  if (!canonicalId) {
    const cleanName = cleanCompanyName(params.companyName || '')
    const cleanFull = cleanCompanyName(params.companyFullName || '')
    if (cleanName || cleanFull) {
      // 优先复用同平台 Company 记录上的 canonicalId
      let sourceComp = null
      if (params.companyId) {
        sourceComp = await prisma.company.findFirst({
          where: { companyId: String(params.companyId), sourcePlatform: params.platform },
          select: { id: true, canonicalId: true }
        })
      }
      if (!sourceComp && cleanName) {
        sourceComp = await prisma.company.findFirst({
          where: { companyName: cleanName, sourcePlatform: params.platform },
          select: { id: true, canonicalId: true }
        })
      }

      if (sourceComp?.canonicalId) {
        canonicalId = sourceComp.canonicalId
      } else {
        const resolved = await resolveOrCreateCanonicalCompany(prisma, {
          companyName: cleanName,
          companyFullName: cleanFull,
          isAgency: Boolean(params.isHeadhunter)
        })
        canonicalId = resolved?.id || null
        if (canonicalId && sourceComp) {
          await prisma.company.update({
            where: { id: sourceComp.id },
            data: { canonicalId }
          }).catch(() => {})
        }
      }
    }
  }

  return { canonicalId }
}

/**
 * 职位落库后的统一企业归口钩子（以发布者为主）：
 * 1. 先将同平台 Company 明细归口到 CanonicalCompany；
 * 2. 解析并回填发布方 Job.canonicalId；
 * 3. 重算发布方主档的三态身份（employer / mixed / agency）与黄金档案。
 */
export async function syncJobCanonicalAfterSave(
  prisma: PrismaClient,
  savedJob: {
    id: string
    companyName?: string | null
    companyFullName?: string | null
    companyId?: string | null
    platform: string
    isHeadhunter?: boolean | null
    canonicalId?: string | null
  }
) {
  if (!savedJob?.id) return null

  const cleanName = cleanCompanyName(savedJob.companyName || '')
  let sourceComp = null
  if (savedJob.companyId) {
    sourceComp = await prisma.company.findFirst({
      where: { companyId: String(savedJob.companyId), sourcePlatform: savedJob.platform }
    })
  }
  if (!sourceComp && cleanName) {
    sourceComp = await prisma.company.findFirst({
      where: { companyName: cleanName, sourcePlatform: savedJob.platform }
    })
  }

  let existingCompanyCanonicalId: string | null = null
  if (sourceComp) {
    existingCompanyCanonicalId = await syncSourceCompanyToCanonical(prisma, sourceComp)
  }

  const { canonicalId } = await resolveJobCanonicalLinks(prisma, {
    companyName: savedJob.companyName,
    companyFullName: savedJob.companyFullName,
    companyId: savedJob.companyId,
    platform: savedJob.platform,
    isHeadhunter: savedJob.isHeadhunter,
    existingCompanyCanonicalId
  })

  if (canonicalId && canonicalId !== savedJob.canonicalId) {
    await prisma.job.update({
      where: { id: savedJob.id },
      data: { canonicalId }
    })
  }

  if (canonicalId) {
    await recomputeCanonicalProfile(prisma, canonicalId)
  }

  return { canonicalId }
}

/**
 * 合并两个统一企业主档（sourceCanonicalId -> targetCanonicalId）
 * 迁移所有 4 平台明细、职位关联、别名与背调笔记，并在目标主档重算黄金档案
 */
export async function mergeCanonicalCompanies(
  prisma: PrismaClient,
  sourceCanonicalId: string,
  targetCanonicalId: string
) {
  if (!sourceCanonicalId || !targetCanonicalId || sourceCanonicalId === targetCanonicalId) {
    return null
  }

  const [source, target] = await Promise.all([
    prisma.canonicalCompany.findUnique({
      where: { id: sourceCanonicalId },
      include: { aliases: true }
    }),
    prisma.canonicalCompany.findUnique({
      where: { id: targetCanonicalId }
    })
  ])

  if (!source || !target) {
    return target || null
  }

  // 1. 迁移 Company 明细归属
  await prisma.company.updateMany({
    where: { canonicalId: sourceCanonicalId },
    data: { canonicalId: targetCanonicalId }
  })

  // 2. 迁移 Job 发布方与甲方归属
  await prisma.job.updateMany({
    where: { canonicalId: sourceCanonicalId },
    data: { canonicalId: targetCanonicalId }
  })
  await prisma.job.updateMany({
    where: { clientCanonicalId: sourceCanonicalId },
    data: { clientCanonicalId: targetCanonicalId }
  })

  // 3. 迁移 CompanyNote 归属
  await prisma.companyNote.updateMany({
    where: { canonicalId: sourceCanonicalId },
    data: { canonicalId: targetCanonicalId }
  })

  // 4. 迁移源别名，并将源主名称/全称/简称全部沉淀为目标的 manual 别名
  for (const alias of source.aliases) {
    await prisma.companyAlias.update({
      where: { id: alias.id },
      data: { canonicalId: targetCanonicalId }
    }).catch(async () => {
      await prisma.companyAlias.delete({ where: { id: alias.id } }).catch(() => {})
    })
  }

  // 5. 若目标缺少信用代码而源有信用代码，先释放源的唯一信用代码再赋给目标
  const preservedCreditCode = !target.creditCode && source.creditCode ? source.creditCode : null
  if (preservedCreditCode) {
    await prisma.canonicalCompany.update({
      where: { id: sourceCanonicalId },
      data: { creditCode: null }
    })
  }

  // 6. 删除源主档
  await prisma.canonicalCompany.delete({
    where: { id: sourceCanonicalId }
  })

  if (preservedCreditCode) {
    await prisma.canonicalCompany.update({
      where: { id: targetCanonicalId },
      data: { creditCode: preservedCreditCode }
    }).catch(() => {})
  }

  // 7. 将源的各个名称登记为目标的 manual 别名，防止后续采集重新分裂
  for (const name of [source.canonicalName, source.companyFullName, source.brandName]) {
    if (name) {
      await registerCompanyAlias(prisma, targetCanonicalId, name, 'manual', true)
    }
  }

  // 8. 重算目标主档黄金档案
  return await recomputeCanonicalProfile(prisma, targetCanonicalId)
}

/**
 * 全量存量数据回填与归并（适配 SQLite 与 Cloudflare D1）
 */
export async function backfillCanonicalCompanies(prisma: PrismaClient) {
  const stats = {
    sourceCompaniesProcessed: 0,
    canonicalCompaniesTotal: 0,
    jobsLinked: 0,
    orphanClientCanonicalsCleaned: 0,
    notesLinked: 0
  }

  // 维护回填期间自动合并产生的重定向链路 (oldId -> newId)，防止缓存残留已删除的主档 ID 触发外键约束
  const mergeRedirectMap = new Map<string, string>()
  const liveCanonicalIds = new Set<string>(
    (await prisma.canonicalCompany.findMany({ select: { id: true } })).map(c => c.id)
  )

  const recordMerge = (fromId: string, toId: string) => {
    if (!fromId || !toId || fromId === toId) return
    mergeRedirectMap.set(fromId, toId)
    liveCanonicalIds.delete(fromId)
    liveCanonicalIds.add(toId)
  }

  const followRedirect = (id: string | null | undefined): string | null => {
    if (!id) return null
    let curr = id
    const visited = new Set<string>()
    while (mergeRedirectMap.has(curr) && !visited.has(curr)) {
      visited.add(curr)
      curr = mergeRedirectMap.get(curr)!
    }
    return curr
  }

  // 1. 拉取尚未归并的 Company 源明细，按权威度排序（有信用代码 > 有法定全称 > 主页快照 > 其它）
  const unlinkedCompanies = await prisma.company.findMany({
    where: { canonicalId: null },
    select: {
      id: true,
      companyName: true,
      companyFullName: true,
      companyId: true,
      sourcePlatform: true,
      industry: true,
      scale: true,
      stage: true,
      companyType: true,
      creditCode: true,
      logo: true,
      welfareList: true,
      isAgency: true,
      canonicalId: true,
      rawData: true,
      rawData2: true,
      rawData3: true
    }
  })

  unlinkedCompanies.sort((a, b) => {
    const aCode = normalizeCreditCode(a.creditCode) ? 1 : 0
    const bCode = normalizeCreditCode(b.creditCode) ? 1 : 0
    if (bCode !== aCode) return bCode - aCode
    const aCorp = isCorporateName(cleanCompanyName(a.companyFullName || '')) ? 1 : 0
    const bCorp = isCorporateName(cleanCompanyName(b.companyFullName || '')) ? 1 : 0
    if (bCorp !== aCorp) return bCorp - aCorp
    return getSourceRichnessLevel(b) - getSourceRichnessLevel(a)
  })

  const touchedCanonicals = new Set<string>()

  for (const comp of unlinkedCompanies) {
    const resolved = await resolveOrCreateCanonicalCompany(prisma, {
      companyName: comp.companyName,
      companyFullName: comp.companyFullName,
      creditCode: comp.creditCode,
      isAgency: comp.isAgency,
      industry: comp.industry,
      scale: comp.scale,
      stage: comp.stage,
      companyType: comp.companyType,
      logo: comp.logo,
      welfareList: comp.welfareList,
      onMerge: recordMerge
    })
    if (!resolved) continue

    liveCanonicalIds.add(resolved.id)
    if (comp.canonicalId !== resolved.id) {
      await prisma.company.update({
        where: { id: comp.id },
        data: { canonicalId: resolved.id }
      })
    }
    touchedCanonicals.add(resolved.id)
    stats.sourceCompaniesProcessed++
  }

  // 第 1 步全部合并稳定后，从数据库重新拉取最新存活的 Company -> canonicalId 映射，杜绝已删除的旧 ID 残留
  const [freshCanonicals, linkedCompanies] = await Promise.all([
    prisma.canonicalCompany.findMany({ select: { id: true } }),
    prisma.company.findMany({
      where: { canonicalId: { not: null } },
      select: {
        sourcePlatform: true,
        companyId: true,
        companyName: true,
        companyFullName: true,
        canonicalId: true
      }
    })
  ])

  liveCanonicalIds.clear()
  for (const c of freshCanonicals) liveCanonicalIds.add(c.id)

  const sourceLookup = new Map<string, string>()
  for (const comp of linkedCompanies) {
    const cid = followRedirect(comp.canonicalId)
    if (!cid || !liveCanonicalIds.has(cid)) continue
    if (comp.companyId) {
      sourceLookup.set(`${comp.sourcePlatform}__id__${comp.companyId}`, cid)
    }
    const cn = cleanCompanyName(comp.companyName)
    if (cn) sourceLookup.set(`${comp.sourcePlatform}__name__${cn}`, cid)
    const cf = cleanCompanyName(comp.companyFullName || '')
    if (cf) sourceLookup.set(`${comp.sourcePlatform}__full__${cf}`, cid)
  }

  // 2. 回填 Job 的发布方 canonicalId（单一发布者归属：以职位实际发布方/猎头为主）
  const unlinkedJobs = await prisma.job.findMany({
    where: { canonicalId: null },
    select: {
      id: true,
      companyName: true,
      companyFullName: true,
      companyId: true,
      platform: true,
      isHeadhunter: true,
      canonicalId: true
    }
  })

  for (const job of unlinkedJobs) {
    const cleanName = cleanCompanyName(job.companyName)
    const cleanFull = cleanCompanyName(job.companyFullName || '')

    let nextCanonicalId = followRedirect(job.canonicalId)
    if (nextCanonicalId && !liveCanonicalIds.has(nextCanonicalId)) {
      nextCanonicalId = null
    }

    if (!nextCanonicalId) {
      const cached =
        (job.companyId ? sourceLookup.get(`${job.platform}__id__${job.companyId}`) : undefined) ||
        (cleanFull ? sourceLookup.get(`${job.platform}__full__${cleanFull}`) : undefined) ||
        (cleanName ? sourceLookup.get(`${job.platform}__name__${cleanName}`) : undefined) ||
        null

      const redirectedCached = followRedirect(cached)
      if (redirectedCached && liveCanonicalIds.has(redirectedCached)) {
        nextCanonicalId = redirectedCached
      } else if (cleanName || cleanFull) {
        const resolved = await resolveOrCreateCanonicalCompany(prisma, {
          companyName: cleanName,
          companyFullName: cleanFull,
          isAgency: Boolean(job.isHeadhunter),
          onMerge: recordMerge
        })
        if (resolved?.id) {
          liveCanonicalIds.add(resolved.id)
          nextCanonicalId = resolved.id
          if (cleanFull) sourceLookup.set(`${job.platform}__full__${cleanFull}`, resolved.id)
          if (cleanName) sourceLookup.set(`${job.platform}__name__${cleanName}`, resolved.id)
        }
      }
    }

    nextCanonicalId = followRedirect(nextCanonicalId)
    if (nextCanonicalId && !liveCanonicalIds.has(nextCanonicalId)) nextCanonicalId = null

    if (nextCanonicalId && nextCanonicalId !== job.canonicalId) {
      try {
        await prisma.job.update({
          where: { id: job.id },
          data: { canonicalId: nextCanonicalId }
        })
        stats.jobsLinked++
        touchedCanonicals.add(nextCanonicalId)
      } catch (err: any) {
        if (err?.code === 'P2003' && (cleanName || cleanFull)) {
          const reResolved = await resolveOrCreateCanonicalCompany(prisma, {
            companyName: cleanName,
            companyFullName: cleanFull,
            isAgency: Boolean(job.isHeadhunter),
            onMerge: recordMerge
          })
          if (reResolved?.id) {
            liveCanonicalIds.add(reResolved.id)
            await prisma.job.update({
              where: { id: job.id },
              data: { canonicalId: reResolved.id }
            })
            stats.jobsLinked++
            touchedCanonicals.add(reResolved.id)
          }
        } else {
          throw err
        }
      }
    }
  }

  // 2.5 清理历史遗留的反向甲方关联与无源/无发布岗的空壳甲方主档
  await prisma.job.updateMany({
    where: { clientCanonicalId: { not: null } },
    data: { clientCanonicalId: null }
  })

  const orphanClientCanonicals = await prisma.canonicalCompany.findMany({
    where: {
      isLocked: false,
      sourceRecords: { none: {} },
      publishedJobs: { none: {} }
    },
    select: { id: true }
  })
  if (orphanClientCanonicals.length > 0) {
    const orphanIds = orphanClientCanonicals.map(c => c.id)
    for (const oid of orphanIds) liveCanonicalIds.delete(oid)
    const deleted = await prisma.canonicalCompany.deleteMany({
      where: { id: { in: orphanIds } }
    })
    stats.orphanClientCanonicalsCleaned = deleted.count
  }

  // 3. 重新计算所有涉及的存活主档黄金档案与三态 entityType
  const finalTouched = new Set<string>()
  for (const cid of touchedCanonicals) {
    const liveCid = followRedirect(cid)
    if (liveCid && liveCanonicalIds.has(liveCid)) {
      finalTouched.add(liveCid)
    }
  }
  for (const cid of finalTouched) {
    await recomputeCanonicalProfile(prisma, cid)
  }

  // 4. 回填存量 CompanyNote 的 canonicalId
  const unlinkedNotes = await prisma.companyNote.findMany({
    where: { canonicalId: null },
    select: { companyName: true }
  })
  for (const note of unlinkedNotes) {
    const cleaned = cleanCompanyName(note.companyName)
    if (!cleaned) continue
    const alias = await prisma.companyAlias.findUnique({
      where: { aliasName: cleaned },
      select: { canonicalId: true }
    })
    let matchedId = followRedirect(alias?.canonicalId)
    if (!matchedId || !liveCanonicalIds.has(matchedId)) {
      const direct = await prisma.canonicalCompany.findFirst({
        where: {
          OR: [
            { canonicalName: cleaned },
            { companyFullName: cleaned }
          ]
        },
        select: { id: true }
      })
      matchedId = direct?.id || null
    }
    if (matchedId) {
      await prisma.companyNote.update({
        where: { companyName: note.companyName },
        data: { canonicalId: matchedId }
      })
      stats.notesLinked++
    }
  }

  stats.canonicalCompaniesTotal = await prisma.canonicalCompany.count()
  return stats
}
