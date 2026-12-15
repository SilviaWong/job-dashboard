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
 * 判断智联招聘职位在源平台上是否属于猎头/代招岗位
 * 0 或空 = 公司直招；1/2/3/4 或 rpoProxy/rpoProxied = 猎头/代招
 */
export function detectZhilianSourceHeadhunter(raw: any, detail?: any): boolean {
  const r = raw || {}
  const d = detail || {}
  const detailedPos = d.jobDetail?.detailedPosition || r.jobDetail?.detailedPosition || {}
  const deliverCache = r.jobDeliverCache || {}
  const rawType =
    r['职位类型'] ??
    r.proxyModel?.recruitPosition ??
    detailedPos.recruitPosition ??
    deliverCache.proxyModel?.recruitPosition ??
    r.recruitPosition ??
    (r.rpoProxied || r.rpoProxy ? 1 : 0)
  return Number(rawType) > 0
}

/**
 * 解析智联招聘单源公司对象（兼容列表详细公司、详情公司卡片、zhilian_company_cache 工商全景）
 */
function parseSingleZhilianCompany(src: any): ParsedCompanyProfile {
  const o = src || {}
  const biz = o.businessInformation?.businessInformationData || o.businessInformation || {}
  const detailedComp = o.jobDetail?.detailedCompany || {}

  const industry = cleanIndustryText(
    o.industryNameLevel,
    o.industryLevel,
    o.industryName,
    detailedComp.industryNameLevel,
    detailedComp.industryLevel,
    detailedComp.industryName,
    o['公司行业'],
    o.industry,
    biz.industry
  )
  const scale = pickValidText(
    o.companySize,
    o.size,
    detailedComp.companySize,
    o['公司规模'],
    o.scale
  )
  const stage = pickValidText(
    o.financingStage?.name,
    typeof o.financingStage === 'string' ? o.financingStage : null,
    o.financingStageName,
    detailedComp.financingStageName,
    o['融资阶段'],
    o.stage
  )
  const companyType = pickValidText(
    biz.epType,
    o.epType,
    o['企业类型'],
    o.companyType,
    o.property,
    o.propertyName,
    detailedComp.property
  )
  const creditCode = extractCreditCode(
    biz.epCertNo,
    o.epCertNo,
    o['统一社会信用代码'],
    o.creditCode,
    biz
  )
  const logo = pickValidText(o.companyLogo, o.logo, detailedComp.companyLogo)
  const welfareArr = extractTagArray([
    o.welfareList,
    o.welfareTags,
    o['公司福利'],
    o.jobKnowledgeWelfareFeatures
  ])
  const address = pickValidText(
    biz.location,
    biz.registeredAddress,
    o['详细完整地址'],
    o.address,
    o.companyAddress
  )
  const legalPerson = pickValidText(
    biz.legalPerson,
    o['法定代表人'],
    o.legalPerson
  )
  const registeredCapital = pickValidText(
    biz.registeredCapital,
    o['注册资金'],
    o['注册资本'],
    o.registeredCapital
  )
  const establishmentDate = normalizeDateText(
    biz.createDate || o['成立日期'] || o.createDate || o.establishmentDate
  )
  const businessStatus = pickValidText(
    biz.epStatus,
    o['经营状态'],
    o.businessStatus
  )
  const description = cleanCompanyDescription(
    o.companyDescription,
    detailedComp.companyDescription,
    o.companyDesc,
    o.intro,
    o.description
  )
  const workTime = pickValidText(o.workTime, o['工作时间'])
  const activeJobsCount = parsePositiveInt(o.onlinePositionNumbers ?? o.activeJobsCount ?? o['在招职位数'])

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
 * 三源合流提取智联公司结构化信息（主页工商 raw2 > 详情工商卡 raw3 > 列表 raw）
 */
export function extractZhilianCompanyProfile(raw?: any, raw2?: any, raw3?: any): ParsedCompanyProfile {
  const p2 = parseSingleZhilianCompany(raw2)
  const p3 = parseSingleZhilianCompany(raw3)
  const p1 = parseSingleZhilianCompany(raw)
  return mergeCompanyProfiles(mergeCompanyProfiles(p2, p3), p1)
}

/**
 * 解析智联招聘职位详情页增量字段，用于回写 Job 与 JobDetailPayload
 */
export function extractZhilianJobDetailPatch(detail: any, rawJob?: any): ParsedJobDetailPatch {
  const d = detail || {}
  const jd = d.jobDetail || {}
  const pos = jd.detailedPosition || jd.position || d.position || {}
  const base = pos.base || {}
  const staff = pos.staff || jd.staff || {}

  const jobId = pickValidText(d['职位ID'], d.jobId, pos.positionNumber, pos.number, rawJob?.number, rawJob?.jobId)
  const rawDesc = d['职位描述'] || d.jobDescribe || pos.jobDesc || pos.description || jd.position?.desc?.description || ''
  const jobDesc = rawDesc ? cleanHtmlText(rawDesc) : null
  const jobUrl = pickValidText(
    d['抓取源URL'],
    d['职位链接'],
    d.positionUrl,
    pos.positionUrl,
    jobId ? `https://www.zhaopin.com/jobdetail/${jobId}.htm` : null
  )

  const salaryStr = pickValidText(d['薪资待遇'], pos.salary, base.salary, d.salary)
  const parsedSalary = salaryStr ? parseSalaryRange(salaryStr) : null

  const expStr = pickValidText(d['工作经验'], pos.positionWorkingExp, pos.workingExp, base.positionWorkingExp)
  const parsedExp = expStr ? parseExperienceYears(expStr) : null

  const skillsArr = extractTagArray([d['技能标签'], pos.skillLabel, pos.labels, d.jobSkillTags])
  const welfareArr = extractTagArray([d['公司福利'], pos.welfareTags, d.welfareList, d.welfareTags])

  const hr = resolveJobHrActive(rawJob || null, d, '智联')
  const publishTime = pickValidText(d['发布时间'], pos.positionPublishTime, pos.publishTime)
  const updateTime = pickValidText(d['页面更新时间'], d['更新时间'], pos.publishTime, pos.positionUpdateTimeText)
  const address = pickValidText(d['详细完整地址'], pos.workAddress, pos.workLocation?.workAddress)

  return {
    address,
    skills: stringifyTagArray(skillsArr),
    welfareList: stringifyTagArray(welfareArr),
    hrName: pickValidText(d['HR姓名'], staff.staffName),
    hrPosition: pickValidText(d['HR职位'], staff.hrJob),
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
