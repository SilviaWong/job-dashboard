import {
  type ParsedCompanyProfile,
  type ParsedJobDetailPatch,
  standardizePlatform,
  mergeCompanyProfiles
} from './common'
import {
  detectBossSourceHeadhunter,
  extractBossCompanyProfile,
  extractBossJobDetailPatch
} from './boss'
import {
  detectLiepinSourceHeadhunter,
  extractLiepinCompanyProfile,
  extractLiepinCompanyFromJobRaw,
  extractLiepinJobDetailPatch
} from './liepin'
import {
  detectZhilianSourceHeadhunter,
  extractZhilianCompanyProfile,
  extractZhilianJobDetailPatch
} from './zhilian'
import {
  detect51JobSourceHeadhunter,
  extract51JobCompanyProfile,
  extract51JobDetailPatch,
  filter51JobSkillTags
} from './51job'

export {
  type ParsedCompanyProfile,
  type ParsedJobDetailPatch,
  standardizePlatform,
  mergeCompanyProfiles,
  extractLiepinCompanyFromJobRaw,
  filter51JobSkillTags
}
export * from './common'

/**
 * 按平台分发：判断职位在源平台上是否为猎头/代招岗位（统一单一事实源）
 */
export function detectSourceHeadhunter(platform: string, raw: any, detail?: any): boolean {
  const std = standardizePlatform(platform)
  switch (std) {
    case 'Boss直聘':
      return detectBossSourceHeadhunter(raw, detail)
    case '猎聘':
      return detectLiepinSourceHeadhunter(raw, detail)
    case '智联':
      return detectZhilianSourceHeadhunter(raw, detail)
    case '51job':
      return detect51JobSourceHeadhunter(raw, detail)
    default:
      return Boolean(raw?.isHeadhunter)
  }
}

/**
 * 按平台分发：三源合流提取公司完整结构化档案 (raw=列表, raw2=公司主页, raw3=职位详情卡片)
 */
export function extractPlatformCompanyProfile(
  platform: string,
  raw?: any,
  raw2?: any,
  raw3?: any
): ParsedCompanyProfile {
  const std = standardizePlatform(platform)
  switch (std) {
    case 'Boss直聘':
      return extractBossCompanyProfile(raw, raw2, raw3)
    case '猎聘':
      return extractLiepinCompanyProfile(raw, raw2, raw3)
    case '智联':
      return extractZhilianCompanyProfile(raw, raw2, raw3)
    case '51job':
      return extract51JobCompanyProfile(raw, raw2, raw3)
    default: {
      // 兜底依次融合四个解析器的通用识别能力
      const b = extractBossCompanyProfile(raw, raw2, raw3)
      const l = extractLiepinCompanyProfile(raw, raw2, raw3)
      const z = extractZhilianCompanyProfile(raw, raw2, raw3)
      const f = extract51JobCompanyProfile(raw, raw2, raw3)
      return mergeCompanyProfiles(mergeCompanyProfiles(b, l), mergeCompanyProfiles(z, f))
    }
  }
}

/**
 * 按平台分发：提取职位详情页的全部结构化增量字段（用于回写 Job + JobDetailPayload）
 */
export function extractPlatformJobDetailPatch(
  platform: string,
  detail: any,
  rawJob?: any
): ParsedJobDetailPatch {
  const std = standardizePlatform(platform)
  switch (std) {
    case 'Boss直聘':
      return extractBossJobDetailPatch(detail, rawJob)
    case '猎聘':
      return extractLiepinJobDetailPatch(detail, rawJob)
    case '智联':
      return extractZhilianJobDetailPatch(detail, rawJob)
    case '51job':
      return extract51JobDetailPatch(detail, rawJob)
    default:
      return extractBossJobDetailPatch(detail, rawJob)
  }
}

/**
 * 将详情页解析结果合并为 Job 表的增量更新对象（统一回写地址/技能/福利/HR/薪资/经验/时间/hasDetail）
 */
export function buildJobDetailUpdateFields(
  patch: ParsedJobDetailPatch,
  now: Date = new Date()
): Record<string, any> {
  const data: Record<string, any> = {}
  if (patch.address) data.address = patch.address
  if (patch.skills) data.skills = patch.skills
  if (patch.welfareList) data.welfareList = patch.welfareList
  if (patch.hrName) data.hrName = patch.hrName
  if (patch.hrPosition) data.hrPosition = patch.hrPosition
  if (patch.hrActiveStatus) data.hrActiveStatus = patch.hrActiveStatus
  if (patch.hrActiveLevel) data.hrActiveLevel = patch.hrActiveLevel
  if (patch.salary) data.salary = patch.salary
  if (typeof patch.salaryMin === 'number') data.salaryMin = patch.salaryMin
  if (typeof patch.salaryMax === 'number') data.salaryMax = patch.salaryMax
  if (typeof patch.salaryAvg === 'number') data.salaryAvg = patch.salaryAvg
  if (typeof patch.salaryMonths === 'number') data.salaryMonths = patch.salaryMonths
  if (patch.experience) data.experience = patch.experience
  if (typeof patch.expMinYears === 'number') data.expMinYears = patch.expMinYears
  if (typeof patch.expMaxYears === 'number') data.expMaxYears = patch.expMaxYears
  if (patch.platformPublishTime) data.platformPublishTime = patch.platformPublishTime
  if (patch.platformUpdateTime) data.platformUpdateTime = patch.platformUpdateTime
  if (patch.hasDetail) {
    data.hasDetail = true
    data.detailFetchedAt = now
  }
  return data
}
