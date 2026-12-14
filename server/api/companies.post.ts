import { getPrisma } from '#prisma'
import { getCompanyProcessor } from '../utils/companyProcessors'
import { standardizePlatform } from '../utils/parsers'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const prisma = getPrisma(event)

  if (!Array.isArray(body)) {
    return { success: false, message: 'Invalid data format. Expected an array of companies.' }
  }

  const results: any[] = []

  for (const company of body) {
    const rawPlatform = standardizePlatform(company.platform || company['平台'] || company.sourcePlatform || '未知')

    try {
      const processor = getCompanyProcessor(rawPlatform)
      await processor(company, rawPlatform, prisma)
      results.push({ status: 'fulfilled' })
    } catch (e) {
      results.push({ status: 'rejected', reason: e })
    }
  }

  try {
    const successCount = results.filter(r => r.status === 'fulfilled').length
    const failures = results.filter(r => r.status === 'rejected')
    if (failures.length > 0) {
      console.error('Company Sync failures:', failures.map((f: any) => f.reason))
    }

    return {
      success: true,
      message: `Successfully processed ${successCount} out of ${body.length} companies.`
    }
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : String(error) }
  }
})
