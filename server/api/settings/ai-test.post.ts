import { getPrisma } from '#prisma'
import { resolveAiRequest } from '../../utils/aiCaller'
import { fetchWithTimeout, isMaskedKey, maskApiKey, validateLlmEndpointUrl } from '../../utils/aiSecurity'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const url = typeof body?.url === 'string' ? body.url.trim() : ''
  let key = typeof body?.key === 'string' ? body.key.trim() : ''
  const model = typeof body?.model === 'string' ? body.model.trim() : ''
  const mode = body?.mode
  const profileId = body?.profileId ? String(body.profileId).trim() : ''

  if (!url || !key || !model) {
    return { success: false, error: '请提供完整的 URL, Key 和 Model' }
  }

  try {
    // 若传入脱敏 Key，仅在目标 URL 与已保存配置完全一致时才恢复真实 Key（防 SSRF 窃密）
    if (isMaskedKey(key)) {
      const prisma = getPrisma(event)
      const settings = await prisma.aiSettings.findUnique({ where: { id: 'default' } })
      const profiles: any[] = settings?.profiles ? JSON.parse(settings.profiles) : []
      const matched = profiles.find((p: any) => {
        const pUrl = String(p.url || '').trim()
        const pKey = String(p.key || '').trim()
        const urlMatches = Boolean(pUrl && pUrl === url)
        const keyMatches = Boolean(pKey && maskApiKey(pKey) === key)
        const idMatches = Boolean(profileId && String(p.id) === profileId)
        return urlMatches && (keyMatches || idMatches)
      })
      if (!matched?.key) {
        return { success: false, error: '脱敏密钥与已保存的接口地址不匹配，请重新输入完整 API Key' }
      }
      key = matched.key
    }

    validateLlmEndpointUrl(url)

    const { finalUrl, headers, reqBody, resolvedMode } = resolveAiRequest(
      { url, key, model, mode },
      'You are a helpful assistant.',
      '测试连接',
      10
    )

    const response = await fetchWithTimeout(
      finalUrl,
      {
        method: 'POST',
        headers,
        body: JSON.stringify(reqBody)
      },
      30000
    )

    if (response.ok) {
      return { success: true, mode: resolvedMode }
    } else {
      const errorText = await response.text()
      return { success: false, error: `${response.status} ${response.statusText}\n${errorText.slice(0, 500)}` }
    }
  } catch (error: any) {
    return { success: false, error: error?.message || 'AI 连通性测试失败' }
  }
})
