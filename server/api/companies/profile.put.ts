import { getPrisma } from '#prisma'
import { cleanCompanyName } from '../../utils/companyProcessors/types'
import {
  VALID_ENTITY_TYPES,
  type CanonicalEntityType,
  normalizeCreditCode,
  parseLockedFields,
  recomputeCanonicalProfile,
  registerCompanyAlias
} from '../../utils/canonicalCompany'

const EDITABLE_FIELDS = [
  'canonicalName',
  'companyFullName',
  'brandName',
  'creditCode',
  'industry',
  'scale',
  'stage',
  'companyType',
  'entityType'
] as const

export default defineEventHandler(async (event) => {
  const prisma = getPrisma(event)
  const body = await readBody(event)

  const canonicalId = String(body?.canonicalId || '').trim()
  if (!canonicalId) {
    return { success: false, error: '缺少 canonicalId' }
  }

  try {
    const existing = await prisma.canonicalCompany.findUnique({
      where: { id: canonicalId }
    })
    if (!existing) {
      return { success: false, error: '未找到对应的标准企业记录' }
    }

    const lockedSet = parseLockedFields(existing.lockedFields)
    if (Array.isArray(body.lockedFields)) {
      lockedSet.clear()
      for (const f of body.lockedFields) {
        if (typeof f === 'string' && f.trim()) lockedSet.add(f.trim())
      }
    }

    const autoLockEdited = body.autoLockEdited !== false
    const updateData: Record<string, any> = {
      updatedAt: new Date()
    }

    if (typeof body.isLocked === 'boolean') {
      updateData.isLocked = body.isLocked
    }

    if (body.entityType !== undefined) {
      const et = String(body.entityType).trim() as CanonicalEntityType
      if (!VALID_ENTITY_TYPES.includes(et)) {
        return { success: false, error: `无效的企业类型: ${et}` }
      }
      updateData.entityType = et
      if (autoLockEdited) lockedSet.add('entityType')
    }

    if (body.canonicalName !== undefined) {
      const val = cleanCompanyName(body.canonicalName)
      if (val) {
        updateData.canonicalName = val
        if (autoLockEdited) lockedSet.add('canonicalName')
      }
    }

    if (body.companyFullName !== undefined) {
      const val = cleanCompanyName(body.companyFullName)
      updateData.companyFullName = val || null
      if (val && !body.canonicalName) {
        updateData.canonicalName = val
      }
      if (autoLockEdited) lockedSet.add('companyFullName')
    }

    if (body.brandName !== undefined) {
      const val = cleanCompanyName(body.brandName)
      updateData.brandName = val || null
      if (autoLockEdited) lockedSet.add('brandName')
    }

    if (body.creditCode !== undefined) {
      const rawCode = String(body.creditCode || '').trim()
      if (!rawCode) {
        updateData.creditCode = null
      } else {
        const normalized = normalizeCreditCode(rawCode)
        if (!normalized) {
          return { success: false, error: '统一社会信用代码格式不正确（需为 18 位标准代码）' }
        }
        const conflict = await prisma.canonicalCompany.findUnique({
          where: { creditCode: normalized },
          select: { id: true, canonicalName: true }
        })
        if (conflict && conflict.id !== canonicalId) {
          return {
            success: false,
            error: `该统一社会信用代码已归属于「${conflict.canonicalName}」，建议直接使用「合并企业」功能`
          }
        }
        updateData.creditCode = normalized
      }
      if (autoLockEdited) lockedSet.add('creditCode')
    }

    for (const key of ['industry', 'scale', 'stage', 'companyType'] as const) {
      if (body[key] !== undefined) {
        const val = typeof body[key] === 'string' ? body[key].trim() : ''
        updateData[key] = val || null
        if (autoLockEdited) lockedSet.add(key)
      }
    }

    // 仅保留合法字段名
    const validLocked = Array.from(lockedSet).filter((f) =>
      (EDITABLE_FIELDS as readonly string[]).includes(f)
    )
    updateData.lockedFields = validLocked.length > 0 ? JSON.stringify(validLocked) : null
    if (validLocked.length > 0 || updateData.isLocked) {
      updateData.isVerified = true
    }

    const saved = await prisma.canonicalCompany.update({
      where: { id: canonicalId },
      data: updateData
    })

    // 若人工修改了全称/简称，自动沉淀为 manual 别名
    if (saved.companyFullName) {
      await registerCompanyAlias(prisma, canonicalId, saved.companyFullName, 'manual')
    }
    if (saved.brandName) {
      await registerCompanyAlias(prisma, canonicalId, saved.brandName, 'manual')
    }

    // 同步关联源记录的 isAgency 标记（仅当人工显式切换了 entityType）
    if (body.entityType !== undefined) {
      const isPureAgency = saved.entityType === 'agency'
      await prisma.company.updateMany({
        where: { canonicalId },
        data: { isAgency: isPureAgency }
      })
    }

    // 触发一次未锁定字段的重新融合（锁定字段会被严格保护）
    const refreshed = await recomputeCanonicalProfile(prisma, canonicalId)

    return {
      success: true,
      message: '企业档案已更新并锁定',
      data: refreshed || saved
    }
  } catch (error: any) {
    return {
      success: false,
      error: error.message
    }
  }
})
