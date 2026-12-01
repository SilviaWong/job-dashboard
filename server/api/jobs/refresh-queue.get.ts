import { getPrisma } from '#prisma'
import { JobStatus } from '../../../utils/enums'

export default defineEventHandler(async (event) => {
  const prisma = getPrisma(event)
  const query = getQuery(event)

  const platform = (query.platform as string) || 'Boss直聘'
  const cycleDaysRaw = parseInt((query.cycleDays ?? query.staleDays) as string, 10)
  const cycleDays = Number.isNaN(cycleDaysRaw) ? 7 : Math.max(0, cycleDaysRaw)
  const limitRaw = parseInt(query.limit as string, 10)
  const limit = Number.isNaN(limitRaw) ? 20 : Math.min(100, Math.max(1, limitRaw))
  const excludeRaw = String(query.excludeJobIds || '').trim()
  const excludeSet = new Set(
    excludeRaw ? excludeRaw.split(',').map((s) => s.trim()).filter(Boolean) : []
  )

  try {
    const now = Date.now()
    const cycleCutoff = cycleDays > 0 ? new Date(now - cycleDays * 24 * 60 * 60 * 1000) : null
    const startOfToday = new Date()
    startOfToday.setHours(0, 0, 0, 0)

    const blacklisted = await prisma.blacklistedCompany.findMany({
      select: { companyName: true }
    })
    const blacklistedNames = blacklisted.map((b) => b.companyName)

    const baseWhere: any = {
      status: JobStatus.NORMAL,
      isHidden: false,
      detailPayload: {
        is: {
          jobUrl: {
            not: null
          }
        }
      }
    }

    if (platform !== 'all') {
      baseWhere.platform = platform
    }

    if (blacklistedNames.length > 0) {
      baseWhere.AND = [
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

    const [allCandidates, expiredTodayCount] = await Promise.all([
      prisma.job.findMany({
        where: baseWhere,
        select: {
          id: true,
          jobId: true,
          title: true,
          companyName: true,
          companyFullName: true,
          platform: true,
          lastSeen: true,
          lastCheckedAt: true,
          isFavorited: true,
          applyStatus: true,
          detailPayload: {
            select: {
              jobUrl: true
            }
          }
        }
      }),
      prisma.job.count({
        where: {
          status: JobStatus.EXPIRED,
          ...(platform !== 'all' ? { platform } : {}),
          lastCheckedAt: { gte: startOfToday }
        }
      })
    ])

    // 过滤出有效 HTTP(S) 链接的全量常规在招岗位
    const validJobs = allCandidates.filter((c) => {
      const url = c.detailPayload?.jobUrl?.trim()
      return !!url && (url.startsWith('http://') || url.startsWith('https://'))
    })

    const totalActive = validJobs.length
    let neverChecked = 0
    let checkedInCycle = 0
    let checkedToday = 0

    const pendingJobs: typeof validJobs = []

    for (const job of validJobs) {
      const checkedTs = job.lastCheckedAt ? new Date(job.lastCheckedAt).getTime() : null
      if (checkedTs === null) {
        neverChecked++
      } else {
        if (checkedTs >= startOfToday.getTime()) {
          checkedToday++
        }
        if (cycleCutoff && checkedTs >= cycleCutoff.getTime()) {
          checkedInCycle++
        }
      }

      const needsCheck = !cycleCutoff || checkedTs === null || checkedTs < cycleCutoff.getTime()
      if (needsCheck && !excludeSet.has(job.jobId)) {
        pendingJobs.push(job)
      }
    }

    const remainingInCycle = cycleCutoff ? Math.max(0, totalActive - checkedInCycle) : totalActive

    // 环形游标排序：从未核验优先 -> lastCheckedAt 最旧优先 -> lastSeen 最旧优先
    const sortCyclic = (a: (typeof validJobs)[number], b: (typeof validJobs)[number]) => {
      const aChecked = a.lastCheckedAt ? new Date(a.lastCheckedAt).getTime() : -1
      const bChecked = b.lastCheckedAt ? new Date(b.lastCheckedAt).getTime() : -1
      if (aChecked !== bChecked) return aChecked - bChecked
      return new Date(a.lastSeen).getTime() - new Date(b.lastSeen).getTime()
    }

    let orderedPending: typeof validJobs = []
    if (platform === 'all') {
      // 全平台模式：按平台分组后交替穿插，拉长同一平台的单次访问间隔
      const byPlatform = new Map<string, typeof validJobs>()
      for (const job of pendingJobs) {
        if (!byPlatform.has(job.platform)) byPlatform.set(job.platform, [])
        byPlatform.get(job.platform)!.push(job)
      }
      for (const list of byPlatform.values()) {
        list.sort(sortCyclic)
      }
      const platformKeys = Array.from(byPlatform.keys())
      const cursors = new Map(platformKeys.map((k) => [k, 0]))
      let added = true
      while (added && orderedPending.length < limit) {
        added = false
        for (const k of platformKeys) {
          const list = byPlatform.get(k)!
          const idx = cursors.get(k)!
          if (idx < list.length) {
            orderedPending.push(list[idx])
            cursors.set(k, idx + 1)
            added = true
            if (orderedPending.length >= limit) break
          }
        }
      }
    } else {
      pendingJobs.sort(sortCyclic)
      orderedPending = pendingJobs.slice(0, limit)
    }

    const batch = orderedPending.map((job) => ({
      id: job.id,
      jobId: job.jobId,
      title: job.title,
      companyName: job.companyFullName || job.companyName,
      platform: job.platform,
      lastSeen: job.lastSeen,
      lastCheckedAt: job.lastCheckedAt,
      isFavorited: job.isFavorited,
      applyStatus: job.applyStatus,
      jobUrl: job.detailPayload!.jobUrl!.trim()
    }))

    return {
      success: true,
      data: {
        platform,
        cycleDays,
        totalActive,
        neverChecked,
        checkedInCycle,
        remainingInCycle,
        checkedToday,
        expiredToday: expiredTodayCount,
        totalPending: pendingJobs.length,
        batchCount: batch.length,
        jobs: batch
      }
    }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
})
