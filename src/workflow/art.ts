/**
 * Requirement-driven art pipeline ledger.
 *
 * The AI may plan assets, write briefs/prompts, drive external tools and
 * attach outputs. It cannot accept its own art or choose a user-facing design
 * option: those transitions live behind the owner-only API in the service.
 */

import type {
  ArtAsset, ArtAssetKind, ArtAssetStatus, ArtDecision, ArtDecisionOption, ArtPipeline,
  ArtProviderView, ArtState, ArtView, CycleEvent, RequirementItem, WorkflowState,
} from '../shared/contract'
import { WorkflowError } from './errors'

export const ART_KINDS: ArtAssetKind[] = ['character', 'environment', 'prop', 'icon', 'ui', 'vfx', 'other']
export const ART_PIPELINES: ArtPipeline[] = ['meshy_image', 'meshy_3d', 'blender_refine', 'manual']
export const ART_KIND_LABELS: Record<ArtAssetKind, string> = {
  character: '角色', environment: '场景', prop: '道具', icon: '图标', ui: '界面', vfx: '特效', other: '其他',
}
export const ART_PIPELINE_LABELS: Record<ArtPipeline, string> = {
  meshy_image: 'Meshy · 概念/参考图', meshy_3d: 'Meshy · 3D 模型', blender_refine: 'Blender · 修模/渲染', manual: '手绘/手动整理',
}

const ART_PREFIX = '.dsh-game-workflow/art/'

export function defaultArtState(): ArtState {
  return { nextAssetSeq: 1, nextDecisionSeq: 1, assets: [], decisions: [] }
}

/** Merge legacy/missing art state without discarding unknown future fields. */
export function normalizeArtState(raw: ArtState | undefined): ArtState {
  const base = defaultArtState()
  if (!raw || typeof raw !== 'object') return base
  const assets = Array.isArray(raw.assets) ? raw.assets.filter((item) => item && typeof item.id === 'string') : []
  const decisions = Array.isArray(raw.decisions) ? raw.decisions.filter((item) => item && typeof item.id === 'string') : []
  const maxSeq = (ids: string[], prefix: string, fallback: number) => Math.max(fallback, ...ids.map((id) => {
    const match = new RegExp(`^${prefix}-(\\d+)$`).exec(id)
    return match ? Number(match[1]) + 1 : 0
  }))
  return {
    nextAssetSeq: maxSeq(assets.map((item) => item.id), 'A', Number.isFinite(raw.nextAssetSeq) ? raw.nextAssetSeq : 1),
    nextDecisionSeq: maxSeq(decisions.map((item) => item.id), 'D', Number.isFinite(raw.nextDecisionSeq) ? raw.nextDecisionSeq : 1),
    assets: assets.map((asset) => ({
      ...asset,
      requirementIds: Array.isArray(asset.requirementIds) ? asset.requirementIds : [],
      decisionId: asset.decisionId ?? null,
      outputs: Array.isArray(asset.outputs) ? asset.outputs : [],
      note: typeof asset.note === 'string' ? asset.note : '',
      submittedAt: asset.submittedAt ?? null,
      acceptedAt: asset.acceptedAt ?? null,
    })),
    decisions: decisions.map((decision) => ({
      ...decision,
      requirementIds: Array.isArray(decision.requirementIds) ? decision.requirementIds : [],
      options: Array.isArray(decision.options) ? decision.options : [],
      recommendedOptionId: decision.recommendedOptionId ?? null,
      status: decision.status ?? 'open',
      chosenOptionId: decision.chosenOptionId ?? null,
      note: typeof decision.note === 'string' ? decision.note : '',
      decidedAt: decision.decidedAt ?? null,
    })),
  }
}

export function defaultArtProviders(): ArtProviderView[] {
  return [
    {
      id: 'meshy', label: 'Meshy MCP', state: 'unknown',
      detail: '当前 Host 没有提供 Meshy 连接探测结果。',
      nextStep: '在 DSH Connectors 连接 Meshy MCP（需要用户本人登录授权）。',
    },
    {
      id: 'blender', label: 'Blender MCP', state: 'unknown',
      detail: '当前 Host 没有提供 Blender 连接探测结果。',
      nextStep: '启用 Blender 插件并在 Blender 中连接本机桥接服务。',
    },
  ]
}

export function artView(state: WorkflowState, providers: ArtProviderView[] = defaultArtProviders()): ArtView {
  const art = normalizeArtState(state.art)
  return {
    assets: art.assets,
    decisions: art.decisions,
    openDecisions: art.decisions.filter((item) => item.status === 'open').length,
    reviewAssets: art.assets.filter((item) => item.status === 'review').length,
    providers,
  }
}

const clean = (value: unknown): string => typeof value === 'string' ? value.trim() : ''

function artFail(code: string, message: string): never {
  throw new WorkflowError(code, message)
}

function requireText(value: unknown, field: string, max: number): string {
  const text = clean(value)
  if (!text) artFail('ART_INVALID', `${field} 必填。`)
  if (text.length > max) artFail('ART_INVALID', `${field} 请控制在 ${max} 字以内。`)
  return text
}

function optionalText(value: unknown, field: string, max: number): string {
  const text = clean(value)
  if (text.length > max) artFail('ART_INVALID', `${field} 请控制在 ${max} 字以内。`)
  return text
}

function requirementIdsOf(state: WorkflowState, raw: unknown): string[] {
  const values: string[] = Array.isArray(raw)
    ? raw.map((item) => clean(item))
    : clean(raw).split(/[,，\s]+/).filter(Boolean)
  const ids = [...new Set(values)]
  if (ids.length === 0) artFail('ART_REQUIREMENTS_REQUIRED', '美术资产必须关联至少一条真实需求（requirementIds），不能凭空开工。')
  if (ids.length > 30) artFail('ART_INVALID', '一个资产最多关联 30 条需求。')
  const known = new Set((state.requirements ?? []).map((item) => item.id))
  const unknown = ids.filter((id) => !known.has(id))
  if (unknown.length > 0) artFail('ART_REQUIREMENT_UNKNOWN', `找不到这些需求：${unknown.join('、')}。先让用户新增需求或从 status.requirements 中选真实编号。`)
  return ids
}

function requireAsset(state: WorkflowState, id: unknown): ArtAsset {
  const assetId = clean(id)
  if (!assetId) artFail('ART_INVALID', 'assetId 必填。')
  // Mutate the normalized ledger on `state`, not a throwaway copy: callers
  // (accept/rework/producing/record output) must persist the same object.
  const art = ensureArt(state)
  const asset = art.assets.find((item) => item.id === assetId)
  if (!asset) artFail('ART_NOT_FOUND', `找不到美术资产 ${assetId}。`)
  return asset
}

function ensureArt(state: WorkflowState): ArtState {
  state.art = normalizeArtState(state.art)
  return state.art!
}

export interface PlanArtInput {
  title?: unknown
  requirementIds?: unknown
  kind?: unknown
  pipeline?: unknown
  purpose?: unknown
  styleBrief?: unknown
  acceptance?: unknown
  prompt?: unknown
  note?: unknown
}

/** AI planning step: create one requirement-linked asset brief. */
export function planArt(state: WorkflowState, input: PlanArtInput, now: string): ArtAsset {
  const art = ensureArt(state)
  if (art.assets.length >= 240) artFail('ART_LIMIT', '一个项目最多保存 240 个美术资产；请先清理或合并。')
  const title = requireText(input.title, 'title', 120)
  const duplicate = art.assets.find((item) => item.title === title && item.status !== 'accepted')
  if (duplicate) artFail('ART_DUPLICATE', `已经有未验收的同名资产 ${duplicate.id}「${title}」；请更新它或换一个明确的标题。`)
  const requirementIds = requirementIdsOf(state, input.requirementIds)
  const kind = clean(input.kind) as ArtAssetKind
  if (!ART_KINDS.includes(kind)) artFail('ART_INVALID', `kind 必须是：${ART_KINDS.join(' / ')}。`)
  const pipeline = clean(input.pipeline) as ArtPipeline
  if (!ART_PIPELINES.includes(pipeline)) artFail('ART_INVALID', `pipeline 必须是：${ART_PIPELINES.join(' / ')}。`)
  const asset: ArtAsset = {
    id: `A-${String(art.nextAssetSeq).padStart(3, '0')}`,
    title,
    requirementIds,
    kind,
    pipeline,
    purpose: requireText(input.purpose, 'purpose', 1000),
    styleBrief: requireText(input.styleBrief, 'styleBrief', 2000),
    acceptance: requireText(input.acceptance, 'acceptance', 1200),
    prompt: optionalText(input.prompt, 'prompt', 6000),
    status: 'planned',
    decisionId: null,
    outputs: [],
    note: optionalText(input.note, 'note', 1000),
    createdAt: now,
    updatedAt: now,
    submittedAt: null,
    acceptedAt: null,
  }
  art.nextAssetSeq += 1
  art.assets.push(asset)
  return asset
}

/** Agent-side refinement: cannot set accepted/review or fabricate an output. */
export function updateArt(state: WorkflowState, input: Record<string, unknown>, now: string): ArtAsset {
  const asset = requireAsset(state, input.id ?? input.assetId)
  if (asset.status === 'accepted') artFail('ART_ALREADY_ACCEPTED', `${asset.id} 已被用户验收，不能悄悄改设计；有新想法请新增需求或下一轮资产。`)
  if (asset.status === 'needs_decision') {
    const decision = normalizeArtState(state.art).decisions.find((item) => item.id === asset.decisionId)
    if (decision?.status === 'open') artFail('ART_AWAITING_USER', `用户还没为 ${decision.id} 拍板；不要绕过用户选择改写方案。`)
  }
  if (input.title !== undefined) {
    const title = requireText(input.title, 'title', 120)
    const duplicate = normalizeArtState(state.art).assets.find((item) => item.id !== asset.id && item.title === title && item.status !== 'accepted')
    if (duplicate) artFail('ART_DUPLICATE', `已有同名资产 ${duplicate.id}「${title}」。`)
    asset.title = title
  }
  if (input.requirementIds !== undefined) asset.requirementIds = requirementIdsOf(state, input.requirementIds)
  if (input.kind !== undefined) {
    const kind = clean(input.kind) as ArtAssetKind
    if (!ART_KINDS.includes(kind)) artFail('ART_INVALID', `kind 必须是：${ART_KINDS.join(' / ')}。`)
    asset.kind = kind
  }
  if (input.pipeline !== undefined) {
    const pipeline = clean(input.pipeline) as ArtPipeline
    if (!ART_PIPELINES.includes(pipeline)) artFail('ART_INVALID', `pipeline 必须是：${ART_PIPELINES.join(' / ')}。`)
    asset.pipeline = pipeline
  }
  if (input.purpose !== undefined) asset.purpose = requireText(input.purpose, 'purpose', 1000)
  if (input.styleBrief !== undefined) asset.styleBrief = requireText(input.styleBrief, 'styleBrief', 2000)
  if (input.acceptance !== undefined) asset.acceptance = requireText(input.acceptance, 'acceptance', 1200)
  if (input.prompt !== undefined) asset.prompt = optionalText(input.prompt, 'prompt', 6000)
  if (input.note !== undefined) asset.note = optionalText(input.note, 'note', 1000)
  asset.updatedAt = now
  return asset
}

/** Mark that AI started generating/refining an asset in an external tool. */
export function markArtProducing(state: WorkflowState, input: Record<string, unknown>, now: string): ArtAsset {
  const asset = requireAsset(state, input.id ?? input.assetId)
  if (asset.status === 'accepted') artFail('ART_ALREADY_ACCEPTED', `${asset.id} 已验收，不需要重新制作。`)
  if (asset.status === 'needs_decision') artFail('ART_AWAITING_USER', '等用户选完方案后再开始生成。')
  if (asset.status === 'review') artFail('ART_IN_REVIEW', `${asset.id} 正在等用户验收；要覆盖请用新输出说明原因。`)
  asset.status = 'producing'
  asset.note = optionalText(input.note, 'note', 1000) || asset.note
  asset.updatedAt = now
  return asset
}

/**
 * Attach a real generated/refined output. Only local preview files inside the
 * plugin's art folder are accepted, so the owner-only asset route can never be
 * used to read arbitrary project files.
 */
export function recordArtOutput(state: WorkflowState, input: Record<string, unknown>, now: string): ArtAsset {
  const asset = requireAsset(state, input.assetId ?? input.id)
  if (asset.status === 'accepted') artFail('ART_ALREADY_ACCEPTED', `${asset.id} 已被用户验收。`)
  if (asset.status === 'needs_decision') artFail('ART_AWAITING_USER', '还有美术方案等用户拍板，不能先做完再让用户“选”。')
  const label = requireText(input.label, 'label', 80)
  let outputPath = clean(input.file).replaceAll('\\', '/')
  while (outputPath.startsWith('./')) outputPath = outputPath.slice(2)
  if (!outputPath.startsWith(ART_PREFIX) || outputPath.includes('..') || outputPath.includes('\0') || outputPath.length > 300) {
    artFail('ART_PATH_INVALID', `预览文件必须放在项目内 ${ART_PREFIX}${asset.id}/ 下；拒绝任意路径。`)
  }
  const tool = clean(input.tool) as ArtAsset['outputs'][number]['tool']
  if (!['meshy', 'blender', 'manual', 'other'].includes(tool)) artFail('ART_INVALID', 'tool 必须是 meshy / blender / manual / other。')
  const art = normalizeArtState(state.art)
  const duplicate = art.assets.flatMap((item) => item.outputs).find((item) => item.path === outputPath && item.label === label)
  if (duplicate) artFail('ART_OUTPUT_DUPLICATE', '相同文件与标签的输出已经记录过，不需要重复登记。')
  asset.outputs.push({
    label,
    path: outputPath,
    tool,
    taskId: optionalText(input.taskId, 'taskId', 160),
    note: optionalText(input.note, 'note', 800),
    createdAt: now,
  })
  asset.status = 'review'
  asset.submittedAt = now
  asset.acceptedAt = null
  asset.note = optionalText(input.note, 'note', 800) || asset.note
  asset.updatedAt = now
  return asset
}

export interface RequestArtDecisionInput {
  assetId?: unknown
  title?: unknown
  question?: unknown
  options?: unknown
  recommendedOptionId?: unknown
  note?: unknown
}

/** Ask the user to choose among concrete visual/delivery options. */
export function requestArtDecision(state: WorkflowState, input: RequestArtDecisionInput, now: string): ArtDecision {
  const asset = requireAsset(state, input.assetId)
  if (asset.status === 'accepted') artFail('ART_ALREADY_ACCEPTED', `${asset.id} 已验收，不需要重新让用户选方案。`)
  if (asset.status === 'review' && asset.outputs.length > 0) artFail('ART_IN_REVIEW', `${asset.id} 已经有成品等用户验收；新方案请作为新的返工轮次说明。`)
  if (!Array.isArray(input.options) || input.options.length < 2 || input.options.length > 6) {
    artFail('ART_INVALID', 'options 必须是 2–6 个具体方案；高级美术方案不能只给一个“看着办”。')
  }
  const options: ArtDecisionOption[] = input.options.map((raw, index) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) artFail('ART_INVALID', `第 ${index + 1} 个方案必须是对象。`)
    const record = raw as Record<string, unknown>
    const id = clean(record.id) || String.fromCharCode(65 + index)
    if (!/^[A-Za-z][A-Za-z0-9_-]{0,19}$/.test(id)) artFail('ART_INVALID', `方案 id「${id}」格式不正确。`)
    return {
      id,
      label: requireText(record.label, `第 ${index + 1} 个方案的 label`, 100),
      summary: requireText(record.summary, `第 ${index + 1} 个方案的 summary`, 800),
      tradeoffs: requireText(record.tradeoffs, `第 ${index + 1} 个方案的 tradeoffs`, 800),
      preview: optionalText(record.preview, `第 ${index + 1} 个方案的 preview`, 600),
    }
  })
  if (new Set(options.map((item) => item.id)).size !== options.length) artFail('ART_INVALID', '方案 id 不能重复。')
  const recommended = clean(input.recommendedOptionId) || null
  if (recommended && !options.some((item) => item.id === recommended)) artFail('ART_INVALID', 'recommendedOptionId 必须是 options 中的一个 id。')
  // requireAsset already normalized state.art; re-normalizing would clone the
  // ledger and leave `asset` pointing at an unpersisted copy.
  const art = state.art!
  for (const previous of art.decisions) {
    if (previous.status === 'open' && previous.assetId === asset.id) previous.status = 'withdrawn'
  }
  const decision: ArtDecision = {
    id: `D-${String(art.nextDecisionSeq).padStart(3, '0')}`,
    assetId: asset.id,
    requirementIds: [...asset.requirementIds],
    title: optionalText(input.title, 'title', 120) || asset.title,
    question: requireText(input.question, 'question', 500),
    options,
    recommendedOptionId: recommended,
    status: 'open',
    chosenOptionId: null,
    note: '',
    createdAt: now,
    decidedAt: null,
  }
  art.nextDecisionSeq += 1
  art.decisions.push(decision)
  asset.decisionId = decision.id
  asset.status = 'needs_decision'
  asset.updatedAt = now
  return decision
}

/** Owner-only choice: AI never reaches this without the user's real selection. */
export function decideArt(
  state: WorkflowState, input: Record<string, unknown>, now: string,
): { decision: ArtDecision; asset: ArtAsset } {
  const decisionId = clean(input.decisionId ?? input.id)
  if (!decisionId) artFail('ART_DECISION_REQUIRED', 'decisionId 必填。')
  const art = ensureArt(state)
  const decision = art.decisions.find((item) => item.id === decisionId)
  if (!decision) artFail('ART_DECISION_NOT_FOUND', `找不到美术方案 ${decisionId}。`)
  if (decision.status !== 'open') artFail('ART_DECISION_CLOSED', `${decision.id} 已经处理过（${decision.status}），不能重复提交或改写。`)
  const optionId = clean(input.optionId)
  const option = decision.options.find((item) => item.id === optionId)
  if (!option) artFail('ART_OPTION_UNKNOWN', '请选择方案列表中的一个真实选项。')
  const note = optionalText(input.note, 'note', 1000)
  decision.status = 'decided'
  decision.chosenOptionId = optionId
  decision.note = note
  decision.decidedAt = now
  const asset = art.assets.find((item) => item.id === decision.assetId)
  if (asset) {
    asset.status = 'ready'
    asset.note = `用户选择 ${option.id}「${option.label}」${note ? `：${note}` : ''}`
    asset.updatedAt = now
  }
  return { decision, asset: asset! }
}

export function artDecisionEvent(decision: ArtDecision, asset: ArtAsset | undefined): Omit<CycleEvent, 'id' | 'at'> {
  const chosen = decision.options.find((item) => item.id === decision.chosenOptionId)
  return {
    kind: 'art_decision',
    title: `美术方案 ${decision.id} 已由用户选择`,
    detail: `${decision.title}：${chosen?.label ?? decision.chosenOptionId ?? ''}${decision.note ? `（${decision.note}）` : ''}`,
    requirementIds: [...decision.requirementIds],
    workOrderId: null,
  }
}

/** Owner-only visual acceptance; never exposed as an AI tool action. */
export function reviewArt(
  state: WorkflowState, input: Record<string, unknown>, now: string,
): { asset: ArtAsset; event: Omit<CycleEvent, 'id' | 'at'> } {
  const asset = requireAsset(state, input.assetId ?? input.id)
  if (asset.status !== 'review') artFail('ART_NOT_IN_REVIEW', `${asset.id} 当前不在待验收状态（${asset.status}）。`)
  const decision = clean(input.decision)
  const note = optionalText(input.note, 'note', 1000)
  if (decision === 'accept') {
    asset.status = 'accepted'
    asset.acceptedAt = now
    asset.updatedAt = now
    asset.note = note || '用户已验收这项美术资产。'
    return {
      asset,
      event: {
        kind: 'art_accepted', title: `美术 ${asset.id} 已验收`,
        detail: `${asset.title}${note ? `：${note}` : ''}`,
        requirementIds: [...asset.requirementIds], workOrderId: null,
      },
    }
  }
  if (decision === 'rework') {
    if (note.length < 6) artFail('INVALID_NOTE', '退回美术修改必须写清原因和再验条件（至少 6 个字）。')
    asset.status = 'rework'
    asset.acceptedAt = null
    asset.updatedAt = now
    asset.note = note || '用户要求返修；请按验收意见重新制作并提交。'
    return {
      asset,
      event: {
        kind: 'art_rework', title: `美术 ${asset.id} 已退回修改`,
        detail: `${asset.title}${note ? `：${note}` : ''}`,
        requirementIds: [...asset.requirementIds], workOrderId: null,
      },
    }
  }
  artFail('ART_INVALID', 'decision 必须是 accept 或 rework。')
}

/** Requirement ids that a review action can reasonably touch. */
export function linkedRequirementIds(state: WorkflowState, workOrderId: string | null): string[] {
  if (!workOrderId) return []
  return (state.requirements ?? []).filter((item) => item.workOrderId === workOrderId).map((item) => item.id)
}

export function requirementTitleMap(state: WorkflowState): Record<string, RequirementItem> {
  return Object.fromEntries((state.requirements ?? []).map((item) => [item.id, item]))
}
