import { getPrisma } from '#prisma'
import { backfillCanonicalCompanies } from '../../utils/canonicalCompany'

export default defineEventHandler(async (event) => {
  const prisma = getPrisma(event)

  try {
    const stats = await backfillCanonicalCompanies(prisma)
    return {
      success: true,
      message: `归并回填完成：处理 ${stats.sourceCompaniesProcessed} 条多平台企业记录，形成 ${stats.canonicalCompaniesTotal} 家标准企业，关联 ${stats.jobsLinked} 个发布岗位与 ${stats.clientJobsLinked} 个猎头代招甲方岗位`,
      data: stats
    }
  } catch (error: any) {
    return {
      success: false,
      error: error.message
    }
  }
})
