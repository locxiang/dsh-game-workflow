/**
 * Game Workflow domain service.
 *
 * One operation is implemented once here for both callers:
 * - the Web panel calls it through the owner-only HTTP route in host/route.js;
 * - the DSH tool calls it through host/tool.js.
 *
 * User authority stays user-only: gate passing, work-order approval, check
 * sign-off, reopening a previous gate and archiving are not exposed as agent
 * tool actions. The agent may only read state, edit G1/G2 drafts, register a
 * team plan and submit an implementation report.
 */

import { promises as fs, existsSync, realpathSync, statSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  STAGES, STAGE_BY_ID, STAGE_IDS, STAGE_INDEX, PROMPTS, TEAM_GUIDE, G6_BATCH_OPTIONS,
} from './spec'
import {
  BLUEPRINT, BLUEPRINT_KEYS, validateBlueprint, blueprintSummary, complexityOf, styleName,
} from './blueprint'
import { buildBriefDraft, buildSliceDraft, buildStageDraft } from './drafts'
import { buildAllDocuments, workOrderStatus } from './docs'
import { WorkflowError } from './errors'
import { appendCycleEvent, buildCycleView, makeCycleEvent } from './development-cycle'
import {
  ART_KIND_LABELS, artDecisionEvent, artView, decideArt, defaultArtProviders, defaultArtState,
  linkedRequirementIds, markArtProducing, normalizeArtState, planArt, recordArtOutput, requestArtDecision,
  reviewArt, updateArt,
} from './art'
import {
  STUDIO_STACKS, activeSliceOf, allSlicesAccepted, buildStudioStackProposal, defaultStudioState, isStudio,
  missingDiscoveryAnswers, nextDiscoveryQuestion, nextPlannedSlice, patchStudioDiscovery,
  recommendStudioStack, startStudioDiscovery,
  parseStyleFrameRow, planSlices, sliceWorkOrderFields, starterFiles, studioStageSpec,
  studioStageSpecs, studioStagePrompt, styleFrameImagePath, validateStyleFrames, type StudioInputError,
} from './studio'
import {
  applyProductionAgentOp, applyProductionOwnerDecision, buildProductionView,
  defaultProductionState, normalizeProductionState, productionDocuments,
} from './journey'
import {
  charterPath, renderArchitectureGuide, renderRoleCharter, renderTeamCharterIndex,
} from './team-charters'
import type {
  ArchivedWorkOrder, ArtProviderView, BlueprintSelection, BootstrapPayload, CycleEvent, FeaturePacket, FieldSpec, FieldValue, ProjectResponse,
  ProjectSummary, ProjectView, PromptInfo, Readiness, RequirementItem, RequirementKind,
  RequirementPriority, RequirementStatus, SpecPayload, StageId, StageReport, StageSpec, StageState,
  StageView, StudioSlice, StudioStackId, TeamRole, WorkflowState,
} from '../shared/contract'

const SCHEMA_VERSION = 1
const GUIDANCE_MARKER = '<!-- dsh-game-workflow:guidance v2 -->'
// Exact hashes of the guidance copied into projects by the previous form-first
// release. Only those untouched plugin copies are migrated; custom edits stay.
const LEGACY_GUIDANCE_SHA256: Record<string, string> = {
  'DSH_RULES.md': 'c125b4bc8da554ff428b0e75ef728a0841ea227ef1c08447eef8db73c9253d77',
  'PLAYBOOK.md': 'b1781edd6c77a63d55af25a34e64e3e48a7ae7cb718be59beabac584dccea1af',
}
const STATE_DIR = '.dsh-game-workflow'
const STATE_FILE = 'state.json'
const WORK_ORDER_CONTENT = (field: FieldSpec): boolean => field.key !== 'batchKind'
type ProjectMode = 'classic' | 'studio'

function stageSpecsFor(state: WorkflowState): StageSpec[] {
  return isStudio(state) ? studioStageSpecs() : STAGES
}

function stageSpecFor(state: WorkflowState, stageId: string): StageSpec {
  return (isStudio(state) ? studioStageSpec(stageId) : STAGE_BY_ID[stageId]) ?? STAGE_BY_ID[stageId]
}

function asWorkflowError(error: unknown): unknown {
  if (error && typeof error === 'object' && (error as any).code && !(error instanceof WorkflowError)) {
    const name = String((error as any).name ?? '')
    if (name === 'StudioInputError' || String((error as any).code).startsWith('INVALID_STUDIO')) {
      return new WorkflowError(String((error as any).code ?? 'INVALID_STUDIO_INPUT'), String((error as any).message ?? error))
    }
  }
  return error
}

/**
 * Find the package root whether this module runs from src/workflow or from
 * the bundled lib/index.js artifact. Resource presence is the reliable marker:
 * the module location changes after bundling, the package files do not.
 */
function findResourceRoot(startDir) {
  let dir = startDir
  for (let depth = 0; depth < 8; depth += 1) {
    if (existsSync(path.join(dir, 'DSH_RULES.md')) && existsSync(path.join(dir, 'templates'))) return dir
    const parent = path.dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  return path.resolve(startDir, '..', '..')
}

const RESOURCE_ROOT = findResourceRoot(path.dirname(fileURLToPath(import.meta.url)))

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T
const nowIso = (now: () => Date): string => now().toISOString()
const cleanText = (value: unknown, label = '内容'): string => {
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string') throw new WorkflowError('INVALID_FIELD', `${label}必须是文字`)
  return value.replace(/\r\n/g, '\n').trim()
}

const REQUIREMENT_KINDS: RequirementKind[] = ['feature', 'content', 'fix', 'polish', 'tech']
const REQUIREMENT_PRIORITIES: RequirementPriority[] = ['P0', 'P1', 'P2']
const REQUIREMENT_STATUSES: RequirementStatus[] = ['backlog', 'planned', 'in_progress', 'review', 'done', 'parked']
const REQUIREMENT_LIMIT = 500

function requirementSeq(id: unknown): number {
  const match = /^R-(\d+)$/.exec(String(id ?? ''))
  return match ? Number(match[1]) : 0
}

function nextRequirementId(state: WorkflowState): string {
  const used = state.requirements.reduce((max, item) => Math.max(max, requirementSeq(item.id)), 0)
  const sequence = Math.max(state.nextRequirementSeq || 1, used + 1)
  state.nextRequirementSeq = sequence + 1
  return `R-${String(sequence).padStart(3, '0')}`
}

function knownWorkOrderIds(state: WorkflowState): Set<string> {
  const ids = new Set<string>()
  for (const stage of Object.values(state.stages)) if (stage.workOrderId) ids.add(stage.workOrderId)
  for (const entry of state.archive?.workOrders ?? []) ids.add(entry.workOrderId)
  return ids
}

function transitionLinkedRequirements(
  state: WorkflowState,
  workOrderId: string | null | undefined,
  from: RequirementStatus[],
  to: RequirementStatus,
  now: string,
): boolean {
  if (!workOrderId) return false
  let changed = false
  for (const item of state.requirements ?? []) {
    if (item.workOrderId === workOrderId && from.includes(item.status) && item.status !== to) {
      // A ticket the user explicitly retired for changes must not slip into
      // done on an old report. It returns to review only after resubmission.
      if (to === 'done' && item.changesRequestedAt) continue
      item.status = to
      item.updatedAt = now
      if (to === 'review' || to === 'in_progress') {
        item.changesRequestedAt = null
        if (to === 'review') item.reviewNote = ''
      }
      changed = true
    }
  }
  return changed
}

/**
 * Keep requirements explicitly linked to a feature packet in step with the
 * feature's real lifecycle. Agent transitions can move work to review, never
 * to done: only an owner decision can complete linked requirements. A ticket
 * already flagged as needing changes is not swept into done by an old report.
 */
function transitionFeatureRequirements(
  state: WorkflowState,
  requirementIds: readonly string[] | null | undefined,
  from: RequirementStatus[],
  to: RequirementStatus,
  now: string,
  markChangesRequested = false,
): boolean {
  const ids = new Set(requirementIds ?? [])
  if (ids.size === 0) return false
  let changed = false
  for (const item of state.requirements ?? []) {
    if (!ids.has(item.id) || !from.includes(item.status) || item.status === to) continue
    if (to === 'done' && item.changesRequestedAt) continue
    item.status = to
    item.updatedAt = now
    if (markChangesRequested && (to === 'planned' || to === 'backlog')) {
      item.changesRequestedAt = now
    }
    if (to === 'in_progress' || to === 'review') {
      item.changesRequestedAt = null
      if (to === 'review') item.reviewNote = ''
    }
    changed = true
  }
  return changed
}

const statePathOf = (projectDir: string): string => path.join(projectDir, STATE_DIR, STATE_FILE)

function normalizeProjectPath(input: unknown): string {
  if (typeof input !== 'string' || input.trim() === '') {
    throw new WorkflowError('INVALID_PATH', '请填写项目目录')
  }
  let raw = input.trim()
  if (raw === '~') raw = os.homedir()
  else if (raw.startsWith('~/') || raw.startsWith('~\\')) raw = path.join(os.homedir(), raw.slice(2))
  const resolved = path.resolve(raw)
  const root = path.parse(resolved).root
  if (resolved === root) {
    throw new WorkflowError('INVALID_PATH', '项目目录不能是磁盘根目录，请选择或填写一个具体文件夹')
  }
  return resolved
}

async function pathExists(target: string): Promise<boolean> {
  try {
    await fs.access(target)
    return true
  } catch {
    return false
  }
}

async function readJsonFile(file: string, fallback?: unknown): Promise<any> {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'))
  } catch (error) {
    if (error?.code === 'ENOENT' && fallback !== undefined) return fallback
    throw error
  }
}

async function atomicWrite(file: string, content: string): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true })
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`
  await fs.writeFile(temp, content, 'utf8')
  await fs.rename(temp, file)
}

function defaultRows(fieldSpec: FieldSpec): Array<{ a: string; b: string }> {
  const minimum = fieldSpec.type === 'rows' ? fieldSpec.minItems : 0
  const count = Math.max(0, minimum)
  return Array.from({ length: count }, () => ({ a: '', b: '' }))
}

function defaultFieldValue(fieldSpec: FieldSpec): FieldValue {
  if (fieldSpec.type === 'rows') return defaultRows(fieldSpec)
  if (fieldSpec.type === 'choice') {
    if (fieldSpec.key === 'batchKind') return fieldSpec.options.some((option) => option.value === 'styleframe')
      ? 'styleframe'
      : fieldSpec.options[0]?.value ?? ''
    return ''
  }
  return ''
}

function defaultFields(stageSpec: StageSpec): Record<string, FieldValue> {
  return Object.fromEntries(stageSpec.fields.map((fieldSpec) => [fieldSpec.key, defaultFieldValue(fieldSpec)]))
}

function defaultChecks(stageSpec: StageSpec): Record<string, boolean> {
  return Object.fromEntries(stageSpec.checks.map((item) => [item.key, false]))
}

function blankStage(stageSpec: StageSpec, passedAt: string | null = null): StageState {
  return {
    fields: defaultFields(stageSpec),
    checks: defaultChecks(stageSpec),
    passedAt,
    approved: false,
    approvedAt: null,
    workOrderId: null,
    report: null,
    plan: null,
  }
}

function createInitialState(
  name: string, now: string, g0: { passed: boolean; gitOk: boolean }, mode: ProjectMode = 'classic',
  onboarding: 'discovery' | 'legacy' = 'discovery',
): WorkflowState {
  const specs = mode === 'studio' ? studioStageSpecs() : STAGES
  const stages = {} as Record<StageId, StageState>
  for (const spec of specs) stages[spec.id] = blankStage(spec)
  const g0Stage = stages.G0
  for (const check of specs.find((spec) => spec.id === 'G0')!.checks) g0Stage.checks[check.key] = true
  if (!g0.passed) {
    g0Stage.checks.git = Boolean(g0.gitOk)
    g0Stage.passedAt = null
  } else {
    g0Stage.passedAt = now
  }
  return {
    schemaVersion: SCHEMA_VERSION,
    project: { name, createdAt: now, updatedAt: now },
    blueprint: null,
    currentStage: g0.passed ? 'G1' : 'G0',
    completedAt: null,
    nextWorkOrderSeq: 1,
    nextRequirementSeq: 1,
    requirements: [],
    stages,
    archive: { workOrders: [] },
    team: { roster: [], updatedAt: null },
    art: defaultArtState(),
    production: defaultProductionState(now),
    journal: [],
    ...(mode === 'studio' ? {
      studio: {
        ...defaultStudioState(),
        discovery: onboarding === 'discovery' ? startStudioDiscovery(now) : null,
      },
    } : {}),
    updatedAt: now,
  }
}

function assertStateShape(state: WorkflowState, dir: string): WorkflowState {
  if (!state || typeof state !== 'object' || state.schemaVersion !== SCHEMA_VERSION) {
    throw new WorkflowError('STATE_INVALID', `工作流状态文件版本不受支持：${statePathOf(dir)}`)
  }
  if (state.currentStage !== 'done' && !STAGE_BY_ID[state.currentStage]) {
    throw new WorkflowError('STATE_INVALID', `工作流状态里的当前阶段无效：${statePathOf(dir)}`)
  }
  for (const id of STAGE_IDS) {
    const stage = state.stages?.[id]
    if (!stage || typeof stage.fields !== 'object' || typeof stage.checks !== 'object') {
      throw new WorkflowError('STATE_INVALID', `工作流状态缺少 ${id} 数据：${statePathOf(dir)}`)
    }
  }
  if (!state.team || typeof state.team !== 'object') state.team = { roster: [], updatedAt: null }
  if (!Array.isArray(state.team.roster)) state.team.roster = []
  if (!state.archive || !Array.isArray(state.archive.workOrders)) state.archive = { workOrders: [] }
  // Backlog is additive: older projects open without rewriting their state.
  if (!Array.isArray(state.requirements)) state.requirements = []
  state.art = normalizeArtState(state.art)
  state.production = normalizeProductionState(state.production)
  if (!Array.isArray(state.journal)) state.journal = []
  if (!Number.isInteger(state.nextRequirementSeq) || state.nextRequirementSeq < 1) state.nextRequirementSeq = 1
  const highestRequirement = state.requirements.reduce((max, item) => Math.max(max, requirementSeq(item?.id)), 0)
  if (state.nextRequirementSeq <= highestRequirement) state.nextRequirementSeq = highestRequirement + 1
  if (state.studio) {
    const studio = state.studio as any
    if (studio.mode !== 'studio' && studio.mode !== 'classic') {
      throw new WorkflowError('STATE_INVALID', `工作流状态里的工作模式无效：${statePathOf(dir)}`)
    }
    const defaults = defaultStudioState()
    state.studio = {
      ...defaults, ...studio,
      discovery: studio.discovery ?? null,
      slices: Array.isArray(studio.slices) ? studio.slices : [],
    }
  }
  return state
}

function stateEmptyField(fieldSpec: FieldSpec, value: FieldValue | undefined): boolean {
  if (fieldSpec.type === 'rows') {
    return !Array.isArray(value) || value.every((item) => !cleanText(item?.a) && !cleanText(item?.b))
  }
  return !cleanText(value)
}

function stageHasWorkOrderContent(stage: Pick<StageState, 'fields'>, stageSpec: StageSpec): boolean {
  return stageSpec.fields.some((fieldSpec) => WORK_ORDER_CONTENT(fieldSpec) && !stateEmptyField(fieldSpec, stage.fields[fieldSpec.key]))
}

function archivedG6(state: WorkflowState): ArchivedWorkOrder[] {
  return (state.archive?.workOrders ?? []).filter((entry) => entry.stageId === 'G6')
}

function sanitizeFieldValue(fieldSpec: FieldSpec, value: unknown): FieldValue {
  const label = `${fieldSpec.label}：`
  if (fieldSpec.type === 'text' || fieldSpec.type === 'textarea') {
    return cleanText(value, label)
  }
  if (fieldSpec.type === 'choice') {
    if (value === undefined || value === null || value === '') return ''
    if (typeof value !== 'string' || !fieldSpec.options.some((option) => option.value === value)) {
      throw new WorkflowError('INVALID_FIELD', `${label}请选择一个有效选项`)
    }
    return value
  }
  if (fieldSpec.type === 'rows') {
    if (value === undefined || value === null) return []
    if (!Array.isArray(value)) throw new WorkflowError('INVALID_FIELD', `${label}必须是列表`)
    if (value.length > fieldSpec.maxItems) {
      throw new WorkflowError('INVALID_FIELD', `${label}最多 ${fieldSpec.maxItems} 行`)
    }
    return value.map((item, index) => {
      const rowLabel = `${label}第 ${index + 1} 行`
      if (typeof item === 'string') return { a: cleanText(item, rowLabel), b: '' }
      if (Array.isArray(item)) return { a: cleanText(item[0], rowLabel), b: cleanText(item[1], rowLabel) }
      if (item !== null && typeof item === 'object') return {
        a: cleanText(item.a, rowLabel),
        b: cleanText(item.b, rowLabel),
      }
      return { a: '', b: '' }
    })
  }
  throw new WorkflowError('INVALID_FIELD', `未知字段类型：${fieldSpec.type}`)
}

/** Sanitize a partial field map; unknown keys are errors so typos do not vanish. */
function sanitizeFieldMap(stageSpec: StageSpec, input: unknown): Record<string, FieldValue> {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    throw new WorkflowError('INVALID_FIELD', 'fields 必须是一个以字段名为键的对象')
  }
  const known = new Map(stageSpec.fields.map((fieldSpec) => [fieldSpec.key, fieldSpec]))
  const out = {}
  for (const [key, value] of Object.entries(input)) {
    const fieldSpec = known.get(key)
    if (!fieldSpec) {
      throw new WorkflowError('INVALID_FIELD', `未知字段“${key}”；可用字段：${[...known.keys()].join('、')}`)
    }
    out[key] = sanitizeFieldValue(fieldSpec, value)
  }
  return out
}

/** Return labels of required fields that are missing or incomplete. */
function missingRequiredFields(stageSpec: StageSpec, fields: Record<string, FieldValue>): string[] {
  const missing: string[] = []
  for (const fieldSpec of stageSpec.fields) {
    if (!fieldSpec.required) continue
    const value = fields[fieldSpec.key]
    if (fieldSpec.type === 'rows') {
      if (!Array.isArray(value) || value.length < fieldSpec.minItems) {
        missing.push(fieldSpec.label)
        continue
      }
      const complete = value.every((item) => {
        if (!cleanText(item?.a)) return false
        return fieldSpec.itemLabels.length < 2 || Boolean(cleanText(item?.b))
      })
      if (!complete) missing.push(fieldSpec.label)
    } else if (fieldSpec.type === 'choice') {
      if (!value || !fieldSpec.options.some((option) => option.value === value)) missing.push(fieldSpec.label)
    } else if (!cleanText(value)) {
      missing.push(fieldSpec.label)
    }
  }
  return missing
}

function validateWorkOrderFields(stageSpec: StageSpec, fields: Record<string, FieldValue>): void {
  const missing = missingRequiredFields(stageSpec, fields)
  if (missing.length > 0) {
    throw new WorkflowError('FIELDS_INCOMPLETE', `这张工作单还没填完整：${missing.join('、')}`)
  }
}

function sanitizeFieldsForSave(stageSpec: StageSpec, stage: StageState, input: unknown): Record<string, FieldValue> {
  const patch = sanitizeFieldMap(stageSpec, input)
  const next = { ...stage.fields }
  for (const [key, value] of Object.entries(patch)) next[key] = value
  return next
}

function projectFieldValues(stage: { fields: Record<string, FieldValue> }, stageSpec: StageSpec): Record<string, FieldValue> {
  return Object.fromEntries(stageSpec.fields.map((fieldSpec) => [fieldSpec.key, stage.fields[fieldSpec.key] ?? defaultFieldValue(fieldSpec)]))
}

function fieldsEqual(stage: { fields: Record<string, FieldValue> }, stageSpec: StageSpec, before: Record<string, FieldValue>, after: Record<string, FieldValue>): boolean {
  return JSON.stringify(projectFieldValues({ fields: before }, stageSpec))
    === JSON.stringify(projectFieldValues({ fields: after }, stageSpec))
}

function computeBlocking(state: WorkflowState, stageId: StageId, projectDir?: string): Readiness {
  const spec = stageSpecFor(state, stageId) ?? STAGE_BY_ID[stageId]
  const stage = state.stages[stageId]
  const isCurrent = state.currentStage === stageId
  // G4 is complete when every Studio slice has been accepted by the user. The
  // last handoff clears the per-slice work-order slot, so the final G4 gate is
  // confirmed on its stage checks rather than on a now-empty work order.
  const studioBatchDone = isStudio(state) && spec.id === 'G4' && !activeSliceOf(state) && allSlicesAccepted(state)
  const usesArchiveOnly = spec.id === 'G6' && !stageHasWorkOrderContent(stage, spec) && archivedG6(state).length > 0
  // G6 is a batch flow: once at least one batch is archived and the active
  // work-order slot is empty, the user signs off readiness with the checks
  // only. The next batch starts with a fresh work order, not a blank gate.
  const missingFields = (usesArchiveOnly || studioBatchDone) ? [] : missingRequiredFields(spec, stage.fields)
  const missingChecks = spec.checks.filter((item) => item.required && !stage.checks[item.key]).map((item) => item.label)
  const reasons: string[] = []

  if (!isCurrent) {
    return {
      ready: false,
      confirmable: false,
      missingFields,
      missingChecks,
      blockingReasons: [stage.passedAt ? '这个阶段已经通过，决定已锁定。' : '还没轮到这一阶段。'],
      usesArchiveOnly,
    }
  }
  if (missingFields.length > 0) {
    reasons.push(spec.workOrder ? `工作单还没填完整：${missingFields.join('、')}` : `必填内容还没填完整：${missingFields.join('、')}`)
  }
  if (missingChecks.length > 0) reasons.push(`还有过关检查未确认：${missingChecks.join('、')}`)

  if (spec.workOrder && !usesArchiveOnly && !studioBatchDone) {
    if (!stage.approved) reasons.push('工作单还没有由你批准')
    if (!stage.report) {
      reasons.push('DSH 还没有提交实现报告')
    } else if (spec.orchestration && !cleanText(stage.report.teamSummary)) {
      reasons.push('DSH 报告缺少团队分工摘要（本阶段要求规划智能体带子智能体执行）')
    }
    const flagged = (state.requirements ?? []).filter((item) => (
      item.workOrderId === stage.workOrderId && item.changesRequestedAt
    ))
    if (flagged.length > 0) {
      reasons.push(`需求 ${flagged.map((item) => item.id).join('、')} 已被你退回修改，等 AI 修好并重新提交后再验收`)
    }
  }
  if (spec.id === 'G5' && stage.fields.decision && stage.fields.decision !== 'lock') {
    reasons.push(stage.fields.decision === 'rework'
      ? '你目前选择的是“回炉”，请退回上一阶段修完后再来拍板。'
      : '你目前选择的是“停止”。核心循环不成立就不必继续，先停在这里。')
  }
  if (isStudio(state) && isCurrent) {
    const studio = state.studio!
    if (spec.id === 'G1' && studio.discovery) {
      const unanswered = missingDiscoveryAnswers(studio.discovery)
      if (unanswered.length > 0 || !studio.discovery.completedAt) {
        reasons.push('开局访谈还没问完：先问清玩家想做的参考体验、2D/2.5D/3D、画面风格、平台和技术偏好，再推荐引擎')
      } else if (!studio.discovery.proposal) {
        reasons.push('导演还没有给出结合访谈的技术候选与取舍（studio propose_stack）')
      } else if (!studio.stack) {
        reasons.push('技术路线还没有由你确认（choose_stack）；AI 只能推荐，不能替你定')
      }
    }
    if (spec.id === 'G2') {
      if (!studio.stack) reasons.push('还没有选定技术栈并生成脚手架（studio scaffold）')
      else if (projectDir && !existsSync(path.join(projectDir, 'node_modules'))) reasons.push('脚手架依赖尚未安装（先在项目运行 npm install）')
      if (parseStyleFrameRow(stage.fields.styleFrames).length < 2) reasons.push('至少准备 2 张完整游戏风格帧')
      if (!studio.styleChoice) reasons.push('风格帧还没有由用户看图选定（choose_style）')
      if (studio.slices.length === 0) reasons.push('还没有用 studio plan_slices 规划垂直切片')
    }
    if (spec.id === 'G3') {
      const slice = activeSliceOf(state)
      if (!slice || slice.status !== 'accepted') reasons.push('S-001 还没有由用户通过切片决策确认验收')
    }
    if (spec.id === 'G4') {
      const slice = activeSliceOf(state)
      if (slice) {
        reasons.push(slice.status === 'review'
          ? `当前切片 ${slice.id}「${slice.title}」还等用户通过或回炉`
          : `当前切片 ${slice.id}「${slice.title}」还没有提交给用户验收`)
      } else if (!allSlicesAccepted(state)) {
        reasons.push('还有未验收的切片')
      }
    }
  }
  const confirmable = reasons.every((reason) => reason.startsWith('还有过关检查未确认'))
  return { ready: reasons.length === 0, confirmable, missingFields, missingChecks, blockingReasons: reasons, usesArchiveOnly }
}

function workOrderPromptInfo(state: WorkflowState, spec: StageSpec): PromptInfo {
  if (state.currentStage !== spec.id) return { available: false, text: '', reason: '' }
  if (spec.id === 'G1' || spec.id === 'G2') {
    return { available: true, text: isStudio(state) ? studioStagePrompt(spec.id, state) : PROMPTS[spec.id], reason: '' }
  }
  if (spec.id === 'G5') return { available: false, text: '', reason: '这一步由你亲自试玩和拍板，不需要 DSH 提示词。' }
  if (!spec.workOrder) return { available: false, text: '', reason: '这一步由插件自动完成，不需要提示词。' }

  const stage = state.stages[spec.id]
  const missing = missingRequiredFields(spec, stage.fields)
  let reason = ''
  if (missing.length > 0) reason = `工作单还没填完整：${missing.join('、')}`
  else if (!stage.approved) reason = '工作单草案已由 AI 导演写好，等用户通过对话选择卡或面板批准后才开始实现。'
  if (reason) return { available: false, text: '', reason }

  if (isStudio(state)) return { available: true, text: studioStagePrompt(spec.id, state), reason: '' }
  const batchKind = spec.id === 'G6' ? G6_BATCH_OPTIONS.find((option) => option.value === stage.fields.batchKind) : null
  const text = PROMPTS[spec.id]
    .replaceAll('{workOrderId}', stage.workOrderId ?? '')
    .replaceAll('{batchLabel}', batchKind?.label ?? '')
  return { available: true, text, reason: '' }
}

function summaryForReport(stageId: StageId): string {
  if (stageId === 'G1' || stageId === 'G2') return 'DSH 已提交设计草案修订'
  return 'DSH 已提交实现结果，等待用户试玩/验收'
}

/** Paths the plugin itself writes during normal progress. They never make an implementation commit dirty. */
function isPluginOwnedPath(file: string): boolean {
  const normalized = file.replaceAll('\\', '/')
  return normalized === 'DSH_RULES.md' || normalized === 'PLAYBOOK.md'
    || normalized.startsWith('docs/') || normalized.startsWith('.dsh-game-workflow/')
}

interface GitResult { ok: boolean; stdout: string; stderr: string; status: number | null }

function runGit(projectDir: string, args: string[], timeout = 15_000): GitResult {
  const result = spawnSync('git', args, {
    cwd: projectDir, encoding: 'utf8', timeout,
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: process.env.GIT_AUTHOR_NAME || 'Game Workflow',
      GIT_AUTHOR_EMAIL: process.env.GIT_AUTHOR_EMAIL || 'game-workflow@local',
      GIT_COMMITTER_NAME: process.env.GIT_COMMITTER_NAME || 'Game Workflow',
      GIT_COMMITTER_EMAIL: process.env.GIT_COMMITTER_EMAIL || 'game-workflow@local',
    },
  })
  return {
    ok: !result.error && result.status === 0,
    // Keep leading spaces: porcelain status lines are "XY path", and trimming
    // the whole output would turn the first " M docs/..." into "M docs/..." and
    // then slicing off three characters would misread "docs/..." as "ocs/...".
    stdout: String(result.stdout || '').trimEnd(),
    stderr: String(result.stderr || result.error?.message || '').trim(),
    status: result.status ?? null,
  }
}

function changedSourcePaths(projectDir: string): { available: boolean; paths: string[] } {
  const status = runGit(projectDir, ['status', '--porcelain=v1', '-uall'])
  if (!status.ok) return { available: false, paths: [] }
  const paths: string[] = []
  for (const line of status.stdout.split('\n')) {
    if (!line.trim()) continue
    let file = line.slice(3).trim()
    if (file.includes(' -> ')) file = file.split(' -> ').pop()!.trim()
    file = file.replace(/^"|"$/g, '')
    if (!file || isPluginOwnedPath(file)) continue
    paths.push(file)
  }
  return { available: true, paths }
}

function gitSnapshot(projectDir: string) {
  const head = runGit(projectDir, ['rev-parse', 'HEAD'])
  const branch = runGit(projectDir, ['rev-parse', '--abbrev-ref', 'HEAD'])
  if (!head.ok) {
    return {
      available: false, branch: '', head: '', clean: false, changedPaths: [],
      lastCommit: '尚未建立 Git 基线提交',
    }
  }
  const changes = changedSourcePaths(projectDir)
  const last = runGit(projectDir, ['log', '-1', '--pretty=%s'])
  return {
    available: true,
    branch: branch.stdout || 'HEAD',
    head: head.stdout,
    clean: changes.available && changes.paths.length === 0,
    changedPaths: changes.paths.slice(0, 40),
    lastCommit: last.stdout.slice(0, 200),
  }
}

function commitAll(projectDir: string, message: string): { ok: boolean; head: string; message: string } {
  const add = runGit(projectDir, ['add', '-A'])
  if (!add.ok) return { ok: false, head: '', message: `git add 失败：${add.stderr}` }
  const hasHead = runGit(projectDir, ['rev-parse', '--verify', 'HEAD']).ok
  const staged = runGit(projectDir, hasHead ? ['diff', '--cached', '--quiet'] : ['status', '--porcelain'])
  // diff --quiet exits 1 when changes are staged; status is empty when nothing is staged.
  const nothingStaged = hasHead ? staged.status === 0 : staged.stdout === ''
  if (!nothingStaged) {
    const commit = runGit(projectDir, ['commit', '-m', message, '--no-verify'])
    if (!commit.ok) return { ok: false, head: '', message: `git commit 失败：${commit.stderr || commit.stdout}` }
  }
  const head = runGit(projectDir, ['rev-parse', 'HEAD'])
  return { ok: head.ok, head: head.stdout, message: '' }
}

function recommendStackForView(state: WorkflowState) {
  if (state.studio?.discovery) return null
  return recommendStudioStack(state.blueprint)
}

function stageView(state: WorkflowState, spec: StageSpec, projectDir?: string): StageView {
  const stage = state.stages[spec.id]
  const status = stage.passedAt ? 'passed' : state.currentStage === spec.id ? 'current' : 'locked'
  const blocking = computeBlocking(state, spec.id, projectDir)
  const fieldViews = spec.fields.map((fieldSpec) => ({
    ...fieldSpec,
    value: stage.fields[fieldSpec.key] ?? defaultFieldValue(fieldSpec),
  }))
  return {
    id: spec.id,
    order: spec.order,
    title: spec.title,
    phase: spec.phase,
    tagline: spec.tagline,
    summary: spec.summary,
    intro: spec.intro,
    youGet: spec.youGet,
    forbidden: spec.forbidden,
    tip: spec.tip,
    artifacts: spec.artifacts,
    workOrder: spec.workOrder,
    orchestration: spec.orchestration,
    autoPass: spec.autoPass,
    status,
    index: spec.order,
    editable: status === 'current',
    passedAt: stage.passedAt,
    approved: Boolean(stage.approved),
    approvedAt: stage.approvedAt,
    workOrderId: stage.workOrderId,
    workOrderStatus: spec.workOrder && stage.workOrderId ? workOrderStatus(stage) : null,
    report: stage.report,
    plan: stage.plan,
    fields: fieldViews,
    checks: spec.checks.map((item) => ({ ...item, value: Boolean(stage.checks[item.key]) })),
    readiness: blockedForView(status, blocking),
    prompt: status === 'current' ? workOrderPromptInfo(state, spec) : { available: false, text: '', reason: '' },
    batchKind: typeof stage.fields.batchKind === 'string' ? stage.fields.batchKind : null,
    batchLabel: spec.id === 'G6'
      ? G6_BATCH_OPTIONS.find((option) => option.value === stage.fields.batchKind)?.label ?? null
      : null,
  }
}

function blockedForView(status: StageView['status'], blocking: Readiness): Readiness {
  return {
    ready: status === 'current' ? blocking.ready : false,
    confirmable: status === 'current' ? blocking.confirmable : false,
    missingFields: blocking.missingFields,
    missingChecks: blocking.missingChecks,
    blockingReasons: blocking.blockingReasons,
    usesArchiveOnly: blocking.usesArchiveOnly,
  }
}

function buildProjectView(
  state: WorkflowState, projectPath: string, providers: ArtProviderView[] = defaultArtProviders(),
): ProjectView {
  const stages = stageSpecsFor(state).map((spec) => stageView(state, spec, projectPath))
  const current = state.currentStage !== 'done' ? stageSpecFor(state, state.currentStage) ?? null : null
  const passedCount = stages.filter((stage) => stage.status === 'passed').length
  const currentIndex = current ? STAGE_INDEX[current.id] : STAGE_IDS.length
  const reopenTarget = current && currentIndex >= 2 ? STAGE_IDS[currentIndex - 1] : null
  const summary = blueprintSummary(state.blueprint)
  return {
    name: state.project.name,
    path: projectPath,
    currentStage: state.currentStage,
    currentTitle: current?.title ?? '全部完成',
    completed: Boolean(state.completedAt),
    completedAt: state.completedAt,
    updatedAt: state.updatedAt,
    createdAt: state.project.createdAt,
    passedCount,
    totalStages: STAGES.length,
    progress: passedCount / STAGES.length,
    stages,
    blueprint: state.blueprint,
    blueprintSummary: summary,
    reopenTarget,
    nextStage: current && currentIndex + 1 < STAGE_IDS.length ? STAGE_IDS[currentIndex + 1] : null,
    archivedWorkOrders: (state.archive?.workOrders ?? []).map((entry) => ({
      workOrderId: entry.workOrderId,
      stageId: entry.stageId,
      title: entry.title,
      batchKind: typeof entry.fields?.batchKind === 'string' ? entry.fields.batchKind : null,
      archivedAt: entry.archivedAt,
      passed: Boolean(entry.passed),
      submittedAt: entry.report?.submittedAt ?? null,
      acceptedAt: entry.acceptedAt ?? null,
    })),
    requirements: clone(state.requirements ?? []),
    team: {
      roster: state.team?.roster ?? [],
      updatedAt: state.team?.updatedAt ?? null,
      count: state.team?.roster?.length ?? 0,
    },
    cycle: buildCycleView(state, current?.title ?? '全部完成'),
    art: artView(state, providers),
    production: buildProductionView(state),
    ...(isStudio(state) ? {
      studio: {
        ...clone(state.studio!),
        recommendation: recommendStackForView(state),
        git: gitSnapshot(projectPath),
      },
    } : {}),
  }
}

const roleNamePattern = /^[a-z][a-z0-9-]{0,31}$/
type RoleTextKey = 'mission' | 'owns' | 'whenToUse' | 'contextBrief'
const ROLE_TEXT_KEYS: RoleTextKey[] = ['mission', 'owns', 'whenToUse', 'contextBrief']
const ROLE_LIMITS: Record<RoleTextKey | 'title', number> = { title: 80, mission: 1200, owns: 800, whenToUse: 800, contextBrief: 2400 }

function sanitizeRoster(rawRoles: unknown): TeamRole[] {
  if (!Array.isArray(rawRoles)) {
    throw new WorkflowError('INVALID_ROSTER', 'roles_json 必须是 JSON 数组，每个元素是一个角色对象')
  }
  if (rawRoles.length > 200) throw new WorkflowError('INVALID_ROSTER', '一次最多登记 200 个角色；几十个角色没有问题，请分批提交')
  const seen = new Set<string>()
  return rawRoles.map((raw, index) => {
    const prefix = `第 ${index + 1} 个角色：`
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new WorkflowError('INVALID_ROSTER', `${prefix}必须是对象`)
    const record = raw as Record<string, unknown>
    const name = cleanText(record.name, `${prefix}name`).toLowerCase()
    if (!roleNamePattern.test(name)) {
      throw new WorkflowError('INVALID_ROLE', `${prefix}name 必须是以小写字母开头、只含小写字母/数字/连字符的名称，最长 32 个字符（例如 game-core）`)
    }
    if (seen.has(name)) throw new WorkflowError('INVALID_ROLE', `${prefix}角色名重复：${name}`)
    seen.add(name)
    const title = cleanText(record.title, `${prefix}title`)
    if (!title) throw new WorkflowError('INVALID_ROLE', `${prefix}title 必填（中文角色名，例如“核心玩法工程师”）`)
    const role = { name, title } as TeamRole
    for (const key of ROLE_TEXT_KEYS) {
      const value = cleanText(record[key], `${prefix}${key}`)
      if (!value) throw new WorkflowError('INVALID_ROLE', `${prefix}${key} 必填；写清角色${roleFieldHint(key)}`)
      if (value.length > ROLE_LIMITS[key]) {
        throw new WorkflowError('INVALID_ROLE', `${prefix}${key} 请控制在 ${ROLE_LIMITS[key]} 字以内，只保留长期有用的职责与上下文提示`)
      }
      role[key] = value
    }
    if (title.length > ROLE_LIMITS.title) throw new WorkflowError('INVALID_ROLE', `${prefix}title 请控制在 ${ROLE_LIMITS.title} 字以内`)
    return role
  })
}

function roleFieldHint(key: RoleTextKey): string {
  return {
    mission: '负责什么、不负责什么',
    owns: '可写哪些文件/模块，边界在哪里',
    whenToUse: '哪类任务优先调用它',
    contextBrief: '复用时必须带上的长期记忆/约束（最小必要上下文）',
  }[key]
}

function buildSpecPayload(state?: WorkflowState): SpecPayload {
  return {
    stages: state && isStudio(state) ? studioStageSpecs() : STAGES,
    blueprint: BLUEPRINT,
    teamGuide: TEAM_GUIDE,
  }
}

interface ProjectRegistry {
  schemaVersion: number
  projects: Array<{ path: string; name: string; createdAt?: string; lastOpenedAt?: string }>
}

function newRegistry(): ProjectRegistry {
  return { schemaVersion: 1, projects: [] }
}

export interface WorkflowServiceOptions {
  dataDir?: string
  resourceRoot?: string
  now?: () => Date
  /** New projects default to the classic flow unless the host opts into studio. */
  mode?: ProjectMode
  /** Internal/test escape hatch for legacy Studio fixtures; real projects use discovery-first onboarding. */
  onboarding?: 'discovery' | 'legacy'
  /** Optional synchronous host probe for real Meshy/Blender connection state. */
  artProviders?: () => ArtProviderView[]
}

export type WorkflowService = ReturnType<typeof createWorkflowService>

export function createWorkflowService(options: WorkflowServiceOptions = {}) {
  const dataDir = options.dataDir
    || process.env.GAME_WORKFLOW_DATA_DIR
    || path.join(process.env.DSH_HOME || path.join(os.homedir(), '.dsh'), 'game-workflow')
  const resourceRoot = options.resourceRoot || RESOURCE_ROOT
  const clock = options.now || (() => new Date())
  const defaultMode: ProjectMode = options.mode === 'studio' ? 'studio' : 'classic'
  const defaultOnboarding = options.onboarding === 'legacy' ? 'legacy' : 'discovery'
  const artProviders = options.artProviders || defaultArtProviders
  const viewOf = (state: WorkflowState, projectDir: string): ProjectView => buildProjectView(state, projectDir, artProviders())
  const registryPath = path.join(dataDir, 'projects.json')
  let queue: Promise<unknown> = Promise.resolve()

  const serial = <T>(operation: () => Promise<T>): Promise<T> => {
    const run = queue.then(operation, operation)
    queue = run.catch(() => {})
    return run
  }

  async function readRegistry(): Promise<ProjectRegistry> {
    let parsed
    try {
      parsed = await readJsonFile(registryPath, newRegistry())
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new WorkflowError('REGISTRY_CORRUPT', `项目列表文件无法解析：${registryPath}`)
      }
      throw error
    }
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.projects)) {
      throw new WorkflowError('REGISTRY_CORRUPT', `项目列表文件格式不正确：${registryPath}`)
    }
    return parsed
  }

  async function updateRegistry(projectPath: string, name: string): Promise<void> {
    const registry = await readRegistry()
    const now = nowIso(clock)
    const existing = registry.projects.find((entry) => entry.path === projectPath)
    if (existing) {
      existing.name = name
      existing.lastOpenedAt = now
    } else {
      registry.projects.push({ path: projectPath, name, createdAt: now, lastOpenedAt: now })
    }
    await atomicWrite(registryPath, `${JSON.stringify(registry, null, 2)}\n`)
  }

  async function readState(projectDir: string): Promise<WorkflowState> {
    const file = statePathOf(projectDir)
    let raw
    try {
      raw = await fs.readFile(file, 'utf8')
    } catch (error) {
      if (error?.code === 'ENOENT') throw new WorkflowError('NOT_A_PROJECT', '这里还没有游戏流程项目。请先新建项目，或打开一个已有项目。')
      throw error
    }
    let parsed
    try {
      parsed = JSON.parse(raw)
    } catch {
      throw new WorkflowError('STATE_CORRUPT', `工作流状态文件无法解析：${file}`)
    }
    return assertStateShape(parsed, projectDir)
  }

  async function writeState(projectDir: string, state: WorkflowState): Promise<void> {
    await atomicWrite(statePathOf(projectDir), `${JSON.stringify(state, null, 2)}\n`)
  }

  /**
   * Role charters are generated from the same persisted roster and production
   * domains as the rest of the docs. A role or owns change updates its charter
   * automatically; stale role files stay harmless and are no longer indexed.
   */
  function teamCharterDocuments(state: WorkflowState): Record<string, string> {
    const roles = state.team?.roster ?? []
    const production = state.production
    const productionView = production ? buildProductionView(state) : null
    const domains = productionView
      ? productionView.domains.filter((domain) => {
        return Boolean(domain.plan.note) || domain.total > 0
      }).map((domain) => {
        const plan = domain.plan
        const suffix = plan?.applicable === false
          ? `首版不做：${plan.note || '未说明'}`
          : plan?.note || '按功能包边界'
        return `${domain.title}（${suffix}）`
      })
      : []
    const features = (production?.features ?? []).map((feature) => (
      `${feature.id} ${feature.title}（${productionView?.domains.find((domain) => domain.id === feature.domain)?.title || feature.domain}，${feature.status}）`
    ))
    const stackChoice = state.studio?.stack?.id
      || (state.studio?.discovery
        ? '未定（开局访谈完成前不预设引擎）'
        : recommendStudioStack(state.blueprint).stack)
    const context = {
      projectName: state.project.name,
      stack: stackChoice,
      roles,
      domains,
      features,
    }
    const docs: Record<string, string> = {
      'docs/TEAM_PROMPTS.md': renderTeamCharterIndex(context),
      'docs/ARCHITECTURE_LAYERS.md': renderArchitectureGuide(context),
    }
    for (const role of roles) {
      if (role?.name) docs[charterPath(role.name)] = renderRoleCharter(role, context)
    }
    return docs
  }

  async function writeDocs(projectDir: string, state: WorkflowState): Promise<void> {
    const docs = { ...buildAllDocuments(state), ...productionDocuments(state), ...teamCharterDocuments(state) }
    for (const [relative, content] of Object.entries(docs)) {
      const target = path.join(projectDir, relative)
      await fs.mkdir(path.dirname(target), { recursive: true })
      await fs.writeFile(target, content, 'utf8')
    }
  }

  async function copyIfMissing(source: string, target: string): Promise<void> {
    await fs.mkdir(path.dirname(target), { recursive: true })
    try {
      await fs.copyFile(source, target, fs.constants.COPYFILE_EXCL)
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error
    }
  }

  async function syncGuidance(projectDir: string, name: 'DSH_RULES.md' | 'PLAYBOOK.md'): Promise<void> {
    const source = path.join(resourceRoot, name)
    const target = path.join(projectDir, name)
    if (!existsSync(target)) {
      await fs.mkdir(path.dirname(target), { recursive: true })
      await fs.copyFile(source, target)
      return
    }
    const current = await fs.readFile(target, 'utf8')
    const digest = createHash('sha256').update(current).digest('hex')
    const managed = current.startsWith(GUIDANCE_MARKER)
    if (!managed && LEGACY_GUIDANCE_SHA256[name] !== digest) return
    const latest = await fs.readFile(source, 'utf8')
    if (current !== latest) await fs.writeFile(target, latest, 'utf8')
  }

  async function scaffoldProject(projectDir: string): Promise<void> {
    const rules = path.join(resourceRoot, 'DSH_RULES.md')
    const playbook = path.join(resourceRoot, 'PLAYBOOK.md')
    const templatesDir = path.join(resourceRoot, 'templates')
    if (!existsSync(rules) || !existsSync(playbook) || !existsSync(templatesDir)) {
      throw new WorkflowError('RESOURCES_MISSING', '插件缺少 DSH_RULES.md、PLAYBOOK.md 或 templates/，无法初始化项目')
    }
    await fs.mkdir(path.join(projectDir, 'docs'), { recursive: true })
    await syncGuidance(projectDir, 'DSH_RULES.md')
    await syncGuidance(projectDir, 'PLAYBOOK.md')
    const templateFiles = (await fs.readdir(templatesDir)).filter((name) => name.endsWith('.md')).sort()
    for (const name of templateFiles) {
      await copyIfMissing(path.join(templatesDir, name), path.join(projectDir, 'docs', name))
    }
    const gitignore = path.join(projectDir, '.gitignore')
    if (!existsSync(gitignore)) {
      await fs.writeFile(gitignore, 'node_modules/\ndist/\n.DS_Store\n*.log\n', { encoding: 'utf8', flag: 'wx' }).catch((error) => {
        if (error?.code !== 'EEXIST') throw error
      })
    }
  }

  function tryInitGit(projectDir: string, baselineMessage?: string): { ok: boolean; warning: string; head: string } {
    if (!existsSync(path.join(projectDir, '.git'))) {
      const result = spawnSync('git', ['init', '-q'], {
        cwd: projectDir, encoding: 'utf8', timeout: 15_000,
        env: { ...process.env, GIT_AUTHOR_NAME: 'Game Workflow', GIT_AUTHOR_EMAIL: 'game-workflow@local', GIT_COMMITTER_NAME: 'Game Workflow', GIT_COMMITTER_EMAIL: 'game-workflow@local' },
      })
      const ok = !result.error && result.status === 0 && existsSync(path.join(projectDir, '.git'))
      if (!ok) return { ok: false, warning: `git 初始化失败，G0 暂未自动通过：${(result.stderr || result.error?.message || '未知错误').trim()}`, head: '' }
    }
    if (baselineMessage) {
      const committed = commitAll(projectDir, baselineMessage)
      if (!committed.ok) return { ok: false, warning: `Git 基线提交失败，G0 暂未自动通过：${committed.message}`, head: '' }
      return { ok: true, warning: '', head: committed.head }
    }
    const head = runGit(projectDir, ['rev-parse', 'HEAD'])
    return { ok: true, warning: '', head: head.ok ? head.stdout : '' }
  }

  async function ensureWorkOrderId(state: WorkflowState, stageId: StageId): Promise<string> {
    const stage = state.stages[stageId]
    if (!stage.workOrderId) {
      stage.workOrderId = `W-${String(state.nextWorkOrderSeq).padStart(3, '0')}`
      state.nextWorkOrderSeq += 1
    }
    return stage.workOrderId
  }

  function fillStageFromSlice(state: WorkflowState, stageId: 'G3' | 'G4', slice: StudioSlice, now: string): void {
    const spec = stageSpecFor(state, stageId)!
    const stages = state.stages
    const stage = stages[stageId]
    const index = state.studio!.slices.findIndex((item) => item.id === slice.id) + 1
    const total = state.studio!.slices.length
    // `slice.rounds` counts completed rework rounds; the current work-order
    // attempt is one more than that (1 on first delivery, 2 after the first
    // rework, and so on).
    const round = slice.rounds + 1
    stage.fields = {
      ...defaultFields(spec),
      ...sliceWorkOrderFields(slice, index, total, round),
    }
    stage.approved = false
    stage.approvedAt = null
    stage.report = null
    stage.plan = null
    for (const key of Object.keys(stage.checks)) stage.checks[key] = false
    slice.status = slice.status === 'rework' ? 'rework' : 'working'
    stage.workOrderId = null
    slice.submittedAt = null
    slice.acceptedAt = null
    if (!slice.startedAt) slice.startedAt = now
    state.studio!.activeSliceId = slice.id
    state.studio!.activeSliceBase = null
    state.updatedAt = now
  }

  async function assignSliceWorkOrder(state: WorkflowState, stageId: 'G3' | 'G4', slice: StudioSlice, now: string): Promise<void> {
    const stage = state.stages[stageId]
    const workOrderId = await ensureWorkOrderId(state, stageId)
    slice.workOrderId = workOrderId
    stage.workOrderId = workOrderId
    stage.fields = {
      ...defaultFields(stageSpecFor(state, stageId)!),
      ...sliceWorkOrderFields(slice, state.studio!.slices.findIndex((item) => item.id === slice.id) + 1, state.studio!.slices.length, slice.rounds + 1),
    }
    stage.approved = false
    stage.approvedAt = null
    stage.report = null
    stage.plan = null
    state.updatedAt = now
  }

  async function startStudioSlice(state: WorkflowState, stageId: 'G3' | 'G4', slice: StudioSlice, now: string): Promise<void> {
    fillStageFromSlice(state, stageId, slice, now)
    await assignSliceWorkOrder(state, stageId, slice, now)
  }

  function clearStudioSliceSlot(state: WorkflowState, stageId: 'G3' | 'G4', now: string): void {
    const spec = stageSpecFor(state, stageId)!
    const stage = state.stages[stageId]
    stage.fields = defaultFields(spec)
    stage.workOrderId = null
    stage.approved = false
    stage.approvedAt = null
    stage.report = null
    stage.plan = null
    state.studio!.activeSliceId = null
    state.studio!.activeSliceBase = null
    state.updatedAt = now
  }

  function relinkRequirements(state: WorkflowState, oldWorkOrderId: string | null, newWorkOrderId: string): void {
    if (!oldWorkOrderId || oldWorkOrderId === newWorkOrderId) return
    for (const item of state.requirements ?? []) {
      if (item.workOrderId === oldWorkOrderId) item.workOrderId = newWorkOrderId
    }
  }

  function runNpmScript(projectDir: string, script: string): { ok: boolean; detail: string } {
    const result = spawnSync('npm', ['run', '--silent', script], {
      cwd: projectDir, encoding: 'utf8', timeout: 180_000, maxBuffer: 4 * 1024 * 1024,
      env: { ...process.env, CI: '1', NO_COLOR: '1' },
    })
    const output = `${result.stdout || ''}\n${result.stderr || ''}`.trim()
    if (result.error || result.signal || result.status !== 0) {
      const tail = output.split('\n').filter((line) => line.trim()).slice(-24).join('\n')
      const reason = result.error?.message || (result.signal ? `被信号 ${result.signal} 终止（可能超时）` : `退出码 ${result.status}`)
      return { ok: false, detail: `npm run ${script} 未通过：${reason}${tail ? `\n${tail}` : ''}` }
    }
    return { ok: true, detail: `npm run ${script}：退出码 0` }
  }

  /**
   * User-only acceptance of the current work order (or a whole batch in G6).
   * The AI tool never reaches this method: it may submit a report, but only a
   * real click/selection can accept it, retire it for changes, or move the gate.
   */
  async function handleReviewWorkOrder(input: any) {
    const decision = String(input?.decision ?? '')
    if (!['accept', 'rework', 'finish'].includes(decision)) {
      throw new WorkflowError('INVALID_DECISION', '验收决定只能是 accept（通过）、rework（退回修改）或 finish（完成量产）')
    }
    const { projectDir, state } = await loadProject(input?.path)
    const stageId = state.currentStage
    if (stageId === 'done') throw new WorkflowError('ALREADY_COMPLETED', '所有阶段都已完成，没有待验收的工作单')
    const spec = stageSpecFor(state, stageId)
    const stage = state.stages[stageId]
    if (!spec?.workOrder || !stage.workOrderId || !stage.approved) {
      throw new WorkflowError('NO_REVIEWABLE_WORK_ORDER', '当前没有已批准、可验收的工作单。请等 AI 提交报告，或先批准工作单。')
    }
    validateWorkOrderFields(spec, stage.fields)
    if (stageId === 'G5') {
      throw new WorkflowError('USE_PLAYTEST_DECISION', 'G5 请使用试玩拍板（锁定循环 / 回炉 / 先停），不是普通工作单验收。')
    }
    const note = cleanText(input?.note, '验收意见')
    if (note.length > 1000) throw new WorkflowError('INVALID_NOTE', '验收意见请控制在 1000 字以内；只写这一轮要改的要点')
    if (decision === 'rework' && note.length < 6) {
      throw new WorkflowError('INVALID_NOTE', '退回修改必须写清原因和再验条件（至少 6 个字），例如“夜晚提示被 HUD 挡住；补到右上角后重新试玩确认”。')
    }

    // Studio vertical slices have their own per-slice review and base logic.
    if (isStudio(state) && (stageId === 'G3' || stageId === 'G4') && activeSliceOf(state)) {
      if (decision === 'finish') {
        throw new WorkflowError('INVALID_DECISION', 'Studio 的切片用“验收通过 / 退回修改”，阶段过关由下一步确认。')
      }
      return handleSliceDecision({
        path: projectDir,
        decision: decision === 'accept' ? 'accept' : 'rework',
        note,
      })
    }

    if (decision === 'finish') {
      if (stageId !== 'G6') {
        throw new WorkflowError('INVALID_DECISION', '只有 G6 量产阶段有“完成量产、进入发布”的收尾决定。')
      }
    }
    if (!stage.report) {
      throw new WorkflowError('NO_REPORT', 'AI 还没有提交这一轮报告，暂时没有可验收的交付。先让它完成实现并提交报告。')
    }

    const pending = (state.requirements ?? []).filter((item) => (
      item.workOrderId === stage.workOrderId && item.changesRequestedAt
    ))
    if (decision !== 'rework' && pending.length > 0) {
      throw new WorkflowError(
        'CHANGES_REQUESTED_PENDING',
        `需求 ${pending.map((item) => item.id).join('、')} 已被你退回修改，尚未重新提交。请先让 AI 修好并重新提交报告，或退回整张工作单。`,
      )
    }

    if (decision === 'accept' && stageId === 'G6') {
      return handleArchiveWorkOrder({ path: projectDir })
    }
    if (decision === 'accept') {
      return handlePassGate({ path: projectDir, confirmChecks: true })
    }
    if (decision === 'finish') {
      return handlePassGate({ path: projectDir, confirmChecks: true })
    }

    // Rework in place: the approved work order and its scope stay as agreed,
    // but the report, plan and checkmarks are cleared so the AI must revise
    // and submit again. Linked tickets return to planned only if they were
    // waiting for review; already accepted tickets remain untouched.
    const now = nowIso(clock)
    const workOrderId = stage.workOrderId
    const requirementIds: string[] = []
    for (const item of state.requirements ?? []) {
      if (item.workOrderId !== workOrderId || item.status !== 'review') continue
      item.status = 'planned'
      item.acceptedAt = null
      item.changesRequestedAt = now
      item.reviewNote = note || '用户退回了整张工作单：请按验收意见修改后重新提交。'
      item.reworkCount = (item.reworkCount ?? 0) + 1
      item.updatedAt = now
      requirementIds.push(item.id)
    }
    for (const key of Object.keys(stage.checks)) stage.checks[key] = false
    stage.report = null
    stage.plan = null
    stage.reworkCount = (stage.reworkCount ?? 0) + 1
    appendCycleEvent(state, makeCycleEvent({
      kind: 'work_order_rework',
      title: `${workOrderId} 由用户退回修改`,
      detail: note || '保留已批准的工作单范围，清空报告和检查，修完再提交。',
      requirementIds,
      workOrderId,
    }, now))
    state.updatedAt = now
    state.project.updatedAt = now
    await persist(projectDir, state, state.project.name)
    return {
      project: viewOf(state, projectDir),
      decision,
      workOrderId,
      requirementIds,
      message: `已退回 ${workOrderId} 修改：工作单保持已批准，报告和检查已清空，关联需求回到已排入。AI 会在下一轮按你的意见修改并重新提交报告；不会自动把这一单算通过。`,
    }
  }

  /** User-only per-ticket acceptance inside the requirement pool. */
  async function handleReviewRequirement(input: any) {
    const decision = String(input?.decision ?? '')
    if (decision !== 'accept' && decision !== 'rework') {
      throw new WorkflowError('INVALID_DECISION', '需求验收决定只能是 accept（接受）或 rework（退回修改）')
    }
    const { projectDir, state } = await loadProject(input?.path)
    const id = cleanText(input?.id, '需求编号')
    const item = (state.requirements ?? []).find((entry) => entry.id === id)
    if (!item) throw new WorkflowError('REQUIREMENT_NOT_FOUND', `找不到需求 ${id}`)
    if (item.status !== 'review') {
      const label: Record<string, string> = {
        backlog: '还在待办池', planned: '已经排入但还没提交', in_progress: 'AI 还在实现', done: '已经验收', parked: '已暂缓',
      }
      throw new WorkflowError('REQUIREMENT_NOT_IN_REVIEW', `${item.id} 当前是“${label[item.status] ?? item.status}”，不在待你验收的状态`)
    }
    const note = cleanText(input?.note, '验收意见')
    if (note.length > 1000) throw new WorkflowError('INVALID_NOTE', '验收意见请控制在 1000 字以内')
    if (decision === 'rework' && note.length < 6) {
      throw new WorkflowError('INVALID_NOTE', '退回修改必须写清原因和再验条件（至少 6 个字），才能让 AI 知道该改哪里、怎样算改好。')
    }
    const now = nowIso(clock)
    if (decision === 'accept') {
      item.status = 'done'
      item.acceptedAt = now
      item.changesRequestedAt = null
      item.reviewNote = note
      item.updatedAt = now
      appendCycleEvent(state, makeCycleEvent({
        kind: 'requirement_accepted', title: `需求 ${item.id} 已验收`,
        detail: `${item.title}${note ? `：${note}` : ''}`,
        requirementIds: [item.id], workOrderId: item.workOrderId ?? null,
      }, now))
    } else {
      item.status = 'planned'
      item.acceptedAt = null
      item.changesRequestedAt = now
      item.reviewNote = note || '用户退回这条需求：请按意见修改后重新提交验收。'
      item.reworkCount = (item.reworkCount ?? 0) + 1
      item.updatedAt = now
      // Studio slices have their own review path, but a per-ticket rework must
      // still invalidate the submitted slice evidence. Keep the approved work
      // order in place so AI can fix and resubmit without re-approval; the old
      // report cannot be accepted again.
      if (isStudio(state) && (state.currentStage === 'G3' || state.currentStage === 'G4')) {
        const studioStage = state.stages[state.currentStage]
        const slice = activeSliceOf(state)
        if (studioStage.workOrderId && item.workOrderId === studioStage.workOrderId
          && slice && slice.workOrderId === studioStage.workOrderId && slice.status === 'review' && studioStage.report) {
          for (const key of Object.keys(studioStage.checks)) studioStage.checks[key] = false
          studioStage.report = null
          studioStage.plan = null
          studioStage.reworkCount = (studioStage.reworkCount ?? 0) + 1
          slice.rounds += 1
          slice.status = 'rework'
          slice.acceptedAt = null
          slice.submittedAt = null
          slice.note = item.reviewNote || '用户退回了其中一条需求：按意见修改后重新提交本切片。'
        }
      }
      appendCycleEvent(state, makeCycleEvent({
        kind: 'requirement_rework', title: `需求 ${item.id} 已退回修改`,
        detail: `${item.title}${note ? `：${note}` : ''}`,
        requirementIds: [item.id], workOrderId: item.workOrderId ?? null,
      }, now))
    }
    state.updatedAt = now
    state.project.updatedAt = now
    await persist(projectDir, state, state.project.name)
    return {
      project: viewOf(state, projectDir),
      requirement: clone(item),
      decision,
      message: decision === 'accept'
        ? `已验收 ${item.id}「${item.title}」。`
        : `已退回 ${item.id}「${item.title}」。AI 会在当前工作单里修改并重新提交；不用重新批准整张单。`,
    }
  }

  async function handlePlanArt(input: any) {
    const { projectDir, state } = await loadProject(input?.path)
    const now = nowIso(clock)
    const asset = planArt(state, input, now)
    state.updatedAt = now
    state.project.updatedAt = now
    await persist(projectDir, state, state.project.name)
    return {
      project: viewOf(state, projectDir),
      asset: clone(asset),
      message: `已登记 ${asset.id}「${asset.title}」，关联需求 ${asset.requirementIds.join('、')}。先按 ${ART_KIND_LABELS[asset.kind]} 的制作目的补齐设计；需要用户选方案时用 request_decision。`,
    }
  }

  async function handleUpdateArt(input: any) {
    const { projectDir, state } = await loadProject(input?.path)
    const now = nowIso(clock)
    const asset = updateArt(state, input, now)
    state.updatedAt = now
    state.project.updatedAt = now
    await persist(projectDir, state, state.project.name)
    return { project: viewOf(state, projectDir), asset: clone(asset), message: `已更新美术资产 ${asset.id}。` }
  }

  async function handleMarkArtProducing(input: any) {
    const { projectDir, state } = await loadProject(input?.path)
    const now = nowIso(clock)
    const asset = markArtProducing(state, input, now)
    state.updatedAt = now
    state.project.updatedAt = now
    await persist(projectDir, state, state.project.name)
    return { project: viewOf(state, projectDir), asset: clone(asset), message: `已记录 ${asset.id} 进入制作。只有真实工具产出并登记文件后才算“待验收”。` }
  }

  async function handleRecordArtOutput(input: any) {
    const { projectDir, state } = await loadProject(input?.path)
    const now = nowIso(clock)
    const asset = recordArtOutput(state, input, now)
    // A brief or a tool-call intention is not an asset. Require a real raster
    // preview file inside this asset's own folder before it can enter review.
    const assetDir = path.resolve(projectDir, '.dsh-game-workflow', 'art', asset.id)
    const candidate = path.resolve(projectDir, asset.outputs[asset.outputs.length - 1].path)
    if (!candidate.startsWith(`${assetDir}${path.sep}`)) {
      throw new WorkflowError('ART_PATH_INVALID', `预览文件必须位于 .dsh-game-workflow/art/${asset.id}/；不能登记其他资产或项目文件。`)
    }
    if (!existsSync(candidate)) {
      throw new WorkflowError('ART_OUTPUT_NOT_FOUND', `没有找到产出文件 ${asset.outputs[asset.outputs.length - 1].path}。未真正保存文件前，资产不能进入待验收；请保持制作中。`)
    }
    const realDir = realpathSync(assetDir)
    const real = realpathSync(candidate)
    if (!real.startsWith(`${realDir}${path.sep}`)) {
      throw new WorkflowError('ART_PATH_INVALID', '产出文件的真实路径跑出了该资产的 art 文件夹；拒绝登记。')
    }
    const stat = statSync(real)
    const ext = path.extname(real).toLowerCase()
    if (!stat.isFile() || stat.size === 0 || stat.size > 40 * 1024 * 1024) {
      throw new WorkflowError('ART_OUTPUT_INVALID', '产出文件必须是非空、且不超过 40MB 的真实预览文件。')
    }
    if (!['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext)) {
      throw new WorkflowError('ART_OUTPUT_INVALID', '右侧预览目前接收 PNG / JPG / WebP / GIF 栅格图；3D 模型请另存项目文件并登记它的真实渲染预览。')
    }
    state.updatedAt = now
    state.project.updatedAt = now
    await persist(projectDir, state, state.project.name)
    return {
      project: viewOf(state, projectDir),
      asset: clone(asset),
      message: `已登记 ${asset.id} 的真实输出，并把“${asset.title}”放到右侧待用户验收。只有用户本人可以接受或退回。`,
    }
  }

  async function handleRequestArtDecision(input: any) {
    const { projectDir, state } = await loadProject(input?.path)
    const now = nowIso(clock)
    const decision = requestArtDecision(state, input, now)
    const decidedAsset = state.art?.assets.find((item) => item.id === decision.assetId)
    state.updatedAt = now
    state.project.updatedAt = now
    await persist(projectDir, state, state.project.name)
    return {
      project: viewOf(state, projectDir),
      decision: clone(decision),
      asset: clone(decidedAsset!),
      message: `已把 ${decision.id}「${decision.title}」放到右侧等用户本人选择；不要替用户选，也不要先按某个方案继续制作。`,
    }
  }

  async function handleDecideArt(input: any) {
    const { projectDir, state } = await loadProject(input?.path)
    const now = nowIso(clock)
    const { decision, asset } = decideArt(state, input, now)
    appendCycleEvent(state, makeCycleEvent(artDecisionEvent(decision, asset), now))
    state.updatedAt = now
    state.project.updatedAt = now
    await persist(projectDir, state, state.project.name)
    return {
      project: viewOf(state, projectDir),
      decision: clone(decision),
      asset: clone(asset),
      decisionKind: 'art_decision',
      message: `已记录用户对 ${decision.id} 的选择：${decision.options.find((item) => item.id === decision.chosenOptionId)?.label ?? decision.chosenOptionId}。AI 可以按这个方向继续，但不能改写这个选择。`,
    }
  }

  async function handleReviewArt(input: any) {
    const { projectDir, state } = await loadProject(input?.path)
    const now = nowIso(clock)
    const { asset, event } = reviewArt(state, input, now)
    appendCycleEvent(state, makeCycleEvent(event, now))
    state.updatedAt = now
    state.project.updatedAt = now
    await persist(projectDir, state, state.project.name)
    return {
      project: viewOf(state, projectDir),
      asset: clone(asset),
      decision: event.kind === 'art_accepted' ? 'accept' : 'rework',
      message: event.kind === 'art_accepted'
        ? `已验收美术资产 ${asset.id}「${asset.title}」。`
        : `已退回 ${asset.id}「${asset.title}」修改；AI 会按你的意见重做并重新提交，不接受自动通过。`,
    }
  }

  /**
   * The plugin does not take the implementer's word for verification. Before a
   * studio implementation report is recorded, it checks a real independent
   * commit, a clean worktree, and runs the project's own test/typecheck/build.
   */
  async function verifyStudioImplementation(projectDir: string, state: WorkflowState, checks: string): Promise<string> {
    if (!isStudio(state)) return checks
    if (cleanText(checks).length < 8) {
      throw new WorkflowError('CHECKS_REQUIRED', '报告 checks 必填：请写清你实际运行的测试/构建命令和结果；插件随后还会独立重跑。')
    }
    const baseline = state.studio!.activeSliceBase
    if (!baseline) {
      throw new WorkflowError('GIT_BASELINE_MISSING', '当前工作单尚未在批准时记录 Git 基线；请让用户重新批准，或检查 .git 是否可用。')
    }
    const git = gitSnapshot(projectDir)
    if (!git.available) throw new WorkflowError('GIT_COMMIT_REQUIRED', '无法读取 Git 提交。Studio 实现必须落在真实 Git 提交里，请确认 .git 及 git 命令可用。')
    if (!git.head || git.head === baseline) {
      throw new WorkflowError('GIT_COMMIT_REQUIRED', '这一轮还没有新的 Git 提交。请先完成代码、测试与实际验证，再创建一个独立 commit（只剩插件文档/状态变更不算源码改动）。')
    }
    const dirty = changedSourcePaths(projectDir)
    if (!dirty.available || dirty.paths.length > 0) {
      throw new WorkflowError('GIT_WORKTREE_DIRTY', `提交前 Git 工作区必须干净（忽略插件自动写的文档与状态）。当前未提交：${dirty.paths.slice(0, 8).join('、') || '无法读取'}。先完成并提交本切片源码与测试。`)
    }
    let pkg: any
    try {
      pkg = JSON.parse(await fs.readFile(path.join(projectDir, 'package.json'), 'utf8'))
    } catch {
      throw new WorkflowError('VERIFICATION_FAILED', '项目缺少可解析的 package.json，插件无法复核。')
    }
    for (const script of ['test', 'typecheck', 'build']) {
      if (!pkg?.scripts || typeof pkg.scripts[script] !== 'string' || !pkg.scripts[script].trim()) {
        throw new WorkflowError('VERIFICATION_FAILED', `package.json 缺少 ${script} 脚本；插件要求 test、typecheck、build 都可真实运行。`)
      }
      const run = runNpmScript(projectDir, script)
      if (!run.ok) throw new WorkflowError('VERIFICATION_FAILED', `插件独立复核失败，报告未登记：\n${run.detail}`)
    }
    const after = changedSourcePaths(projectDir)
    if (!after.available || after.paths.length > 0) {
      throw new WorkflowError('GIT_WORKTREE_DIRTY', `测试/构建后工作区出现新的源码改动：${after.paths.slice(0, 8).join('、')}。请检查生成物是否被忽略后重新提交。`)
    }
    return `${checks}\n\n[插件实际复核通过] Git 独立提交 ${git.head.slice(0, 10)}；工作区干净（插件文档与状态除外）；npm run test、npm run typecheck、npm run build 均实际执行且退出码 0。`
  }

  /**
   * Feature packets use the same evidence bar as Studio slices: a real new
   * commit relative to feature_start, a clean worktree, and plugin-run
   * test/typecheck/build. Design review proves intent; this proves delivery.
   */
  async function verifyProductionDelivery(projectDir: string, feature: FeaturePacket, checks: string): Promise<string> {
    if (cleanText(checks).length < 8) {
      throw new WorkflowError('CHECKS_REQUIRED', '报告 checks 必填：请写清你实际运行的测试/构建命令和结果；插件随后还会独立重跑。')
    }
    const git = gitSnapshot(projectDir)
    if (!git.available || !git.head) {
      throw new WorkflowError('GIT_COMMIT_REQUIRED', '无法读取 Git 提交。功能包交付必须落在真实 Git 提交里，请确认项目 .git 及 git 命令可用。')
    }
    if (!feature.buildBaseCommit) {
      throw new WorkflowError('GIT_BASELINE_MISSING', `${feature.id} 缺少开工时的 Git 基线；请重新 feature_start 后再实现，不能拿无法比对的历史提交验收。`)
    }
    if (git.head === feature.buildBaseCommit) {
      throw new WorkflowError('GIT_COMMIT_REQUIRED', `${feature.id} 开工后还没有新的实现提交（基线 ${feature.buildBaseCommit.slice(0, 10)}，当前 ${git.head.slice(0, 10)}）。请先完成源码与测试并创建一个独立 commit。`)
    }
    const dirty = changedSourcePaths(projectDir)
    if (!dirty.available || dirty.paths.length > 0) {
      throw new WorkflowError('GIT_WORKTREE_DIRTY', `提交前 Git 工作区必须干净（忽略插件自动写的文档与状态）。当前未提交：${dirty.paths.slice(0, 8).join('、') || '无法读取'}。先完成并提交本功能包源码与测试。`)
    }
    let pkg: any
    try {
      pkg = JSON.parse(await fs.readFile(path.join(projectDir, 'package.json'), 'utf8'))
    } catch {
      throw new WorkflowError('VERIFICATION_FAILED', '项目缺少可解析的 package.json，插件无法复核。先用 studio scaffold 生成工程，再完成依赖安装与实现。')
    }
    for (const script of ['test', 'typecheck', 'build']) {
      if (!pkg?.scripts || typeof pkg.scripts[script] !== 'string' || !pkg.scripts[script].trim()) {
        throw new WorkflowError('VERIFICATION_FAILED', `package.json 缺少 ${script} 脚本；插件要求 test、typecheck、build 都可真实运行。`)
      }
      const run = runNpmScript(projectDir, script)
      if (!run.ok) throw new WorkflowError('VERIFICATION_FAILED', `插件独立复核失败，试玩提交未登记：\n${run.detail}`)
    }
    const after = changedSourcePaths(projectDir)
    if (!after.available || after.paths.length > 0) {
      throw new WorkflowError('GIT_WORKTREE_DIRTY', `测试/构建后工作区出现新的源码改动：${after.paths.slice(0, 8).join('、')}。请检查生成物是否被忽略后重新提交。`)
    }
    return `${checks}\n\n[插件实际复核通过] 功能包独立提交 ${git.head.slice(0, 10)}（基线 ${feature.buildBaseCommit.slice(0, 10)}）；工作区干净（插件文档与状态除外）；npm run test、npm run typecheck、npm run build 均实际执行且退出码 0。`
  }

  async function persist(projectDir: string, state: WorkflowState, registryName: string | null = null): Promise<void> {
    await writeState(projectDir, state)
    await writeDocs(projectDir, state)
    if (registryName) await updateRegistry(projectDir, registryName)
  }

  async function loadProject(inputPath: unknown): Promise<{ projectDir: string; state: WorkflowState }> {
    const projectDir = normalizeProjectPath(inputPath)
    const state = await readState(projectDir)
    await syncGuidance(projectDir, 'DSH_RULES.md')
    await syncGuidance(projectDir, 'PLAYBOOK.md')
    return { projectDir, state }
  }

  async function projectView(projectDir: string, state: WorkflowState): Promise<ProjectResponse> {
    return { project: viewOf(state, projectDir), spec: buildSpecPayload(state) }
  }

  async function getAllProjects(): Promise<ProjectSummary[]> {
    const registry = await readRegistry()
    const projects: ProjectSummary[] = []
    for (const entry of registry.projects) {
      try {
        const state = await readState(entry.path)
        const currentSpec = state.currentStage === 'done' ? null : stageSpecFor(state, state.currentStage)
        projects.push({
          path: entry.path,
          name: state.project.name || entry.name,
          currentStage: state.currentStage,
          currentTitle: state.currentStage === 'done' ? '全部完成' : currentSpec?.title ?? '全部完成',
          passedCount: stageSpecsFor(state).filter((spec) => state.stages[spec.id].passedAt).length,
          totalStages: STAGES.length,
          updatedAt: state.updatedAt,
          lastOpenedAt: entry.lastOpenedAt || state.updatedAt,
          completed: Boolean(state.completedAt),
        })
      } catch {
        // A moved or deleted project stays out of the picker; its files are untouched.
      }
    }
    projects.sort((a, b) => String(b.lastOpenedAt).localeCompare(String(a.lastOpenedAt)))
    return projects
  }

  async function initializeProject(projectDir: string, name: string, state: WorkflowState, warnings: string[]): Promise<ProjectView> {
    await scaffoldProject(projectDir)
    await writeState(projectDir, state)
    await writeDocs(projectDir, state)
    await updateRegistry(projectDir, name)
    return viewOf(state, projectDir)
  }

  async function handleCreate(input: any): Promise<ProjectResponse & { warnings: string[] }> {
    const projectDir = normalizeProjectPath(input?.path)
    const requestedName = cleanText(input?.name, '项目名称')
    const name = requestedName || path.basename(projectDir)
    const exists = await pathExists(projectDir)
    if (exists) {
      const stat = await fs.stat(projectDir)
      if (!stat.isDirectory()) throw new WorkflowError('NOT_A_DIRECTORY', '项目路径已存在，但不是文件夹')
      if (await pathExists(statePathOf(projectDir))) {
        throw new WorkflowError('ALREADY_EXISTS', '这个文件夹已经是一个游戏流程项目，请直接从项目列表打开它。')
      }
      const entries = (await fs.readdir(projectDir)).filter((entry) => entry !== '.DS_Store')
      if (entries.length > 0) {
        throw new WorkflowError('NOT_EMPTY', '这个文件夹里已有文件。为了保护已有内容，请换一个空文件夹新建项目，或用“打开已有项目”。')
      }
    } else {
      await fs.mkdir(projectDir, { recursive: true })
    }
    const now = nowIso(clock)
    await scaffoldProject(projectDir)
    const git = tryInitGit(projectDir, defaultMode === 'studio' ? 'G0: 初始化项目工作区' : undefined)
    const warnings = git.warning ? [git.warning] : []
    const state = createInitialState(name, now, { passed: git.ok, gitOk: git.ok }, defaultMode, defaultOnboarding)
    if (isStudio(state) && git.head) state.studio!.gitBaseline = git.head
    if (!git.ok) {
      state.stages.G0.checks.rules = true
      state.stages.G0.checks.workspace = true
    }
    const project = await initializeProject(projectDir, name, state, warnings)
    return { project, spec: buildSpecPayload(state), warnings }
  }

  async function handleOpen(input: any): Promise<ProjectResponse & { warnings: string[] }> {
    const projectDir = normalizeProjectPath(input?.path)
    if (!(await pathExists(projectDir))) throw new WorkflowError('NOT_FOUND', '这个文件夹不存在，请检查路径')
    const stat = await fs.stat(projectDir)
    if (!stat.isDirectory()) throw new WorkflowError('NOT_A_DIRECTORY', '这个路径不是文件夹')
    const warnings: string[] = []
    await scaffoldProject(projectDir)
    const existingState = await pathExists(statePathOf(projectDir))
    if (existingState) {
      const state = await readState(projectDir)
      state.updatedAt = nowIso(clock)
      await persist(projectDir, state, state.project.name)
      return { project: viewOf(state, projectDir), spec: buildSpecPayload(state), warnings }
    }
    const git = tryInitGit(projectDir, defaultMode === 'studio' ? 'G0: 建立已有项目的工作区基线' : undefined)
    if (git.warning) warnings.push(git.warning)
    const name = cleanText(input?.name, '项目名称') || path.basename(projectDir)
    const state = createInitialState(name, nowIso(clock), { passed: git.ok, gitOk: git.ok }, defaultMode, defaultOnboarding)
    if (isStudio(state) && git.head) state.studio!.gitBaseline = git.head
    if (!git.ok) {
      state.stages.G0.checks.rules = true
      state.stages.G0.checks.workspace = true
    }
    const project = await initializeProject(projectDir, state.project.name, state, warnings)
    return { project, spec: buildSpecPayload(state), warnings }
  }

  async function handleSaveFields(input: any, actor: 'user' | 'agent') {
    const { projectDir, state } = await loadProject(input?.path)
    const stageId = input?.stageId
    const spec = stageSpecFor(state, stageId)
    if (!spec) throw new WorkflowError('UNKNOWN_STAGE', '未知阶段')
    if (state.currentStage !== stageId) {
      throw new WorkflowError('STAGE_LOCKED', state.stages[stageId]?.passedAt ? '这个阶段已经通过并锁定，不能直接修改。' : '只有当前阶段可以编辑。')
    }
    if (isStudio(state) && (stageId === 'G3' || stageId === 'G4')) {
      throw new WorkflowError('STUDIO_SLICE_LOCKED', 'Studio 的 G3/G4 工作单由已规划的垂直切片自动生成，不能手改字段；请用切片决策通过/回炉，或用 studio note 记录反馈后再生成下一轮工单。')
    }
    const stage = state.stages[stageId]
    const patch = sanitizeFieldMap(spec, input?.fields)
    if (actor === 'agent') {
      if (stageId === 'G0') throw new WorkflowError('AGENT_SCOPE', 'G0 工作台由插件自动准备，DSH 不需要也不能填 G0')
      if (stageId === 'G5' && Object.hasOwn(patch, 'decision')) {
        throw new WorkflowError('AGENT_SCOPE', 'G5 的最终拍板（锁定 / 回炉 / 停止）只属于用户；DSH 可以整理试玩记录，但必须通过 game_owner_decision 让用户亲自选择。')
      }
    }
    const before = clone(stage.fields)
    const next = { ...stage.fields, ...patch }
    if (spec.workOrder && stageHasWorkOrderContent({ fields: next }, spec) && !stage.workOrderId) {
      stage.fields = next
      await ensureWorkOrderId(state, stageId)
    } else {
      stage.fields = next
    }
    const changed = !fieldsEqual(stage, spec, before, stage.fields)
    if (changed) {
      if (spec.workOrder && (stage.approved || stage.report || stage.plan)) {
        transitionLinkedRequirements(state, stage.workOrderId, ['review', 'in_progress'], 'planned', nowIso(clock))
        stage.approved = false
        stage.approvedAt = null
        stage.report = null
        stage.plan = null
      }
      state.updatedAt = nowIso(clock)
      state.project.updatedAt = state.updatedAt
      await persist(projectDir, state, state.project.name)
    }
    return { project: viewOf(state, projectDir), changed, warnings: [] }
  }

  async function handleSetCheck(input: any) {
    const { projectDir, state } = await loadProject(input?.path)
    const stageId = input?.stageId
    const spec = stageSpecFor(state, stageId)
    if (!spec) throw new WorkflowError('UNKNOWN_STAGE', '未知阶段')
    if (state.currentStage !== stageId) throw new WorkflowError('STAGE_LOCKED', '只有当前阶段可以勾选过关检查')
    const checkSpec = spec.checks.find((item) => item.key === input?.key)
    if (!checkSpec) throw new WorkflowError('UNKNOWN_CHECK', '这个过关检查不存在')
    const stage = state.stages[stageId]
    stage.checks[checkSpec.key] = Boolean(input?.value)
    state.updatedAt = nowIso(clock)
    state.project.updatedAt = state.updatedAt
    await persist(projectDir, state, state.project.name)
    return { project: viewOf(state, projectDir) }
  }

  async function handleApproveWorkOrder(input: any) {
    const { projectDir, state } = await loadProject(input?.path)
    const stageId = state.currentStage
    if (stageId === 'done') throw new WorkflowError('ALREADY_COMPLETED', '所有阶段都已完成')
    const spec = stageSpecFor(state, stageId)
    if (!spec?.workOrder) throw new WorkflowError('NOT_WORK_ORDER', '当前阶段没有工作单需要批准')
    const stage = state.stages[stageId]
    validateWorkOrderFields(spec, stage.fields)
    await ensureWorkOrderId(state, stageId)
    const now = nowIso(clock)
    if (isStudio(state)) {
      const git = gitSnapshot(projectDir)
      if (!git.available || !git.head) {
        throw new WorkflowError('GIT_COMMIT_REQUIRED', '批准实现工作单前需要可用的 Git 仓库和基线提交；请先确认 git 初始化成功。')
      }
      if ((stageId === 'G3' || stageId === 'G4') && !activeSliceOf(state)) {
        throw new WorkflowError('STUDIO_SLICE_REQUIRED', '只有已经启动的当前垂直切片才能批准；请重新选择切片或检查规划。')
      }
      state.studio!.activeSliceBase = git.head
      const slice = activeSliceOf(state)
      if (slice && (stageId === 'G3' || stageId === 'G4')) {
        slice.status = 'working'
        slice.workOrderId = stage.workOrderId
        if (!slice.startedAt) slice.startedAt = now
      }
    }
    transitionLinkedRequirements(state, stage.workOrderId, ['backlog', 'planned'], 'in_progress', now)
    stage.approved = true
    stage.approvedAt = now
    stage.report = null
    state.updatedAt = now
    state.project.updatedAt = state.updatedAt
    await persist(projectDir, state, state.project.name)
    return {
      project: viewOf(state, projectDir),
      message: `已批准工作单 ${stage.workOrderId}。现在可以回到对话告诉 AI 导演“开始吧”，它会先登记计划，再带队实现。`,
    }
  }

  function archiveActiveWorkOrder(state: WorkflowState, stageId: StageId, passed: boolean, archivedAt: string): ArchivedWorkOrder | null {
    const spec = stageSpecFor(state, stageId)
    const stage = state.stages[stageId]
    if (!spec.workOrder || !stage.workOrderId || !stageHasWorkOrderContent(stage, spec)) return null
    const entry: ArchivedWorkOrder = {
      workOrderId: stage.workOrderId,
      stageId,
      title: cleanText(stage.fields.workOrderTitle) || '未填写标题',
      batchKind: stageId === 'G6' && typeof stage.fields.batchKind === 'string' ? stage.fields.batchKind : null,
      fields: clone(stage.fields),
      approved: true,
      approvedAt: stage.approvedAt,
      report: clone(stage.report),
      plan: clone(stage.plan),
      archivedAt,
      passed: Boolean(passed),
      acceptedAt: passed ? archivedAt : null,
    }
    state.archive.workOrders.push(entry)
    return entry
  }

  async function handlePassGate(input: any) {
    const { projectDir, state } = await loadProject(input?.path)
    const stageId = state.currentStage
    if (!stageId || stageId === 'done') throw new WorkflowError('ALREADY_COMPLETED', '所有阶段都已完成')
    const spec = stageSpecFor(state, stageId)
    const stage = state.stages[stageId]
    // The panel and the in-chat owner decision card may offer a single
    // "confirm and continue" action. The user still makes that explicit
    // decision; the plugin simply records the required checks on their behalf
    // instead of forcing them to tick each bullet. The agent's main workflow
    // tool cannot call it: only the user-authorised callers set this flag.
    if (input?.confirmChecks === true) {
      for (const checkSpec of spec.checks) stage.checks[checkSpec.key] = true
    }
    const now = nowIso(clock)
    if (isStudio(state) && stageId === 'G3') {
      const slice = activeSliceOf(state)
      // The G3 gate is itself a user-only decision. Confirming it while the
      // single-slice report is in review accepts that slice, then proceeds.
      if (slice?.status === 'review') {
        slice.status = 'accepted'
        slice.acceptedAt = now
      }
    }
    const blocking = computeBlocking(state, stageId, projectDir)
    if (!blocking.ready) {
      throw new WorkflowError('GATE_BLOCKED', `还不能过门：${blocking.blockingReasons.join('；')}`)
    }
    if (spec.id === 'G5' && stage.fields.decision !== 'lock') {
      throw new WorkflowError('GATE_BLOCKED', '只有选择“锁定循环，进入 G6”并完成过关检查后才能进入下一阶段')
    }
    const completedWorkOrderId = spec.workOrder ? stage.workOrderId : null
    let archived: ArchivedWorkOrder | null = null
    if (spec.workOrder) {
      if (!blocking.usesArchiveOnly) {
        archived = archiveActiveWorkOrder(state, stageId, true, now)
      }
      if (spec.id === 'G6') {
        // 6.x is a batch flow: keep completed batches in the archive, and leave
        // the active batch slot empty for a possible G6 reopen.
        stage.fields = defaultFields(spec)
        stage.approved = false
        stage.approvedAt = null
        stage.workOrderId = null
        stage.report = null
        stage.plan = null
      }
    }
    if (isStudio(state) && stageId === 'G2') {
      const first = nextPlannedSlice(state)
      if (!first) throw new WorkflowError('STUDIO_SLICE_REQUIRED', 'G2 还没有规划好的垂直切片，请先 studio plan_slices。')
      state.studio!.slicesLockedAt = now
      await startStudioSlice(state, 'G3', first, now)
    }
    stage.passedAt = now
    const nextIndex = STAGE_INDEX[stageId] + 1
    state.currentStage = nextIndex < STAGE_IDS.length ? STAGE_IDS[nextIndex] : 'done'
    if (state.currentStage === 'done') state.completedAt = now
    if (isStudio(state) && stageId === 'G3') {
      const next = nextPlannedSlice(state)
      if (!next) throw new WorkflowError('STUDIO_SLICE_REQUIRED', 'G3 已通过但 G4 没有可启动的下一片；请检查切片规划。')
      await startStudioSlice(state, 'G4', next, now)
    }
    if (isStudio(state) && (stageId === 'G4' || stageId === 'G6' || stageId === 'G7')) {
      state.studio!.activeSliceId = null
      state.studio!.activeSliceBase = null
    }
    transitionLinkedRequirements(state, completedWorkOrderId, ['backlog', 'planned', 'in_progress', 'review'], 'done', now)
    appendCycleEvent(state, makeCycleEvent({
      kind: 'gate_passed',
      title: `${spec.id} ${spec.title} 由用户确认通过`,
      detail: completedWorkOrderId ? `工作单 ${completedWorkOrderId} 验收通过。` : '阶段检查由用户本人确认。',
      requirementIds: linkedRequirementIds(state, completedWorkOrderId),
      workOrderId: completedWorkOrderId,
    }, now))
    state.updatedAt = now
    state.project.updatedAt = now
    await persist(projectDir, state, state.project.name)
    return {
      project: viewOf(state, projectDir),
      message: state.currentStage === 'done'
        ? '全部阶段门已通过！请在目标环境验收发布，并先收集反馈再决定是否开始下一版。'
        : `${spec.id} ${spec.title} 已通过。下一步：${stageSpecFor(state, state.currentStage)!.id} ${stageSpecFor(state, state.currentStage)!.title}。`,
      archived,
    }
  }

  async function handleReopen(input: any) {
    const { projectDir, state } = await loadProject(input?.path)
    if (!state.currentStage || state.currentStage === 'done') {
      throw new WorkflowError('CANNOT_REOPEN', '全部完成的项目不能直接退回；若要开始修改，请从下一版的 G1/G2 开始。')
    }
    const currentIndex = STAGE_INDEX[state.currentStage]
    const previousId = STAGE_IDS[currentIndex - 1]
    if (currentIndex < 2 || !previousId) {
      throw new WorkflowError('CANNOT_REOPEN', '当前阶段没有可退回的上一实现/设计阶段')
    }
    if (input?.stageId && input.stageId !== previousId) {
      throw new WorkflowError('CANNOT_REOPEN', '只能退回紧邻的上一阶段，不能跨阶段回退')
    }
    const target = state.stages[previousId]
    if (!target.passedAt) throw new WorkflowError('CANNOT_REOPEN', '上一阶段尚未通过，不需要退回')
    const now = nowIso(clock)
    const currentStage = state.stages[state.currentStage]
    const previousSpec = stageSpecFor(state, previousId)!
    const previousWorkOrderId = previousSpec.workOrder ? target.workOrderId : null

    // Re-open the previous gate: it must be explicitly re-confirmed. Its old
    // passed work-order archive is replaced on the next pass (except G6, which
    // keeps its completed batch history).
    target.passedAt = null
    for (const key of Object.keys(target.checks)) target.checks[key] = false
    target.approved = false
    target.approvedAt = null
    target.report = null
    target.plan = null
    if (previousId === 'G6') {
      target.fields = defaultFields(stageSpecFor(state, "G6")!)
      target.workOrderId = null
    } else if (previousSpec.workOrder && target.workOrderId) {
      state.archive.workOrders = state.archive.workOrders.filter((entry) => !(
        entry.stageId === previousId && entry.workOrderId === target.workOrderId
      ))
    }
    if (previousWorkOrderId) {
      transitionLinkedRequirements(state, previousWorkOrderId, ['done', 'review'], 'planned', now)
    }

    // The stage that was in progress goes back behind the gate. Drafts stay
    // visible, but its sign-offs and implementation report must be re-earned.
    for (const key of Object.keys(currentStage.checks)) currentStage.checks[key] = false
    currentStage.approved = false
    currentStage.approvedAt = null
    currentStage.report = null
    currentStage.plan = null

    if (isStudio(state) && previousId === 'G4') {
      const last = [...state.studio!.slices].reverse().find((slice) => slice.status === 'accepted')
      if (!last) throw new WorkflowError('STUDIO_SLICE_REQUIRED', 'G4 没有已验收的切片可供回炉；请重新检查切片状态。')
      const previousWorkOrder = last.workOrderId
      last.rounds += 1
      last.status = 'rework'
      last.acceptedAt = null
      last.submittedAt = null
      last.note = cleanText(input?.note, '回炉说明') || '按 G5 试玩反馈回炉：修正影响核心循环的问题后再验收；不要扩大已锁定的方向。'
      transitionLinkedRequirements(state, previousWorkOrder, ['done'], 'planned', now)
      await startStudioSlice(state, 'G4', last, now)
      relinkRequirements(state, previousWorkOrder, last.workOrderId!)
    }

    state.currentStage = previousId
    state.completedAt = null
    state.updatedAt = now
    state.project.updatedAt = now
    await persist(projectDir, state, state.project.name)
    return {
      project: viewOf(state, projectDir),
      message: `已退回 ${previousId} ${stageSpecFor(state, previousId)!.title}。之前的“通过”和检查已清除，需要修完后由你重新确认。`,
    }
  }

  async function handleArchiveWorkOrder(input: any) {
    const { projectDir, state } = await loadProject(input?.path)
    const stageId = state.currentStage
    if (stageId !== 'G6') throw new WorkflowError('NOT_G6', '只有 G6 内容与美术量产支持分批归档工作单')
    const spec = stageSpecFor(state, 'G6')!
    const stage = state.stages.G6
    if (!stage.workOrderId) throw new WorkflowError('NO_WORK_ORDER', '当前没有可归档的工作单')
    if (!stage.approved) throw new WorkflowError('NOT_APPROVED', '当前批工作单还没有批准，不能归档')
    validateWorkOrderFields(spec, stage.fields)
    if (!stage.report) throw new WorkflowError('NO_REPORT', 'DSH 还没有提交这一批的报告，暂时不能归档')
    if (!cleanText(stage.report.teamSummary)) throw new WorkflowError('NO_TEAM_REPORT', '报告缺少团队分工摘要，不能归档')
    const now = nowIso(clock)
    const entry = archiveActiveWorkOrder(state, 'G6', false, now)
    if (!entry) throw new WorkflowError('NO_WORK_ORDER', '当前没有可归档的工作单内容')
    entry.acceptedAt = now
    const acceptedRequirementIds = linkedRequirementIds(state, entry.workOrderId)
    transitionLinkedRequirements(state, entry.workOrderId, ['backlog', 'planned', 'in_progress', 'review'], 'done', now)
    appendCycleEvent(state, makeCycleEvent({
      kind: 'work_order_accepted',
      title: `${entry.workOrderId} 这批已由用户验收`,
      detail: `${cleanText(entry.fields.workOrderTitle) || entry.title} 已归档；下一批从新的需求或剩余条目重新起草。`,
      requirementIds: acceptedRequirementIds,
      workOrderId: entry.workOrderId,
    }, now))
    stage.fields = defaultFields(spec)
    stage.approved = false
    stage.approvedAt = null
    stage.workOrderId = null
    stage.report = null
    stage.plan = null
    state.updatedAt = now
    state.project.updatedAt = now
    await persist(projectDir, state, state.project.name)
    return {
      project: viewOf(state, projectDir),
      archived: entry,
      message: `已归档 ${entry.workOrderId}。可以新建下一批工作单；G6 只有在你完成全部过关检查后才会过门。`,
    }
  }

  /**
   * User-only G5 playtest decision from the lightweight right-sidebar card.
   * The HTTP route is owner-only; the agent planning tool has no path here.
   * The AI may write notes, never `decision`.
   */
  async function handlePlaytestDecision(input: any) {
    const decision = String(input?.decision ?? '')
    if (decision !== 'lock' && decision !== 'rework' && decision !== 'stop') {
      throw new WorkflowError('INVALID_DECISION', '试玩拍板只能是 lock（锁定循环）、rework（回炉 G4）或 stop（先停在这里）')
    }
    const { projectDir, state } = await loadProject(input?.path)
    if (state.currentStage !== 'G5') {
      throw new WorkflowError('NOT_PLAYTEST', '只有 G5 试玩锁循环阶段可以做出试玩决定')
    }
    const spec = stageSpecFor(state, 'G5')!
    const decisionLabel = spec.fields.find((field) => field.key === 'decision')?.label
    const missing = missingRequiredFields(spec, state.stages.G5.fields).filter((label) => label !== decisionLabel)
    if (missing.length > 0) {
      throw new WorkflowError('FIELDS_INCOMPLETE', `请先整理真实试玩记录，再由你拍板：还缺 ${missing.join('、')}`)
    }
    if (decision === 'lock') {
      await handleSaveFields({ path: projectDir, stageId: 'G5', fields: { decision: 'lock' } }, 'user')
      const passed = await handlePassGate({ path: projectDir, confirmChecks: true })
      return { ...passed, decision }
    }
    if (decision === 'rework') {
      await handleSaveFields({ path: projectDir, stageId: 'G5', fields: { decision: 'rework' } }, 'user')
      const reopened = await handleReopen({ path: projectDir })
      const latest = await loadProject(projectDir)
      const now = nowIso(clock)
      appendCycleEvent(latest.state, makeCycleEvent({
        kind: 'playtest_rework',
        title: '试玩后用户选择回炉',
        detail: '试玩反馈已把项目送回上一轮，先修这一处再重新验收；此前已归档的早期批次保留。',
        requirementIds: [],
        workOrderId: null,
      }, now))
      await persist(projectDir, latest.state, latest.state.project.name)
      return { ...reopened, project: viewOf(latest.state, projectDir), decision }
    }
    const stopped = await handleSaveFields({ path: projectDir, stageId: 'G5', fields: { decision: 'stop' } }, 'user')
    const latest = await loadProject(projectDir)
    const now = nowIso(clock)
    appendCycleEvent(latest.state, makeCycleEvent({
      kind: 'playtest_rework',
      title: '试玩后用户选择先停在这里',
      detail: '保留项目与已有验收；想继续时再回到当前循环。',
      requirementIds: [],
      workOrderId: null,
    }, now))
    await persist(projectDir, latest.state, latest.state.project.name)
    return {
      project: viewOf(latest.state, projectDir),
      decision,
      message: '已记录：你选择先停在 G5。想继续时告诉 AI 导演你想改哪一处，再由你重新做决定。',
    }
  }

  /**
   * Add a requirement ticket to the persistent backlog. Users add from the
   * right-sidebar form and the director adds from conversation through the
   * main workflow tool; both land in the same project-owned list.
   */
  async function handleAddRequirement(input: any, source: 'user' | 'agent') {
    const { projectDir, state } = await loadProject(input?.path)
    if (state.requirements.length >= REQUIREMENT_LIMIT) {
      throw new WorkflowError('REQUIREMENTS_LIMIT', `需求池最多保留 ${REQUIREMENT_LIMIT} 条；请先合并、暂缓或完成已有需求`)
    }
    const title = cleanText(input?.title, '需求标题')
    if (!title) throw new WorkflowError('INVALID_REQUIREMENT', '需求标题必填：用一句话写清想新增或改变什么')
    if (title.length > 120) throw new WorkflowError('INVALID_REQUIREMENT', '需求标题请控制在 120 字以内')
    const detail = cleanText(input?.detail, '需求说明')
    if (detail.length > 2000) throw new WorkflowError('INVALID_REQUIREMENT', '需求说明请控制在 2000 字以内')
    const kind = (input?.kind === undefined || input?.kind === null || input?.kind === '' ? 'feature' : input.kind) as RequirementKind
    if (!REQUIREMENT_KINDS.includes(kind)) {
      throw new WorkflowError('INVALID_REQUIREMENT', `需求类型必须是 ${REQUIREMENT_KINDS.join(' / ')} 之一`)
    }
    const priority = (input?.priority === undefined || input?.priority === null || input?.priority === '' ? 'P2' : input.priority) as RequirementPriority
    if (!REQUIREMENT_PRIORITIES.includes(priority)) {
      throw new WorkflowError('INVALID_REQUIREMENT', `需求优先级必须是 ${REQUIREMENT_PRIORITIES.join(' / ')} 之一`)
    }
    const now = nowIso(clock)
    const requirement: RequirementItem = {
      id: nextRequirementId(state),
      title,
      detail,
      kind,
      priority,
      status: 'backlog',
      source,
      workOrderId: null,
      originStage: state.currentStage === 'done' ? null : state.currentStage,
      createdAt: now,
      updatedAt: now,
    }
    state.requirements.push(requirement)
    state.updatedAt = now
    state.project.updatedAt = now
    await persist(projectDir, state, state.project.name)
    return {
      project: viewOf(state, projectDir),
      requirement: clone(requirement),
      message: `已加入需求池：${requirement.id}「${requirement.title}」。它不会扩大当前已批准工作单的范围，由 AI 导演在下一轮排期时一起考虑。`,
    }
  }

  /** Update a requirement ticket. The AI may plan/raise it to review, never mark it done. */
  async function handleUpdateRequirement(input: any, source: 'user' | 'agent') {
    const { projectDir, state } = await loadProject(input?.path)
    const id = cleanText(input?.id ?? input?.requirementId, '需求编号')
    if (!id) throw new WorkflowError('INVALID_REQUIREMENT', '需要提供需求编号（例如 R-001）')
    const requirement = state.requirements.find((item) => item.id === id)
    if (!requirement) throw new WorkflowError('REQUIREMENT_NOT_FOUND', `需求池里没有 ${id}`)
    const allowed = ['title', 'detail', 'kind', 'priority', 'status', 'workOrderId']
    const provided = allowed.filter((key) => Object.hasOwn(input ?? {}, key) && input[key] !== undefined)
    if (provided.length === 0) {
      throw new WorkflowError('INVALID_REQUIREMENT', `没有可更新的内容；可更新字段：${allowed.join('、')}`)
    }
    const before = JSON.stringify(requirement)
    if (input.title !== undefined) {
      const title = cleanText(input.title, '需求标题')
      if (!title) throw new WorkflowError('INVALID_REQUIREMENT', '需求标题不能为空')
      if (title.length > 120) throw new WorkflowError('INVALID_REQUIREMENT', '需求标题请控制在 120 字以内')
      requirement.title = title
    }
    if (input.detail !== undefined) {
      const detail = cleanText(input.detail, '需求说明')
      if (detail.length > 2000) throw new WorkflowError('INVALID_REQUIREMENT', '需求说明请控制在 2000 字以内')
      requirement.detail = detail
    }
    if (input.kind !== undefined) {
      if (!REQUIREMENT_KINDS.includes(input.kind)) {
        throw new WorkflowError('INVALID_REQUIREMENT', `需求类型必须是 ${REQUIREMENT_KINDS.join(' / ')} 之一`)
      }
      requirement.kind = input.kind
    }
    if (input.priority !== undefined) {
      if (!REQUIREMENT_PRIORITIES.includes(input.priority)) {
        throw new WorkflowError('INVALID_REQUIREMENT', `需求优先级必须是 ${REQUIREMENT_PRIORITIES.join(' / ')} 之一`)
      }
      requirement.priority = input.priority
    }
    if (input.status !== undefined) {
      if (!REQUIREMENT_STATUSES.includes(input.status)) {
        throw new WorkflowError('INVALID_REQUIREMENT', `需求状态必须是 ${REQUIREMENT_STATUSES.join(' / ')} 之一`)
      }
      if (source === 'agent' && input.status === 'done') {
        throw new WorkflowError('AGENT_SCOPE', '只有用户在验收中完成工作单（过门或归档）或亲自更新需求时，才能把需求标记为已完成；AI 可以在提交报告后标记为待验收')
      }
      requirement.status = input.status
    }
    if (input.workOrderId !== undefined) {
      const value = input.workOrderId === null || input.workOrderId === '' ? null : cleanText(input.workOrderId, '关联工作单')
      if (value !== null && !knownWorkOrderIds(state).has(value)) {
        throw new WorkflowError('REQUIREMENT_WORK_ORDER_UNKNOWN', `没有找到工作单 ${value}；请先让工作单生成，再关联需求`)
      }
      requirement.workOrderId = value
    }
    const changed = JSON.stringify(requirement) !== before
    if (changed) {
      const now = nowIso(clock)
      requirement.updatedAt = now
      state.updatedAt = now
      state.project.updatedAt = now
      await persist(projectDir, state, state.project.name)
    }
    return {
      project: viewOf(state, projectDir),
      requirement: clone(requirement),
      changed,
      message: changed ? `已更新需求 ${requirement.id}「${requirement.title}」。` : `需求 ${requirement.id} 没有变化。`,
    }
  }

  async function handleSubmitPlan(input: any) {
    const { projectDir, state } = await loadProject(input?.path)
    const stageId = state.currentStage
    const spec = stageSpecFor(state, stageId)
    if (!spec?.workOrder) throw new WorkflowError('NOT_WORK_ORDER', '当前阶段没有工作单；只有 G3/G4/G6/G7 需要登记任务规划')
    const stage = state.stages[stageId]
    if (!stage.approved || !stage.workOrderId) throw new WorkflowError('NOT_APPROVED', '工作单尚未获用户批准；先让用户在插件里批准，再登记规划')
    if (!stageHasWorkOrderContent(stage, spec)) throw new WorkflowError('NO_WORK_ORDER', '当前没有已填写的工作单')
    const text = cleanText(input?.text, '任务规划')
    if (!text) throw new WorkflowError('INVALID_REPORT', '请填写任务规划摘要')
    if (text.length > 6000) throw new WorkflowError('INVALID_REPORT', '任务规划摘要请控制在 6000 字以内')
    stage.plan = { submittedAt: nowIso(clock), text }
    state.updatedAt = nowIso(clock)
    state.project.updatedAt = state.updatedAt
    await persist(projectDir, state, state.project.name)
    return { project: viewOf(state, projectDir), message: '已登记任务规划；请继续带队执行，并在完成后提交报告。' }
  }

  async function handleSubmitReport(input: any) {
    const { projectDir, state } = await loadProject(input?.path)
    const stageId = state.currentStage
    if (stageId === 'done') throw new WorkflowError('ALREADY_COMPLETED', '所有阶段都已完成')
    const spec = stageSpecFor(state, stageId)
    if (!spec || !['G1', 'G2', 'G3', 'G4', 'G6', 'G7'].includes(stageId)) {
      throw new WorkflowError('REPORT_NOT_SUPPORTED', '当前阶段不接受 DSH 实现报告（G0/G5/已完成阶段不需要）')
    }
    const stage = state.stages[stageId]
    if (stage.passedAt) throw new WorkflowError('STAGE_LOCKED', '这个阶段已经通过，不能提交报告')
    if (spec.workOrder) {
      if (!stage.approved || !stage.workOrderId) throw new WorkflowError('NOT_APPROVED', '工作单尚未由用户批准；不能登记实现报告')
      if (!stageHasWorkOrderContent(stage, spec)) throw new WorkflowError('NO_WORK_ORDER', '当前没有已填写的工作单')
      validateWorkOrderFields(spec, stage.fields)
    }
    const summary = cleanText(input?.summary, '做了什么')
    if (!summary) throw new WorkflowError('INVALID_REPORT', 'summary 必填：请说明这一轮完成了什么')
    if (summary.length > 6000) throw new WorkflowError('INVALID_REPORT', 'summary 请控制在 6000 字以内')
    let checks = cleanText(input?.checks, '自动检查')
    const risks = cleanText(input?.risks, '未决风险')
    const teamSummary = cleanText(input?.teamSummary ?? input?.team_summary, '团队分工')
    if (spec.orchestration && !teamSummary) {
      throw new WorkflowError('TEAM_SUMMARY_REQUIRED', 'G3/G4/G6/G7 的报告必须填写 team_summary：规划智能体如何拆分任务、哪些子智能体完成了什么、你如何整合检查')
    }
    for (const [label, value] of [['checks', checks], ['risks', risks], ['teamSummary', teamSummary]]) {
      if (value.length > 8000) throw new WorkflowError('INVALID_REPORT', `${label} 过长，请只保留本轮证据和未决项`)
    }
    if (isStudio(state) && spec.workOrder) {
      checks = await verifyStudioImplementation(projectDir, state, checks)
    }
    stage.report = {
      submittedAt: nowIso(clock),
      summary,
      checks,
      risks,
      teamSummary,
    }
    if (spec.workOrder) {
      // A report means the linked requirement tickets are ready for the user's
      // playtest/review. They are not done until the user accepts the gate.
      transitionLinkedRequirements(state, stage.workOrderId, ['backlog', 'planned', 'in_progress'], 'review', stage.report.submittedAt)
    }
    if (isStudio(state) && (stageId === 'G3' || stageId === 'G4')) {
      const slice = activeSliceOf(state)
      if (!slice) throw new WorkflowError('STUDIO_SLICE_REQUIRED', '当前工作单没有对应的活动垂直切片，不能登记切片报告。')
      slice.status = 'review'
      slice.submittedAt = stage.report.submittedAt
      slice.workOrderId = stage.workOrderId
      slice.note = ''
    }
    state.updatedAt = stage.report.submittedAt
    state.project.updatedAt = state.updatedAt
    await persist(projectDir, state, state.project.name)
    return {
      project: viewOf(state, projectDir),
      message: `${summaryForReport(stageId)}。阶段门仍由用户在插件里确认，DSH 不要自行通过。`,
    }
  }

  async function handleUpsertTeamRoles(input: any) {
    const { projectDir, state } = await loadProject(input?.path)
    const stageId = state.currentStage
    if (stageId === 'done' || !['G3', 'G4', 'G6', 'G7'].includes(stageId)) {
      throw new WorkflowError('TEAM_STAGE', '团队编制只在实现阶段（G3/G4/G6/G7）由规划智能体维护；当前阶段不需要登记或修改角色')
    }
    let rawRoles = input?.roles
    if (rawRoles === undefined) {
      const text = input?.roles_json ?? input?.rolesJson
      if (typeof text !== 'string' || text.trim() === '') {
        throw new WorkflowError('INVALID_ROSTER', '请通过 roles_json 提交 JSON 数组，每项包含 name、title、mission、owns、whenToUse、contextBrief')
      }
      try {
        rawRoles = JSON.parse(text)
      } catch {
        throw new WorkflowError('INVALID_ROSTER', 'roles_json 不是合法 JSON；请提交一个角色对象数组')
      }
    }
    const incoming = sanitizeRoster(rawRoles)
    if (incoming.length === 0) throw new WorkflowError('INVALID_ROSTER', '至少提交一个角色；可复用已有角色，也可新增专长角色')
    const roster = clone(state.team.roster ?? [])
    let added = 0
    let updated = 0
    for (const role of incoming) {
      const index = roster.findIndex((existing) => existing.name === role.name)
      if (index >= 0) {
        roster[index] = role
        updated += 1
      } else {
        roster.push(role)
        added += 1
      }
    }
    if (roster.length > 200) throw new WorkflowError('INVALID_ROSTER', '常驻角色总数最多 200 个；请合并职责相近的角色')
    const now = nowIso(clock)
    state.team = { roster, updatedAt: now }
    state.updatedAt = now
    state.project.updatedAt = now
    await persist(projectDir, state, state.project.name)
    return {
      project: viewOf(state, projectDir),
      added,
      updated,
      count: roster.length,
      message: `团队编制已更新：新增 ${added} 个、更新 ${updated} 个，共 ${roster.length} 个常驻角色。后续任务优先复用这些角色；相关任务继续交给同一角色，不要另建一次性子智能体。`,
    }
  }

  async function handleApplyBlueprint(input: any) {
    const { projectDir, state } = await loadProject(input?.path)
    const validation = validateBlueprint(input?.blueprint)
    if (!validation.ok) throw new WorkflowError('INVALID_BLUEPRINT', validation.errors.join('；'))
    const currentIndex = state.currentStage === 'done' ? STAGE_IDS.length : STAGE_INDEX[state.currentStage]
    if (currentIndex > STAGE_INDEX.G2) {
      throw new WorkflowError('DIRECTION_LOCKED', 'G1/G2 已经锁定，设计阶段结束后不能重新选择方向；需要回炉时先在阶段门处退回上一阶段。')
    }
    const blueprint = validation.blueprint as BlueprintSelection
    const targets: unknown[] = Array.isArray(input?.targets) && input.targets.length > 0 ? input.targets : ['G1', 'G2']
    const allowedTargets = targets.filter((id): id is 'G1' | 'G2' => id === 'G1' || id === 'G2')
    if (allowedTargets.length === 0) throw new WorkflowError('INVALID_TARGET', 'can only apply the direction to G1/G2')
    const overwrite = Boolean(input?.overwrite)
    const drafts = {
      G1: buildBriefDraft(blueprint),
      G2: buildSliceDraft(blueprint),
    }
    const changedTargets: string[] = []
    const skipped: string[] = []
    let filled = 0
    for (const targetId of [...new Set(allowedTargets)]) {
      const targetSpec = stageSpecFor(state, targetId)!
      const targetStage = state.stages[targetId]
      if (targetStage.passedAt && state.currentStage !== targetId) {
        skipped.push(`${targetId} 已锁定`)
        continue
      }
      const draft = drafts[targetId]
      const next = { ...targetStage.fields }
      let targetChanged = false
      for (const fieldSpec of targetSpec.fields) {
        const draftValue = draft[fieldSpec.key]
        if (draftValue === undefined) continue
        if (overwrite || stateEmptyField(fieldSpec, next[fieldSpec.key])) {
          if (JSON.stringify(next[fieldSpec.key]) !== JSON.stringify(draftValue)) {
            next[fieldSpec.key] = clone(draftValue)
            targetChanged = true
            filled += 1
          }
        }
      }
      if (targetChanged) {
        targetStage.fields = next
        targetStage.report = null
        targetStage.plan = null
        changedTargets.push(targetId)
      }
    }
    const blueprintChanged = JSON.stringify(state.blueprint) !== JSON.stringify(blueprint)
    state.blueprint = blueprint
    if (changedTargets.length > 0 || blueprintChanged) {
      state.updatedAt = nowIso(clock)
      state.project.updatedAt = state.updatedAt
      await persist(projectDir, state, state.project.name)
    }
    return {
      project: viewOf(state, projectDir),
      filled,
      changedTargets,
      skipped,
      summary: blueprintSummary(blueprint),
      message: filled > 0
        ? `已应用方向并更新 ${filled} 项草案内容${skipped.length ? `（${skipped.join('、')}）` : ''}。这是可修改的模板草案，请按你的想法继续调整。`
        : '已保存方向选择；已有草案内容，没有覆盖。需要时可在高级区使用“覆盖为这份草案”再生成。',
    }
  }

  async function handleApplyStageDraft(input: any) {
    const { projectDir, state } = await loadProject(input?.path)
    const stageId = state.currentStage
    if (stageId === 'done') throw new WorkflowError('ALREADY_COMPLETED', '所有阶段都已完成')
    const spec = stageSpecFor(state, stageId)
    if (!spec?.workOrder) throw new WorkflowError('DRAFT_NOT_AVAILABLE', '这个阶段没有可生成的示例工作单；G1/G2 请使用方向向导。')
    const stage = state.stages[stageId]
    const draft = buildStageDraft(stageId, state.blueprint, stage.fields)
    if (!draft) throw new WorkflowError('DRAFT_NOT_AVAILABLE', '当前阶段没有示例草案')
    const before = clone(stage.fields)
    const next = { ...stage.fields }
    let filled = 0
    for (const fieldSpec of spec.fields) {
      const draftValue = draft[fieldSpec.key]
      if (draftValue === undefined) continue
      if (fieldSpec.key === 'batchKind' && fieldSpec.type === 'choice') {
        if (fieldSpec.options.some((option) => option.value === next[fieldSpec.key])) continue
      }
      if (input?.overwrite || stateEmptyField(fieldSpec, next[fieldSpec.key])) {
        if (JSON.stringify(next[fieldSpec.key]) !== JSON.stringify(draftValue)) {
          next[fieldSpec.key] = clone(draftValue)
          filled += 1
        }
      }
    }
    const changed = !fieldsEqual(stage, spec, before, next)
    if (changed) {
      stage.fields = next
      if (stageHasWorkOrderContent(stage, spec)) await ensureWorkOrderId(state, stageId)
      if (stage.approved || stage.report || stage.plan) {
        stage.approved = false
        stage.approvedAt = null
        stage.report = null
        stage.plan = null
      }
      state.updatedAt = nowIso(clock)
      state.project.updatedAt = state.updatedAt
      await persist(projectDir, state, state.project.name)
    }
    return {
      project: viewOf(state, projectDir),
      filled,
      message: filled > 0
        ? `已生成 ${spec.workOrder} 工作单示例草案并填入 ${filled} 项。请把它改成这一单真正要的结果，再保存并批准。`
        : '已有草案内容，没有覆盖；需要时可在高级区使用“覆盖为示例草案”。',
    }
  }

  function findEnclosingProject(startDir: string | null | undefined): string | null {
    if (!startDir) return null
    let dir = normalizeProjectPath(startDir)
    for (let depth = 0; depth < 12; depth += 1) {
      if (existsSync(statePathOf(dir))) return dir
      const parent = path.dirname(dir)
      if (parent === dir) break
      dir = parent
    }
    return null
  }

  async function handleGetProject(input: any): Promise<ProjectResponse> {
    const { projectDir, state } = await loadProject(input?.path)
    return { project: viewOf(state, projectDir), spec: buildSpecPayload(state) }
  }

  /**
   * Resolve the game project a conversation belongs to, without creating or
   * modifying anything: exact/ancestor project first, then the most recently
   * opened registered project created directly inside the session workspace.
   */
  async function handleResolveSessionProject(input: any): Promise<{ project: ProjectView | null }> {
    if (typeof input?.cwd !== 'string' || !input.cwd.trim()) return { project: null }
    const cwd = normalizeProjectPath(input.cwd)
    let projectDir = findEnclosingProject(cwd)
    if (!projectDir) {
      const registry = await readRegistry()
      const children = registry.projects
        .filter((entry) => path.dirname(entry.path) === cwd && existsSync(statePathOf(entry.path)))
        .sort((a, b) => String(b.lastOpenedAt ?? '').localeCompare(String(a.lastOpenedAt ?? '')))
      projectDir = children[0]?.path ?? null
    }
    if (!projectDir) return { project: null }
    const state = await readState(projectDir)
    return { project: viewOf(state, projectDir) }
  }

  async function handleGetForAgent(input: any): Promise<{ project: ProjectView }> {
    let projectDir: string | null = null
    if (input?.path) {
      projectDir = findEnclosingProject(input.path)
      if (!projectDir) throw new WorkflowError('NOT_A_PROJECT', '指定目录或其上级目录中没有 .dsh-game-workflow/state.json；请确认该项目由游戏流程插件创建或打开过')
    } else {
      projectDir = findEnclosingProject(input?.cwd)
      if (!projectDir) {
        const registry = await readRegistry()
        if (registry.projects.length === 1) projectDir = registry.projects[0].path
      }
      if (!projectDir) {
        throw new WorkflowError('NO_PROJECT', '当前会话目录不在游戏流程项目里。请在本项目文件夹的会话中调用，或用 path 参数指定项目根目录。')
      }
    }
    const state = await readState(projectDir)
    await syncGuidance(projectDir, 'DSH_RULES.md')
    await syncGuidance(projectDir, 'PLAYBOOK.md')
    return { project: viewOf(state, projectDir) }
  }

  async function handleChooseStyle(input: any): Promise<{ project: ProjectView; message: string }> {
    const { projectDir, state } = await loadProject(input?.path)
    if (!isStudio(state)) throw new WorkflowError('NOT_STUDIO', '当前项目不是 Studio 工作流，不能用新的看图选风格流程。')
    if (state.currentStage !== 'G2' || state.stages.G2.passedAt) {
      throw new WorkflowError('STYLE_LOCKED', '只有尚未过门的 G2 可以由用户看图选定风格；进入切片后不能悄悄改视觉基准。')
    }
    const frames = parseStyleFrameRow(state.stages.G2.fields.styleFrames)
    const index = Number(input?.index)
    if (!Number.isInteger(index) || index < 0 || index >= frames.length) {
      throw new WorkflowError('INVALID_STYLE_CHOICE', `请选择一张已存在的风格帧（索引从 0 开始，共 ${frames.length} 张）。`)
    }
    const frame = frames[index]
    if (!frame.label || !frame.path) throw new WorkflowError('STYLE_FRAME_INCOMPLETE', '这张风格帧缺少名称或图片路径，请先补齐再选。')
    const image = styleFrameImagePath(projectDir, frame.path)
    if (!image || !existsSync(image)) throw new WorkflowError('STYLE_FRAME_MISSING', `风格帧文件不存在：${frame.path}。请先生成真实图片再让用户选。`)
    const now = nowIso(clock)
    state.studio!.styleChoice = { index, label: frame.label.slice(0, 120), path: frame.path, chosenAt: now }
    state.updatedAt = now
    state.project.updatedAt = now
    await persist(projectDir, state, state.project.name)
    return {
      project: viewOf(state, projectDir),
      message: `已由用户看图选定风格帧：${frame.label}。之后以它为视觉基准实现；不会自动改动。`,
    }
  }

  /**
   * Agent-only Studio planning/workspace operations (also used by the advanced
   * panel). Style and slice accept/rework decisions live in separate owner-only
   * methods and are never reachable here.
   */
  async function handleStudioOp(input: any): Promise<{ project: ProjectView; message: string; head?: string }> {
    const { projectDir, state } = await loadProject(input?.path)
    if (!isStudio(state)) throw new WorkflowError('NOT_STUDIO', '当前项目是经典流程，不使用 Studio 操作；旧项目不会被自动迁移。')
    const studio = state.studio!
    const op = String(input?.op ?? '')
    const now = nowIso(clock)
    if (op === 'discover') {
      if (state.currentStage !== 'G1' || state.stages.G1.passedAt) {
        throw new WorkflowError('STAGE_LOCKED', '开局访谈只在尚未通过的方向阶段 G1 内进行；方向和栈锁定后不再回问开局问题。')
      }
      if (input?.reset === true && studio.scaffoldedAt) {
        throw new WorkflowError('STACK_LOCKED', '项目已经生成脚手架，不能重置开局；需要换引擎请先和用户讨论方向变更。')
      }
      let discovery = studio.discovery
      if (!discovery || input?.reset === true) {
        discovery = startStudioDiscovery(now)
        studio.discovery = discovery
        if (!studio.scaffoldedAt) studio.stack = null
      }
      const answers = input?.answers && typeof input.answers === 'object' && !Array.isArray(input.answers)
        ? input.answers
        : (typeof input?.key === 'string' ? { [input.key]: input?.value } : null)
      if (answers) {
        discovery = patchStudioDiscovery(discovery, answers, now)
        studio.discovery = discovery
        if (!studio.scaffoldedAt && state.currentStage === 'G1') studio.stack = null
      }
      state.updatedAt = now
      state.project.updatedAt = now
      await persist(projectDir, state, state.project.name)
      const next = nextDiscoveryQuestion(discovery)
      const missing = missingDiscoveryAnswers(discovery)
      return {
        project: viewOf(state, projectDir),
        message: next
          ? `已记录用户刚才的回答。下一个还要问清：${next.question} 一次只问一个问题，不要把整张问卷甩给用户；还没确定的技术路线保持未定。`
          : '开局访谈信息已齐。先结合用户偏好与候选游戏参考（需要时用 game_reference_search 看真实画面），再用 studio op="propose_stack" 给出 2–3 个有真实取舍的技术候选并推荐其中一个；等用户本人确认前不要 scaffold，也不要替用户选。',
      }
    }
    if (op === 'propose_stack') {
      if (state.currentStage !== 'G1' || state.stages.G1.passedAt) {
        throw new WorkflowError('STAGE_LOCKED', '技术候选只在尚未通过的方向阶段 G1 提出；用户确认并过门后不能悄悄换路线。')
      }
      if (studio.scaffoldedAt) throw new WorkflowError('STACK_LOCKED', '已经生成脚手架，不能再改技术候选。')
      if (!studio.discovery) {
        throw new WorkflowError('DISCOVERY_REQUIRED', '这个项目还没有开局访谈。先用 studio op="discover" 逐个记录用户关于参考体验、维度、风格、平台和技术偏好的回答。')
      }
      if (studio.stack) {
        throw new WorkflowError('STACK_LOCKED', `用户已经从技术候选中选定了 ${studio.stack.id}。AI 不能重新给候选覆盖用户选择；如果用户本人想重新比较，先和他确认哪些开局偏好变了，再用 discover 记录变更（旧选择和旧候选会失效），重新请用户选。`)
      }
      const proposal = buildStudioStackProposal(studio.discovery, input, now)
      studio.discovery = { ...studio.discovery, proposal }
      studio.stack = null
      state.updatedAt = now
      state.project.updatedAt = now
      await persist(projectDir, state, state.project.name)
      const chosen = proposal.candidates.find((candidate) => candidate.id === proposal.recommended)
      return {
        project: viewOf(state, projectDir),
        message: `技术候选已写入（${proposal.candidates.map((candidate) => candidate.label).join(' / ')}），你的建议是 ${chosen?.label}。现在请用 game_owner_decision action="choose_stack" 把候选、适用理由、代价和推荐交给用户本人选；AI 不能替用户选定，也不能先 scaffold。`,
      }
    }
    if (op === 'scaffold') {
      const newProductionScaffold = Boolean(state.production) && !studio.scaffoldedAt && !studio.slicesLockedAt
      if ((state.currentStage !== 'G2' || state.stages.G2.passedAt) && !newProductionScaffold) {
        throw new WorkflowError('STAGE_LOCKED', '脚手架只能在尚未过门的 G2（或新版功能包项目首次开工前）生成；进入切片后技术栈已锁定。')
      }
      const requested = typeof input?.stack === 'string' ? input.stack.trim() : ''
      const chosenStackId = studio.stack?.id
      if (studio.stack && requested && requested !== chosenStackId) {
        throw new WorkflowError('STACK_LOCKED', `技术栈已经选定为 ${chosenStackId}，不能更换；需要换引擎属于方向变化，请先和用户商量。`)
      }
      const stack = chosenStackId || (studio.discovery ? '' : requested)
      if (!STUDIO_STACKS.some((item) => item.id === stack)) {
        if (studio.discovery && !studio.stack) {
          throw new WorkflowError('STACK_NOT_CHOSEN', '开局访谈和候选已经走完，但技术路线还没有由用户本人确认。请用 game_owner_decision action="choose_stack" 请用户选择，不能由 AI 或 scaffold 参数替用户定。')
        }
        throw new WorkflowError('INVALID_STACK', `请选择技术栈：${STUDIO_STACKS.map((item) => item.id).join(' / ')}。`)
      }
      const files = starterFiles(state.project.name, stack as any)
      const written: string[] = []
      for (const [relative, content] of Object.entries(files)) {
        const target = path.resolve(projectDir, relative)
        if (!target.startsWith(`${path.resolve(projectDir)}${path.sep}`)) {
          throw new WorkflowError('INVALID_STARTER_PATH', `脚手架拒绝写出项目目录：${relative}`)
        }
        if (existsSync(target)) continue
        await fs.mkdir(path.dirname(target), { recursive: true })
        await fs.writeFile(target, content, 'utf8')
        written.push(relative)
      }
      if (!studio.stack) {
        studio.stack = {
          id: stack as StudioStackId,
          reason: studio.discovery ? '用户未先选择即尝试搭建，按流程已阻止时不会到这里' : '旧项目沿用原有流程：在 G2 由 AI 推荐并搭建的技术路线',
          decidedAt: now,
        }
      }
      if (!studio.scaffoldedAt || written.length > 0) studio.scaffoldedAt = now
      const committed = commitAll(projectDir, `G2: 初始化 ${stack} 可运行脚手架`)
      if (!committed.ok) {
        throw new WorkflowError('WORKSPACE_GIT_FAILED', `脚手架已写入，但 Git 基线提交失败：${committed.message}。修好后可重试 scaffold。`)
      }
      studio.scaffoldCommit = committed.head
      state.updatedAt = now
      state.project.updatedAt = now
      await persist(projectDir, state, state.project.name)
      return {
        project: viewOf(state, projectDir),
        message: `已准备 ${stack} 脚手架${written.length ? `（新写 ${written.length} 个文件，已有文件全部保留）` : '（文件已齐全，未覆盖）'}并提交 Git。下一步在项目里运行 npm install，再用真实类型检查/测试验证基线。`,
        head: committed.head,
      }
    }
    if (op === 'plan_slices') {
      if (state.currentStage !== 'G2' || state.stages.G2.passedAt) {
        throw new WorkflowError('STAGE_LOCKED', '切片规划只能在尚未过门的 G2 写入；已锁定的切片不能通过 plan_slices 重写。')
      }
      if (studio.slicesLockedAt) throw new WorkflowError('STUDIO_SLICES_LOCKED', 'G2 已过门，切片已锁定；要改某片请走验收回炉并说明反馈。')
      let raw = input?.slices
      if (typeof raw === 'string') {
        try { raw = JSON.parse(raw) } catch { throw new WorkflowError('INVALID_SLICE_PLAN', 'slices 不是有效 JSON；请传 3–8 个切片的数组。') }
      }
      if (studio.styleChoice) {
        // Style selection may happen before or after planning; it stays valid.
      }
      const planned = planSlices(1, raw)
      studio.slices = planned
      studio.slicesLockedAt = null
      state.updatedAt = now
      state.project.updatedAt = now
      await persist(projectDir, state, state.project.name)
      return {
        project: viewOf(state, projectDir),
        message: `已写入 ${planned.length} 个垂直切片（${planned.map((item) => item.id).join('、')}）。先不要开始实现；待用户确认风格并批准 G2 后，插件才会启动 S-001 的工作单。`,
      }
    }
    if (op === 'checkpoint') {
      const productionBuilding = Boolean(state.production?.features.some((feature) => feature.status === 'building' || feature.status === 'rework'))
      if (!productionBuilding && !['G3', 'G4', 'G6', 'G7'].includes(state.currentStage)) {
        throw new WorkflowError('CHECKPOINT_STAGE', '只有实现阶段（G3/G4/G6/G7，或新版功能包实现中）可以创建实现检查点提交。')
      }
      if (!productionBuilding && !state.stages[state.currentStage].approved) {
        throw new WorkflowError('NOT_APPROVED', '当前工作单尚未批准，不能登记实现检查点。')
      }
      const message = cleanText(input?.message, '提交说明') || `${state.stages[state.currentStage].workOrderId || state.currentStage} 实现记录`
      const committed = commitAll(projectDir, message.slice(0, 160))
      if (!committed.ok) throw new WorkflowError('CHECKPOINT_FAILED', `Git 检查点失败：${committed.message}`)
      return { project: viewOf(state, projectDir), head: committed.head, message: `已创建 Git 提交 ${committed.head.slice(0, 10)}。这只是实现检查点，不等于提交报告或用户验收；最终提交报告前还需要真实测试、构建和干净工作区。` }
    }
    if (op === 'note') {
      if (!['G3', 'G4'].includes(state.currentStage)) throw new WorkflowError('NOTE_STAGE', '切片反馈只能写在当前 Studio 的 G3/G4 切片上。')
      const slice = activeSliceOf(state)
      if (!slice) throw new WorkflowError('STUDIO_SLICE_REQUIRED', '当前没有活动切片，无法记录反馈。')
      slice.note = cleanText(input?.note) || ''
      if (slice.note.length > 1000) throw new WorkflowError('INVALID_NOTE', '切片反馈请控制在 1000 字以内，只写影响验收的具体问题。')
      state.updatedAt = now
      state.project.updatedAt = now
      await persist(projectDir, state, state.project.name)
      return { project: viewOf(state, projectDir), message: '已记录本切片反馈；它会在回炉后的新一轮工作单中写明，不会自动扩大范围。' }
    }
    throw new WorkflowError('UNKNOWN_STUDIO_OP', '未知 Studio 操作；可用 discover、propose_stack、scaffold、plan_slices、checkpoint、note。')
  }

  /** User-only choice from the director's proposed technology candidates. */
  async function handleChooseStack(input: any): Promise<{ project: ProjectView; message: string }> {
    const { projectDir, state } = await loadProject(input?.path)
    if (!isStudio(state)) throw new WorkflowError('NOT_STUDIO', '当前项目不是 Studio 工作流。')
    const studio = state.studio!
    if (state.currentStage !== 'G1' || state.stages.G1.passedAt) {
      throw new WorkflowError('STACK_LOCKED', '技术路线只在尚未通过的方向阶段 G1 内选择；方向已确认后不能悄悄更换引擎。')
    }
    if (studio.scaffoldedAt) throw new WorkflowError('STACK_LOCKED', '已经生成脚手架，不能再更换技术栈。')
    if (!studio.discovery?.completedAt || !studio.discovery.proposal) {
      throw new WorkflowError('STACK_PROPOSAL_REQUIRED', '导演还没有结合开局访谈给出技术候选，这一步不能先选栈。')
    }
    const stackId = typeof input?.stack === 'string' ? input.stack.trim() : ''
    const candidate = studio.discovery.proposal.candidates.find((item) => item.id === stackId)
    if (!candidate) {
      throw new WorkflowError('INVALID_STACK_CHOICE', `请在导演给出的技术候选中选择：${studio.discovery.proposal.candidates.map((item) => item.id).join(' / ')}。`)
    }
    if (!STUDIO_STACKS.some((item) => item.id === candidate.id)) {
      throw new WorkflowError('INVALID_STACK', '该技术候选当前不可落地，请重新让导演给出支持的候选。')
    }
    studio.stack = {
      id: candidate.id,
      reason: `用户从开局技术候选中选定：${candidate.reason}`,
      decidedAt: nowIso(clock),
    }
    state.updatedAt = nowIso(clock)
    state.project.updatedAt = state.updatedAt
    await persist(projectDir, state, state.project.name)
    return {
      project: viewOf(state, projectDir),
      message: `已由用户本人选定技术路线：${candidate.label}。之后由用户批准 G1；通过后这个栈会锁定，G2 再按它生成脚手架。`,
    }
  }

  /**
   * AI-side feature-packet operations (called from game_workflow studio op).
   * The agent can draft, submit for review, become ready only after a recorded
   * owner design approval, build and submit for playtest. It cannot approve a
   * design or accept its own delivery.
   */
  async function handleProductionOp(input: any): Promise<Record<string, unknown> & { project: ProjectView; message: string }> {
    const { projectDir, state } = await loadProject(input?.path)
    const now = nowIso(clock)
    const op = input?.op
    const studio = state.studio
    if (studio?.discovery) {
      const missing = missingDiscoveryAnswers(studio.discovery)
      const next = nextDiscoveryQuestion(studio.discovery)
      // Every planning/design operation waits for the same opening sequence:
      // interview -> informed candidates -> owner choice -> real scaffold.
      if (missing.length > 0) {
        throw new WorkflowError('DISCOVERY_REQUIRED', `开局先问清用户偏好，不要先定技术路线、写愿景/功能设计或写代码。下一问：${next?.question ?? '你还想做的游戏像什么？'}（还差 ${missing.length} 项）`)
      }
      if (!studio.stack) {
        if (!studio.discovery.proposal) {
          throw new WorkflowError('STACK_PROPOSAL_REQUIRED', '开局回答已齐。先用 studio op="propose_stack" 给出 2–3 个技术候选（适用理由、可复用组件、代价），再请用户选择；不要使用默认框架。')
        }
        throw new WorkflowError('STACK_NOT_CHOSEN', '技术候选还没有用户本人的选择。调用 game_owner_decision action="choose_stack" 请用户选；不能替用户决定，也不能先写框架代码。')
      }
      if (!studio.scaffoldedAt) {
        throw new WorkflowError('STACK_NOT_SCAFFOLDED', '用户已选定技术路线，但还没有真实工程基线。先用 studio op="scaffold"（不传 stack）按该路线生成并验证可运行脚手架，再写愿景、生产域或功能代码。')
      }
    }
    let operationInput = input
    if (op === 'feature_start') {
      const git = gitSnapshot(projectDir)
      if (!git.available || !git.head) {
        throw new WorkflowError('GIT_COMMIT_REQUIRED', '无法读取 Git 提交。开始功能包实现前必须确认项目 Git 可用，才能记录交付基线。')
      }
      operationInput = { ...input, buildBaseCommit: git.head }
    }
    const result = applyProductionAgentOp(normalizeProductionState(state.production, now), operationInput, now)
    if (result.feature) {
      const known = new Set((state.requirements ?? []).map((item) => item.id))
      const unknown = result.feature.requirementIds.filter((id) => !known.has(id))
      if (unknown.length) throw new WorkflowError('FEATURE_REQUIREMENT_UNKNOWN', `功能包关联了不存在的需求：${unknown.join('、')}。先查 status.requirements 或让用户新增需求。`)
    }
    if (op === 'feature_submit' && result.feature?.delivery) {
      // Do not persist a playtest hand-off if the claimed checks are not real.
      const verified = await verifyProductionDelivery(projectDir, result.feature, result.feature.delivery.checks)
      result.feature.delivery.checks = verified
    }
    if (result.feature) {
      const ids = result.feature.requirementIds
      if (op === 'upsert_feature' || op === 'feature_review') {
        transitionFeatureRequirements(state, ids, ['backlog'], 'planned', now)
      } else if (op === 'feature_start') {
        // Design approval already happened; starting or resuming construction
        // puts every linked ticket back into active work.
        transitionFeatureRequirements(state, ids, ['backlog', 'planned', 'in_progress', 'review'], 'in_progress', now)
      } else if (op === 'feature_submit') {
        // The agent can hand work to the owner for playtest review, but this
        // helper has no path to done.
        transitionFeatureRequirements(state, ids, ['backlog', 'planned', 'in_progress', 'review'], 'review', now)
      } else if (op === 'feature_park') {
        transitionFeatureRequirements(state, ids, ['backlog', 'planned', 'in_progress'], 'parked', now)
      } else if (op === 'feature_restore') {
        transitionFeatureRequirements(state, ids, ['parked'], 'planned', now)
      }
    }
    state.production = result.production
    state.updatedAt = now
    state.project.updatedAt = now
    await persist(projectDir, state, state.project.name)
    return {
      project: viewOf(state, projectDir),
      message: result.message,
      ...(result.feature ? { featureId: result.feature.id, featureStatus: result.feature.status, created: Boolean(result.created) } : {}),
    }
  }

  /** Owner-only feature design decisions and playtest acceptance. Never exposed as an agent action. */
  async function handleFeatureDecision(input: any): Promise<{ project: ProjectView; message: string }> {
    const { projectDir, state } = await loadProject(input?.path)
    const now = nowIso(clock)
    const result = applyProductionOwnerDecision(normalizeProductionState(state.production, now), input, now)
    const decision = String(input?.decision ?? '')
    if (result.feature) {
      const ids = result.feature.requirementIds
      if (decision === 'approve_design') {
        transitionFeatureRequirements(state, ids, ['backlog'], 'planned', now)
      } else if (decision === 'accept') {
        // Only this owner-only path completes linked requirements. Tickets
        // already returned for changes stay open until a fresh delivery is
        // submitted and explicitly accepted.
        transitionFeatureRequirements(state, ids, ['backlog', 'planned', 'in_progress', 'review'], 'done', now)
      } else if (decision === 'rework' || decision === 'redesign') {
        transitionFeatureRequirements(state, ids, ['backlog', 'planned', 'in_progress', 'review'], 'planned', now, true)
      }
    }
    state.production = result.production
    state.updatedAt = now
    state.project.updatedAt = now
    await persist(projectDir, state, state.project.name)
    return { project: viewOf(state, projectDir), message: result.message }
  }

  /** Owner-only final release candidate confirmation for the new feature-packet flow. */
  async function confirmProductionRelease(input: any): Promise<{ project: ProjectView; message: string }> {
    const { projectDir, state } = await loadProject(input?.path)
    if (!isStudio(state)) throw new WorkflowError('NOT_STUDIO', '只有 Studio 工作流项目可以确认发布候选。')
    const now = nowIso(clock)
    const production = normalizeProductionState(state.production, now)
    const planned = production.features.filter((item) => item.status !== 'parked')
    if (planned.length === 0) throw new WorkflowError('RELEASE_BLOCKED', '还没有计划中的功能包可以发布。')
    const unfinished = planned.filter((item) => item.status !== 'accepted')
    if (unfinished.length > 0) {
      throw new WorkflowError('RELEASE_BLOCKED', `这些功能包还没由用户验收：${unfinished.map((item) => `${item.id}（${item.status}）`).join('、')}；不能确认发布。`)
    }
    if (state.completedAt || state.currentStage === 'done') {
      return { project: viewOf(state, projectDir), message: '这个版本已经由用户确认发布，无需重复确认。' }
    }
    state.production = production
    state.currentStage = 'done'
    state.completedAt = now
    state.updatedAt = now
    state.project.updatedAt = now
    await persist(projectDir, state, state.project.name)
    return {
      project: viewOf(state, projectDir),
      message: `用户已亲自确认发布候选：${planned.length} 个计划功能包全部验收。不要开始未经用户确认的新功能；如需继续迭代，先听用户安排。`,
    }
  }

  /** Owner-only style acceptance and slice accept/rework; never exposed to game_workflow. */
  async function handleSliceDecision(input: any): Promise<{ project: ProjectView; message: string }> {
    const { projectDir, state } = await loadProject(input?.path)
    if (!isStudio(state)) throw new WorkflowError('NOT_STUDIO', '当前项目不是 Studio 工作流。')
    const stageId = state.currentStage
    if (stageId !== 'G3' && stageId !== 'G4') {
      throw new WorkflowError('NOT_SLICE_STAGE', '切片验收或回炉只出现在 Studio 的 G3/G4 当前切片。')
    }
    const stage = state.stages[stageId]
    const slice = activeSliceOf(state)
    if (!slice) throw new WorkflowError('STUDIO_SLICE_REQUIRED', '当前没有活动切片；请先完成本阶段或检查 G3/G4 的状态。')
    if (slice.status !== 'review') throw new WorkflowError('SLICE_NOT_REVIEW', `当前切片 ${slice.id} 还没有提交可验收报告；先让 AI 完成并提交报告，再由你通过或回炉。`)
    if (!stage.report || !stage.approved) throw new WorkflowError('NOT_REVIEW', '当前切片还没有已批准工作单对应的完整报告，不能验收。')
    const now = nowIso(clock)
    const decision = String(input?.decision ?? '')
    const oldWorkOrder = stage.workOrderId
    const ticketIds = linkedRequirementIds(state, oldWorkOrder)
    if (decision === 'accept') {
      const pending = (state.requirements ?? []).filter((item) => (
        item.workOrderId === oldWorkOrder && item.changesRequestedAt
      ))
      if (pending.length > 0) {
        throw new WorkflowError(
          'CHANGES_REQUESTED_PENDING',
          `需求 ${pending.map((item) => item.id).join('、')} 已被你退回修改；先让 AI 修好并重新提交本切片，不能把旧报告整片通过。`,
        )
      }
      slice.status = 'accepted'
      slice.acceptedAt = now
      slice.note = ''
      transitionLinkedRequirements(state, oldWorkOrder, ['review'], 'done', now)
      if (stageId === 'G3') {
        appendCycleEvent(state, makeCycleEvent({
          kind: 'slice_accepted', title: `切片 ${slice.id} 已由用户验收`,
          detail: `${slice.title}${cleanText(input?.note) ? `：${cleanText(input?.note)}` : ''}`,
          requirementIds: ticketIds, workOrderId: oldWorkOrder,
        }, now))
        state.updatedAt = now
        state.project.updatedAt = now
        await persist(projectDir, state, state.project.name)
        return {
          project: viewOf(state, projectDir),
          message: `已由用户验收通过 ${slice.id}「${slice.title}」。G3 的工作单会在你继续确认 G3 过关时归档；接下来由你决定是否过门。`,
        }
      }
      const entry = archiveActiveWorkOrder(state, 'G4', true, now)
      if (!entry) throw new WorkflowError('NO_WORK_ORDER', '当前切片没有可归档的已批准工作单内容。')
      const next = nextPlannedSlice(state)
      if (next) {
        await startStudioSlice(state, 'G4', next, now)
        appendCycleEvent(state, makeCycleEvent({
          kind: 'slice_accepted', title: `切片 ${slice.id} 已由用户验收`,
          detail: `${slice.title}${cleanText(input?.note) ? `：${cleanText(input?.note)}` : ''}`,
          requirementIds: ticketIds, workOrderId: oldWorkOrder,
        }, now))
        state.updatedAt = now
        state.project.updatedAt = now
        await persist(projectDir, state, state.project.name)
        return {
          project: viewOf(state, projectDir),
          message: `已验收 ${slice.id}「${slice.title}」。下一片 ${next.id}「${next.title}」已生成新的待批准工作单；先让用户批准，AI 再开始。`,
        }
      }
      clearStudioSliceSlot(state, 'G4', now)
      appendCycleEvent(state, makeCycleEvent({
        kind: 'slice_accepted', title: `切片 ${slice.id} 已由用户验收`,
        detail: `${slice.title}${cleanText(input?.note) ? `：${cleanText(input?.note)}` : ''}`,
        requirementIds: ticketIds, workOrderId: oldWorkOrder,
      }, now))
      state.updatedAt = now
      state.project.updatedAt = now
      await persist(projectDir, state, state.project.name)
      return {
        project: viewOf(state, projectDir),
        message: `已验收最后一片 ${slice.id}。全部切片已由用户通过；请确认 G4 过关检查，再由你决定是否进入 G5 整局试玩。`,
      }
    }
    if (decision === 'rework') {
      const entry = archiveActiveWorkOrder(state, stageId, false, now)
      if (!entry) throw new WorkflowError('NO_WORK_ORDER', '当前切片没有可归档的未通过报告；请检查状态。')
      transitionLinkedRequirements(state, oldWorkOrder, ['review'], 'planned', now)
      slice.rounds += 1
      slice.status = 'rework'
      slice.acceptedAt = null
      slice.submittedAt = null
      slice.note = cleanText(input?.note, '返工说明') || slice.note || '用户验收未通过：按反馈修正本切片后重新提交。'
      await startStudioSlice(state, stageId, slice, now)
      relinkRequirements(state, oldWorkOrder, slice.workOrderId!)
      appendCycleEvent(state, makeCycleEvent({
        kind: 'slice_rework', title: `切片 ${slice.id} 已由用户退回修改`,
        detail: slice.note || '按验收意见返修这一片，保留其他已通过切片。',
        requirementIds: ticketIds, workOrderId: oldWorkOrder,
      }, now))
      state.updatedAt = now
      state.project.updatedAt = now
      await persist(projectDir, state, state.project.name)
      return {
        project: viewOf(state, projectDir),
        message: `已由用户退回 ${slice.id}「${slice.title}」返工（第 ${slice.rounds + 1} 轮）。旧工作单已归档保留证据，新工作单已生成并等待用户重新批准；不会自动开始。`,
      }
    }
    throw new WorkflowError('INVALID_DECISION', '切片决定只能是 accept（通过）或 rework（回炉）。')
  }

  async function bootstrap(): Promise<BootstrapPayload> {
    return {
      projects: await getAllProjects(),
      spec: buildSpecPayload(),
    }
  }

  return {
    bootstrap: () => serial(bootstrap),
    createProject: (input) => serial(() => handleCreate(input)),
    openProject: (input) => serial(() => handleOpen(input)),
    getProject: (input) => serial(() => handleGetProject(input)),
    resolveSessionProject: (input) => serial(() => handleResolveSessionProject(input)),
    getProjectForAgent: (input) => serial(() => handleGetForAgent(input)),
    chooseStyle: (input) => serial(() => handleChooseStyle(input)),
    chooseStack: (input) => serial(() => handleChooseStack(input)),
    studioOp: (input) => serial(async () => {
      try { return await handleStudioOp(input) } catch (error) { throw asWorkflowError(error) }
    }),
    productionOp: (input) => serial(async () => {
      try { return await handleProductionOp(input) } catch (error) { throw asWorkflowError(error) }
    }),
    featureDecision: (input) => serial(async () => {
      try { return await handleFeatureDecision(input) } catch (error) { throw asWorkflowError(error) }
    }),
    confirmProductionRelease: (input) => serial(async () => {
      try { return await confirmProductionRelease(input) } catch (error) { throw asWorkflowError(error) }
    }),
    sliceDecision: (input) => serial(() => handleSliceDecision(input)),
    reviewWorkOrder: (input) => serial(() => handleReviewWorkOrder(input)),
    reviewRequirement: (input) => serial(() => handleReviewRequirement(input)),
    planArt: (input) => serial(() => handlePlanArt(input)),
    updateArt: (input) => serial(() => handleUpdateArt(input)),
    markArtProducing: (input) => serial(() => handleMarkArtProducing(input)),
    recordArtOutput: (input) => serial(() => handleRecordArtOutput(input)),
    requestArtDecision: (input) => serial(() => handleRequestArtDecision(input)),
    decideArt: (input) => serial(() => handleDecideArt(input)),
    reviewArt: (input) => serial(() => handleReviewArt(input)),
    saveFields: (input) => serial(() => handleSaveFields(input, 'user')),
    saveFieldsFromAgent: (input) => serial(() => handleSaveFields(input, 'agent')),
    setCheck: (input) => serial(() => handleSetCheck(input)),
    approveWorkOrder: (input) => serial(() => handleApproveWorkOrder(input)),
    passGate: (input) => serial(() => handlePassGate(input)),
    reopenStage: (input) => serial(() => handleReopen(input)),
    archiveWorkOrder: (input) => serial(() => handleArchiveWorkOrder(input)),
    playtestDecision: (input) => serial(() => handlePlaytestDecision(input)),
    addRequirement: (input) => serial(() => handleAddRequirement(input, input?.source === 'agent' ? 'agent' : 'user')),
    updateRequirement: (input) => serial(() => handleUpdateRequirement(input, input?.source === 'agent' ? 'agent' : 'user')),
    submitPlan: (input) => serial(() => handleSubmitPlan(input)),
    submitReport: (input) => serial(() => handleSubmitReport(input)),
    upsertTeamRoles: (input) => serial(() => handleUpsertTeamRoles(input)),
    applyBlueprint: (input) => serial(() => handleApplyBlueprint(input)),
    applyStageDraft: (input) => serial(() => handleApplyStageDraft(input)),
    projectDir: (input) => normalizeProjectPath(input),
    dataDir,
  }
}
