import { cleanHtmlText } from '../jobNormalizer'
import { parseSalaryRange, parseExperienceYears } from '../jobDataParser'
import { resolveJobHrActive } from '../hrAnalytics'
import {
  type ParsedCompanyProfile,
  type ParsedJobDetailPatch,
  pickValidText,
  cleanIndustryText,
  extractCreditCode,
  normalizeDateText,
  cleanCompanyDescription,
  extractTagArray,
  stringifyTagArray,
  parsePositiveInt,
  isValidJobDesc,
  mergeCompanyProfiles
} from './common'

/**
 * 判断 Boss直聘 职位在源平台上是否属于猎头/代招岗位
 */
export function detectBossSourceHeadhunter(raw: any, detail?: any): boolean {
  const r = raw || {}
  const d = detail || {}
  const info = r?.jobDetail?.zpData?.jobInfo || d?.jobDetail?.zpData?.jobInfo || {}
  if (r.proxyJob === 0 || info.proxyJob === 0) return false
  if (r.proxyJob === 1 || info.proxyJob === 1) return true
  const tag = String(r['岗位类型_外包猎头'] || d['岗位类型_外包猎头'] || '')
  if (tag.includes('猎头')) return true
  return false
}

/**
 * 解析 Boss直聘 单源公司对象（兼容列表页、职位详情卡片、公司主页）
 */
function parseSingleBossCompany(src: any): ParsedCompanyProfile {
  const o = src || {}
  const biz = o.businessInfo || o.businessLicense || {}
  const com = o.brandComInfo || o.jobDetail?.zpData?.brandComInfo || {}
  const firstLocAddr = Array.isArray(o.locations) && o.locations.length > 0
    ? pickValidText(o.locations[0]?.address)
    : null

  const industry = cleanIndustryText(
    o.industry,
    o['公司行业'],
    o.brandIndustry,
    o.companyIndustry,
    com.industryName,
    biz['所属行业']
  )
  const scale = pickValidText(o.scale, o['公司规模'], o.brandScaleName, o.companyScale, com.scaleName)
  const stage = pickValidText(o.stage, o['融资阶段'], o.brandStageName, o.companyStage, com.stageName, com.customerBrandStageName)
  const companyType = pickValidText(biz['企业类型'], o['企业类型'], o.companyType)
  const creditCode = extractCreditCode(
    biz['统一社会信用代码'],
    o['统一社会信用代码'],
    o.creditCode,
    o.unifiedSocialCreditCode,
    biz
  )
  const logo = pickValidText(o.logo, o.brandLogo, o.companyLogo, com.brandLogo)
  const welfareArr = extractTagArray([o.welfareList, o['公司福利'], o.labels, com.labels])
  const address = pickValidText(
    o['详细完整地址'],
    firstLocAddr,
    biz['注册地址'],
    o.address,
    o.companyAddress
  )
  const legalPerson = pickValidText(biz['法定代表人'], o['法定代表人'], o.legalPerson)
  const registeredCapital = pickValidText(biz['注册资本'], biz['注册资金'], o['注册资金'], o['注册资本'], o.registeredCapital)
  const establishmentDate = normalizeDateText(
    biz['成立时间'] || biz['成立日期'] || o['成立日期'] || o.establishmentDate
  )
  const businessStatus = pickValidText(biz['经营状态'], o['经营状态'], o.businessStatus)
  const description = cleanCompanyDescription(
    o.companyDesc,
    o.intro,
    o.introduction,
    o.description,
    o['公司简介'],
    com.introduce
  )
  const workTime = pickValidText(o.workTime, o.workTimeDesc, o['工作时间'])
  const activeJobsCount = parsePositiveInt(o.activeJobsCount ?? o['在招职位数'])

  return {
    industry,
    scale,
    stage,
    companyType,
    creditCode,
    logo,
    welfareList: stringifyTagArray(welfareArr),
    address,
    legalPerson,
    registeredCapital,
    establishmentDate,
    businessStatus,
    description,
    workTime,
    activeJobsCount
  }
}

/**
 * 三源合流提取 Boss直聘 公司结构化信息（优先级：主页 raw2 > 详情卡片 raw3 > 列表 raw）
 */
export function extractBossCompanyProfile(raw?: any, raw2?: any, raw3?: any): ParsedCompanyProfile {
  const p2 = parseSingleBossCompany(raw2)
  const p3 = parseSingleBossCompany(raw3)
  const p1 = parseSingleBossCompany(raw)
  return mergeCompanyProfiles(mergeCompanyProfiles(p2, p3), p1)
}

/**
 * 解析 Boss直聘 职位详情页增量字段，用于回写 Job 与 JobDetailPayload
 */
export function extractBossJobDetailPatch(detail: any, rawJob?: any): ParsedJobDetailPatch {
  const d = detail || {}
  const jobId = pickValidText(d['职位ID'], d.jobId, rawJob?.encryptJobId, rawJob?.jobId)
  const rawDesc = d['职位描述'] || d.jobDetail?.zpData?.jobInfo?.postDescription || ''
  const jobDesc = rawDesc ? cleanHtmlText(rawDesc) : null
  const jobUrl = jobId ? `https://www.zhipin.com/job_detail/${jobId}.html` : null

  const salaryStr = pickValidText(d['薪资待遇'], d.salaryDesc)
  const parsedSalary = salaryStr ? parseSalaryRange(salaryStr) : null

  const expStr = pickValidText(d['工作经验'], d.experience)
  const parsedExp = expStr ? parseExperienceYears(expStr) : null

  const skillsArr = extractTagArray([d['技能标签'], d.skills])
  const welfareArr = extractTagArray([d['公司福利'], d.welfareList])

  const hr = resolveJobHrActive(rawJob || null, d, 'Boss直聘')
  const publishTime = pickValidText(d['发布时间'])
  const updateTime = pickValidText(d['最后刷新时间'], d['精确更新时间'], d['页面更新时间'])
  const address = pickValidText(d['详细完整地址'], d.address)

  return {
    address,
    skills: stringifyTagArray(skillsArr),
    welfareList: stringifyTagArray(welfareArr),
    hrName: pickValidText(d['HR姓名']),
    hrPosition: pickValidText(d['HR职位']),
    hrActiveStatus: hr.hrActiveStatus || null,
    hrActiveLevel: hr.hrActiveLevel !== 'unknown' ? hr.hrActiveLevel : null,
    salary: salaryStr,
    salaryMin: parsedSalary?.salaryMin ?? null,
    salaryMax: parsedSalary?.salaryMax ?? null,
    salaryAvg: parsedSalary?.salaryAvg ?? null,
    salaryMonths: parsedSalary?.salaryMonths ?? null,
    experience: expStr,
    expMinYears: parsedExp ? parsedExp.expMinYears : null,
    expMaxYears: parsedExp ? parsedExp.expMaxYears : null,
    platformPublishTime: publishTime,
    platformUpdateTime: updateTime,
    jobDesc: isValidJobDesc(jobDesc) ? jobDesc : null,
    jobUrl,
    hasDetail: isValidJobDesc(jobDesc)
  }
}
