import { getPrisma } from '#prisma'
import {
  VALID_ENTITY_TYPES,
  type CanonicalEntityType,
  parseLockedFields,
  recomputeCanonicalProfile
} from '../../utils/canonicalCompany'

export default defineEventHandler(async (event) => {
  const prisma = getPrisma(event)
  const body = await readBody(event)

  const canonicalId = body?.canonicalId ? String(body.canonicalId).trim() : ''
  const companyName = body?.companyName ? String(body.companyName).trim() : ''
  const requestedEntityType = body?.entityType ? String(body.entityType).trim() as CanonicalEntityType : null

  if (!canonicalId && !companyName) {
    return { success: false, error: 'canonicalId or companyName is required' }
  }

  const targetEntityType: CanonicalEntityType =
    requestedEntityType && VALID_ENTITY_TYPES.includes(requestedEntityType)
      ? requestedEntityType
      : (Boolean(body.isAgency) ? 'agency' : 'employer')
  const agencyFlag = targetEntityType === 'agency'

  try {
    // 1. 若关联了 CanonicalCompany，则更新主表 entityType 并自动锁定该字段防覆盖
    if (canonicalId) {
      const canonical = await prisma.canonicalCompany.findUnique({
        where: { id: canonicalId }
      })
      if (canonical) {
        const lockedSet = parseLockedFields(canonical.lockedFields)
        lockedSet.add('entityType')

        await prisma.canonicalCompany.update({
          where: { id: canonicalId },
          data: {
            entityType: targetEntityType,
            lockedFields: JSON.stringify(Array.from(lockedSet)),
            isVerified: true,
            ...(agencyFlag && !lockedSet.has('industry') ? { industry: '人力资源服务' } : {}),
            updatedAt: new Date()
          }
        })

        // 同步更新归属于该主表的所有平台明细 isAgency 状态
        await prisma.company.updateMany({
          where: { canonicalId },
          data: {
            isAgency: agencyFlag,
            ...(agencyFlag ? { industry: '人力资源服务' } : {})
          }
        })

        // 仅当切换为纯猎头或切回直招时，级联处理非源数据实锤职位（直接读取 isSourceHeadhunter 结构化列，零 rawData 解析）
        if (targetEntityType === 'agency') {
          await prisma.job.updateMany({
            where: { canonicalId },
            data: { isHeadhunter: true }
          })
        } else if (targetEntityType === 'employer') {
          await prisma.job.updateMany({
            where: {
              canonicalId,
              isSourceHeadhunter: false
            },
            data: { isHeadhunter: false }
          })
        }

        await recomputeCanonicalProfile(prisma, canonicalId)
        return { success: true, entityType: targetEntityType }
      }
    }

    // 2. 向后兼容：按 companyName 操作未回填记录
    const existingCompanies = await prisma.company.findMany({
      where: {
        OR: [
          { companyName: companyName },
          { companyFullName: companyName }
        ]
      }
    })

    if (existingCompanies.length > 0) {
      const updateData: any = { isAgency: agencyFlag }
      if (agencyFlag) updateData.industry = '人力资源服务'
      await prisma.company.updateMany({
        where: {
          OR: [
            { companyName: companyName },
            { companyFullName: companyName }
          ]
        },
        data: updateData
      })
    } else {
      await prisma.company.create({
        data: {
          companyName: companyName,
          sourcePlatform: 'manual',
          isAgency: agencyFlag,
          industry: agencyFlag ? '人力资源服务' : undefined
        }
      })
    }

    if (agencyFlag) {
      await prisma.job.updateMany({
        where: {
          OR: [
            { companyName: companyName },
            { companyFullName: companyName }
          ]
        },
        data: { isHeadhunter: true }
      })
    } else if (targetEntityType === 'employer') {
      await prisma.job.updateMany({
        where: {
          OR: [
            { companyName: companyName },
            { companyFullName: companyName }
          ],
          isSourceHeadhunter: false
        },
        data: { isHeadhunter: false }
      })
    }

    return { success: true, entityType: targetEntityType }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
})
