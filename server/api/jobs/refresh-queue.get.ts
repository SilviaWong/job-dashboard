import { getPrisma } from '#prisma'
import { JobStatus } from '../../../utils/enums'

export default defineEventHandler(async (event) => {
  const prisma = getPrisma(event)
  const query = getQuery(event)

  const scope = (query.scope as string) || 'high_value' // 'high_value' | 'all_normal'
  const platform = (query.platform as string) || 'all'
  const staleDaysRaw = parseInt(query.staleDays as string, 10)
  const staleDays = Number.isNaN(staleDaysRaw) ? 7 : Math.max(0, staleDaysRaw)
  const limitRaw = parseInt(query.limit as string, 10)
  const limit = Number.isNaN(limitRaw) ? 20 : Math.min(50, Math.max(1, limitRaw))

  try {
    const staleCutoff = new Date(Date.now() - staleDays * 24 * 60 * 60 * 1000)

    const blacklisted = await prisma.blacklistedCompany.findMany({
      select: { companyName: true }
    })
    const blacklistedNames = blacklisted.map(b => b.companyName)

    const whereClause: any = {
      status: JobStatus.NORMAL,
      isHidden: false,
      lastSeen: { lt: staleCutoff },
      detailPayload: {
        is: {
          jobUrl: {
            not: null
          }
        }
      }
    }

    if (platform !== 'all') {
      whereClause.platform = platform
    }

    if (blacklistedNames.length > 0) {
      whereClause.AND = [
        { companyName: { notIn: blacklistedNames } },
        {
          OR: [
            { companyFullName: null },
            { companyFullName: { notIn: blacklistedNames } }
          ]
        },
        {
          OR: [
            { clientCompanyName: null },
            { clientCompanyName: { notIn: blacklistedNames } }
          ]
        }
      ]
    }

    const candidates = await prisma.job.findMany({
      where: whereClause,
      select: {
        id: true,
        jobId: true,
        title: true,
        companyName: true,
        companyFullName: true,
        platform: true,
        lastSeen: true,
        isFavorited: true,
        applyStatus: true,
        hrActiveLevel: true,
        detailPayload: {
          select: {
            jobUrl: true
          }
        }
      },
      orderBy: {
        lastSeen: 'asc'
      }
    })

    // 过滤掉空 URL
    const withValidUrl = candidates.filter(c => {
      const url = c.detailPayload?.jobUrl?.trim()
      return !!url && (url.startsWith('http://') || url.startsWith('https://'))
    })

    // 查询 AI 评分
    const aiResults = await prisma.aiJobResult.findMany({
      select: { jobId: true, score: true }
    })
    const aiScoreMap = new Map<string, number>()
    for (const r of aiResults) {
      if (typeof r.score === 'number') {
        aiScoreMap.set(r.jobId, r.score)
      }
    }

    // 过滤范围 & 计算优先级
    const enriched = withValidUrl
      .map(job => {
        const aiScore = aiScoreMap.get(job.jobId) ?? null
        const isTracking = !!(job.isFavorited || (job.applyStatus && job.applyStatus !== 'none'))
        const isHighScore = aiScore !== null && aiScore >= 65
        return {
          id: job.id,
          jobId: job.jobId,
          title: job.title,
          companyName: job.companyFullName || job.companyName,
          platform: job.platform,
          lastSeen: job.lastSeen,
          isFavorited: job.isFavorited,
          applyStatus: job.applyStatus,
          aiScore,
          isTracking,
          isHighScore,
          jobUrl: job.detailPayload!.jobUrl!.trim()
        }
      })
      .filter(item => {
        if (scope === 'high_value') {
          return item.isTracking || item.isHighScore
        }
        return true
      })

    // 优先级排序：收藏/跟进中 > AI>=65 > 普通，同级按 lastSeen 最旧优先
    enriched.sort((a, b) => {
      if (a.isTracking !== b.isTracking) return a.isTracking ? -1 : 1
      if (a.isHighScore !== b.isHighScore) return a.isHighScore ? -1 : 1
      return new Date(a.lastSeen).getTime() - new Date(b.lastSeen).getTime()
    })

    const totalPending = enriched.length
    const batch = enriched.slice(0, limit)

    return {
      success: true,
      data: {
        totalPending,
        batchCount: batch.length,
        jobs: batch
      }
    }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
})
