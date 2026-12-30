/**
 * Markdown generators.
 *
 * Project state is canonical; these documents are derived views that DSH and
 * the user read. The plugin rewrites them on every state change so the
 * documents on disk never silently drift from the visible workflow.
 */

import { STAGE_BY_ID, STAGE_IDS, STAGES, G6_BATCH_OPTIONS } from './spec'
import { parseStyleFrameRow, sliceStatusLabel, studioStageSpec, studioStageSpecs } from './studio'
import { blueprintSummary } from './blueprint'
import { ART_KIND_LABELS, ART_PIPELINE_LABELS, defaultArtProviders } from './art'
import type {
  ArchivedWorkOrder, FieldSpec, FieldValue, StageId, StageState, WorkflowState,
} from '../shared/contract'

const EMPTY = '（未填写）'

type DocumentStage = Partial<StageState> & {
  stageId?: StageId
  title?: string
  batchKind?: string | null
  archivedAt?: string
  passedAt?: string | null
}
type TableCell = string | number | null | undefined | string[]

const clean = (value: unknown): string => String(value ?? '').replace(/\r\n/g, '\n').trim()

const esc = (value: unknown): string => clean(value).replace(/\|/g, '\\|').replace(/\n/g, '<br>') || '—'

const dateOnly = (iso: string | null | undefined): string => {
  if (!iso) return 'YYYY-MM-DD'
  try {
    return new Date(iso).toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })
      .replace(/\//g, '-')
  } catch {
    return String(iso).slice(0, 10)
  }
}

const dateTime = (iso: string | null | undefined): string => {
  if (!iso) return '—'
  try {
    const parts = new Intl.DateTimeFormat('zh-CN', {
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
    }).formatToParts(new Date(iso))
    const pick = (type: string): string => parts.find((part) => part.type === type)?.value ?? ''
    return `${pick('year')}-${pick('month')}-${pick('day')} ${pick('hour')}:${pick('minute')}`
  } catch {
    return String(iso)
  }
}

const field = (stage: DocumentStage | null | undefined, key: string): FieldValue | undefined => stage?.fields?.[key]

const markdownTable = (headers: string[], rows: TableCell[][], emptyText = EMPTY): string => {
  const body = rows.length > 0 ? rows : [headers.map(() => '')]
  const lines = [
    `| ${headers.join(' | ')} |`,
    `| ${headers.map(() => '---').join(' | ')} |`,
    ...body.map((cells) => `| ${cells.map((cell) => (Array.isArray(cell) ? cell.map(esc).join('<br>') : esc(cell))).join(' | ')} |`),
  ]
  if (rows.length === 0 && emptyText) {
    lines.push('', `> ${emptyText}`)
  }
  return lines.join('\n')
}

const mapRows = (rows: unknown): Array<[string, string]> => (Array.isArray(rows) ? rows : [])
  .map((row): [string, string] => [clean(row?.a), clean(row?.b)])
  .filter(([a, b]) => Boolean(a || b))

const bulletLines = (value: unknown, fallback = EMPTY): string => {
  const text = clean(value)
  if (!text) return `- ${fallback}`
  return text.split('\n').map((line) => `- ${line.trim()}`).join('\n')
}

const choiceLabel = (fieldSpec: FieldSpec | undefined, value: FieldValue | undefined): string => {
  if (!fieldSpec || fieldSpec.type !== 'choice') return EMPTY
  return fieldSpec.options.find((option) => option.value === value)?.label ?? EMPTY
}

/** Single human-readable status of the active work order. */
export function workOrderStatus(stage: DocumentStage | null | undefined): string {
  if (stage?.passedAt) return '已通过'
  if (stage?.approved && stage?.report) return '等待用户试玩'
  if (stage?.approved) return '已批准，待执行'
  return '草案（待用户批准）'
}

const passedLabel = (passedAt: string | null | undefined): string => (passedAt ? `已锁定 v1.0（${dateOnly(passedAt)}）` : '草案 v0.1（未锁定）')

/** One work order Markdown document, used for the active order and archives. */
export function renderWorkOrderDocument(
  state: WorkflowState,
  stage: DocumentStage,
  options: { stageId?: StageId; status?: string; archive?: boolean } = {},
): string {
  const resolvedStageId = stage?.stageId ?? options.stageId
  const spec = resolvedStageId ? (state.studio ? studioStageSpec(resolvedStageId) : STAGE_BY_ID[resolvedStageId]) : undefined
  if (!spec) return ''
  const status = options.status ?? workOrderStatus(stage)
  const id = stage.workOrderId ?? '待编号'
  const title = clean(field(stage, 'workOrderTitle')) || '（未填写标题）'
  const kind = spec.id === 'G6' ? G6_BATCH_OPTIONS.find((option) => option.value === field(stage, 'batchKind')) : null
  const lines = [
    '# 当前工作单 WORK ORDER',
    '',
    '> 同一时间只能有一张工作单。DSH 只做这一单，做完停下等用户试玩；用户明确说“通过”后才算完成。',
    '> 本文件由 DSH 游戏开发流程插件根据插件状态生成；工作单是合同，DSH 不要在未获用户批准时自行改写目标或范围。',
    '',
    '## 基本信息',
    '',
    `- 工作单 ID / 标题：\`${id}\` / ${esc(title)}`,
    `- 阶段门：${spec.id} ${spec.title}`,
    `- 状态：${status}`,
    `- 用户批准：${stage.approved ? `是 · 批准日期：${dateOnly(stage.approvedAt)}` : '否'}`,
    ...(kind ? [`- G6 本批类型：${kind.label}`] : []),
  ]

  if (stage.archivedAt && options.archive) {
    lines.push(`- 归档日期：${dateOnly(stage.archivedAt)}`)
  }

  lines.push(
    '',
    '## 这一单要的结果',
    '',
    clean(field(stage, 'goal')) || EMPTY,
    '',
    '## 必读（只列必要的文件或章节）',
    '',
    bulletLines(field(stage, 'requiredReading')),
    '',
    '## 改动边界',
    '',
    '- 允许改动：',
    bulletLines(field(stage, 'allowedScope')),
    '- 明确不在本单内：',
    bulletLines(field(stage, 'outOfScope')),
    '- 超出范围时：停下来问用户；新发现但不阻塞本单的问题只记入 `docs/BACKLOG.md` 的 Parking Lot。',
    '',
    '## 团队执行方式（规划智能体必读）',
    '',
    '你是本单的规划智能体（Lead）。用户只对接你；实现工作要由你拆解并交给子智能体并行完成，不要把全部实现细节都塞进一个主上下文。',
    '',
    '1. **先建/更新常驻团队，再拆任务。** 读完规则和工作单后，用 `game_workflow` 的 `action="status"` 读取团队编制，用 `action="upsert_team_roles"`（`roles_json` 为 JSON 数组）设计或更新本项目长期复用的子智能体角色：角色数量与分工按项目需要决定，可以只有 3 个，也可以有几十个。每个角色必须有唯一的 `name`（小写字母、数字、连字符）、`title`、`mission`、`owns`、`whenToUse`、`contextBrief`，并登记到 `docs/TEAM.md`。然后把工作拆成互不重叠的子任务，写清输入、验收和依赖，登记到共享任务板。',
    '2. **优先复用，不要用完就丢。** 把任务交给最匹配的已有角色，并用相同名字继续该角色（`send_message` 或当前环境提供的继续方式），让它带着之前保留下来的上下文接着做；不要每个小任务都新开一个一次性子智能体。只有出现新专长时才新增角色并登记。角色可以有很多，实际同时执行的数量以当前 DSH 并发限制为准，按波次推进即可。',
    '3. **并行有边界。** 同一个文件同一时间只让一个角色写；给每个角色完整而最小必要的上下文，不要把整个仓库和全部文档重复塞给它。',
    '4. **你负责整合。** 子智能体交回后，你亲自审查改动、解决冲突、整合代码，并运行本单要求的自动检查。不要把失败原样重复派发。',
    '5. **如实登记。** 完成后用 `game_workflow` 工具提交报告（`action="submit_report"`，填写 `team_summary`，写明复用了哪些角色、是否新增角色、如何整合和检查）。状态保持“等待用户试玩”，不要自行通过阶段门，也不要开始下一单。',
    '',
    '### 用户的并行拆分建议（按常驻角色分工）',
    '',
    bulletLines(field(stage, 'teamSplit'), '（用户留空，由规划智能体开工时补充）'),
    '',
    '### 项目常驻团队编制（优先复用已有角色）',
    '',
    markdownTable(
      ['角色 name', '角色', '负责什么', '写入范围 / 不负责', '什么时候调用'],
      (state.team?.roster ?? []).map((role) => [role.name, role.title, role.mission, role.owns, role.whenToUse]),
      '（尚未登记团队编制。开工前必须通过 upsert_team_roles 建立；完整上下文提示见 docs/TEAM.md。）',
    ),
    '',
    '> 复用规则：相关任务继续交给同一个角色，不要另建一次性子智能体；角色不活跃时按同一 name 和 `contextBrief` 重新挂载。角色的写入范围互不重叠；临时扩展范围前先由 Lead 重新分工。',
  )

  if (stage.plan?.text) {
    lines.push('', '### 规划智能体已登记的任务规划', '', dateTime(stage.plan.submittedAt), '', clean(stage.plan.text))
  }

  const acceptance = mapRows(field(stage, 'acceptance'))
  lines.push(
    '',
    '## 用户能观察到的验收',
    '',
    markdownTable(['结果（用户能观察/体验到的）', '怎么验证'], acceptance, '（尚未填写验收）'),
    '',
    '## 自动检查（规划智能体必须执行并如实报告）',
    '',
    '- 类型检查 + 正式构建必须运行并如实报告；不能用“应该可以”代替证据。',
    '- 默认不新增测试文件，不写自动游玩、自动点击、E2E 或截图巡检；游玩验收只由用户完成。',
    '- 若项目还没有检查命令，在报告里写明“未配置”和原因，不要偷偷引入新框架。',
    '',
    '```text',
    clean(field(stage, 'checks')) || '（未指定命令；由规划智能体按项目现状配置或说明未配置原因）',
    '```',
  )

  const steps = mapRows(field(stage, 'manualSteps')).slice(0, 3)
  lines.push('', '## 给用户的人工验收卡（≤3 步，预计 1–3 分钟）', '', '启动方式：以 DSH 报告和 README 为准。', '')
  if (steps.length === 0) lines.push('1. （尚未填写）')
  else {
    steps.forEach(([step, expected], index) => {
      lines.push(`${index + 1}. ${clean(step) || EMPTY}`, `   - 期望：${clean(expected) || EMPTY}`)
    })
  }
  lines.push(
    '',
    '请用户回复“通过”，或按格式给出复现：“哪一步 / 期望 / 实际 / 是否挡路”。',
    '',
    '## 停止条件',
    '',
    bulletLines(
      field(stage, 'stopConditions'),
      '需要改变玩家可见玩法、范围、美术方向或删减 → 停下，给 1 个默认建议，等用户拍板。\n需要改本单范围外的文件、加依赖、改架构 → 先停下说明。\n同一失败自行修 2 轮仍未解决 → 停下，报告原始错误、已尝试内容和最小复现。',
    ),
  )

  lines.push('', '## DSH 最近一次报告', '')
  if (stage.report?.submittedAt) {
    const report = stage.report
    lines.push(
      `提交时间：${dateTime(report.submittedAt)}`,
      '',
      '### 做了什么',
      clean(report.summary) || EMPTY,
      '',
      '### 自动检查结果',
      clean(report.checks) || EMPTY,
      '',
      '### 团队分工',
      clean(report.teamSummary) || EMPTY,
      '',
      '### 未决风险 / 阻塞',
      clean(report.risks) || '无',
    )
  } else {
    lines.push('（尚未提交实现报告。报告提交后，工作单状态只会变为“等待用户试玩”，不会自动通过。）')
  }
  return `${lines.join('\n')}\n`
}

/** Placeholder shown in docs/WORK_ORDER.md when no active order has been written. */
export function renderPlaceholderWorkOrder(state) {
  const current = state.currentStage === 'done' || !state.currentStage ? null : (state.studio ? studioStageSpec(state.currentStage) : STAGE_BY_ID[state.currentStage])
  if (!current) {
    return [
      '# 当前工作单 WORK ORDER',
      '',
      '> 所有阶段门都已完成，当前没有待执行的工作单。',
      '',
      '不要再自行开始新的实现或创作。若要开启下一版，请从新项目的 G1/G2 重新开始。',
      '',
    ].join('\n')
  }
  return [
    '# 当前工作单 WORK ORDER',
    '',
    `> 当前阶段：${current.id} ${current.title}。插件里还没有已填写的工作单。`,
    '> 与用户在对话里聊清这一单后，AI 导演用 game_workflow 的 update_fields 代写工作单，再用 game_owner_decision 的 approve_work_order 请用户亲自批准；不需要用户手填表单。',
    '> 未获用户批准前，不要自行猜测本单要做什么。',
    '',
  ].join('\n')
}

export function renderProductBrief(state) {
  const stage = state.stages.G1
  const values = stage.fields
  const summary = blueprintSummary(state.blueprint)
  const pillars = mapRows(values.pillars)
  const nonGoals = mapRows(values.nonGoals)
  const success = mapRows(values.success)
  const risks = mapRows(values.risks)
  return [
    '# 产品简报 PRODUCT BRIEF',
    '',
    `> 阶段门：G1 · 状态：${passedLabel(stage.passedAt)} · 篇幅目标：1 页`,
    `> 截至：${dateOnly(stage.passedAt ?? state.updatedAt)} · 确认人：用户`,
    '> 本文件由 DSH 游戏开发流程插件根据 G1 方向状态生成（AI 导演通过 update_fields 代写草案，用户可随时要求修改）。',
    '',
    ...(summary ? [
      `## 0. 当前方向`,
      '',
      `- 玩法原型：${summary.archetypeLabel}`,
      `- 画面与视角：${summary.styleName}（${summary.dimensionLabel} / ${summary.perspectiveLabel}）`,
      `- 设备与范围：${summary.platformLabel} · ${summary.multiplayerLabel} · 一局 ${summary.lengthLabel}`,
      `- 首版复杂度提示：${summary.complexity.label}`,
      '',
    ] : []),
    '## 1. 一句话',
    '',
    clean(values.oneLiner) || EMPTY,
    '',
    '## 2. 给谁玩、在哪玩、一局多久',
    '',
    clean(values.audience) || EMPTY,
    '',
    '## 3. 核心体验支柱（最多 3 条）',
    '',
    markdownTable(['体验支柱', '在游戏里怎么被看见 / 为什么删了会伤到游戏'], pillars, '（尚未填写支柱）'),
    '',
    '## 4. 本版明确不做（至少 3 条）',
    '',
    markdownTable(['不做', '为什么（范围 / 成本 / 与支柱冲突）'], nonGoals, '（尚未填写“不做”）'),
    '',
    '## 5. 成功标准（可观察）',
    '',
    markdownTable(['成功标准', '怎么在试玩里确认'], success, '（尚未填写成功标准）'),
    '',
    '## 6. 初始美术方向',
    '',
    clean(values.artDirection) || EMPTY,
    '',
    '## 7. 主要风险与最小验证',
    '',
    markdownTable(['可能失败的地方', '切片里怎么用最小成本验证'], risks, '（尚未填写风险）'),
    '',
    '## 8. 仍需用户决定的问题',
    '',
    clean(values.openQuestions) || '无',
    '',
  ].join('\n')
}

export function renderSliceSpec(state) {
  const stage = state.stages.G2
  const values = stage.fields
  const summary = blueprintSummary(state.blueprint)
  const timeline = mapRows(values.timeline)
  const sliceBudget = mapRows(values.sliceBudget)
  const firstVersion = mapRows(values.firstVersionBudget)
  const acceptance = mapRows(values.acceptance)
  const checks = STAGE_BY_ID.G2.checks.map((check) => `- [${stage.checks[check.key] ? 'x' : ' '}] ${check.label}`)
  return [
    '# 最小切片规格 SLICE SPEC',
    '',
    `> 阶段门：G2 · 状态：${passedLabel(stage.passedAt)} · 篇幅目标：2–4 页`,
    `> 截至：${dateOnly(stage.passedAt ?? state.updatedAt)} · 确认人：用户`,
    '> 本文件由 DSH 游戏开发流程插件根据 G2 最小切片状态生成（AI 导演代写草案，用户可随时要求修改）；G5 试玩后的数值更新写入 G5 记录与 DECISIONS。',
    '',
    ...(summary ? [`> 当前方向：${summary.styleName} · ${summary.platformLabel} · 一局 ${summary.lengthLabel}`, ''] : []),
    '## 1. 切片目标',
    '',
    clean(values.sliceGoal) || EMPTY,
    '',
    '## 2. 一局时间线',
    '',
    markdownTable(['阶段与时间', '玩家在做什么 / 面对什么选择'], timeline, '（尚未填写时间线）'),
    '',
    '## 3. 核心循环、胜负与重开',
    '',
    clean(values.loop) || EMPTY,
    '',
    '## 4. 操作方式与初始数值',
    '',
    clean(values.controls) || EMPTY,
    '',
    '## 5. 切片预算（G4 必须做出来）',
    '',
    markdownTable(['内容类别', '切片上限（数字）'], sliceBudget, '（尚未填写切片预算）'),
    '',
    '## 6. 首版预算（G6 最多加厚到这里）',
    '',
    markdownTable(['内容类别', '首版上限（数字）'], firstVersion, '（尚未填写首版预算）'),
    '',
    '## 7. 明确不做的系统（护栏）',
    '',
    clean(values.outOfScope) || EMPTY,
    '',
    '## 8. 界面与关键反馈必需项',
    '',
    clean(values.feedback) || EMPTY,
    '',
    '## 9. 切片人工验收（G4/G5 用）',
    '',
    markdownTable(['人工验收步骤', '期望看到的结果'], acceptance, '（尚未填写人工验收）'),
    '',
    '## 10. G2 过关确认',
    '',
    ...checks,
    '',
  ].join('\n')
}

export function renderReviewG5(state) {
  const stage = state.stages.G5
  const values = stage.fields
  const decisionField = STAGE_BY_ID.G5.fields.find((item) => item.key === 'decision')
  const rounds = mapRows(values.rounds)
  const passed = Boolean(stage.passedAt)
  const status = passed ? '已锁定循环（由用户拍板）' : values.decision ? '已记录选择，尚未过门' : '进行中'
  const checks = STAGE_BY_ID.G5.checks.map((check) => `- [${stage.checks[check.key] ? 'x' : ' '}] ${check.label}`)
  return [
    '# G5 试玩与锁循环记录',
    '',
    `> 状态：${status} · 由用户亲自试玩并记录`,
    `> 最近更新：${dateTime(state.updatedAt)}`,
    '',
    '## 1. 试玩轮次',
    '',
    markdownTable(['试玩轮次与结论', '改了什么 / 我观察到了什么'], rounds, '（尚未记录真实试玩轮次，至少需要 2 轮）'),
    '',
    '## 2. 我的拍板',
    '',
    `**${choiceLabel(decisionField, values.decision)}** — ${decisionField?.type === 'choice' ? decisionField.options.find((option) => option.value === values.decision)?.description ?? '尚未选择' : '尚未选择'}`,
    '',
    '## 3. 结论与下一步',
    '',
    clean(values.notes) || '（未填写）',
    '',
    '## 4. 过关确认',
    '',
    ...checks,
    '',
    ...(passed ? [
      '## 5. 锁定结论',
      '',
      `用户在 ${dateOnly(stage.passedAt)} 确认核心循环值得继续，机制进入冻结；之后只允许通过数值、内容和表现增强，不再临时增加机制。`,
      '',
    ] : []),
  ].join('\n')
}

export function renderReleaseChecklist(state) {
  const stage = state.stages.G7
  const checks = STAGE_BY_ID.G7.checks.map((check) => `- [${stage.checks[check.key] ? 'x' : ' '}] ${check.label}`)
  return [
    '# 发布验收清单',
    '',
    `> 状态：${stage.passedAt ? `用户在 ${dateOnly(stage.passedAt)} 确认通过` : '进行中 / 等待用户验收'}`,
    `> 当前工作单：${stage.workOrderId ?? '待编号'} · ${clean(field(stage, 'workOrderTitle')) || '未填写'}`,
    '',
    '## 1. 发布范围（已冻结）',
    '',
    clean(field(stage, 'goal')) || EMPTY,
    '',
    '## 2. 人工发布验收确认',
    '',
    ...checks,
    '',
    '## 3. DSH 最近一次报告',
    '',
    stage.report?.submittedAt ? clean(stage.report.summary) || EMPTY : '（尚未提交）',
    '',
    '### 自动检查与构建证据',
    '',
    stage.report?.checks ? clean(stage.report.checks) : EMPTY,
    '',
    '### 未决风险 / 阻塞',
    '',
    clean(stage.report?.risks) || '无',
    '',
  ].join('\n')
}

/** docs/STATUS.md: the short handoff DSH reads at the start of every round. */
export function renderStatus(state) {
  const current = state.currentStage === 'done' || !state.currentStage ? null : (state.studio ? studioStageSpec(state.currentStage) : STAGE_BY_ID[state.currentStage])
  const workOrder = current?.workOrder ? state.stages[current.id] : null
  const report = workOrder?.report
  const workTitle = workOrder ? clean(field(workOrder, 'workOrderTitle')) || '未填写标题' : ''
  const gateStatus = current ? (report && current.id !== 'G5' ? '等待用户试玩/验收' : '进行中') : '全部阶段已完成'
  const nextIndex = current ? STAGE_IDS.indexOf(current.id) + 1 : STAGE_IDS.length
  const next = current ? (state.studio ? studioStageSpecs() : STAGES).find((spec) => spec.id === STAGE_IDS[nextIndex]) : null
  const waitingFor = (() => {
    if (!current) return '所有阶段门已通过。如需开始下一版，先收集反馈，再从新版本的 G1/G2 开始。'
    if (current.id === 'G1' || current.id === 'G2') return report ? '查看 AI 导演提交的草案，用户满意后在对话选择卡确认过门；不需要离开会话页。' : '继续和 AI 导演聊感觉与取舍；它一次只问一个关键问题并用 update_fields 代写草案，准备好后用 game_owner_decision 的 pass_gate 请用户确认。'
    if (current.id === 'G5') return '用户亲自完成至少 2 轮试玩，把真实感受告诉 AI 导演整理成记录，最后由用户在 game_owner_decision 的 playtest_decision 选择锁定/回炉/停止；AI 不替用户试玩或下结论。'
    if (!workOrder?.approved) return '让 AI 导演根据对话代写当前工作单（update_fields），再用 game_owner_decision 的 approve_work_order 请用户亲自批准；不要等用户手填。'
    if (!report) return '工作单已批准；AI 导演用 submit_plan 登记计划、带队执行并 submit_report，之后请用户验收。'
    return '用户照着验收卡亲手试玩；满意后用 game_owner_decision 的 pass_gate 请用户在对话选择卡确认，或由用户自己在右侧进度卡点击确认通过。右侧进度会自动提示当前卡在哪一步，AI 不能代点。'
  })()
  const completion = state.stages.G7.passedAt ? `done（${dateOnly(state.stages.G7.passedAt)}）` : '未完成'
  const requirementReview = (state.requirements ?? []).filter((item) => item.status === 'review')
  const returnedRequirements = (state.requirements ?? []).filter((item) => item.changesRequestedAt)
  const art = state.art ?? { assets: [], decisions: [] }
  const artReview = art.assets.filter((asset) => asset.status === 'review')
  const artReturned = art.assets.filter((asset) => asset.status === 'rework')
  const openArtDecisions = art.decisions.filter((decision) => decision.status === 'open')
  const lines = [
    '# 项目状态 STATUS',
    '',
    '> 每张工作单结束更新；只保留当前状态，历史看 git。DSH 每轮都读这份文件。',
    `> 最近更新：${dateTime(state.updatedAt)} · 由游戏开发流程插件根据插件状态生成`,
    '',
    '## 现在在哪',
    '',
    `- 当前阶段门：${current ? `${current.id} ${current.title}` : '全部完成'}`,
    `- 阶段目标（一句话）：${current ? current.tagline : '已完成发布验收'}`,
    `- 阶段门状态：${gateStatus}`,
    `- 当前工作单：${workOrder && workOrder.workOrderId ? `\`${workOrder.workOrderId}\` · ${workTitle}（${workOrderStatus(workOrder)}）` : '当前阶段没有已填写的工作单'}`,
    `- 当前状态一句话：${waitingFor}`,
    '',
    '## 等待谁',
    '',
    '- 等用户：是（用户负责产品决策、试玩和过门）',
    `- 要用户做的事（一句话）：${waitingFor}`,
    '- 启动方式 / 查看位置：见当前工作单的人工验收卡、DSH 报告与 README。',
    `- 自动检查最近结果（${report?.submittedAt ? dateOnly(report.submittedAt) : '尚未登记'}）：`,
  ]
  if (report?.checks) {
    for (const line of clean(report.checks).split('\n').slice(0, 6)) lines.push(`  - ${line.trim()}`)
  } else {
    lines.push('  - 类型检查：未登记', '  - 正式构建：未登记')
  }
  lines.push(
    '',
    '## 本轮已知情况',
    '',
    `- 用户上次确认/锁定：${lastPassedLine(state)}`,
    `- DSH 最新实现摘要：${report?.summary ? clean(report.summary).replace(/\n/g, ' ') : '尚未提交报告'}`,
    `- 常驻团队编制：${(state.team?.roster ?? []).length > 0 ? `${state.team.roster.length} 个已登记角色，见 docs/TEAM.md` : (current?.orchestration ? '尚未登记（开工前由规划智能体建立）' : '尚未登记')}`,
    `- 需求池：${(state.requirements ?? []).length} 条需求工单（待排期 ${(state.requirements ?? []).filter((item) => item.status === 'backlog').length} 条），见 docs/REQUIREMENTS.md；在右侧进度卡可直接新增`,
    `- 需求待用户验收：${requirementReview.length} 条${requirementReview.length ? `（${requirementReview.map((item) => item.id).join('、')}）；用户可逐条接受或退回，整单验收需等已退回条目修完重新提交` : ''}`,
    `- 已被用户退回、等待 AI 修改：${returnedRequirements.length ? returnedRequirements.map((item) => `${item.id}「${clean(item.reviewNote) || '按验收意见修改'}」`).join('；') : '无'}${returnedRequirements.length ? '。保持原已批准工作单，不要重新请用户批准；改完重新 submit_report，提交前先自行核验。' : ''}`,
    `- 美术台账：${art.assets.length} 个资产（待用户验收 ${artReview.length}、被退回待修改 ${artReturned.length}），待用户选方案 ${openArtDecisions.length}；${art.assets.length || openArtDecisions.length ? '见 docs/ART_PIPELINE.md' : '本轮涉及美术时先用 game_art 从真实需求建立简报'}`,
    ...art.assets.filter((asset) => asset.status === 'rework' && clean(asset.note)).slice(0, 3).map((asset) => `- ${asset.id} 美术退回意见：${clean(asset.note)}`),
    ...(returnedRequirements.length ? [] : requirementReview.filter((item) => clean(item.reviewNote)).slice(0, 3).map((item) => `- ${item.id} 用户验收备注：${clean(item.reviewNote)}`)),
    `- 团队分工：${report?.teamSummary ? clean(report.teamSummary).replace(/\n/g, ' ') : (current?.orchestration ? '尚未登记（本阶段要求规划智能体带子智能体）' : '本阶段不要求')}`,
    `- 未决风险 / 阻塞：${report?.risks ? clean(report.risks).replace(/\n/g, ' ') : '无 / 尚未登记'}`,
    '- 已锁定的关键决定（只列，不展开）：见 docs/DECISIONS.md 与 docs/SLICE_SPEC.md。',
    '',
    '## 下一步（未获用户“通过”前不要开始）',
    '',
    `- 下一阶段门：${next ? `${next.id} ${next.title}` : '无（若当前未完成，先完成当前阶段）'}`,
    `- 本轮循环：${returnedRequirements.length || artReturned.length || openArtDecisions.length ? '先修复已退回需求/美术或等用户选定方案，再修本轮其余问题并重新提交；不要跳过用户的验收意见。' : requirementReview.length || artReview.length ? '先等用户逐条/整单验收和美术验收，按反馈修改；AI 不能代用户接受，也不要整片跳过已退回条目。' : '按当前状态推进本轮的下一小步；完成一轮可玩交付后再请用户验收。'}`,
    `- 进入下一阶段门还差什么：完成当前阶段 ${current?.id ?? '全部'} 的过关检查与用户确认；不要自行通过阶段门。`,
    '',
    '## 最近交接（≤10 行）',
    '',
    ...(report ? clean(report.summary).split('\n').slice(0, 6).map((line) => `- ${line.trim()}`) : ['- 尚未提交本轮实现报告。']),
    '',
    `> 阶段门与工作单的“已通过”只能由用户在插件里确认；DSH 通过 game_workflow 提交报告后只写“等待用户试玩”。发布完成状态：${completion}。`,
    '',
  )
  return lines.join('\n')
}

function lastPassedLine(state) {
  const passed = STAGES.filter((stage) => state.stages[stage.id]?.passedAt)
  if (passed.length === 0) return '尚无'
  const latest = passed[passed.length - 1]
  return `${latest.id} ${latest.title}（${dateOnly(state.stages[latest.id].passedAt)}）`
}

const REQUIREMENT_STATUS_LABEL: Record<string, string> = {
  backlog: '待排期', planned: '已排入工单', in_progress: '开发中', review: '待用户验收', done: '已完成', parked: '暂缓',
}
const REQUIREMENT_KIND_LABEL: Record<string, string> = {
  feature: '玩法/功能', content: '内容/关卡', fix: '问题修复', polish: '体验/美术', tech: '技术/重构',
}

/** docs/REQUIREMENTS.md: the persistent requirement backlog shared with the right-sidebar board. */
export function renderRequirementsDoc(state: WorkflowState): string {
  const requirements = state.requirements ?? []
  const count = (status: string): number => requirements.filter((item) => item.status === status).length
  const rows = [...requirements]
    .sort((a, b) => a.status.localeCompare(b.status) || a.priority.localeCompare(b.priority) || a.id.localeCompare(b.id))
    .map((item) => [
      `\`${item.id}\``,
      item.priority,
      REQUIREMENT_KIND_LABEL[item.kind] ?? item.kind,
      REQUIREMENT_STATUS_LABEL[item.status] ?? item.status,
      item.title,
      item.workOrderId ? `\`${item.workOrderId}\`` : '—',
    ])
  const lines: string[] = [
    '# 需求工单池 REQUIREMENTS',
    '',
    `> 最近更新：${dateTime(state.updatedAt)} · 由游戏开发流程插件根据插件状态生成，不要手改。`,
    '> 这里记录用户和 AI 导演共同积累的需求；新需求默认“待排期”，只有进入工作单并完成用户验收的条目才会标为完成。',
    '',
    '## 统计',
    '',
    `- 总数：${requirements.length}`,
    `- 待排期：${count('backlog')} · 已排入工单：${count('planned')} · 开发中：${count('in_progress')} · 待用户验收：${count('review')} · 已完成：${count('done')} · 暂缓：${count('parked')}`,
    '- 开发是循环：每条需求由用户决定通过或退回，退回的条目回到已排入，修正后重新提交；已通过的条目保持完成，不必重做整张工单。',
    '',
    '## 全部需求工单',
    '',
    markdownTable(['编号', '优先级', '类型', '状态', '需求', '关联工作单'], rows, '（需求池目前为空；可在会话右侧进度卡直接新增）'),
    '',
  ]
  if (requirements.length > 0) {
    lines.push('## 明细', '')
    for (const item of requirements) {
      lines.push(`### ${item.id} · ${item.title}`, '')
      lines.push(`- 状态：${REQUIREMENT_STATUS_LABEL[item.status] ?? item.status}（${item.status}）`)
      lines.push(`- 优先级：${item.priority} · 类型：${REQUIREMENT_KIND_LABEL[item.kind] ?? item.kind}`)
      lines.push(`- 来源：${item.source === 'agent' ? 'AI 导演整理' : '用户填写'}${item.workOrderId ? ` · 关联工作单：\`${item.workOrderId}\`` : ''}`)
      if (item.reworkCount) lines.push(`- 已退回修改 ${item.reworkCount} 次${item.changesRequestedAt ? ` · 最近退回：${dateTime(item.changesRequestedAt)}` : ''}`)
      if (clean(item.reviewNote)) lines.push(`- 最近验收意见：${clean(item.reviewNote)}`)
      lines.push(`- 创建：${dateTime(item.createdAt)} · 更新：${dateTime(item.updatedAt)}`, '')
      lines.push(clean(item.detail) || '（暂无补充说明）', '')
    }
  }
  return lines.join('\n')
}

const ART_STATUS_LABEL: Record<string, string> = {
  planned: '已写简报', needs_decision: '等你选方案', ready: '可以制作', producing: '制作中',
  review: '等你验收', accepted: '已验收', rework: '退回修改',
}
const ART_PROVIDER_LABEL: Record<string, string> = {
  ready: '已连通', needs_auth: '等待你登录授权', connecting: '正在连接', unavailable: '暂不可用',
  not_configured: '尚未配置', unknown: '状态未知',
}

/**
 * docs/ART_PIPELINE.md: requirement-driven art ledger. It records only real
 * decisions, real files and owner-only visual reviews; external provider
 * status is reported separately and never presented as a finished asset.
 */
export function renderArtDoc(state: WorkflowState): string {
  const art = state.art ?? { assets: [], decisions: [], nextAssetSeq: 1, nextDecisionSeq: 1 }
  const providers = defaultArtProviders()
  const lines: string[] = [
    '# 美术工坊 ART_PIPELINE',
    '',
    `> 最近更新：${dateTime(state.updatedAt)} · 由插件根据状态生成，不要手改。`,
    '> 美术必须先服务真实需求。AI 可规划简报、调用已配置的 Meshy/Blender 工具、登记真实文件；只有用户本人可以选方向、验收或退回。',
    '',
    '## 需求 → 美术 → 验收',
    '',
    '1. 从需求池业务条目出发，写清需要的资产、用途、风格约束和可观察的验收标准。',
    '2. 重要方向给用户 2–6 个具体方案与取舍，由用户选择；未选定前不进入制作。',
    '3. 真实工具产出保存到 `.dsh-game-workflow/art/<资产编号>/`；只有真实存在且可预览的栅格文件才能提交用户验收。',
    '4. 用户看预览接受或退回；退回必须写清原因和再验条件，AI 重做后重新提交。',
    '',
    '## 工具连接（只读探测，不代用户授权或启动）',
    '',
  ]
  for (const provider of providers) {
    lines.push(`- ${provider.label}：${ART_PROVIDER_LABEL[provider.state] ?? provider.state}。${provider.detail || ''}${provider.nextStep ? ` ${provider.nextStep}` : ''}`)
  }
  lines.push('', '## 美术资产', '')
  if (!art.assets.length) lines.push('（还没有美术资产；当前轮次涉及美术时，AI 先用 game_art 的 plan_asset 从相关需求建立简报。）', '')
  for (const asset of art.assets) {
    lines.push(`### ${asset.id} · ${asset.title}`, '')
    lines.push(`- 状态：${ART_STATUS_LABEL[asset.status] ?? asset.status}`)
    lines.push(`- 关联需求：${asset.requirementIds.length ? asset.requirementIds.map((id) => `\`${id}\``).join('、') : '（缺少关联；请补齐）'}`)
    lines.push(`- 类型：${ART_KIND_LABELS[asset.kind] ?? asset.kind} · 路线：${ART_PIPELINE_LABELS[asset.pipeline] ?? asset.pipeline}`)
    lines.push(`- 目的：${clean(asset.purpose) || EMPTY}`)
    lines.push(`- 风格简报：${clean(asset.styleBrief) || EMPTY}`)
    lines.push(`- 验收标准：${clean(asset.acceptance) || EMPTY}`)
    if (asset.prompt) lines.push(`- 生成提示词：${clean(asset.prompt)}`)
    if (asset.note) lines.push(`- 最近说明：${clean(asset.note)}`)
    if (asset.outputs.length) {
      lines.push('', markdownTable(
        ['版本标签', '真实预览文件', '工具', '任务 ID', '登记时间'],
        asset.outputs.map((output) => [output.label, `\`${output.path}\``, output.tool, output.taskId || '—', dateTime(output.createdAt)]),
        '（还没有真实输出）',
      ))
    }
    lines.push('')
  }
  const decisions = art.decisions.filter((decision) => decision.status !== 'withdrawn')
  if (decisions.length) {
    lines.push('## 由用户决定的美术方案', '')
    for (const decision of decisions) {
      lines.push(`### ${decision.id} · ${decision.title}`, '')
      lines.push(`- 问题：${clean(decision.question)}`)
      lines.push(`- 关联资产：${decision.assetId} · 关联需求：${decision.requirementIds.map((id) => `\`${id}\``).join('、') || '—'}`)
      lines.push(`- 状态：${decision.status === 'open' ? '等待用户选择' : '用户已选择'}${decision.recommendedOptionId ? ` · AI 推荐：${decision.recommendedOptionId}` : ''}`)
      lines.push(`- 用户选择：${decision.chosenOptionId ? decision.chosenOptionId : '尚未选择'}${decision.note ? `（${clean(decision.note)}）` : ''}`)
      lines.push('', markdownTable(
        ['方案', '内容', '取舍 / 代价', '预览'],
        decision.options.map((option) => [option.id, option.label, option.summary, option.tradeoffs, option.preview || '—']),
        '（没有选项）',
      ), '')
    }
  }
  return lines.join('\n')
}

/** docs/TEAM.md: the reusable roster directory shared by every work order. */
export function renderTeamDoc(state) {
  const roster = state.team?.roster ?? []
  const rows = roster.map((role) => [role.name, role.title, role.mission, role.owns, role.whenToUse, role.contextBrief])
  const current = state.currentStage !== 'done' ? (state.studio ? studioStageSpec(state.currentStage) : STAGE_BY_ID[state.currentStage]) : null
  const stage = current?.workOrder ? state.stages[current.id] : null
  const lines = [
    '# 项目常驻团队编制 TEAM',
    '',
    '> 由规划智能体通过 game_workflow（action="upsert_team_roles"）维护。子智能体是有专长的常驻角色，不是一次性工具。',
    `> 最近更新：${state.team?.updatedAt ? dateTime(state.team.updatedAt) : '尚未登记'} · 角色数量：${roster.length}`,
    '',
    '## 使用规则',
    '',
    '1. **先看编制再派活。** 相关任务优先交给最匹配的已有角色，并用相同的 `name` 继续该角色，让它保留和使用之前的上下文；不要每个小任务都新开一个用完即弃的子智能体。',
    '2. **先规划，再追加。** 没有合适角色时才通过 `game_workflow`（`action="upsert_team_roles"`）追加或更新角色，写清职责、写入范围、调用时机和复用时要带的最小上下文。角色可以有几十个；实际并发以当前 DSH 限制为准，分波执行。',
    '3. **写入范围互不重叠。** 同一个文件同一时间只交给一个角色写；跨范围修改必须先由规划智能体重分工。',
    '4. **角色不活跃时按同一角色卡重新挂载。** 新会话里如果原角色已不在线，用同一 `name`、`title`、`mission`、`owns`、`contextBrief` 重新创建，并只补充当前任务所需的最小上下文。',
    '5. **最终由规划智能体负责。** 子智能体交回后由 Lead 审查 diff、解决冲突、整合并执行自动检查；报告里的 `team_summary` 要写明复用了哪些角色、是否新增角色、如何整合。',
    '',
    '## 当前角色编制',
    '',
    markdownTable(
      ['角色 name', '角色', '负责什么（mission）', '写入范围 / 不负责（owns）', '什么时候调用（whenToUse）', '复用时要带上的上下文（contextBrief）'],
      rows,
      '（尚未登记角色。规划智能体应先设计并登记常驻团队编制，再派发实现任务。）',
    ),
    '',
  ]
  if (stage?.plan?.text) {
    lines.push(
      '## 当前工作单的任务规划',
      '',
      `工作单：${stage.workOrderId ?? '待编号'} · 登记时间：${dateTime(stage.plan.submittedAt)}`,
      '',
      clean(stage.plan.text),
      '',
    )
  }
  if (stage?.report?.teamSummary) {
    lines.push(
      '## 最近一次团队分工',
      '',
      stage.report.teamSummary,
      '',
    )
  }
  return lines.join('\n')
}

/** Generated, read-only overview of the Studio plan, frames, slices and Git evidence. */
export function renderStudioDoc(state: WorkflowState): string {
  const studio = state.studio
  if (!studio) return ''
  const lines = [
    '# STUDIO PLAN · 游戏工作室计划（插件生成，勿手改）',
    '',
    '> 这是当前 Studio 项目的真实执行状态。目标是做成可玩、可测的小游戏，而不是一次写完所有系统。',
    '',
    '## 当前状态',
    '',
    `- 阶段：${state.currentStage === 'done' ? '全部完成' : `${state.currentStage} · ${(state.studio ? studioStageSpec(state.currentStage) : STAGE_BY_ID[state.currentStage])?.title ?? ''}`}`,
    `- 技术栈：${studio.stack ?? '未定（G2 先验证再锁定）'}`,
    `- 脚手架：${studio.scaffoldedAt ? `已于 ${dateOnly(studio.scaffoldedAt)} 生成 / ${studio.scaffoldCommit ? `基线 ${studio.scaffoldCommit.slice(0, 10)}` : '无基线提交'}` : '尚未生成'}`,
    `- 切片计划：${studio.slices.length ? `${studio.slices.length} 片${studio.slicesLockedAt ? '（已由用户确认 G2 锁定）' : '（草案，未锁）'}` : '未规划'}`,
    `- 当前切片：${studio.activeSliceId ?? '无'}`,
    '',
  ]
  const g2 = state.stages.G2
  const rows = parseStyleFrameRow(g2?.fields?.styleFrames)
  lines.push('## 风格：让用户看图选，不靠形容词', '')
  if (!rows.length) lines.push('- 还没有风格帧。G2 应准备 2–3 张同题、同规格的真实画面，让用户明确选定一套后再量产。')
  for (const [index, frame] of rows.entries()) {
    const selected = studio.styleChoice?.index === index
    lines.push(`- ${selected ? '**[已由用户选中]** ' : ''}${String.fromCharCode(65 + index)} · ${frame.label || '（未命名）'} — \`${frame.path || '（无图片）'}\``)
  }
  if (studio.styleChoice) lines.push(`- 用户选定的视觉基准：**${studio.styleChoice.label}**（${studio.styleChoice.path}）· ${dateOnly(studio.styleChoice.chosenAt)}`)
  lines.push('', '## 垂直切片（每轮只做当前一片）', '')
  if (!studio.slices.length) lines.push('- 尚未规划。先 scaffold 并真实跑通最小工程，再拆 3–8 个可独立验收的薄片。')
  else {
    lines.push('| 切片 | 状态 | 轮次 | 当前工单 | 玩家能新增什么 |', '| --- | --- | --- | --- | --- |')
    for (const slice of studio.slices) {
      lines.push(`| ${slice.id} ${esc(slice.title)} | ${slice.status} | 第 ${slice.rounds + 1} 轮 | ${slice.workOrderId ?? '—'} | ${esc(String(slice.playable ?? '').replace(/\n/g, ' '))} |`)
    }
  }
  const active = studio.activeSliceId ? studio.slices.find((item) => item.id === studio.activeSliceId) : null
  if (active) {
    lines.push('', `### 当前片 ${active.id}`, '')
    if (active.note) lines.push(`- 当前返工反馈：${active.note}`)
    lines.push(`- 工作单：${active.workOrderId ?? '待生成'}；先读 docs/WORK_ORDER.md。`, `- 本片验证基线提交：${studio.activeSliceBase ?? '尚未批准/记录'}`)
  }
  lines.push(
    '', '## Git 与真实检查', '',
    `- Git 基线：${studio.gitBaseline ? `${studio.gitBaseline.slice(0, 10)}` : '尚未提交'}。实时 HEAD/工作区快照见右侧页面。`,
    '- 批准工作单时记录当时的提交；提交报告前必须有新的真实提交，但只读 docs/ 和插件状态不算实现。',
    '- `submit_report` 前验证：真实改动已独立提交、源码/配置工作区干净、`npm run test` / `typecheck` / `build` 实际通过。AI 不得伪造通过或替用户验收。',
    '- 每个切片验收后保留旧工单和报告；返工时旧报告不会冒充新实现，新一轮会生成独立新工单并等用户重新批准。',
    '', '## 不可省略的玩法', '',
    '- G1 先把玩法方向、给谁玩、核心体验和不做什么谈清；G2 再做规则、看图选风格、可运行脚手架与薄切片，不提前铺完整功能。',
    '- G2 过门即锁定技术栈、风格帧选择和切片计划；之后不能悄悄换栈或重写切片列表。',
    '- 一张工作单只做一个可独立试玩/验证的增量；先测试和真实运行，再提交。改坏已有内容必须修好再提交。',
    '- 需求池是长期待办，不代表已批准范围；用户新想法先进池，排入某片要关联工作单并与用户确认。',
    '',
  )
  return lines.join('\n')
}

/** Generated execution contract for each Studio slice; keeps plan and tests in sync. */
export function renderSlicesDoc(state: WorkflowState): string {
  if (!state.studio) return ''
  const lines = [
    '# SLICES · 垂直切片执行契约（插件根据 G2/状态生成，勿手改）',
    '',
    '> 一次只做当前激活切片；每片先有独立交互验收场景和自动逻辑测试。没有用户批准，不实现或换范围。',
    '',
  ]
  if (!state.studio.slices.length) {
    lines.push('尚未规划切片。G2 起草时用 `game_workflow` 的 `studio {op:"plan_slices",slices:[...]}` 写入 3–8 片，再请用户确认顺序与边界。', '')
    return lines.join('\n')
  }
  lines.push('## 总览', '', '| 切片 | 标题 | 状态 | 轮次 | 工单 | 测试场景 |', '| --- | --- | --- | --- | --- | --- |')
  for (const slice of state.studio.slices) {
    lines.push(`| ${slice.id} | ${esc(slice.title)} | ${sliceStatusLabel(slice.status)} | 第 ${slice.rounds + 1} 轮 | ${slice.workOrderId ?? '—'} | \`${esc(slice.testScene)}\` |`)
  }
  lines.push('')
  for (const slice of state.studio.slices) {
    const active = slice.id === state.studio.activeSliceId
    lines.push(
      `## ${slice.id} · ${slice.title}${active ? '（当前片）' : ''}`, '',
      `- **状态：** ${sliceStatusLabel(slice.status)}；第 ${slice.rounds + 1} 轮；工单 ${slice.workOrderId ?? '尚未生成'}${slice.note ? `；返工反馈：${slice.note}` : ''}`,
      `- **玩家故事：** ${slice.userStory}`,
      `- **这个切片新增什么可玩/可见体验：** ${slice.playable}`,
      `- **范围与不动项：** ${slice.change}`,
      `- **用户亲手验证动作：** ${slice.verify.map((item, index) => `\n  ${index + 1}. ${item}`).join('')}`,
      `- **独立交互验收场景：** \`${slice.testScene}\`（运行 \`npm run dev\` 后打开）`,
      `- **自动逻辑/集成测试：** \`${slice.testCommands}\`；完整回归 \`npm test\`、类型检查 \`npm run typecheck\`、构建 \`npm run build\``,
      `- **主要写入范围：** ${slice.modules.map((item) => `\`${item}\``).join('、')}；测试文件也必须属于本片且不能改其他已验收模块。`,
      '',
    )
  }
  lines.push('## 必守规则', '',
    '- 当前片未通过：只返工当前片，不提前做下一片；不要重写已验收模块。',
    '- 每轮实现都需要独立 Git 提交与真实测试证据；返工是新工作单、新报告，旧报告只归档。',
    '- 新需求先入需求池；是否纳入当前片由用户确认，不能假借返工扩范围。', '')
  return lines.join('\n')
}

/** Generated baseline for module boundaries and approved scope. */
export function renderArchitectureDoc(state: WorkflowState): string {
  if (!state.studio) return ''
  const g2 = state.stages.G2?.fields ?? {}
  const rules = typeof g2.architectureRules === 'string' && g2.architectureRules.trim()
    ? g2.architectureRules.trim()
    : '尚未写清。G2 必须写入分层护栏：纯规则不依赖引擎/DOM；内容数据与用例分离；平台/界面只做适配。'
  const lines = [
    '# ARCHITECTURE · 架构与范围约定（插件根据 G2/切片生成，勿手改）', '',
    `> 技术栈：**${state.studio.stack ?? '未确定'}**${state.studio.scaffoldedAt ? `；脚手架生成于 ${dateOnly(state.studio.scaffoldedAt)}` : '；尚未生成脚手架'}。`,
    '', '## 分层与模块护栏', '', rules, '',
    '本项目的规则核心、内容数据、应用用例和引擎/UI 适配应可分别理解与测试。具体模块目录在实现前可细化，但必须保持以下边界：',
    '- `src/core/`（或等价纯 TypeScript 规则模块）：不引用 Phaser/Pixi/Three/DOM，可被 Node 单测；随机数、时间、输入由外部注入，固定 seed 可复现。',
    '- `src/data/`（或等价内容配置）：数值/内容数据，不含流程控制；新增内容优先加数据而非复制规则代码。',
    '- `src/app/`（或等价用例层）：组装会话/局内流程与状态转换，不直接操作引擎节点。',
    '- `src/platform/`、`src/ui/`（或等价适配层）：引擎、DOM、渲染、输入与存档接口，薄封装，不在里面藏规则。',
    '- 每个切片独立 `tests/modules/*` 逻辑/集成测试与 `tests/scenes/*.html` 交互场景；相邻已验收行为不能回退。', '',
    '## 切片写入范围', '', '| 切片 | 允许主要模块 | 验收场景 |', '| --- | --- | --- |',
  ]
  if (state.studio.slices.length) {
    for (const slice of state.studio.slices) {
      lines.push(`| ${slice.id} ${esc(slice.title)} | ${slice.modules.map((item) => `\`${esc(item)}\``).join('、')} | \`${esc(slice.testScene)}\` |`)
    }
  } else {
    lines.push('| 未规划 | 先由 G2 生成 3–8 个切片 | — |')
  }
  lines.push('', '## 改动纪律', '',
    '- 只在当前已批准工作单的允许范围与测试内改动；跨模块接口先约定并记录，再并行。',
    '- 重构必须提高可测试性且保护已有行为；禁止借口“顺手”重写其他模块或加未批准依赖。',
    '- 技术栈在 G2 脚手架验证后锁定；如需换引擎/加依赖，先停下征得用户同意并回到 G2。', '')
  return lines.join('\n')
}

/** Generated visual baseline: the frame the user actually chose, not an AI paraphrase. */
export function renderStyleDoc(state: WorkflowState): string {
  if (!state.studio) return ''
  const studio = state.studio
  const rows = parseStyleFrameRow(state.stages.G2?.fields?.styleFrames)
  const feedback = state.stages.G2?.fields?.feedback
  const direction = state.stages.G1?.fields?.artDirection
  const lines = [
    '# STYLE · 视觉与界面反馈基准（插件根据 G2/用户选择生成，勿手改）', '',
    '> 视觉实现必须对照**用户本人选定**的风格帧；不能用形容词、AI 口头代选或“更炫”覆盖。',
    '',
  ]
  if (studio.styleChoice) {
    lines.push(`## 当前锁定基准`, '',
      `- **${esc(studio.styleChoice.label)}**（${dateOnly(studio.styleChoice.chosenAt)} 由用户看图选定）`,
      `- 图片：\`${esc(studio.styleChoice.path)}\``, '')
  } else {
    lines.push('## 当前基准', '', '尚未选定。G2 必须展示 2–3 张同题、同规格完整画面并让用户明确选择；在此之前不要量产美术或锁定视觉。', '')
  }
  if (rows.length) {
    lines.push('## 候选风格帧', '')
    for (const [index, row] of rows.entries()) {
      const mark = studio.styleChoice?.index === index ? ' **[用户已选]**' : ''
      lines.push(`- ${String.fromCharCode(65 + index)} · ${esc(row.label || '未命名')}${mark} — \`${esc(row.path)}\``)
    }
    lines.push('')
  }
  lines.push('## 界面与关键反馈必需项', '', feedback ? String(feedback) : '尚未填写。G2 需写清玩家做决定时必须看到的信息与结果反馈。', '')
  if (direction) lines.push('## G1 初始美术方向（仅约束，不是最终基准）', '', String(direction), '')
  lines.push('## 量产纪律', '',
    '- G3/G4 先跑通玩法并保留占位美术；G6 才按已选风格与 G2 首版预算批量替换关键资产。',
    '- HUD、资源/威胁/目标状态对比与胜负反馈优先保证可读性；新增界面先看信息层级，不堆装饰字。',
    '- 新增资产仍沿用已选风格帧的视角、材质、明暗、比例和配色；不混入另一候选风格。', '')
  return lines.join('\n')
}

/** Generated testing guide for Studio projects. */
export function renderTestingDoc(state: WorkflowState): string {
  if (!state.studio) return ''
  const lines = [
    '# TESTING · 自动测试与亲手验收（插件生成，勿手改）', '',
    '> 测试不是拖慢开发；它是让 AI 能放心改模块、让用户能重复验证的护栏。禁止用自动截图/游玩冒充用户亲手验收。',
    '', '## 常用命令（在项目根目录运行）', '',
    '- `npm test`：完整自动逻辑/集成测试（Vitest）',
    '- `npm run typecheck`：TypeScript 严格类型检查',
    '- `npm run build`：正式构建；产物在 `dist/`',
    '- `npm run dev`：带 host 的开发服务器；按终端显示实际地址打开页面',
    '', '## 每个切片必须有两层验证', '',
    '1. **自动逻辑测试**：放在当前片的测试文件/目录里，测核心规则、数值边界、失败/恢复路径和模块接口；固定 seed/注入时间，断言具体结果，不削弱断言以通过。',
    '2. **独立交互验收场景**：每片都有独立的 `tests/scenes/*.html`，不依赖未来切片；玩家能直接操作并看见结果；运行 `npm run dev` 后打开对应路径。', '',
  ]
  if (state.studio.slices.length) {
    lines.push('| 切片 | 独立验收场景（npm run dev 后打开） | 本片自动测试命令 |', '| --- | --- | --- |')
    for (const slice of state.studio.slices) {
      lines.push(`| ${slice.id} ${esc(slice.title)} | \`/${esc(slice.testScene)}\` | \`${esc(slice.testCommands)}\` |`)
    }
    lines.push('')
  } else lines.push('切片规划后会在此列出每片场景与测试命令。', '')
  lines.push('## 提交报告前必须真实运行', '',
    '- 当前片自动测试命令：退出码 0，实际输出写入报告 checks。',
    '- 完整 `npm test`、`npm run typecheck`、`npm run build`：全部通过；失败必须先修再提交。',
    '- `git status --porcelain`：提交报告前源码与配置工作区干净，有独立新提交；禁止把依赖缓存、dist、日志提交。',
    '- 提交后的报告必须包含实际命令结果、已知限制、风险与团队分工；未运行的命令不得写通过。',
    '', '## 用户亲手验收（AI 不代验）', '',
    '- 当前工作单的 manualSteps 是用户要照着做的操作；按步骤在两个切片/整局里实际验证。',
    '- 用户可当场选择“通过这一片”或“退回返工，重做一轮”。通过才解锁下一片；返工只重做当前片。',
    '- 自动测试绿不等于好玩或可交付；用户的手动验收与 G5 整局拍板不能被 AI 代替。', '')
  return lines.join('\n')
}

export function buildAllDocuments(state: WorkflowState): Record<string, string> {
  const files: Record<string, string> = {}
  files['docs/PRODUCT_BRIEF.md'] = renderProductBrief(state)
  files['docs/SLICE_SPEC.md'] = renderSliceSpec(state)
  files['docs/REVIEW_G5.md'] = renderReviewG5(state)
  files['docs/RELEASE_CHECKLIST.md'] = renderReleaseChecklist(state)
  files['docs/TEAM.md'] = renderTeamDoc(state)
  files['docs/REQUIREMENTS.md'] = renderRequirementsDoc(state)
  if ((state.art?.assets?.length ?? 0) > 0 || (state.art?.decisions?.length ?? 0) > 0) {
    files['docs/ART_PIPELINE.md'] = renderArtDoc(state)
  }
  files['docs/STATUS.md'] = renderStatus(state)
  if (state.studio) {
    files['docs/STUDIO_PLAN.md'] = renderStudioDoc(state)
    files['docs/SLICES.md'] = renderSlicesDoc(state)
    files['docs/ARCHITECTURE.md'] = renderArchitectureDoc(state)
    files['docs/STYLE.md'] = renderStyleDoc(state)
    files['docs/TESTING.md'] = renderTestingDoc(state)
  }

  const current = state.currentStage !== 'done' ? (state.studio ? studioStageSpec(state.currentStage) : STAGE_BY_ID[state.currentStage]) : null
  const activeStage = current?.workOrder ? state.stages[current.id] : null
  const activeHasContent = Boolean(activeStage && activeStage.workOrderId && Object.values(activeStage.fields ?? {}).some((value) => {
    if (typeof value === 'string') return clean(value).length > 0
    if (Array.isArray(value)) return value.some((item) => clean(item?.a) || clean(item?.b))
    return value !== null && value !== undefined && value !== ''
  }))
  files['docs/WORK_ORDER.md'] = activeHasContent && activeStage && current
    ? renderWorkOrderDocument(state, { ...activeStage, stageId: current.id })
    : renderPlaceholderWorkOrder(state)

  for (const entry of state.archive?.workOrders ?? []) {
    const archiveStage = { ...entry, stageId: entry.stageId, archivedAt: entry.archivedAt }
    const status = entry.passed ? '已通过' : '已归档（本批已提交给用户验收）'
    const path = `docs/work-orders/${entry.workOrderId}-${entry.stageId}.md`
    files[path] = renderWorkOrderDocument(state, archiveStage, { status, archive: true })
  }
  return files
}
