import { getPrisma } from '#prisma'
import { maskApiKey } from '../../utils/aiSecurity'

export default defineEventHandler(async (event) => {
  const prisma = getPrisma(event)
  try {
    let settings = await prisma.aiSettings.findUnique({
      where: { id: 'default' }
    })

    // If no settings exist, create a default one
    if (!settings) {
      settings = await prisma.aiSettings.create({
        data: {
          id: 'default',
          activeProfileId: '1',
          profiles: JSON.stringify([
            { id: '1', name: 'DeepSeek', mode: 'openai', url: 'https://api.deepseek.com/v1', model: 'deepseek-chat', key: '' }
          ]),
          resume: ''
        }
      })
    }

    const parsedProfiles = JSON.parse(settings.profiles || '[]')
    const normalizedProfiles = parsedProfiles.map((p: any) => ({
      ...p,
      key: maskApiKey(p.key),
      hasKey: Boolean(p.key && String(p.key).trim()),
      mode: p.mode || (p.model?.toLowerCase().includes('gemini') ? 'gemini' : p.model?.toLowerCase().includes('claude') ? 'claude' : 'openai')
    }))

    return {
      success: true,
      data: {
        ...settings,
        profiles: normalizedProfiles
      }
    }
  } catch (error: any) {
    console.error('[GET /api/settings/ai] error:', error)
    return { success: false, error: '获取 AI 配置失败' }
  }
})
