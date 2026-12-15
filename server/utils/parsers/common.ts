import { cleanHtmlText } from '../jobNormalizer'

export type StandardPlatform = 'Boss直聘' | '猎聘' | '智联' | '51job'

export interface ParsedCompanyProfile {
  industry: string | null
  scale: string | null
  stage: string | null
  companyType: string | null
  creditCode: string | null
  logo: string | null
  welfareList: string | null // JSON string of string[]
  address: string | null
  legalPerson: string | null
  registeredCapital: string | null
  establishmentDate: string | null
  businessStatus: string | null
  description: string | null
  workTime: string | null
  activeJobsCount: number | null
}

export interface ParsedJobDetailPatch {
  address?: string | null
  skills?: string | null // JSON string of string[]
  welfareList?: string | null // JSON string of string[]
  hrName?: string | null
  hrPosition?: string | null
  hrActiveStatus?: string | null
  hrActiveLevel?: string | null
  salary?: string | null
  salaryMin?: number | null
  salaryMax?: number | null
  salaryAvg?: number | null
  salaryMonths?: number | null
  experience?: string | null
  expMinYears?: number | null
  expMaxYears?: number | null
  platformPublishTime?: string | null
  platformUpdateTime?: string | null
  jobDesc?: string | null
  jobUrl?: string | null
  hasDetail?: boolean
}

const CREDIT_CODE_REGEX = /[0-9A-HJ-NPQRTUWXY]{2}\d{6}[0-9A-HJ-NPQRTUWXY]{10}/i
const PLACEHOLDER_TEXT = new Set(['-', '--', '无', '暂无', '未知', '暂无描述', '不限', 'null', 'undefined'])

/**
 * 统一归一化平台标识：Boss直聘 / 猎聘 / 智联 / 51job
 */
export function standardizePlatform(raw?: string | null): string {
  const s = String(raw || '').trim()
  if (!s) return 'unknown'
  const lower = s.toLowerCase()
  if (lower.includes('boss') || lower.includes('zhipin')) return 'Boss直聘'
  if (lower.includes('51job') || lower.includes('前程无忧') || lower === '51') return '51job'
  if (lower.includes('猎聘') || lower.includes('liepin')) return '猎聘'
  if (lower.includes('智联') || lower.includes('zhilian') || lower.includes('zhaopin')) return '智联'
  return s
}

/**
 * 安全清理有效文本，过滤占位符与纯空白
 */
export function cleanValidText(val: any): string | null {
  if (val == null) return null
  if (typeof val === 'number') {
    const str = String(val).trim()
    return str && !PLACEHOLDER_TEXT.has(str) ? str : null
  }
  if (typeof val === 'object') {
    const nested = val.name ?? val.text ?? val.label ?? val.value ?? val.title ?? val.url ?? ''
    return cleanValidText(nested)
  }
  const str = String(val).trim()
  if (!str || PLACEHOLDER_TEXT.has(str.toLowerCase()) || PLACEHOLDER_TEXT.has(str)) return null
  return str
}

export function pickValidText(...candidates: any[]): string | null {
  for (const c of candidates) {
    const v = cleanValidText(c)
    if (v) return v
  }
  return null
}

/**
 * 过滤纯数字行业码（如 Boss 直聘内部 industry: 0 / 100021）
 */
export function cleanIndustryText(...candidates: any[]): string | null {
  for (const c of candidates) {
    const v = cleanValidText(c)
    if (v && !/^\d+$/.test(v)) {
      // 去重逗号拼接的重复行业（如智联 "新能源/燃油整车研发制造,...,新能源/燃油整车研发制造"）
      if (v.includes(',')) {
        const parts = Array.from(new Set(v.split(',').map(p => p.trim()).filter(Boolean)))
        if (parts.length > 0) return parts.join('、')
      }
      return v
    }
  }
  return null
}

/**
 * 提取 18 位统一社会信用代码
 */
export function extractCreditCode(...candidates: any[]): string | null {
  for (const c of candidates) {
    if (!c) continue
    const str = typeof c === 'string' ? c : (() => { try { return JSON.stringify(c) } catch { return '' } })()
    const match = str.match(CREDIT_CODE_REGEX)
    if (match) return match[0].toUpperCase()
  }
  return null
}

/**
 * 归一化日期字符串（如 "1996年01月30日" -> "1996-01-30", "2008年08月" -> "2008-08"）
 */
export function normalizeDateText(val: any): string | null {
  const s = cleanValidText(val)
  if (!s) return null
  const ymdCn = s.match(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日?/)
  if (ymdCn) {
    return `${ymdCn[1]}-${ymdCn[2].padStart(2, '0')}-${ymdCn[3].padStart(2, '0')}`
  }
  const ymCn = s.match(/(\d{4})\s*年\s*(\d{1,2})\s*月/)
  if (ymCn) {
    return `${ymCn[1]}-${ymCn[2].padStart(2, '0')}`
  }
  const ymd = s.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
  if (ymd) {
    return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`
  }
  return s
}

/**
 * 清洗企业简介文本（移除 HTML、清理开头多余的“公司简介”标题与连续空白）
 */
export function cleanCompanyDescription(...candidates: any[]): string | null {
  for (const c of candidates) {
    if (!c || typeof c !== 'string') continue
    let text = cleanHtmlText(c)
    if (!text || text === '暂无描述') continue
    text = text.replace(/^公司简介[\s:：]*/i, '').trim()
    if (text && text.length >= 4 && !PLACEHOLDER_TEXT.has(text)) {
      return text
    }
  }
  return null
}

/**
 * 提取并去重标签数组（支持数组、JSON字符串、逗号/顿号/空格分隔字符串、对象数组）
 */
export function extractTagArray(
  sources: any[],
  options: { splitSpace?: boolean; objectKeys?: string[] } = {}
): string[] {
  const keys = options.objectKeys || ['message', 'name', 'text', 'label', 'value', 'itemValue', 'jobTagName', 'tagName', 'wordText', 'title']
  const set = new Set<string>()
  const splitRegex = options.splitSpace ? /[,，、|/\s]+/ : /[,，、|/]+/

  const visit = (item: any) => {
    if (item == null) return
    if (Array.isArray(item)) {
      item.forEach(visit)
      return
    }
    if (typeof item === 'object') {
      for (const k of keys) {
        if (item[k] != null && item[k] !== '') {
          visit(item[k])
          return
        }
      }
      return
    }
    if (typeof item === 'string') {
      const trimmed = item.trim()
      if (!trimmed) return
      if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        try {
          const parsed = JSON.parse(trimmed)
          if (Array.isArray(parsed)) {
            parsed.forEach(visit)
            return
          }
        } catch {}
      }
      for (const seg of trimmed.split(splitRegex)) {
        const clean = seg.trim()
        if (clean && clean !== '[object Object]' && !PLACEHOLDER_TEXT.has(clean)) {
          set.add(clean)
        }
      }
    }
  }

  for (const s of sources) visit(s)
  return Array.from(set)
}

export function stringifyTagArray(tags: string[]): string | null {
  return tags.length > 0 ? JSON.stringify(tags) : null
}

export function parsePositiveInt(val: any): number | null {
  if (val == null || val === '') return null
  const n = typeof val === 'number' ? val : parseInt(String(val).replace(/[^\d]/g, ''), 10)
  return Number.isFinite(n) && n >= 0 ? n : null
}

/**
 * 判断职位描述是否为真实有效的 JD（过滤“暂无描述”与空白）
 */
export function isValidJobDesc(desc?: string | null): boolean {
  if (!desc || typeof desc !== 'string') return false
  const trimmed = desc.trim()
  return trimmed.length >= 6 && trimmed !== '暂无描述'
}

/**
 * 猎聘 Logo 路径标准化（将相对文件名补全为完整 CDN URL）
 */
export function normalizeLiepinLogoUrl(raw?: string | null): string | null {
  const s = cleanValidText(raw)
  if (!s) return null
  if (/^https?:\/\//i.test(s)) return s
  if (s.startsWith('//')) return `https:${s}`
  return `https://image0.lietou-static.com/bg_white_192x192/${s.replace(/^\/+/, '')}`
}

/**
 * 合并两个 ParsedCompanyProfile，以 priority（高权威源）为主，fallback 补缺
 */
export function mergeCompanyProfiles(
  priority: ParsedCompanyProfile,
  fallback?: ParsedCompanyProfile | null
): ParsedCompanyProfile {
  if (!fallback) return priority
  const mergedWelfare = extractTagArray([priority.welfareList, fallback.welfareList])
  return {
    industry: priority.industry || fallback.industry,
    scale: priority.scale || fallback.scale,
    stage: priority.stage || fallback.stage,
    companyType: priority.companyType || fallback.companyType,
    creditCode: priority.creditCode || fallback.creditCode,
    logo: priority.logo || fallback.logo,
    welfareList: stringifyTagArray(mergedWelfare),
    address: (priority.address && fallback.address)
      ? (priority.address.length >= fallback.address.length ? priority.address : fallback.address)
      : (priority.address || fallback.address),
    legalPerson: priority.legalPerson || fallback.legalPerson,
    registeredCapital: priority.registeredCapital || fallback.registeredCapital,
    establishmentDate: priority.establishmentDate || fallback.establishmentDate,
    businessStatus: priority.businessStatus || fallback.businessStatus,
    description: (priority.description && fallback.description)
      ? (priority.description.length >= fallback.description.length ? priority.description : fallback.description)
      : (priority.description || fallback.description),
    workTime: priority.workTime || fallback.workTime,
    activeJobsCount: priority.activeJobsCount ?? fallback.activeJobsCount
  }
}

export function emptyCompanyProfile(): ParsedCompanyProfile {
  return {
    industry: null,
    scale: null,
    stage: null,
    companyType: null,
    creditCode: null,
    logo: null,
    welfareList: null,
    address: null,
    legalPerson: null,
    registeredCapital: null,
    establishmentDate: null,
    businessStatus: null,
    description: null,
    workTime: null,
    activeJobsCount: null
  }
}
