import { getPrisma } from '#prisma'

const LIFECYCLE_STATUSES = new Set(['normal', 'expired'])

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  const body = await readBody(event)
  const prisma = getPrisma(event)

  if (!id || !body?.status) {
    return { success: false, message: 'Missing id or status' }
  }

  const nextStatus = String(body.status).trim()

  try {
    const existing = await prisma.job.findUnique({
      where: { id },
      select: { id: true, status: true, applyStatus: true, appliedAt: true }
    })

    if (!existing) {
      return { success: false, message: 'Job not found' }
    }

    const isLifecycle = LIFECYCLE_STATUSES.has(nextStatus.toLowerCase())
    const fromStatus = isLifecycle
      ? (existing.status || 'normal')
      : (existing.applyStatus || 'none')

    const updateData: any = {
      statusUpdatedAt: new Date()
    }
    if (isLifecycle) {
      updateData.status = nextStatus.toLowerCase()
    } else {
      updateData.applyStatus = nextStatus
    }

    if (nextStatus === 'applied' && !existing.appliedAt) {
      updateData.appliedAt = new Date()
    }

    const job = await prisma.$transaction(async (tx) => {
      const updated = await tx.job.update({
        where: { id },
        data: updateData
      })

      if (fromStatus !== nextStatus) {
        await tx.jobStatusLog.create({
          data: {
            jobRecordId: id,
            fromStatus,
            toStatus: nextStatus,
            note: body.note || null
          }
        })
      }

      return updated
    })

    return { success: true, data: job }
  } catch (error: any) {
    console.error('[PUT /api/jobs/:id/status] error:', error)
    return { success: false, error: '更新职位状态失败' }
  }
})
