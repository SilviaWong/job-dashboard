import { getPrisma } from '#prisma'

export default defineEventHandler(async (event) => {
  const prisma = getPrisma(event)
  const body = await readBody(event)
  let companyName = (body?.companyName || '').trim()
  const canonicalId = (body?.canonicalId || '').trim()

  if (!companyName && canonicalId) {
    const cc = await prisma.canonicalCompany.findUnique({
      where: { id: canonicalId },
      select: { canonicalName: true }
    })
    companyName = cc?.canonicalName || ''
  }

  if (!companyName) {
    return { success: false, error: '缺少 companyName' }
  }

  try {
    const checklistStr = body.riskChecklist !== undefined
      ? (typeof body.riskChecklist === 'string' ? body.riskChecklist : JSON.stringify(body.riskChecklist))
      : undefined

    const updateData: any = {}
    if (canonicalId) updateData.canonicalId = canonicalId
    if (body.businessModel !== undefined) updateData.businessModel = body.businessModel
    if (checklistStr !== undefined) updateData.riskChecklist = checklistStr
    if (body.interviewPrep !== undefined) updateData.interviewPrep = body.interviewPrep
    if (body.offerNotes !== undefined) updateData.offerNotes = body.offerNotes
    if (body.aiBrief !== undefined) updateData.aiBrief = body.aiBrief

    // 若已存在同 canonicalId 的笔记则直接更新它，避免改名后产生两份笔记
    let existingByCanonical = null
    if (canonicalId) {
      existingByCanonical = await prisma.companyNote.findFirst({
        where: { canonicalId },
        select: { companyName: true }
      })
    }

    const targetKey = existingByCanonical?.companyName || companyName

    const saved = await prisma.companyNote.upsert({
      where: { companyName: targetKey },
      update: updateData,
      create: {
        companyName: targetKey,
        canonicalId: canonicalId || null,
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
