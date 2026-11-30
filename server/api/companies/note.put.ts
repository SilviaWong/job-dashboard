import { getPrisma } from '#prisma'

export default defineEventHandler(async (event) => {
  const prisma = getPrisma(event)
  const body = await readBody(event)
  const companyName = (body?.companyName || '').trim()

  if (!companyName) {
    return { success: false, error: '缺少 companyName' }
  }

  try {
    const checklistStr = body.riskChecklist !== undefined
      ? (typeof body.riskChecklist === 'string' ? body.riskChecklist : JSON.stringify(body.riskChecklist))
      : undefined

    const updateData: any = {}
    if (body.businessModel !== undefined) updateData.businessModel = body.businessModel
    if (checklistStr !== undefined) updateData.riskChecklist = checklistStr
    if (body.interviewPrep !== undefined) updateData.interviewPrep = body.interviewPrep
    if (body.offerNotes !== undefined) updateData.offerNotes = body.offerNotes
    if (body.aiBrief !== undefined) updateData.aiBrief = body.aiBrief

    const saved = await prisma.companyNote.upsert({
      where: { companyName },
      update: updateData,
      create: {
        companyName,
        businessModel: body.businessModel || '',
        riskChecklist: checklistStr || '{}',
        interviewPrep: body.interviewPrep || '',
        offerNotes: body.offerNotes || '',
        aiBrief: body.aiBrief || ''
      }
    })

    return {
      success: true,
      data: saved
    }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
})
