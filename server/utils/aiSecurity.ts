/**
 * AI 配置与外发请求安全工具：
 * 1. API Key 脱敏与识别（防止明文 Key 暴露给前端或跨域调用方）
 * 2. LLM Endpoint URL 协议与内网/元数据 SSRF 防护
 * 3. 带超时控制的 fetch 封装（防止 Edge Worker / Node 请求无限挂起）
 */

export function maskApiKey(key?: string | null): string {
  if (!key || typeof key !== 'string') return ''
  const trimmed = key.trim()
  if (!trimmed) return ''
  if (trimmed.length <= 8) return '****'
  return `${trimmed.slice(0, 4)}****${trimmed.slice(-4)}`
}

export function isMaskedKey(key?: string | null): boolean {
  if (!key || typeof key !== 'string') return false
  return key.includes('****')
}

export function validateLlmEndpointUrl(rawUrl: string): void {
  let parsed: URL
  try {
    parsed = new URL((rawUrl || '').trim())
  } catch {
    throw new Error('接口地址格式不合法')
  }

  const protocol = parsed.protocol.toLowerCase()
  const host = parsed.hostname.toLowerCase()
  if (!host) {
    throw new Error('接口地址缺少主机名')
  }

  const isLocalhost = host === 'localhost' || host === '127.0.0.1' || host === '::1'
  if (protocol !== 'https:' && !(protocol === 'http:' && isLocalhost)) {
    throw new Error('接口地址仅支持 HTTPS（本地模型允许 http://localhost 或 http://127.0.0.1）')
  }

  if (
    host.startsWith('169.254.') ||
    host === 'metadata.google.internal' ||
    host === '0.0.0.0'
  ) {
    throw new Error('不允许访问云元数据或保留地址')
  }
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 60000
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal
    })
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error(`上游请求超时 (${Math.round(timeoutMs / 1000)}s)`)
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
}
