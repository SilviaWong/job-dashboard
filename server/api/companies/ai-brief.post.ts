import { getPrisma } from '#prisma'
import { resolveAiRequest } from '../../utils/aiCaller'

const SYSTEM_PROMPT = `你是一位资深职业顾问与企业背调分析师。请基于求职者提供的【企业工商/规模信息】和【该公司在招/历史职位汇总】，输出一份精炼、可直接用于面试准备的《企业全景调研简报》。

请严格按以下 4 个部分输出（Markdown 格式，简洁有条理，不要空话套话）：
1. **业务与团队用人意图推测**：结合它在招的多个岗位（职位名称、职责、技能栈），反推该公司/团队目前在推进什么重点项目、处于扩张还是补位阶段。
2. **面试前必看调研重点**：建议候选人重点体验哪些产品模块、关注哪些行业竞品或技术方向。
3. **潜在风险与避坑提示**：指出需要核实的风险点（如职位长期挂牌、外包/代招特征、技能要求过泛、薪资跨度过大等；若信息正常也给出常规核实建议）。
4. **定制反问清单（3~5条）**：给出可以直接在面试末尾向面试官/HR 提问的高情商、有信息量的问题。`

export default defineEventHandler(async (event) => {
  const prisma = getPrisma(event)
  const body = await readBody(event)
  const companyName = (body?.companyName || '').trim()

  if (!companyName) {
    return { success: false, error: '缺少 companyName' }
  }

  try {
    const settings = await prisma.aiSettings.findUnique({
      where: { id: 'default' }
    })

    if (!settings || !settings.activeProfileId || !settings.profiles) {
      return { success: false, error: '请先在 AI 智能配置中完成 API 配置' }
    }

    const profiles = JSON.parse(settings.profiles)
    const activeProfile = profiles.find((p: any) => p.id === settings.activeProfileId)
    if (!activeProfile || !activeProfile.url || !activeProfile.key || !activeProfile.model) {
      return { success: false, error: '当前激活的大模型配置不完整' }
    }

    // 整理企业背景与职位摘要（最多取前 15 个代表性岗位，避免上下文过长）
    const companyInfo = body.companyInfo || {}
    const jobs: any[] = Array.isArray(body.jobs) ? body.jobs.slice(0, 15) : []

    const jobLines = jobs.map((j, idx) => {
      const desc = (j.jobDesc || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 260)
      const statusTag = j.status === 'expired' ? '[已失效]' : '[在招]'
      const skills = Array.isArray(j.skills) ? j.skills.slice(0, 6).join('/') : ''
      return `${idx + 1}. ${statusTag} ${j.title || ''} | ${j.salary || ''} | ${j.city || ''} | 技能:${skills}\n   摘要: ${desc || '无'}`
    }).join('\n')

    const userPrompt = `
=== 目标企业基本信息 ===
企业名称：${companyInfo.companyFullName || companyName}
所属行业：${companyInfo.industry || '未知'}
人员规模：${companyInfo.scale || '未知'}
融资阶段：${companyInfo.stage || '未知'}
企业性质：${companyInfo.companyType || '未知'}
办公地址：${companyInfo.address || '未知'}
企业简介：${companyInfo.description ? String(companyInfo.description).slice(0, 300) : '未知'}
是否猎头/代招：${companyInfo.isAgency ? '是' : '否'}

=== 该企业近期的岗位汇总（共 ${body.totalJobsCount || jobs.length} 岗，展示前 ${jobs.length} 岗） ===
${jobLines || '暂无详细岗位信息'}
`

    const { finalUrl, headers, reqBody } = resolveAiRequest(activeProfile, SYSTEM_PROMPT, userPrompt, 2048)
    const response = await fetch(finalUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(reqBody)
    })

    if (!response.ok) {
      const errorText = await response.text()
      return { success: false, error: `${response.status} ${response.statusText}: ${errorText}` }
    }

    const data = await response.json()
    const { content: briefText } = extractAiResponse(data)

    if (!briefText) {
      return { success: false, error: 'AI 返回内容为空' }
    }

    const canonicalId = (body?.canonicalId || '').trim() || null
    let targetNoteKey = companyName
    if (canonicalId) {
      const existingByCanonical = await prisma.companyNote.findFirst({
        where: { canonicalId },
        select: { companyName: true }
      })
      if (existingByCanonical?.companyName) {
        targetNoteKey = existingByCanonical.companyName
      }
    }

    await prisma.companyNote.upsert({
      where: { companyName: targetNoteKey },
      update: {
        aiBrief: briefText,
        ...(canonicalId ? { canonicalId } : {})
      },
      create: {
        companyName: targetNoteKey,
        canonicalId,
        businessModel: '',
        riskChecklist: '{}',
        interviewPrep: '',
        offerNotes: '',
        aiBrief: briefText
      }
    })

    return {
      success: true,
      data: { aiBrief: briefText }
    }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
})
