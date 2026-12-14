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
  normalizeLiepinLogoUrl,
  mergeCompanyProfiles
} from './common'

/**
 * 判断猎聘职位在源平台上是否属于猎头/代招岗位 (jobKind === '1')
 */
export function detectLiepinSourceHeadhunter(raw: any, detail?: any): boolean {
  const r = raw || {}
  const d = detail || {}
  const jobInfo = r.job || d.job || {}
  const pageConfig = d.pageConfig || r.pageConfig || {}
  return (
    String(jobInfo.jobKind) === '1' ||
    String(r.jobKind) === '1' ||
    String(d.jobKind) === '1' ||
    String(pageConfig.jobKind) === '1' ||
    r['岗位类型_外包猎头'] === '猎头/代招' ||
    d['岗位类型_外包猎头'] === '猎头/代招' ||
    r.isHeadhunter === true
  )
}

/**
 * 拆分猎聘主页 industry 中的“行业·融资阶段”（如 "银行·沪深A股上市"）
 */
function splitLiepinIndustryAndStage(rawIndustry?: string | null): { industry: string | null; stage: string | null } {
  const text = pickValidText(rawIndustry)
  if (!text) return { industry: null, stage: null }
  if (text.includes('·')) {
    const parts = text.split('·').map(s => s.trim()).filter(Boolean)
    if (parts.length >= 2) {
      const stagePart = parts.find(p => /上市|融资|轮|IPO|不需要融资|未融资/.test(p))
      const indPart = parts.filter(p => p !== stagePart).join('·')
      return {
        industry: indPart || parts[0],
        stage: stagePart || null
      }
    }
  }
  return { industry: text, stage: null }
}

/**
 * 从猎聘任意单源对象（列表 comp / jobDetailJson.supplementalDomData / 详情卡片 / 主页 liepin_company_details）提取公司画像
 */
function parseSingleLiepinCompany(src: any): ParsedCompanyProfile {
  const o = src || {}
  const comp = o.comp || {}
  const biz = o.businessInfo || {}
  const supp = o.jobDetailJson?.supplementalDomData || o.jobDetail?.supplementalDomData || o.supplementalDomData || {}
  const extra = supp.companyExtraInfo || {}

  const rawInd = pickValidText(
    o.industry,
    o.compIndustry,
    o['公司行业'],
    o.companyIndustry,
    comp.compIndustry,
    extra['企业行业']
  )
  const splitInd = splitLiepinIndustryAndStage(rawInd)
  const industry = cleanIndustryText(splitInd.industry)

  const scale = pickValidText(
    o.scale,
    o.compScale,
    o['公司规模'],
    o.companyScale,
    comp.compScale,
    extra['人数规模']
  )
  const stage = pickValidText(
    o.stage,
    o.compStage,
    o['融资阶段'],
    o.companyStage,
    comp.compStage,
    extra['融资阶段'],
    splitInd.stage
  )
  const companyType = pickValidText(
    biz['企业类型'],
    o.compKindName,
    o['企业类型'],
    o.companyType,
    comp.compKindName
  )
  const creditCode = extractCreditCode(
    biz['统一社会信用代码'],
    o['统一社会信用代码'],
    o.creditCode,
    biz
  )
  const rawLogo = pickValidText(o.logo, o.compLogo, o.companyLogo, comp.compLogo)
  const logo = normalizeLiepinLogoUrl(rawLogo)

  const welfareArr = extractTagArray([
    o.welfare,
    o.tags,
    o.compTags,
    o.welfareList,
    o['公司福利'],
    comp.compTags,
    supp.welfareTags
  ])

  const address = pickValidText(
    o.address,
    biz['注册地址'],
    o['详细完整地址'],
    o.compAddress,
    extra['职位地址']
  )
  // 猎聘 businessInfo 中键名为 "法人代表"（无“定”字），需同时兼容
  const legalPerson = pickValidText(
    biz['法人代表'],
    biz['法定代表人'],
    o['法定代表人'],
    o['法人代表'],
    o.legalPerson
  )
  const registeredCapital = pickValidText(
    biz['注册资本'],
    biz['注册资金'],
    o['注册资金'],
    o['注册资本'],
    extra['注册资本'],
    o.registeredCapital
  )
  const establishmentDate = normalizeDateText(
    biz['成立时间'] || biz['成立日期'] || o['成立日期'] || extra['注册时间'] || o.establishmentDate
  )
  const businessStatus = pickValidText(biz['经营状态'], o['经营状态'], o.businessStatus)
  const description = cleanCompanyDescription(
    o.companyDesc,
    o.introduction,
    o.intro,
    o.compIntro,
    o.description,
    supp.companyIntro
  )
  const workTimeParts = [pickValidText(o.workTime), pickValidText(o.workTimeType)].filter(Boolean)
  const workTime = workTimeParts.length > 0 ? Array.from(new Set(workTimeParts)).join(' · ') : null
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
 * 三源合流提取猎聘公司结构化信息（主页 raw2 > 详情卡片 raw3 > 列表 raw）
 * 注：若 raw2 是轻量存根 liepin_companies_db_v1（仅有 compId/compName/compLink），不会覆盖任何高价值字段
 */
export function extractLiepinCompanyProfile(raw?: any, raw2?: any, raw3?: any): ParsedCompanyProfile {
  const p2 = parseSingleLiepinCompany(raw2)
  const p3 = parseSingleLiepinCompany(raw3)
  const p1 = parseSingleLiepinCompany(raw)
  return mergeCompanyProfiles(mergeCompanyProfiles(p2, p3), p1)
}

/**
 * 从猎聘职位 rawData 中提取附带的企业补充画像（如 supplementalDomData.companyIntro / companyExtraInfo）
 */
export function extractLiepinCompanyFromJobRaw(jobRaw: any): ParsedCompanyProfile {
  return parseSingleLiepinCompany(jobRaw)
}

/**
 * 解析猎聘职位详情页增量字段，用于回写 Job 与 JobDetailPayload
 */
export function extractLiepinJobDetailPatch(detail: any, rawJob?: any): ParsedJobDetailPatch {
  const d = detail || {}
  const jobInfo = d.job || rawJob?.job || {}
  const jdJson = d.jobDetail || d.jobDetailJson || {}
  const supp = jdJson.supplementalDomData || {}

  const rawDesc = d['职位描述'] || d.description || jdJson.description || supp.jobDescribe || ''
  const jobDesc = rawDesc ? cleanHtmlText(rawDesc) : null
  const jobUrl = pickValidText(d['抓取源URL'], d['职位链接'], d.jobUrl, d.link, jobInfo.link, jdJson.url)

  const salaryStr = pickValidText(d['薪资待遇'], supp.salary, jobInfo.salary)
  const parsedSalary = salaryStr ? parseSalaryRange(salaryStr) : null

  const expStr = pickValidText(d['工作经验'], jobInfo.requireWorkYears, jdJson.experienceRequirements)
  const parsedExp = expStr ? parseExperienceYears(expStr) : null

  const skillsArr = extractTagArray([d['技能标签'], jobInfo.labels, d.jobTags])
  const welfareArr = extractTagArray([d['公司福利'], supp.welfareTags, d.comp?.compTags])

  const hr = resolveJobHrActive(rawJob || null, d, '猎聘')
  const publishTime = pickValidText(jdJson.datePosted, supp.cambrianPubDate, d['发布时间'])
  const updateTime = pickValidText(
    d['最后刷新时间'],
    supp.cambrianUpDate,
    d['精确更新时间'],
    d['页面更新时间'],
    supp.domUpdateTime
  )
  const address = pickValidText(
    d['详细完整地址'],
    jdJson.jobLocation?.address?.streetAddress,
    supp.companyExtraInfo?.['职位地址']
  )

  return {
    address,
    skills: stringifyTagArray(skillsArr),
    welfareList: stringifyTagArray(welfareArr),
    hrName: pickValidText(d['HR姓名'], rawJob?.recruiter?.recruiterName),
    hrPosition: pickValidText(d['HR职位'], rawJob?.recruiter?.recruiterTitle),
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
