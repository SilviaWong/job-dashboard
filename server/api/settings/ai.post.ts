import { getPrisma } from '#prisma'
import { isMaskedKey, maskApiKey } from '../../utils/aiSecurity'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const prisma = getPrisma(event)

  try {
    const existing = await prisma.aiSettings.findUnique({ where: { id: 'default' } })
    const existingProfiles: any[] = existing?.profiles ? JSON.parse(existing.profiles) : []
    const existingById = new Map<string, any>(existingProfiles.map((p: any) => [String(p.id), p]))

    const updateData: any = {}
    if (body.activeProfileId !== undefined) updateData.activeProfileId = body.activeProfileId
    if (body.resume !== undefined) updateData.resume = body.resume

    if (Array.isArray(body.profiles)) {
      const mergedProfiles = body.profiles.map((incoming: any) => {
        const prev = existingById.get(String(incoming.id))
        let resolvedKey = typeof incoming.key === 'string' ? incoming.key.trim() : ''
        // 若前端回传脱敏占位符且 URL 与原配置一致，保留数据库中已存真实 Key
        if (isMaskedKey(resolvedKey) && prev?.key && String(prev.url || '').trim() === String(incoming.url || '').trim()) {
          resolvedKey = prev.key
        }
        return {
          ...incoming,
          key: resolvedKey
        }
      })
      updateData.profiles = JSON.stringify(mergedProfiles)
    }

    const settings = await prisma.aiSettings.upsert({
      where: { id: 'default' },
      update: updateData,
      create: {
        id: 'default',
        activeProfileId: body.activeProfileId || 'default',
        profiles: updateData.profiles || JSON.stringify([{ id: 'default', name: '默认配置', url: '', key: '', model: '' }]),
        resume: body.resume || ''
      }
    })

    const maskedProfiles = JSON.parse(settings.profiles || '[]').map((p: any) => ({
      ...p,
      key: maskApiKey(p.key),
      hasKey: Boolean(p.key && String(p.key).trim())
    }))

    return {
      success: true,
      data: {
        ...settings,
        profiles: maskedProfiles
      }
    }
  } catch (error: any) {
    console.error('[POST /api/settings/ai] error:', error)
    return { success: false, error: '保存 AI 配置失败' }
  }
})
