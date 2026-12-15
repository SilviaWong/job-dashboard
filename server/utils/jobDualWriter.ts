import { normalizeJobData, type NormalizedJobData } from './jobNormalizer'
import { parseSalaryRange, parseExperienceYears, resolveStandardCity, safeStringifyArray } from './jobDataParser'
import {
  detectSourceHeadhunter,
  extractTagArray,
  filter51JobSkillTags,
  isValidJobDesc,
  standardizePlatform
} from './parsers'

export interface ExtractedJobFields {
  structuredJobData: {
    salaryMin?: number | null
    salaryMax?: number | null
    salaryAvg?: number | null
    salaryMonths?: number
    province?: string | null
    city?: string | null
    cityCode?: string | null
    area?: string | null
    businessDistrict?: string | null
    address?: string | null
    experience?: string | null
    expMinYears?: number
    expMaxYears?: number | null
    skills?: string | null
    welfareList?: string | null
    hrName?: string | null
    hrPosition?: string | null
    isHeadhunter?: boolean
    isSourceHeadhunter?: boolean
    hasDetail?: boolean
    detailFetchedAt?: Date | null
    clientCompanyName?: string | null
    clientIndustry?: string | null
    clientScale?: string | null
    clientStage?: string | null
    platformPublishTime?: string | null
    platformUpdateTime?: string | null
  }
  payloadData: {
    jobDesc?: string | null
    jobUrl?: string | null
    rawData?: string | null
    rawData2?: string | null
  }
  normalized: NormalizedJobData
}

/**
 * 从原始数据中提取结构化字段与冷数据 Payload
 */
export function extractStructuredAndPayload(
  jobRaw: any,
  platform: string,
  stringifiedRawData?: string
): ExtractedJobFields {
  let parsedRaw2 = null
  if (jobRaw.rawData2) {
    try {
      parsedRaw2 = typeof jobRaw.rawData2 === 'string' ? JSON.parse(jobRaw.rawData2) : jobRaw.rawData2
    } catch (e) { }
  }

  // 统一标准化平台标识（Boss直聘 / 猎聘 / 智联 / 51job）
  const standardPlatform = standardizePlatform(platform || jobRaw.platform || '')

  const jobWithPlatform = {
    ...jobRaw,
    platform: standardPlatform
  }

  // 利用既有的标准化适配器提取数据
  const normalized = normalizeJobData(jobWithPlatform, jobRaw, parsedRaw2, null, jobRaw.jobDetail || null)

  const salaryRangeStr = normalized.salaryRange || jobRaw.salary || jobRaw.salaryDesc || jobRaw.provideSalaryString || ''
  const parsedSalary = parseSalaryRange(salaryRangeStr)

  const expStr = normalized.experience || jobRaw.experience || jobRaw.jobExperience || jobRaw.workYearString || ''
  const parsedExp = parseExperienceYears(expStr)

  const rawCityCandidate = normalized.city || jobRaw.cityName || jobRaw.workCity || (typeof jobRaw.city === 'string' ? jobRaw.city : null) || jobRaw.location || null
  const resolvedCity = resolveStandardCity(rawCityCandidate, jobRaw, standardPlatform)
  const city = resolvedCity.city
  const cityCode = resolvedCity.cityCode
  const province = resolvedCity.province

  let area = normalized.area || jobRaw.areaDistrict || jobRaw.area || null
  if (!area && typeof rawCityCandidate === 'string' && rawCityCandidate.includes('·')) {
    const parts = rawCityCandidate.split('·').map((s: string) => s.trim()).filter(Boolean)
    if (parts[1]) area = parts[1]
  }
  const businessDistrict = normalized.businessDistrict || jobRaw.businessDistrict || null
  const address = normalized.address || jobRaw.address || null

  // 51job 列表页技能标签通常混杂在 jobTags 中，过滤掉经验/学历/福利词后补齐 skills
  let finalSkills = Array.isArray(normalized.skills) ? normalized.skills : []
  if (standardPlatform === '51job' && finalSkills.length === 0 && (jobRaw.jobTags || jobRaw.jobTagsList)) {
    const rawTags = extractTagArray([jobRaw.jobTags, jobRaw.jobTagsList], { objectKeys: ['jobTagName', 'text', 'label', 'name'] })
    finalSkills = filter51JobSkillTags(rawTags, normalized.welfareList || [])
  }

  // 智联补齐 proxyModel.proxiedOrgName 作为 clientCompanyName 兜底
  let clientCompanyName = normalized.clientCompanyName ? String(normalized.clientCompanyName).trim() : null
  if (!clientCompanyName && standardPlatform === '智联' && normalized.isHeadhunter) {
    const proxied = String(jobRaw.proxyModel?.proxiedOrgName || '').trim()
    if (proxied) clientCompanyName = proxied
  }

  const isSourceHeadhunter = detectSourceHeadhunter(standardPlatform, jobRaw, jobRaw.jobDetail || null)
  const validDesc = isValidJobDesc(normalized.jobDesc)

  const structuredJobData = {
    salaryMin: parsedSalary.salaryMin,
    salaryMax: parsedSalary.salaryMax,
    salaryAvg: parsedSalary.salaryAvg,
    salaryMonths: parsedSalary.salaryMonths,
    province,
    city,
    cityCode,
    area,
    businessDistrict,
    address,
    experience: expStr || null,
    expMinYears: parsedExp.expMinYears,
    expMaxYears: parsedExp.expMaxYears,
    skills: safeStringifyArray(finalSkills),
    welfareList: safeStringifyArray(normalized.welfareList),
    hrName: normalized.hrName || jobRaw.hrName || null,
    hrPosition: normalized.hrPosition || jobRaw.hrPosition || null,
    isHeadhunter: !!normalized.isHeadhunter,
    isSourceHeadhunter,
    hasDetail: validDesc,
    ...(validDesc ? { detailFetchedAt: new Date() } : {}),
    clientCompanyName,
    clientIndustry: normalized.clientIndustry ? String(normalized.clientIndustry).trim() : null,
    clientScale: normalized.clientScale ? String(normalized.clientScale).trim() : null,
    clientStage: normalized.clientStage ? String(normalized.clientStage).trim() : null,
    platformPublishTime: normalized.publishDate || null,
    platformUpdateTime: normalized.updateDate || null
  }

  const useRawData2 = jobRaw.dataSource === 'zhilian_scraped_data_v1'
  const rawJson = stringifiedRawData || JSON.stringify(jobRaw)
  const rawJson2 = typeof jobRaw.rawData2 === 'string'
    ? jobRaw.rawData2
    : (jobRaw.rawData2 ? JSON.stringify(jobRaw.rawData2) : null)

  const payloadData: ExtractedJobFields['payloadData'] = {
    jobDesc: validDesc ? normalized.jobDesc : null,
    jobUrl: normalized.jobUrl || null,
    ...(useRawData2
      ? { rawData: '{}', rawData2: rawJson }
      : { rawData: rawJson, ...(rawJson2 ? { rawData2: rawJson2 } : {}) })
  }

  return {
    structuredJobData,
    payloadData,
    normalized
  }
}

/**
 * 同步写入职位详情文本、链接与列表原始 JSON 附表 JobDetailPayload（保持 Job 主表轻量）
 */
export async function syncJobDetailPayload(
  prisma: any,
  jobRecordId: string,
  payloadData: {
    jobDesc?: string | null
    jobUrl?: string | null
    rawData?: string | null
    rawData2?: string | null
  }
) {
  if (!jobRecordId) return

  try {
    await prisma.jobDetailPayload.upsert({
      where: { jobRecordId },
      create: {
        jobRecordId,
        jobDesc: payloadData.jobDesc || null,
        jobUrl: payloadData.jobUrl || null,
        rawData: payloadData.rawData || null,
        rawData2: payloadData.rawData2 || null
      },
      update: {
        ...(payloadData.jobDesc ? { jobDesc: payloadData.jobDesc } : {}),
        ...(payloadData.jobUrl ? { jobUrl: payloadData.jobUrl } : {}),
        ...(payloadData.rawData ? { rawData: payloadData.rawData } : {}),
        ...(payloadData.rawData2 ? { rawData2: payloadData.rawData2 } : {})
      }
    })
  } catch (error) {
    console.error(`[JobDetailPayload] Failed to sync payload for job ${jobRecordId}:`, error)
  }
}
