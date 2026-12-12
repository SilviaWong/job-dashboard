import { type CompanyProcessor, extractCompanyMetadata, safeUpdateCompany, findExistingCompanyOnConflict } from './types'
import { syncSourceCompanyToCanonical } from '../canonicalCompany'

export const processDefaultCompany: CompanyProcessor = async (company, platform, prisma) => {
  let cName = company.companyName || company['公司名称'] || ''
  const cFullName = company.companyFullName || company['公司全称'] || cName
  const companyId = company.companyId || company['公司ID'] || ''
  const rawData = company.rawData || company
  const meta = extractCompanyMetadata(rawData || company)

  cName = String(cName).trim()
  const standardizedPlatform = platform === 'boss' ? 'Boss直聘' : platform
  const finalCompanyName = cFullName || cName

  if (!finalCompanyName && !companyId) {
    return
  }

  let existingCompany = null

  if (companyId) {
    existingCompany = await prisma.company.findFirst({
      where: { companyId: String(companyId), sourcePlatform: standardizedPlatform }
    })
  }

  if (!existingCompany && finalCompanyName) {
    existingCompany = await prisma.company.findFirst({
      where: { companyName: finalCompanyName, sourcePlatform: standardizedPlatform }
    })
  }

  const stringifiedData = JSON.stringify(rawData)
  const validCompanyId = companyId ? String(companyId) : undefined
  const validFullName = cFullName || undefined
  let savedCompanyId: string | null = null

  if (existingCompany) {
    savedCompanyId = existingCompany.id
    await safeUpdateCompany(prisma, existingCompany.id, {
      rawData2: stringifiedData,
      companyId: validCompanyId || existingCompany.companyId,
      companyFullName: validFullName || existingCompany.companyFullName,
      ...(meta.industry ? { industry: meta.industry } : {}),
      ...(meta.scale ? { scale: meta.scale } : {}),
      ...(meta.stage ? { stage: meta.stage } : {}),
      ...(meta.companyType ? { companyType: meta.companyType } : {}),
      ...(meta.creditCode ? { creditCode: meta.creditCode } : {}),
      ...(meta.logo ? { logo: meta.logo } : {}),
      ...(meta.welfareList ? { welfareList: meta.welfareList } : {})
    })
  } else if (finalCompanyName) {
    try {
      const created = await prisma.company.create({
        data: {
          companyName: finalCompanyName,
          companyFullName: validFullName,
          sourcePlatform: standardizedPlatform,
          companyId: validCompanyId,
          rawData2: stringifiedData,
          industry: meta.industry,
          scale: meta.scale,
          stage: meta.stage,
          companyType: meta.companyType,
          creditCode: meta.creditCode,
          logo: meta.logo,
          welfareList: meta.welfareList
        }
      })
      savedCompanyId = created.id
    } catch (createErr: any) {
      if (createErr.code === 'P2002') {
        const newlyCreated = await findExistingCompanyOnConflict(
          prisma,
          standardizedPlatform,
          finalCompanyName,
          validCompanyId || null,
          validFullName || null
        )
        if (newlyCreated) {
          savedCompanyId = newlyCreated.id
          await safeUpdateCompany(prisma, newlyCreated.id, {
            rawData2: stringifiedData,
            companyId: validCompanyId || newlyCreated.companyId,
            companyFullName: validFullName || newlyCreated.companyFullName,
            ...(meta.industry ? { industry: meta.industry } : {}),
            ...(meta.scale ? { scale: meta.scale } : {}),
            ...(meta.stage ? { stage: meta.stage } : {}),
            ...(meta.companyType ? { companyType: meta.companyType } : {}),
            ...(meta.creditCode ? { creditCode: meta.creditCode } : {}),
            ...(meta.logo ? { logo: meta.logo } : {}),
            ...(meta.welfareList ? { welfareList: meta.welfareList } : {})
          })
        }
      } else {
        throw createErr
      }
    }
  }

  if (savedCompanyId) {
    await syncSourceCompanyToCanonical(prisma, savedCompanyId).catch((err) => {
      console.error('[processDefaultCompany] syncSourceCompanyToCanonical error:', err)
    })
  }
}
