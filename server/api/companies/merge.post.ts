import { getPrisma } from '#prisma'
import { mergeCanonicalCompanies } from '../../utils/canonicalCompany'

export default defineEventHandler(async (event) => {
  const prisma = getPrisma(event)
  const body = await readBody(event)

  const targetCanonicalId = String(body?.targetCanonicalId || '').trim()
  const sourceIds: string[] = Array.isArray(body?.sourceCanonicalIds)
    ? body.sourceCanonicalIds.map((id: any) => String(id || '').trim()).filter(Boolean)
    : (body?.sourceCanonicalId ? [String(body.sourceCanonicalId).trim()] : [])

  if (!targetCanonicalId || sourceIds.length === 0) {
    return {
      success: false,
      error: '请提供目标企业 ID (targetCanonicalId) 和待合并源企业 ID (sourceCanonicalId)'
    }
  }

  const uniqueSources = Array.from(new Set(sourceIds)).filter(id => id !== targetCanonicalId)
  if (uniqueSources.length === 0) {
    return {
      success: false,
      error: '源企业与目标企业不能相同'
    }
  }

  try {
    const targetExists = await prisma.canonicalCompany.findUnique({
      where: { id: targetCanonicalId },
      select: { id: true, canonicalName: true }
    })
    if (!targetExists) {
      return { success: false, error: '目标企业不存在' }
    }

    let mergedCount = 0
    let latestTarget: any = null

    for (const sourceId of uniqueSources) {
      const merged = await mergeCanonicalCompanies(prisma, sourceId, targetCanonicalId)
      if (merged) {
        mergedCount++
        latestTarget = merged
      }
    }

    return {
      success: true,
      message: `成功将 ${mergedCount} 家企业合并至「${latestTarget?.canonicalName || targetExists.canonicalName}」，历史别名已自动沉淀`,
      data: latestTarget
    }
  } catch (error: any) {
    return {
      success: false,
      error: error.message
    }
  }
})
