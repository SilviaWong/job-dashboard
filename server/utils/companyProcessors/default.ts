import { type CompanyProcessor, buildCompanyProfileUpdate, safeUpdateCompany, findExistingCompanyOnConflict } from './types'
import { syncSourceCompanyToCanonical } from '../canonicalCompany'
import { extractPlatformCompanyProfile, standardizePlatform } from '../parsers'

export const processDefaultCompany: CompanyProcessor = async (company, platform, prisma) => {
  let cName = company.companyName || company['公司名称'] || ''
  const cFullName = company.companyFullName || company['公司全称'] || cName
  const companyId = company.companyId || company['公司ID'] || ''
  const rawData = company.rawData || company
  const standardizedPlatform = standardizePlatform(platform)
  const meta = extractPlatformCompanyProfile(standardizedPlatform, null, rawData || company, null)

  cName = String(cName).trim()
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
      ...buildCompanyProfileUpdate(meta, existingCompany, false)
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
          ...buildCompanyProfileUpdate(meta, null, false)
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
            ...buildCompanyProfileUpdate(meta, newlyCreated, false)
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
