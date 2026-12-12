import { getPrisma } from '#prisma'

export default defineEventHandler(async (event) => {
  const prisma = getPrisma(event)
  const query = getQuery(event)
  const companyName = ((query.companyName as string) || '').trim()
  const canonicalId = ((query.canonicalId as string) || '').trim()

  if (!companyName && !canonicalId) {
    return { success: false, error: '缺少 companyName 或 canonicalId' }
  }

  try {
    let note = null
    if (canonicalId) {
      note = await prisma.companyNote.findFirst({
        where: { canonicalId },
        orderBy: { updatedAt: 'desc' }
      })
    }
    if (!note && companyName) {
      note = await prisma.companyNote.findUnique({
        where: { companyName }
      })
    }

    let parsedChecklist: Record<string, boolean> = {}
    if (note?.riskChecklist) {
      try {
        parsedChecklist = JSON.parse(note.riskChecklist)
      } catch {
        parsedChecklist = {}
      }
    }

    return {
      success: true,
      data: note
        ? {
            ...note,
            riskChecklist: parsedChecklist
          }
        : {
            companyName,
            canonicalId: canonicalId || null,
            businessModel: '',
            riskChecklist: {},
            interviewPrep: '',
            offerNotes: '',
            aiBrief: ''
          }
    }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
})
