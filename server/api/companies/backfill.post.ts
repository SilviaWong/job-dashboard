import { getPrisma } from '#prisma'
import { backfillCanonicalCompanies } from '../../utils/canonicalCompany'

export default defineEventHandler(async (event) => {
  const prisma = getPrisma(event)

  try {
    const stats = await backfillCanonicalCompanies(prisma)
    const cleanedMsg = stats.orphanClientCanonicalsCleaned > 0
      ? `，清理 ${stats.orphanClientCanonicalsCleaned} 个历史空壳甲方主档`
      : ''
    return {
      success: true,
      message: `归并回填完成：处理 ${stats.sourceCompaniesProcessed} 条多平台企业记录，形成 ${stats.canonicalCompaniesTotal} 家标准企业，关联 ${stats.jobsLinked} 个职位${cleanedMsg}`,
      data: stats
    }
  } catch (error: any) {
    return {
      success: false,
      error: error.message
    }
  }
})
