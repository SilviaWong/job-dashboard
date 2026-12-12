import { getPrisma } from '#prisma'
import {
  VALID_ENTITY_TYPES,
  type CanonicalEntityType,
  parseLockedFields,
  recomputeCanonicalProfile
} from '../../utils/canonicalCompany'

function isSourceDataHeadhunter(job: { platform: string; rawData: string }): boolean {
  if (!job.rawData) return false
  try {
    const raw = JSON.parse(job.rawData)
    if (job.platform === 'Boss直聘') {
      return raw.proxyJob === 1 || raw.zpData?.jobInfo?.proxyJob === 1 || !!(raw['岗位类型_外包猎头'] && String(raw['岗位类型_外包猎头']).includes('猎头'))
    }
    if (job.platform === '猎聘') {
      return String(raw.job?.jobKind) === '1' || String(raw.jobKind) === '1' || raw['岗位类型_外包猎头'] === '猎头/代招'
    }
    if (job.platform === '智联') {
      return (raw.proxyModel?.recruitPosition > 0) || (Number(raw.jobType) > 0)
    }
    if (job.platform === '51job') {
      return raw.jobType === '1' || raw.jobType === '2' || raw.companyTypeString === '中介'
    }
  } catch (e) {}
  return false
}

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

        // 仅当切换为纯猎头或切回直招时，级联处理非源数据实锤职位；mixed 模式保留各职位原状
        if (targetEntityType === 'agency') {
          await prisma.job.updateMany({
            where: { canonicalId },
            data: { isHeadhunter: true }
          })
        } else if (targetEntityType === 'employer') {
          const jobs = await prisma.job.findMany({
            where: { canonicalId },
            select: { id: true, platform: true, rawData: true }
          })
          const revertIds = jobs.filter(j => !isSourceDataHeadhunter(j)).map(j => j.id)
          if (revertIds.length > 0) {
            await prisma.job.updateMany({
              where: { id: { in: revertIds } },
              data: { isHeadhunter: false }
            })
          }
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
      const jobs = await prisma.job.findMany({
        where: {
          OR: [
            { companyName: companyName },
            { companyFullName: companyName }
          ]
        },
        select: { id: true, platform: true, rawData: true }
      })
      const revertJobIds = jobs.filter(j => !isSourceDataHeadhunter(j)).map(j => j.id)
      if (revertJobIds.length > 0) {
        await prisma.job.updateMany({
          where: { id: { in: revertJobIds } },
          data: { isHeadhunter: false }
        })
      }
    }

    return { success: true, entityType: targetEntityType }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
})
