/**
 * 从结构化数据库字段构建职位上下文（供 AI 诊断、打招呼、面试预测、技能执行与 Agent 统一使用，彻底脱离 rawData）
 */

export function safeParseJsonArray(raw?: string | null): string[] {
  if (!raw) return []
  if (Array.isArray(raw)) return raw.map(v => String(v || '').trim()).filter(Boolean)
  try {
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) {
      return parsed.map(v => String(v || '').trim()).filter(Boolean)
    }
  } catch {}
  return []
}

export interface StructuredJobRecord {
  title?: string | null
  companyName?: string | null
  companyFullName?: string | null
  platform?: string | null
  salary?: string | null
  location?: string | null
  city?: string | null
  area?: string | null
  businessDistrict?: string | null
  address?: string | null
  experience?: string | null
  education?: string | null
  skills?: string | null
  welfareList?: string | null
  hrName?: string | null
  hrPosition?: string | null
  hrActiveStatus?: string | null
  isHeadhunter?: boolean | null
  clientCompanyName?: string | null
  clientIndustry?: string | null
  clientScale?: string | null
  clientStage?: string | null
  detailPayload?: {
    jobDesc?: string | null
    jobUrl?: string | null
  } | null
  canonical?: {
    canonicalName?: string | null
    industry?: string | null
    scale?: string | null
    stage?: string | null
    description?: string | null
  } | null
}

export function buildJobContextFromDb(job: StructuredJobRecord) {
  const skills = safeParseJsonArray(job.skills)
  const welfareList = safeParseJsonArray(job.welfareList)
  const jobDesc = (job.detailPayload?.jobDesc || '').trim()
  const jobUrl = (job.detailPayload?.jobUrl || '').trim()
  const locationText = [job.city, job.area, job.businessDistrict].filter(Boolean).join('·') || job.location || '未知'

  const lines: string[] = [
    `职位名称：${job.title || '未知'}`,
    `所属公司：${job.companyFullName || job.companyName || '未知'}${job.isHeadhunter ? `（猎头代招${job.clientCompanyName ? `，客户：${job.clientCompanyName}` : ''}）` : ''}`,
    `招聘平台：${job.platform || '未知'}`,
    `薪资待遇：${job.salary || '未知'}`,
    `工作地点：${locationText}${job.address ? `（${job.address}）` : ''}`,
    `经验与学历：${job.experience || '经验不限'} / ${job.education || '学历不限'}`
  ]
  if (job.hrName || job.hrPosition) {
    lines.push(`招聘负责人：${[job.hrName, job.hrPosition].filter(Boolean).join(' · ')}`)
  }
  if (skills.length > 0) {
    lines.push(`技能标签：${skills.join('、')}`)
  }
  if (welfareList.length > 0) {
    lines.push(`福利待遇：${welfareList.join('、')}`)
  }
  if (job.canonical?.industry || job.canonical?.scale || job.canonical?.stage) {
    lines.push(`企业画像：${[job.canonical.industry, job.canonical.scale, job.canonical.stage].filter(Boolean).join(' / ')}`)
  }
  if (jobDesc && jobDesc !== '暂无描述') {
    lines.push(`\n职位描述 (JD)：\n${jobDesc}`)
  }

  return {
    jobDesc: (jobDesc && jobDesc !== '暂无描述') ? jobDesc : '',
    jobUrl,
    skills,
    welfareList,
    locationText,
    structuredText: lines.join('\n')
  }
}
