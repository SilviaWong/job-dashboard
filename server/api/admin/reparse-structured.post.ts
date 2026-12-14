import { getPrisma } from '#prisma'
import { reparseHistoricalData, type ReparsePhase } from '../../utils/reparseHistoricalData'

const VALID_PHASES: ReparsePhase[] = ['all', 'jobs', 'companies', 'canonicals']

/**
 * POST /api/admin/reparse-structured
 * 一次性/可重复执行的历史数据全量按平台重解析与结构化字段补全接口（保留全部 Raw JSON）
 */
export default defineEventHandler(async (event) => {
  const prisma = getPrisma(event)
  const body = await readBody(event).catch(() => ({}))

  const batchSize = typeof body?.batchSize === 'number' ? body.batchSize : 300
  const skipCanonical = Boolean(body?.skipCanonical)
  const phase: ReparsePhase = VALID_PHASES.includes(body?.phase) ? body.phase : 'all'

  try {
    const stats = await reparseHistoricalData(prisma, { batchSize, skipCanonical, phase })
    return {
      success: true,
      message: `重解析完成(${stats.phase})：更新 ${stats.jobsUpdated} 条职位、${stats.companiesUpdated} 家公司，重算 ${stats.canonicalsRecomputed} 条统一企业主档（耗时 ${(stats.durationMs / 1000).toFixed(1)}s）`,
      stats
    }
  } catch (error: any) {
    console.error('[reparse-structured] error:', error)
    return {
      success: false,
      error: error?.message || '历史数据重解析失败'
    }
  }
})
