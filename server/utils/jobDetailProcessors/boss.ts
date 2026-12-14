import { getPrisma } from '#prisma'
import { JobStatus } from '../../../utils/enums'
import { cleanCompanyName, upsertCompanyFromDetail } from '../companyProcessors/types'
import { extractPlatformJobDetailPatch, buildJobDetailUpdateFields } from '../parsers'

/**
 * 处理并持久化从【Boss直聘】平台同步过来的职位详情数据
 * 
 * 核心逻辑与数据流设计：
 * 1. 提取并校验职位关键信息（jobId、职位名称、公司名称、公司全称、招聘状态等）；
 * 2. 异常页面与失效状态诊断：
 *    - 若职位名称、公司名称、公司全称皆为空，判定为失效/下架页面；
 *    - 若属于失效页面，读取旧数据并更新状态为“职位已失效”，避免脏数据覆盖有效内容。
 * 3. 持久化至 JobDetail 表（upsert 操作）；
 * 4. 跨表双向联动更新：
 *    - 同步更新 Job 表的 `companyFullName`；
 *    - 职位失效/下架时，同步更新 Job 表状态为 `JobStatus.EXPIRED`；
 *    - 如果包含有效的 `companyId` 与 `companyFullName`，同步更新 Company 表对应公司的企业全称。
 * 
 * @param detail 从 Boss直聘 详情页抓取的原始职位详情数据对象
 * @param rawPlatform 平台名称或标识（如 'boss' 或 'Boss直聘'）
 * @param prisma Prisma 数据库客户端实例
 */
export async function processBossJobDetail(detail: any, rawPlatform: string, prisma: ReturnType<typeof getPrisma>) {

  // =========================================================================
  // 第一步：提取并校验关键字段（jobId、职位名、公司全称、招聘状态等）
  // =========================================================================
  let jobId = detail['职位ID'] || ''

  if (!jobId) {
    console.warn('[Boss Job Detail Processor] 无法在详情数据中找到 jobId:', detail)
    return
  }

  const jobTitle = detail['职位名称'] || ''
  const companyName = cleanCompanyName(detail['公司名称'] || '')
  const companyFullName = cleanCompanyName(detail['公司全称'] || '')
  const jobStatus = detail['招聘状态'] || ''

  // 判断是否为异常/已下架页面：若职位名称、公司名称、公司全称均为空，说明页面已关闭或失效
  const isInvalidPage = !companyFullName && !jobTitle && !companyName

  let stringifiedData = JSON.stringify(detail)
  const createdAt = new Date()
  const updatedAt = new Date()

  // =========================================================================
  // 第二步：处理失效页面逻辑（保留原有详情内容，仅标记状态为失效）
  // =========================================================================
  if (isInvalidPage) {
    const existingDetail = await prisma.jobDetail.findUnique({
      where: {
        jobId_platform: {
          jobId: String(jobId),
          platform: 'Boss直聘'
        }
      }
    })

    if (existingDetail && existingDetail.rawData) {
      try {
        const parsedOldData = JSON.parse(existingDetail.rawData)
        parsedOldData['招聘状态'] = '职位已失效'
        stringifiedData = JSON.stringify(parsedOldData)
      } catch (e) {
        console.error('[Boss Job Detail Processor] 解析旧 rawData 失败, jobId:', jobId)
        detail['招聘状态'] = '职位已失效'
        stringifiedData = JSON.stringify(detail)
      }
    } else {
      detail['招聘状态'] = '职位已失效'
      stringifiedData = JSON.stringify(detail)
    }
  }

  // =========================================================================
  // 第三步：持久化至 JobDetail 表（upsert 写入）
  // =========================================================================
  const result = await prisma.jobDetail.upsert({
    where: {
      jobId_platform: {
        jobId: String(jobId),
        platform: 'Boss直聘'
      }
    },
    update: {
      rawData: stringifiedData,
      updatedAt: updatedAt
    },
    create: {
      jobId: String(jobId),
      platform: 'Boss直聘',
      rawData: stringifiedData,
      createdAt: createdAt,
      updatedAt: updatedAt
    }
  })

  // =========================================================================
  // 第四步：联动更新 Job 职位表中的全部结构化字段（含地址/技能/福利/HR活跃/薪资/经验/详情标记）
  // =========================================================================
  const detailPatch = extractPlatformJobDetailPatch('Boss直聘', detail)

  const existingTargetJob = await prisma.job.findFirst({
    where: { jobId: String(jobId), platform: 'Boss直聘' },
    select: { id: true, isHeadhunter: true }
  })

  const isExpired = isInvalidPage || jobStatus === '职位已关闭' || jobStatus === '职位已失效' || jobStatus === '职位已下线' || jobStatus === '停止招聘'

  const jobUpdateData: any = {
    ...buildJobDetailUpdateFields(detailPatch, updatedAt),
    updatedAt: updatedAt,
    lastCheckedAt: updatedAt
  }
  if (!isExpired) {
    jobUpdateData.lastSeen = updatedAt
  } else {
    jobUpdateData.status = JobStatus.EXPIRED
  }
  if (companyFullName && !existingTargetJob?.isHeadhunter) {
    jobUpdateData.companyFullName = companyFullName
  }

  await prisma.job.updateMany({
    where: { jobId: String(jobId), platform: 'Boss直聘' },
    data: jobUpdateData
  })

  // 4.3 若抓取到有效职位描述，同步清洗并写入 JobDetailPayload 冷数据表
  if (detailPatch.jobDesc || detailPatch.jobUrl) {
    try {
      const targetJob = existingTargetJob || await prisma.job.findFirst({
        where: { jobId: String(jobId), platform: 'Boss直聘' },
        select: { id: true }
      })
      if (targetJob) {
        await prisma.jobDetailPayload.upsert({
          where: { jobRecordId: targetJob.id },
          update: {
            ...(detailPatch.jobDesc ? { jobDesc: detailPatch.jobDesc } : {}),
            ...(detailPatch.jobUrl ? { jobUrl: detailPatch.jobUrl } : {})
          },
          create: {
            jobRecordId: targetJob.id,
            jobDesc: detailPatch.jobDesc || null,
            jobUrl: detailPatch.jobUrl || null
          }
        })
      }
    } catch (e) {
      console.error('[Boss Job Detail Processor] 同步更新 JobDetailPayload 异常:', e)
    }
  }

  // =========================================================================
  // 第五步：联动更新 Company 企业表（存储 rawData3 与补齐结构化字段）
  // =========================================================================
  const companyId = detail['公司ID']
  if (companyName || companyFullName || companyId) {
    try {
      await upsertCompanyFromDetail(prisma, {
        companyName: companyName,
        companyFullName: companyFullName,
        companyId: companyId,
        platform: 'Boss直聘',
        detailRaw: detail.companyCard || detail
      })
    } catch (e) {
      console.error('[Boss Job Detail Processor] 同步更新 Company 异常:', e)
    }
  }

  return {
    ...result,
    isExpired
  }
}

