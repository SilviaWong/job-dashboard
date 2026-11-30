import { createError, defineEventHandler, getHeader, getRequestURL, setResponseHeaders, setResponseStatus } from 'h3'

const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:3000',
  'http://127.0.0.1:3000'
]

function getAllowedOrigins(event: any): Set<string> {
  const envOrigins =
    event?.context?.cloudflare?.env?.ALLOWED_ORIGINS ||
    (typeof process !== 'undefined' ? process.env?.ALLOWED_ORIGINS : '') ||
    ''
  const extra = String(envOrigins)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  return new Set([...DEFAULT_ALLOWED_ORIGINS, ...extra])
}

export default defineEventHandler((event) => {
  const url = getRequestURL(event)
  if (!url.pathname.startsWith('/api/')) return

  const origin = getHeader(event, 'origin') || ''
  const allowedOrigins = getAllowedOrigins(event)
  const isSameOrigin = origin === url.origin

  if (origin && (isSameOrigin || allowedOrigins.has(origin))) {
    setResponseHeaders(event, {
      'Access-Control-Allow-Origin': origin,
      'Vary': 'Origin',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Origin, Content-Type, Accept, Authorization, X-API-Token, X-Requested-With',
      'Access-Control-Max-Age': '86400'
    })
  }

  if (event.method === 'OPTIONS') {
    setResponseStatus(event, 204)
    return ''
  }

  // 可选公网部署鉴权：当配置了 API_ACCESS_TOKEN（例如 Cloudflare Pages 环境变量）时强制校验
  const requiredToken =
    event?.context?.cloudflare?.env?.API_ACCESS_TOKEN ||
    (typeof process !== 'undefined' ? process.env?.API_ACCESS_TOKEN : '') ||
    ''
  if (requiredToken) {
    const authHeader = getHeader(event, 'authorization') || ''
    const tokenHeader = getHeader(event, 'x-api-token') || ''
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : ''
    if (bearer !== requiredToken && tokenHeader !== requiredToken) {
      throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
    }
  }
})
