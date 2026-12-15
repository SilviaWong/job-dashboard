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

const FIFTYONE_NON_SKILL_RE = /^(\d+[-~]?\d*年|经验不限|在校|应届|大专|本科|硕士|博士|高中|中专|学历不限|全职|兼职|实习|五险一金|五险|六险一金|周末双休|双休|单休|大小周|带薪年假|年终奖金|年终奖|绩效奖金|定期体检|员工旅游|餐饮补贴|餐补|有餐补|交通补贴|通讯补贴|出差补贴|专业培训|免费班车|班车|弹性工作|定期团建|节日福利|股票期权|补充医疗保险|住房补贴|加班补贴|高温补贴|包吃|包住|下午茶|生日福利)$/i

/**
 * 判断 51job 职位在源平台上是否属于猎头/代招岗位
 */
export function detect51JobSourceHeadhunter(raw: any, detail?: any): boolean {
  const r = raw || {}
  const d = detail || {}
  const info = r.raw_detail_json?.detailJobInfo || d.raw_detail_json?.detailJobInfo || d.detailJobInfo || {}
  const jt = r.jobType ?? d.jobType ?? info.jobType
  return jt === '1' || jt === '2' || jt === 1 || jt === 2 || r.companyTypeString === '中介'
}

/**
 * 从 51job 混杂的 jobTags 中分离出真正的技能标签（过滤经验、学历与福利词）
 */
export function filter51JobSkillTags(rawTags: any[], knownWelfare: string[] = []): string[] {
  const welfareSet = new Set(knownWelfare.map(w => w.trim().toLowerCase()))
  return rawTags.filter(tag => {
    const clean = tag.trim()
    if (!clean) return false
    if (welfareSet.has(clean.toLowerCase())) return false
    if (FIFTYONE_NON_SKILL_RE.test(clean)) return false
    if (/^\d+年及以上$|^\d+-\d+年$/.test(clean)) return false
    return true
  })
}

/**
 * 解析 51job 单源公司对象（兼容列表、职位详情卡片、51job_companies_scraped 主页）
 */
function parseSingle51JobCompany(src: any): ParsedCompanyProfile {
  const o = src || {}
  const co = (o.coinfo && typeof o.coinfo === 'object') ? o.coinfo : o
  const detailInfo = o.raw_detail_json?.detailJobInfo || o.detailJobInfo || {}
  const lic = o.license || o.raw_detail_json?.license || {}

  const industry = cleanIndustryText(
    co.coIndustryAllText,
    co.coIndustryText,
    co.indtype1,
    o.coIndustryAllText,
    o.coIndustryText,
    o.indtype1,
    o['公司行业'],
    o.companyIndustry,
    o.industry,
    o.industryType1Str,
    o.companyIndustryType1Str,
    detailInfo.industryType1String
  )
  const scale = pickValidText(
    co.cosize,
    o.cosize,
    o['公司规模'],
    o.companySizeString,
    o.companyScale,
    o.scale
  )
  const stage = pickValidText(o['融资阶段'], o.companyStage, o.stage)
  const companyType = pickValidText(
    co.cotype,
    o.cotype,
    o['企业类型'],
    o.companyTypeString,
    o.companyType,
    detailInfo.companyTypeString
  )
  const creditCode = extractCreditCode(
    lic.creditCode,
    lic.unifiedSocialCreditCode,
    o['统一社会信用代码'],
    o.creditCode,
    lic
  )
  const logo = pickValidText(
    co.logourl,
    o.logourl,
    o.logo,
    o.companyLogo,
    detailInfo.fullCompanyLogo
  )

  // 51job 公司主页 welfare 是空格分隔字符串，welfareList 为 [{ message, icon }]
  const spaceWelfare = typeof co.welfare === 'string'
    ? extractTagArray([co.welfare], { splitSpace: true })
    : []
  const regularWelfare = extractTagArray([
    co.welfareList,
    o.welfareList,
    o['公司福利'],
    typeof o.welfare === 'string' ? null : o.welfare,
    detailInfo.jobWelfareAllDataList
  ], { objectKeys: ['message', 'text', 'label', 'name', 'wordText'] })
  const mergedWelfare = Array.from(new Set([...regularWelfare, ...spaceWelfare]))

  const address = pickValidText(
    co.caddr,
    o.caddr,
    o['详细完整地址'],
    o['详细工作地址'],
    o.address,
    detailInfo.address,
    detailInfo.companyAddress
  )
  const legalPerson = pickValidText(o['法定代表人'], lic.legalPerson, o.legalPerson)
  const registeredCapital = pickValidText(o['注册资金'], o['注册资本'], lic.registeredCapital, o.registeredCapital)
  const establishmentDate = normalizeDateText(o['成立日期'] || lic.establishDate || o.establishmentDate)
  const businessStatus = pickValidText(o['经营状态'], lic.businessStatus, o.businessStatus)

  // 注意：51job_companies_scraped 中 rawData2 顶层 coinfo 字段直接就是公司简介字符串！
  const description = cleanCompanyDescription(
    typeof o.coinfo === 'string' ? o.coinfo : null,
    typeof co.coinfo === 'string' ? co.coinfo : null,
    o.companyDesc,
    o.intro,
    o.description
  )

  const wtParts = [
    pickValidText(co.workingHours, o.workingHours),
    pickValidText(co.restSituation, o.restSituation),
    pickValidText(co.overtimeSituation, o.overtimeSituation)
  ].filter(Boolean)
  const workTime = wtParts.length > 0 ? Array.from(new Set(wtParts)).join(' · ') : null
  const activeJobsCount = parsePositiveInt(o.activeJobsCount ?? o['在招职位数'])

  return {
    industry,
    scale,
    stage,
    companyType,
    creditCode,
    logo,
    welfareList: stringifyTagArray(mergedWelfare),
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
 * 三源合流提取 51job 公司结构化信息（主页 raw2 > 详情卡片 raw3 > 列表 raw）
 */
export function extract51JobCompanyProfile(raw?: any, raw2?: any, raw3?: any): ParsedCompanyProfile {
  const p2 = parseSingle51JobCompany(raw2)
  const p3 = parseSingle51JobCompany(raw3)
  const p1 = parseSingle51JobCompany(raw)
  return mergeCompanyProfiles(mergeCompanyProfiles(p2, p3), p1)
}

/**
 * 解析 51job 职位详情页增量字段，用于回写 Job 与 JobDetailPayload
 */
export function extract51JobDetailPatch(detail: any, rawJob?: any): ParsedJobDetailPatch {
  const d = detail || {}
  const rawDetail = d.raw_detail_json || {}
  const info = d.detailJobInfo || rawDetail.detailJobInfo || {}
  const hrInfo = d.jobHrInfo || rawDetail.jobHrInfo || {}

  const rawDesc = d['职位描述'] || d.jobDescribe || info.jobDescribe || ''
  const jobDesc = rawDesc ? cleanHtmlText(rawDesc) : null
  const jobUrl = pickValidText(d['抓取源URL'], d.jobHref, d.jobUrl, info.jobHref)

  const salaryStr = pickValidText(d['薪资待遇'], info.provideSalaryString, d.provideSalaryString)
  let parsedSalary = salaryStr ? parseSalaryRange(salaryStr) : null
  // 51job 详情页自带精确月薪数值 jobSalaryDown / jobSalaryUp（单位：元）
  if ((!parsedSalary || parsedSalary.salaryMin === null) && info.jobSalaryDown && info.jobSalaryUp) {
    const down = Number(info.jobSalaryDown)
    const up = Number(info.jobSalaryUp)
    if (Number.isFinite(down) && Number.isFinite(up) && down > 0 && up >= down) {
      const sMin = Number((down / 1000).toFixed(2))
      const sMax = Number((up / 1000).toFixed(2))
      parsedSalary = {
        salaryMin: sMin,
        salaryMax: sMax,
        salaryAvg: Number(((sMin + sMax) / 2).toFixed(2)),
        salaryMonths: parsedSalary?.salaryMonths || 12
      }
    }
  }

  const expStr = pickValidText(d['工作经验'], info.workYearString, d.workYearString)
  const parsedExp = expStr ? parseExperienceYears(expStr) : null

  const welfareArr = extractTagArray([
    d['公司福利'],
    info.jobWelfareAllDataList,
    info.welfare,
    d.welfare
  ], { objectKeys: ['text', 'label', 'wordText', 'message', 'name'] })

  const rawSkills = extractTagArray([
    info.jobKeywordList,
    info.jobKeywordString,
    d['技能标签'],
    info.funcType1String,
    rawJob?.jobTags
  ], { objectKeys: ['text', 'label', 'wordText', 'jobTagName', 'name'] })
  const skillsArr = filter51JobSkillTags(rawSkills, welfareArr)

  const hr = resolveJobHrActive(rawJob || null, d, '51job')
  const publishTime = pickValidText(d['发布时间'], info.issueDate)
  const updateTime = pickValidText(d['页面更新时间'], info.updateDateTime, publishTime)
  const address = pickValidText(d['详细完整地址'], d['详细工作地址'], info.address, info.companyAddress)

  return {
    address,
    skills: stringifyTagArray(skillsArr),
    welfareList: stringifyTagArray(welfareArr),
    hrName: pickValidText(d['HR姓名'], hrInfo.hrName, d.hrName),
    hrPosition: pickValidText(d['HR职位'], hrInfo.hrPosition, d.hrPosition),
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
