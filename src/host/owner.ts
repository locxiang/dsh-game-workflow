/**
 * Owner decision tool: the only bridge from conversation to user-authorised
 * workflow actions.
 *
 * The agent can prepare drafts and ask for a decision, but this tool itself
 * displays a real choice card through DSH's user-questions service. The workflow
 * action runs only when the human explicitly selects the approving option in
 * that card. A skipped or free-form answer is never treated as consent.
 */

import { WorkflowError } from '../workflow/errors'
import type { WorkflowService } from '../workflow/service'
import { parseStyleFrameRow } from '../workflow/studio'
import type { FeaturePacket, FieldView, ProjectView, StageView, StudioStackCandidate } from '../shared/contract'

const ACTIONS = [
  'approve_work_order', 'pass_gate', 'archive_work_order', 'playtest_decision', 'reopen_stage',
  'choose_stack', 'choose_style', 'slice_decision', 'feature_design_review', 'feature_playtest_review',
  'confirm_release',
] as const
type DecisionAction = typeof ACTIONS[number]

const DESIGN_APPROVE = '通过设计，允许开始实现（推荐）'
const DESIGN_CHANGE = '需要修改，我来告诉你改什么'
const PLAYTEST_ACCEPT = '验收通过（推荐）'
const PLAYTEST_REWORK = '退回返工，保留设计'
const PLAYTEST_REDESIGN = '退回重新设计'

// DSH's choice card submits the selected label with a trailing recommendation
// suffix removed (see its `parseRecommendedLabel`). Compare the same way here:
// real clicks must not be mistaken for a refusal just because we marked the
// option “(推荐)”.
const RECOMMENDATION_SUFFIX = /\s*(?:\((?:recommended|推荐)\)|（(?:recommended|推荐)）)\s*$/i

function optionValue(label: string): string {
  return label.replace(RECOMMENDATION_SUFFIX, '')
}

function hasSelected(selected: readonly string[], label: string | null | undefined): boolean {
  if (!label) return false
  const expected = optionValue(label)
  return expected.length > 0 && selected.some((value) => optionValue(String(value)) === expected)
}

const TOOL_DESCRIPTION = [
  'Ask the owner to make a workflow decision in the conversation. The plugin shows a real choice card through DSH and performs the action only if the human selects the approving option; you never receive permission from a skipped/cancelled answer or from your own assumptions.',
  'DEFAULT feature flow: after feature_review submits a complete design, call feature_design_review with feature_id so the owner can approve design or request changes; after feature_submit delivers a build with real checks, call feature_playtest_review so the owner can accept, rework (keep design) or redesign. If the owner wants changes or rework, pass their concrete feedback as note; without note, selecting change/rework returns feedback_needed and nothing changes, so talk to the user first. Never approve a design or accept a feature on the owner behalf.',
  'Release: once every planned feature is accepted and the owner has tried the complete build, call confirm_release so the owner can confirm or hold publishing. It never auto-releases and does not add new scope.',
  'Legacy/advanced flows: approve_work_order for a classic or Studio work order; pass_gate for a classic stage gate; archive_work_order for a completed G6 batch; playtest_decision at G5 for lock/rework/stop; reopen_stage to send a classic stage back. In Studio G1 choose_stack lets the owner pick one of the director’s proposed tech candidates after discovery; G2 choose_style lets the owner pick a real style frame; G3/G4 slice_decision accepts or returns a thin slice. Do not push these old steps on a project using feature packets unless the user asks to use them.',
  'Before calling, ensure the draft/deliverable is complete and the card explains the consequence in plain language. After the tool returns, act only on the real owner choice. Never claim a design was approved, a feature accepted, a gate passed or a batch archived unless the tool returned that outcome.',
].join(' ')

interface OwnerQuestionOption {
  label: string
  description: string
}

interface OwnerQuestion {
  id: string
  header: string
  question: string
  detail?: string
  options: OwnerQuestionOption[]
}

function resolveCwd(ctx: any, exec: any): string | undefined {
  try {
    const wd = ctx.get?.('workingDirectory')
    const value = wd && exec?.agent ? wd.get(exec.agent) : undefined
    return typeof value === 'string' ? value : undefined
  } catch {
    return undefined
  }
}

function stageOf(project: ProjectView, stageId: string): StageView | undefined {
  return project.stages.find((stage) => stage.id === stageId)
}

function fullStage(project: ProjectView): StageView {
  const stage = project.currentStage === 'done' ? undefined : stageOf(project, project.currentStage)
  if (!stage) throw new WorkflowError('ALREADY_COMPLETED', '所有阶段都已完成，没有待拍板的事项')
  return stage
}

function fieldValue(field: FieldView): string {
  if (Array.isArray(field.value)) {
    return field.value
      .map((row) => `${String(row?.a ?? '').trim()}${String(row?.b ?? '').trim() ? ` — ${String(row?.b ?? '').trim()}` : ''}`)
      .filter(Boolean).join('；')
  }
  if (field.type === 'choice') return field.options.find((option) => option.value === field.value)?.label || String(field.value ?? '').trim()
  return String(field.value ?? '').trim()
}

function incompleteRequired(stage: StageView, ignore: string[] = []): string[] {
  return stage.fields
    .filter((field) => field.required && !ignore.includes(field.key) && !fieldValue(field))
    .map((field) => field.label)
}

function checkFreeBlockers(stage: StageView): string[] {
  return stage.readiness.blockingReasons.filter((reason) => !reason.startsWith('还有过关检查未确认'))
}

function nextTitle(project: ProjectView, stage: StageView): string | null {
  const next = project.nextStage ? project.stages.find((item) => item.id === project.nextStage) : undefined
  return next ? `${next.id} ${next.title}` : null
}

function styleLabel(index: number, label: string): string {
  return `风格 ${String.fromCharCode(65 + index)} · ${label.slice(0, 48)}`
}

function stackOptionLabel(candidate: StudioStackCandidate): string {
  return `技术路线：${candidate.label}${candidate.recommended ? '（推荐）' : ''}`
}


function featureById(project: ProjectView, id: unknown): FeaturePacket | undefined {
  const key = typeof id === 'string' ? id.trim() : ''
  return project.production?.features.find((item) => item.id === key)
}

function makeFeatureQuestion(
  action: 'feature_design_review' | 'feature_playtest_review',
  project: ProjectView,
  args: any,
  summary: string,
): { question: OwnerQuestion; approveLabel: string | null; secondLabel: string | null; detail: string } | null {
  const feature = featureById(project, args?.feature_id)
  if (!feature) return null
  const note = cleanSummary(args?.note)
  const parts: string[] = []
  if (summary) parts.push(summary)
  const section = (title: string, value: string, max = 900): void => {
    if (value) parts.push(`**${title}**\n\n${value.length > max ? `${value.slice(0, max)}…` : value}`)
  }
  if (action === 'feature_design_review') {
    section('一句话结果', feature.summary, 300)
    section('玩家要做什么、为什么好玩', feature.experienceGoal)
    section('规则、数值与边界', feature.rules)
    section('内容与素材清单', feature.content)
    section('界面与操作流程', feature.uiFlow)
    section('数据、模块与依赖', feature.technical)
    section('美术与音频需求', feature.artNeeds)
    section('你怎样验收', feature.acceptance)
    section('亲手试玩步骤', feature.playtestSteps)
    section('本包明确不做', feature.outOfScope, 400)
    if (note) parts.push(`**你上次的修改意见（确认后生效）**\n\n${note}`)
    return {
      detail: parts.join('\n\n').slice(0, 5200),
      approveLabel: DESIGN_APPROVE,
      secondLabel: DESIGN_CHANGE,
      question: {
        id: 'owner-feature-design',
        header: '设计工坊 · 你的游戏由你定稿',
        question: `${feature.id}「${feature.title}」的设计草案准备好了，完整版也在右侧「游戏进度」。${note ? `你提出的修改意见是：“${note}”。点击“${DESIGN_CHANGE}”会把它退回给 AI 改，点击“${DESIGN_APPROVE.replace('（推荐）', '')}”会忽略这条意见并定稿。` : '看过之后，这个方向是你想做的吗？通过后 AI 才能开始实现；需要修改就先选“需要修改”，再在对话里说清想改什么，AI 会改好重新请你确认。'}`,
        options: [
          { label: DESIGN_APPROVE, description: '锁定这一版设计，AI 可以开始实现；实现完成后还会单独请你亲手试玩验收。' },
          { label: DESIGN_CHANGE, description: note ? `退回修改：${note}` : '先不定稿；在对话里告诉 AI 你想改什么，AI 改完会再次请你确认。' },
        ],
      },
    }
  }
  if (feature.status !== 'playtest') return null
  section('这一包交了什么', feature.delivery?.summary || '尚无交付摘要', 1600)
  section('自动检查结果', feature.delivery?.checks || '尚未记录', 1000)
  section('改动文件', feature.delivery?.files || '未记录', 600)
  section('你怎样验收', feature.acceptance)
  section('亲手试玩步骤', feature.playtestSteps)
  if (note) parts.push(`**你的退回意见（确认后生效）**\n\n${note}`)
  return {
    detail: parts.join('\n\n').slice(0, 6000),
    approveLabel: PLAYTEST_ACCEPT,
    secondLabel: PLAYTEST_REWORK,
    question: {
      id: 'owner-feature-playtest',
      header: '试玩验收 · 你的游戏你说了算',
      question: `${feature.id}「${feature.title}」做完了，请你亲手试玩。${note ? `你提出的反馈是：“${note}”。选择“${PLAYTEST_REWORK}”或“${PLAYTEST_REDESIGN}”会按这条意见退回。` : '玩过之后，这包能通过吗？可以验收通过、退回返工（设计不变），或退回重新设计；不满意就选退回，再告诉 AI 具体哪里不好。'}`,
      options: [
        { label: PLAYTEST_ACCEPT, description: note ? '忽略这条退回意见，直接验收通过。' : '你已亲手试玩并接受这一包；它才算完成。' },
        { label: PLAYTEST_REWORK, description: note ? `保留设计，按这条意见返工：${note}` : '设计不推翻；在对话里说清问题或复现步骤，AI 修好后再交给你验收。' },
        { label: PLAYTEST_REDESIGN, description: note ? `退回重写设计：${note}` : '如果方向本身不对，就退回设计工坊，AI 改完设计后重新请你拍板。' },
      ],
    },
  }
}

function makeQuestion(action: DecisionAction, project: ProjectView, summary: string, args: any = {}): {
  question: OwnerQuestion
  approveLabel: string | null
  secondLabel: string | null
  detail: string
} {
  if (action === 'confirm_release') {
    const planned = (project.production?.features ?? []).filter((item) => item.status !== 'parked')
    const accepted = planned.filter((item) => item.status === 'accepted').length
    return {
      detail: [summary, `**发布范围**\n\n计划中的 ${planned.length} 个功能包已全部由你验收（${accepted}/${planned.length}）。`].filter(Boolean).join('\n\n').slice(0, 5000),
      approveLabel: '确认发布（推荐）',
      secondLabel: '先不发布',
      question: {
        id: 'owner-confirm-release',
        header: '发布确认 · 只有你能决定',
        question: `计划中的 ${planned.length} 个功能包都已验收。要确认这个版本作为发布候选吗？确认后项目标记为完成；不确定就先自己完整试玩一局再决定。`,
        options: [
          { label: '确认发布（推荐）', description: '把当前已验收版本标记为发布候选，保存完成状态。' },
          { label: '先不发布', description: '项目保持未发布，你可以继续试玩、补需求或调整。' },
        ],
      },
    }
  }
  if (action === 'feature_design_review' || action === 'feature_playtest_review') {
    const featureQuestion = makeFeatureQuestion(action, project, args, summary)
    if (!featureQuestion) {
      throw new WorkflowError('FEATURE_NOT_FOUND', `找不到可验收的功能包 ${String(args?.feature_id ?? '')}`)
    }
    return featureQuestion
  }
  const stage = fullStage(project)
  const next = nextTitle(project, stage)
  const context = ''
  const detailParts: string[] = []
  if (summary) detailParts.push(summary)
  const fieldText = (key: string): string => {
    const field = stage.fields.find((item) => item.key === key)
    return field ? fieldValue(field) : ''
  }
  if (action === 'approve_work_order' || action === 'archive_work_order') {
    const goal = fieldText('goal')
    const acceptance = fieldText('acceptance')
    if (goal) detailParts.push(`**这一单要的结果**\n\n${goal}`)
    if (acceptance) detailParts.push(`**你怎样验收**\n\n${acceptance}`)
  }
  if (action === 'pass_gate' && stage.report) {
    detailParts.push(`**AI 的交付摘要**\n\n${stage.report.summary}`)
    if (stage.report.checks) detailParts.push(`**自动检查（原始结果）**\n\n${stage.report.checks}`)
    if (stage.report.risks) detailParts.push(`**AI 报的未决风险**\n\n${stage.report.risks}`)
  }
  if (action === 'playtest_decision') {
    const rounds = fieldText('rounds')
    const notes = fieldText('notes')
    if (rounds) detailParts.push(`**试玩记录**\n\n${rounds}`)
    if (notes) detailParts.push(`**和导演聊到的感受**\n\n${notes}`)
  }
  if (action === 'choose_style') {
    const g2 = stageOf(project, 'G2')
    const rows = parseStyleFrameRow(g2?.fields?.find((field) => field.key === 'styleFrames')?.value)
    return {
      detail: detailParts.join('\n\n'),
      approveLabel: null,
      secondLabel: null,
      question: {
        id: 'owner-choose-style',
        header: '游戏审美 · 由你看图选',
        question: `请打开右侧「游戏进度」看这几张真实风格帧，再选你最想让游戏走的方向。每案应是同一题、同一完成度；AI 不能替你选，选错不丢项目，之后可重新请你看。`,
        options: rows.map((frame, index) => ({
          label: styleLabel(index, frame.label),
          description: `按此真实风格帧作为之后实现与验看的视觉基准${frame.path ? ` · ${frame.path}` : ''}`,
        })),
      },
    }
  }
  if (action === 'choose_stack') {
    const proposal = project.studio?.discovery?.proposal
    if (!proposal) throw new WorkflowError('STACK_PROPOSAL_REQUIRED', '导演还没有结合开局访谈提出技术候选，不能请用户选栈')
    const lines = proposal.candidates.map((candidate) => {
      const parts = [`- **${candidate.label}**${candidate.recommended ? '（AI 推荐）' : ''}：${candidate.reason}`]
      if (candidate.components.length) parts.push(`  可复用框架/组件：${candidate.components.join('、')}`)
      parts.push(`  代价与边界：${candidate.tradeoff}`)
      return parts.join('\n')
    })
    if (proposal.rationale) detailParts.push(`**结合你的开局回答**\n\n${proposal.rationale}`)
    detailParts.push(`**技术候选与取舍**\n\n${lines.join('\n\n')}`)
    return {
      detail: detailParts.join('\n\n'),
      approveLabel: null,
      secondLabel: null,
      question: {
        id: 'owner-choose-stack',
        header: '开局定路线 · 技术栈由你选',
        question: '先不写代码，也不用立刻答应。下面每个候选都写了适合这款游戏的理由、能复用的框架组件和真实代价。你更想走哪条技术路线？也可以选最接近你的偏好，再在对话里告诉 AI 想怎么调整。',
        options: proposal.candidates.map((candidate) => ({
          label: stackOptionLabel(candidate),
          description: `${candidate.reason}${candidate.components.length ? ` 可复用：${candidate.components.join('、')}。` : ''}代价：${candidate.tradeoff}`,
        })),
      },
    }
  }
  if (action === 'slice_decision') {
    const slice = project.studio?.slices.find((item) => item.id === project.studio?.activeSliceId)
    const report = stage.report
    if (report) {
      detailParts.push(`**这一片交了什么**\n\n${report.summary}`)
      if (report.checks) detailParts.push(`**原始检查结果**\n\n${report.checks}`)
      if (report.risks) detailParts.push(`**未决风险**\n\n${report.risks}`)
    }
    return {
      detail: detailParts.join('\n\n'),
      approveLabel: '通过这一片（推荐）',
      secondLabel: '退回这一片返工，重做一轮',
      question: {
        id: 'owner-slice-decision',
        header: 'Studio · 这一片由你验收',
        question: `切片 ${slice?.id ?? ''}「${slice?.title ?? ''}」做完了。你亲手试玩/查看后，这一片能通过吗？通过会进入下一片；退回会保留旧工单证据并生成新工作单（需要重新批准）。若想具体说哪里不好，先选或在对话里告诉导演。`,
        options: [
          { label: '通过这一片（推荐）', description: '接受当前切片增量，关联需求变为已完成；最后一片通过后才确认进入 G5。' },
          { label: '退回这一片返工，重做一轮', description: '不清空历史，不自动开工；生成新的返工工作单，听你的具体反馈后再修改。' },
        ],
      },
    }
  }
  const detail = detailParts.join('\n\n').slice(0, 1700)
  if (action === 'approve_work_order') {
    const id = stage.workOrderId ?? '当前工作单'
    const titleField = stage.fields.find((field) => field.key === 'workOrderTitle')
    const title = (titleField ? fieldValue(titleField) : '') || '当前工作单'
    return {
      detail,
      approveLabel: '批准，开始实现（推荐）',
      secondLabel: '先不批准，继续聊',
      question: {
        id: 'owner-work-order',
        header: '游戏流程 · 由你决定',
        question: `批准《${title}》（${id}），让 AI 导演开工吗？批准后 AI 才能开始带队实现；工作单内容有变化，之前的批准和报告会自动失效。${context}`,
        options: [
          { label: '批准，开始实现（推荐）', description: '按当前这份工作单执行；AI 会先登记计划，再复用常驻角色分波实现。' },
          { label: '先不批准，继续聊', description: '不开始实现，回到对话调整范围、做法或分工。' },
        ],
      },
    }
  }
  if (action === 'pass_gate') {
    const target = next ? `进入 ${next}` : '完成全部阶段'
    const question = `你确认 ${stage.id} ${stage.title} 已达到你的过关标准了吗？确认后本阶段会锁定并${target}；这次选择只由你做出。${context}`
    return {
      detail,
      approveLabel: `确认通过，${target}（推荐）`,
      secondLabel: '先不通过，继续修改',
      question: {
        id: 'owner-pass-gate',
        header: '游戏流程 · 由你拍板',
        question,
        options: [
          { label: `确认通过，${target}（推荐）`, description: '插件会把你确认的这次拍板写进状态并继续下一阶段；之后要返工需要由你决定回炉。' },
          { label: '先不通过，继续修改', description: '保持当前阶段，继续和 AI 导演讨论或试玩。' },
        ],
      },
    }
  }
  if (action === 'archive_work_order') {
    return {
      detail,
      approveLabel: '归档本批，继续下一批（推荐）',
      secondLabel: '先不归档，继续检查',
      question: {
        id: 'owner-archive-batch',
        header: '游戏流程 · G6 分批',
        question: `把 G6 当前这批（${stage.workOrderId ?? '未编号'}）归档吗？归档会清空当前批次槽位，方便开始下一批风格帧、内容或美术替换。${context}`,
        options: [
          { label: '归档本批，继续下一批（推荐）', description: '保留这一批的工作单、报告和计划，当前批次变为空白。G6 全部检查通过后再过门。' },
          { label: '先不归档，继续检查', description: '保留当前批次，继续修改或验收。' },
        ],
      },
    }
  }
  if (action === 'playtest_decision') {
    return {
      detail,
      approveLabel: '锁定循环，进入 G6（推荐）',
      secondLabel: '回炉 G4，再改一轮',
      question: {
        id: 'owner-playtest-decision',
        header: '游戏流程 · G5 试玩拍板',
        question: `请用你刚刚亲手试玩的感受做最终决定。核心循环值得继续吗？这个选择只属于你，AI 不能代选。${context}`,
        options: [
          { label: '锁定循环，进入 G6（推荐）', description: '机制冻结并进入内容/美术量产；之后只通过数值、内容和表现增强。' },
          { label: '回炉 G4，再改一轮', description: '方向可能成立但阻断、反馈、节奏或数值还要改；退回 G4 修改后再试玩。' },
          { label: '先停在这里', description: '觉得核心循环不成立或不想继续投入；保留当前项目，不进入量产。' },
          { label: '我还没玩完，稍后决定', description: '不做任何决定，继续保留在 G5。' },
        ],
      },
    }
  }
  const previous = project.reopenTarget ? stageOf(project, project.reopenTarget) : undefined
  return {
    detail,
    approveLabel: previous ? `退回 ${previous.id} ${previous.title} 重做` : null,
    secondLabel: '先不退，留在当前阶段',
    question: {
      id: 'owner-reopen-stage',
      header: '游戏流程 · 返工确认',
      question: previous
        ? `要退回 ${previous.id} ${previous.title} 重做吗？当前阶段的检查、批准和报告会清除；上一阶段保留草稿但需要重新确认。${context}`
        : `当前阶段没有可退回的上一阶段。${context}`,
      options: previous ? [
        { label: '先不退，留在当前阶段', description: '保留当前阶段状态，继续通过对话或试玩推进。' },
        { label: `退回 ${previous.id} ${previous.title} 重做`, description: '回到紧邻的上一阶段，保留草稿，重新确认过关。' },
      ] : [
        { label: '知道了', description: '当前阶段不能退回。' },
      ],
    },
  }
}

function validateBeforeAsk(action: DecisionAction, project: ProjectView, args: any = {}): void {
  if (action === 'confirm_release') {
    const planned = (project.production?.features ?? []).filter((item) => item.status !== 'parked')
    if (planned.length === 0) throw new WorkflowError('RELEASE_BLOCKED', '还没有计划中的功能包可以发布。')
    const unfinished = planned.filter((item) => item.status !== 'accepted')
    if (unfinished.length > 0) {
      throw new WorkflowError('RELEASE_BLOCKED', `这些功能包还没由用户验收：${unfinished.map((item) => `${item.id}（${item.status}）`).join('、')}；不能请用户确认发布。`)
    }
    if (project.completed || project.currentStage === 'done') {
      throw new WorkflowError('ALREADY_RELEASED', '项目已经标记为发布候选/完成，不要重复请用户确认发布。')
    }
    return
  }
  if (action === 'feature_design_review' || action === 'feature_playtest_review') {
    const feature = featureById(project, args?.feature_id)
    if (!feature) throw new WorkflowError('FEATURE_NOT_FOUND', `找不到功能包 ${String(args?.feature_id ?? '')}；先看 status.production.features`)
    if (action === 'feature_design_review' && feature.status !== 'design_review') {
      throw new WorkflowError('FEATURE_STATE', `${feature.id} 当前不在“等用户拍板设计”状态，请先用 feature_review 提交完整设计。`)
    }
    if (action === 'feature_playtest_review' && feature.status !== 'playtest') {
      throw new WorkflowError('FEATURE_STATE', `${feature.id} 当前不在“等用户亲手试玩”状态，请先用 feature_submit 提交实现与检查结果。`)
    }
    return
  }
  const stage = fullStage(project)
  if (action === 'approve_work_order') {
    if (!stage.workOrder) throw new WorkflowError('NOT_WORK_ORDER', '当前阶段不是工作单阶段，不需要批准工作单')
    if (stage.approved) throw new WorkflowError('ALREADY_APPROVED', '这份工作单已经由用户批准；请先 submit_plan，不要重复请用户批准')
    const missing = incompleteRequired(stage)
    if (missing.length > 0) throw new WorkflowError('FIELDS_INCOMPLETE', `工作单还没准备好，请先用 update_fields 补齐：${missing.join('、')}`)
    return
  }
  if (action === 'pass_gate') {
    if (stage.id === 'G0') throw new WorkflowError('AUTO_STAGE', 'G0 由插件自动完成，不需要拍板')
    if (stage.id === 'G5') throw new WorkflowError('PLAYTEST_DECISION_REQUIRED', 'G5 必须由用户选择锁定、回炉或停止，请用 playtest_decision')
    const remaining = checkFreeBlockers(stage)
    if (remaining.length > 0) throw new WorkflowError('GATE_BLOCKED', `现在还不能请用户拍板：${remaining.join('；')}`)
    return
  }
  if (action === 'archive_work_order') {
    if (stage.id !== 'G6') throw new WorkflowError('NOT_G6', '只有 G6 内容与美术量产支持分批归档')
    if (!stage.workOrderId || !stage.approved) throw new WorkflowError('NOT_APPROVED', '当前 G6 批次还没有批准，不能归档')
    if (!stage.report?.teamSummary) throw new WorkflowError('NO_TEAM_REPORT', '当前 G6 批次还没有带团队摘要的报告，不能归档')
    const missing = incompleteRequired(stage)
    if (missing.length > 0) throw new WorkflowError('FIELDS_INCOMPLETE', `当前工作单还没填完整：${missing.join('、')}`)
    return
  }
  if (action === 'playtest_decision') {
    if (stage.id !== 'G5') throw new WorkflowError('NOT_PLAYTEST', '只有 G5 试玩锁循环阶段需要这个拍板')
    const missing = incompleteRequired(stage, ['decision'])
    if (missing.length > 0) throw new WorkflowError('FIELDS_INCOMPLETE', `请先和用户整理真实试玩记录，再用 update_fields 写入：${missing.join('、')}`)
    return
  }
  if (action === 'reopen_stage') {
    if (!project.reopenTarget) throw new WorkflowError('CANNOT_REOPEN', '当前阶段没有可退回的上一阶段')
  }
  if (action === 'choose_style') {
    if (!project.studio) throw new WorkflowError('NOT_STUDIO', '这不是 Studio 项目，没有看图选风格流程')
    if (stage.id !== 'G2' || stage.passedAt) throw new WorkflowError('STYLE_LOCKED', '只有尚未过门的 Studio G2 可以让用户选风格')
    const rows = parseStyleFrameRow(stage.fields.find((field) => field.key === 'styleFrames')?.value)
    if (rows.length < 2) throw new WorkflowError('STYLE_FRAMES_INCOMPLETE', '请先在 G2.styleFrames 准备至少 2 张真实风格图，再请用户看图选择')
    if (rows.some((frame) => !frame.label || !frame.path)) throw new WorkflowError('STYLE_FRAME_INCOMPLETE', '每张风格帧都要有名称和真实图片路径，才能请用户选择')
  }
  if (action === 'choose_stack') {
    if (!project.studio) throw new WorkflowError('NOT_STUDIO', '这不是 Studio 项目，没有开局技术选择')
    if (stage.id !== 'G1' || stage.passedAt) throw new WorkflowError('STACK_LOCKED', '只有尚未通过的方向阶段 G1 可以让用户选择开局技术路线')
    const discovery = project.studio.discovery
    if (!discovery?.completedAt) throw new WorkflowError('DISCOVERY_REQUIRED', '开局问题还没问完，先把参考体验、2D/2.5D/3D、风格、平台和技术偏好问清')
    if (!discovery.proposal?.candidates.length) throw new WorkflowError('STACK_PROPOSAL_REQUIRED', '请先用 studio op="propose_stack" 写入结合用户回答的技术候选')
  }
  if (action === 'slice_decision') {
    if (!project.studio) throw new WorkflowError('NOT_STUDIO', '这不是 Studio 项目，没有逐片验收动作')
    if (stage.id !== 'G3' && stage.id !== 'G4') throw new WorkflowError('NOT_SLICE_STAGE', '逐片验收只用于 Studio 的 G3/G4')
    const slice = project.studio.slices.find((item) => item.id === project.studio?.activeSliceId)
    if (!slice) throw new WorkflowError('STUDIO_SLICE_REQUIRED', '当前没有活动切片，不能请用户验收')
    if (slice.status !== 'review' || !stage.report) throw new WorkflowError('SLICE_NOT_REVIEW', '这一片还没有提交可验收报告，先完成、检查并 submit_report')
  }
}

function cleanSummary(value: unknown): string {
  const text = typeof value === 'string' ? value.replace(/\r\n/g, '\n').trim() : ''
  return text.slice(0, 900)
}

function conciseProject(project: ProjectView): Record<string, unknown> {
  const stage = project.currentStage === 'done' ? undefined : stageOf(project, project.currentStage)
  return {
    name: project.name,
    path: project.path,
    currentStage: project.currentStage,
    currentTitle: project.currentTitle,
    completed: project.completed,
    passedCount: project.passedCount,
    totalStages: project.totalStages,
    stage: stage ? {
      id: stage.id,
      title: stage.title,
      status: stage.status,
      approved: stage.approved,
      workOrderId: stage.workOrderId,
      passedAt: stage.passedAt,
      nextPromptReady: stage.prompt.available,
    } : null,
  }
}

function conciseStudio(project: ProjectView): Record<string, unknown> | null {
  const studio = project.studio
  if (!studio) return null
  return {
    stack: studio.stack,
    discovery: studio.discovery ? {
      completedAt: studio.discovery.completedAt,
      proposal: studio.discovery.proposal?.candidates.map((candidate) => ({
        id: candidate.id, label: candidate.label, recommended: candidate.recommended,
      })) ?? null,
    } : null,
    styleChoice: studio.styleChoice,
    slices: studio.slices,
    activeSliceId: studio.activeSliceId,
    git: studio.git,
  }
}

/**
 * Build the owner-decision tool. Kept separate from `game_workflow` so the
 * ordinary planning tool has no route to an approval or gate action.
 */
export function createGameOwnerDecisionTool(ctx: any, service: WorkflowService) {
  const projectFor = async (args: any, exec: any) => {
    const result = await service.getProjectForAgent({
      ...(typeof args?.path === 'string' && args.path.trim() ? { path: args.path } : {}),
      ...(resolveCwd(ctx, exec) ? { cwd: resolveCwd(ctx, exec) } : {}),
    })
    return result.project
  }

  return {
    name: 'game_owner_decision',
    host: 'independent',
    description: TOOL_DESCRIPTION,
    parameters: {
      action: {
        type: 'string',
        required: true,
        enum: [...ACTIONS],
        description: 'Which owner decision to ask for in the conversation.',
      },
      path: {
        type: 'string',
        description: 'Optional project root. Default: find the project from the current session working directory, or the only registered project.',
      },
      summary: {
        type: 'string',
        description: 'Optional 1–2 short sentences of context from you (what was completed, what the user should look at) shown inside the choice card. Keep it truthful and under ~600 Chinese characters.',
      },
      feature_id: {
        type: 'string',
        description: 'For feature_design_review / feature_playtest_review: the feature packet id, e.g. F-001.',
      },
      note: {
        type: 'string',
        description: 'Optional owner feedback the user already told you in chat. For a change/rework/redesign request, pass it so the choice card shows exactly what will be recorded; without it, selecting change/rework asks you to talk to the user first.',
      },
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args: any, value: any) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
    },
    presentCall: (args: any) => ({
      card: 'generic',
      title: `由你拍板 · ${typeof args?.action === 'string' ? args.action : 'decision'}`,
      kind: 'other',
    }),
    async execute(args: any, exec: any) {
      const action = args?.action as DecisionAction
      if (!ACTIONS.includes(action)) {
        throw new WorkflowError('UNKNOWN_ACTION', `未知的用户拍板动作：${String(action)}`)
      }
      if (!ctx.userQuestions || typeof ctx.userQuestions.ask !== 'function') {
        throw new WorkflowError('USER_QUESTIONS_UNAVAILABLE', '当前 DSH 环境无法显示用户选择卡。请如实告诉用户这次不能在对话里完成拍板；只有用户明确愿意时，才让其在右侧「游戏进度」→「高级：完整档案与手动编辑」中手动完成，绝不代替用户拍板。')
      }
      let project = await projectFor(args, exec)
      validateBeforeAsk(action, project, args)
      const prepared = makeQuestion(action, project, cleanSummary(args?.summary), args)
      if (!prepared.question.options.length || (action === 'reopen_stage' && !project.reopenTarget)) {
        return { ok: true, decision: 'unavailable', message: '当前阶段没有可由用户在对话里选择的拍板动作。', project: conciseProject(project) }
      }
      const questionForUser = prepared.detail ? { ...prepared.question, detail: prepared.detail } : prepared.question
      const result = await ctx.userQuestions.ask({
        questions: [questionForUser],
        wait: { callId: exec?.callId },
        ...(exec?.agent !== undefined ? { agent: exec.agent } : {}),
        ...(exec?.signal !== undefined ? { signal: exec.signal } : {}),
      })
      const answer = Array.isArray(result?.answers) ? result.answers.find((item: any) => item.id === prepared.question.id) : undefined
      const selected: string[] = Array.isArray(answer?.selected) ? answer.selected : []
      if (!selected.length) {
        return {
          ok: true,
          decision: 'unanswered',
          message: '用户没有点选任何选项（可能跳过了卡片、取消了，或只发了文字）。这既不是同意，也不是“先不通过/先不批准”；不要替用户报成某个选项。先听用户怎么说；需要拍板时再次弹出选择卡，或让用户直接在右侧进度页点击对应动作。',
          project: conciseProject(project),
        }
      }

      if (action === 'feature_design_review' || action === 'feature_playtest_review') {
        const id = String(args?.feature_id ?? '').trim()
        const note = cleanSummary(args?.note)
        const feature = featureById(project, id)!
        const after = async (decision: string, message: string, label: string) => {
          const changed = await service.featureDecision({ path: project.path, id, decision, note })
          project = changed.project
          return {
            ok: true,
            decision: label,
            featureId: id,
            feature: project.production?.features.find((item) => item.id === id),
            nextAction: project.production?.nextAction,
            message: `${changed.message} ${message}`.trim(),
            project: conciseProject(project),
          }
        }
        const feedbackNeeded = (decision: 'request_design_change' | 'rework' | 'redesign', message: string) => ({
          ok: true,
          decision: 'feedback_needed',
          featureId: id,
          selectedDecision: decision,
          message,
          project: conciseProject(project),
        })
        if (action === 'feature_design_review') {
          if (hasSelected(selected, DESIGN_APPROVE)) {
            return after('approve_design', `${id} 已定稿，可开始实现；但实现完成后仍要请用户亲手试玩验收，不能代替用户宣布完成。`, 'design_approved')
          }
          if (hasSelected(selected, DESIGN_CHANGE)) {
            if (!note) {
              return feedbackNeeded('request_design_change', `用户选择要修改 ${id} 的设计，但还没说改什么；这一步尚未退回。先在对话里听用户具体意见，再用 feature_id=${id}、note="用户的意见" 再次调用 game_owner_decision 的 feature_design_review，请用户确认按这条意见退回。`)
            }
            return after('request_design_change', `设计已退回并记录用户意见。按意见修改设计后用 feature_review 重新提交，再次请用户拍板；不要自行通过。`, 'design_changes_requested')
          }
          return { ok: true, decision: 'undecided', message: `用户没有选择通过或修改 ${id} 的设计。设计保持待拍板，不要自行定稿或开工。`, project: conciseProject(project) }
        }
        if (hasSelected(selected, PLAYTEST_ACCEPT)) {
          return after('accept', `${id} 已由用户亲手验收通过并完成，不再按旧反馈反复退回。读取 status.production 看下一步；不要替换用户宣布其他包通过。`, 'accepted')
        }
        if (hasSelected(selected, PLAYTEST_REWORK) || hasSelected(selected, PLAYTEST_REDESIGN)) {
          const decision = hasSelected(selected, PLAYTEST_REWORK) ? 'rework' : 'redesign'
          if (!note) {
            return feedbackNeeded(decision, `用户选择${decision === 'rework' ? '退回返工' : '退回重新设计'} ${id}，但还没说具体原因；这一步尚未退回。先在对话里听用户描述问题或新方向，再用 feature_id=${id}、note="用户反馈" 再次调用 game_owner_decision 的 feature_playtest_review，请用户确认按这条意见退回。`)
          }
          return after(decision,
            decision === 'rework'
              ? `${id} 已退回返工，保留已通过的设计；修好后用 feature_submit 再次提交给用户亲手验收，不能自行通过。`
              : `${id} 已退回重新设计，旧设计批准已失效；AI 必须重新写设计并请用户再次定稿，不能直接开工。`,
            decision === 'rework' ? 'reworked' : 'redesign_requested')
        }
        return { ok: true, decision: 'undecided', message: `用户没有选择验收结果 ${id}。保持待试玩状态，不要自行通过或退回。`, project: conciseProject(project) }
      }

      if (action === 'confirm_release') {
        if (hasSelected(selected, prepared.approveLabel || '确认发布（推荐）')) {
          const changed = await service.confirmProductionRelease({ path: project.path })
          project = changed.project
          return {
            ok: true,
            decision: 'released',
            message: changed.message,
            project: conciseProject(project),
          }
        }
        return {
          ok: true,
          decision: 'held',
          message: '用户选择先不发布。项目保持未发布；先听用户想继续试玩、补需求还是做调整，不要自行完成发布。',
          project: conciseProject(project),
        }
      }

      if (action === 'approve_work_order') {
        if (hasSelected(selected, prepared.approveLabel || '批准，开始实现（推荐）')) {
          const changed = await service.approveWorkOrder({ path: project.path })
          project = changed.project
          return {
            ok: true,
            decision: 'approved',
            message: `用户已亲自批准工作单 ${stageOf(project, project.currentStage)?.workOrderId ?? ''}。现在用 game_workflow 的 submit_plan 登记规划，然后带队执行；不要再次请用户批准。`,
            project: conciseProject(project),
          }
        }
        return { ok: true, decision: 'not_approved', message: '用户选择先不批准。不要开始实现；先听用户想改什么，用 update_fields 更新当前工作单，再重新请用户批准。', project: conciseProject(project) }
      }

      if (action === 'choose_style') {
        const g2 = stageOf(project, 'G2')
        const rows = parseStyleFrameRow(g2?.fields?.find((field) => field.key === 'styleFrames')?.value)
        const index = rows.findIndex((frame, i) => hasSelected(selected, styleLabel(i, frame.label)))
        if (index < 0) {
          return { ok: true, decision: 'unanswered', message: '用户没有选择任何风格案，也没有授权 AI 代选。不要固定风格；可以等用户明确说出更喜欢哪套后再次提供选择。', project: conciseProject(project) }
        }
        const changed = await service.chooseStyle({ path: project.path, index })
        project = changed.project
        return { ok: true, decision: 'style_chosen', index, message: `${changed.message} 接下来准备/验证技术栈脚手架与薄切片，再由用户拍板 G2。`, project: conciseProject(project) }
      }

      if (action === 'choose_stack') {
        const candidates = project.studio?.discovery?.proposal?.candidates ?? []
        const chosen = candidates.find((candidate) => hasSelected(selected, stackOptionLabel(candidate)))
        if (!chosen) {
          return {
            ok: true, decision: 'unanswered',
            message: '用户没有选择任何技术路线，也没有授权 AI 代选。不要 scaffold 或锁定技术栈；听用户补充偏好，必要时更新候选后再次请用户选择。',
            project: conciseProject(project),
          }
        }
        const changed = await service.chooseStack({ path: project.path, stack: chosen.id })
        project = changed.project
        return {
          ok: true, decision: 'stack_chosen', stack: chosen.id,
          message: `${changed.message} 现在可以继续完善 G1 方向草案；等用户本人批准 G1 通过后，技术栈才锁定并进入 G2 蓝图/风格/脚手架。`,
          project: conciseProject(project), studio: conciseStudio(project),
        }
      }

      if (action === 'slice_decision') {
        if (hasSelected(selected, prepared.approveLabel)) {
          const changed = await service.sliceDecision({ path: project.path, decision: 'accept' })
          project = changed.project
          return {
            ok: true, decision: 'accepted', message: `${changed.message} 读取 status 确认下一步；如果出现新的切片工作单，先请用户批准再实现。`,
            project: conciseProject(project), studio: conciseStudio(project),
          }
        }
        if (hasSelected(selected, prepared.secondLabel)) {
          const changed = await service.sliceDecision({ path: project.path, decision: 'rework' })
          project = changed.project
          const slice = project.studio?.slices.find((item) => item.id === project.studio?.activeSliceId)
          return {
            ok: true, decision: 'reworked',
            message: `${changed.message} 先听用户具体哪里不好；可用 game_workflow studio 的 note 记录反馈，或直接更新返工工作单的范围/验收，然后重新请用户批准新工单。`,
            project: conciseProject(project), studio: conciseStudio(project), sliceId: slice?.id,
          }
        }
        return { ok: true, decision: 'undecided', message: '用户没有选择通过或回炉。保持当前切片等你验收，不要自行标记通过。', project: conciseProject(project) }
      }

      if (action === 'pass_gate') {
        if (hasSelected(selected, prepared.approveLabel)) {
          const changed = await service.passGate({ path: project.path, confirmChecks: true })
          project = changed.project
          return {
            ok: true,
            decision: 'passed',
            message: changed.message || `用户已亲自确认通过。现在阶段是 ${project.currentStage}。请用对话引导用户继续；不要自行开始下一单，除非用户已经明确要开始。`,
            project: conciseProject(project),
          }
        }
        return { ok: true, decision: 'not_passed', message: '用户选择先不通过。保持当前阶段，不要继续过门；先问清楚哪里不满意并继续修改。', project: conciseProject(project) }
      }

      if (action === 'archive_work_order') {
        if (hasSelected(selected, prepared.approveLabel)) {
          const changed = await service.archiveWorkOrder({ path: project.path })
          project = changed.project
          return {
            ok: true,
            decision: 'archived',
            message: changed.message || '用户已归档当前批次。现在可以开始下一批；不要自行开始，先听用户想做什么。',
            archived: changed.archived,
            project: conciseProject(project),
          }
        }
        return { ok: true, decision: 'not_archived', message: '用户选择先不归档。继续验收当前批次，不要开始下一批。', project: conciseProject(project) }
      }

      if (action === 'playtest_decision') {
        if (hasSelected(selected, '锁定循环，进入 G6（推荐）')) {
          await service.saveFields({ path: project.path, stageId: 'G5', fields: { decision: 'lock' } })
          const changed = await service.passGate({ path: project.path, confirmChecks: true })
          project = changed.project
          return { ok: true, decision: 'lock', message: `用户亲自选择锁定循环、进入 G6。现在阶段是 ${project.currentStage}；先确认用户想先做哪一批 G6 工作，再代写工作单。`, project: conciseProject(project) }
        }
        if (hasSelected(selected, '回炉 G4，再改一轮')) {
          await service.saveFields({ path: project.path, stageId: 'G5', fields: { decision: 'rework' } })
          const changed = await service.reopenStage({ path: project.path })
          project = changed.project
          return { ok: true, decision: 'rework', message: '用户亲自选择回炉。项目已退回 G4；先问用户这轮试玩最想改哪一件事，再复用团队修改。', project: conciseProject(project) }
        }
        if (hasSelected(selected, '先停在这里')) {
          await service.saveFields({ path: project.path, stageId: 'G5', fields: { decision: 'stop' } })
          project = (await service.getProject({ path: project.path })).project
          return { ok: true, decision: 'stop', message: '用户亲自选择先停在这里。不要进入 G6，也不要继续量产；可以感谢用户并保留项目，等用户主动想继续时再讨论。', project: conciseProject(project) }
        }
        return { ok: true, decision: 'undecided', message: '用户还没玩完/还没决定。保持在 G5，先不要过门，也不要替用户判断好不好玩。', project: conciseProject(project) }
      }

      if (hasSelected(selected, prepared.approveLabel)) {
        const changed = await service.reopenStage({ path: project.path })
        project = changed.project
        return { ok: true, decision: 'reopened', message: `用户确认退回上一阶段。现在阶段是 ${project.currentStage}。`, project: conciseProject(project) }
      }
      return { ok: true, decision: 'not_reopened', message: '用户选择留在当前阶段。', project: conciseProject(project) }
    },
  }
}
