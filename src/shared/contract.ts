/**
 * Contract shared by the workflow domain, the Host adapters, tests and the
 * browser panel. Keeping these shapes in one place is what makes the layer
 * boundaries type-checked instead of merely a folder convention.
 */

export type StageId = 'G0' | 'G1' | 'G2' | 'G3' | 'G4' | 'G5' | 'G6' | 'G7'
export type StageStatus = 'passed' | 'current' | 'locked'
export type FieldValue = string | RowValue[]
export type BlueprintKey = 'archetype' | 'dimension' | 'perspective' | 'platform' | 'length' | 'multiplayer'

export interface RowValue {
  a: string
  b: string
}

export interface TextFieldSpec {
  key: string
  type: 'text' | 'textarea'
  label: string
  help: string
  required: boolean
  placeholder: string
  rows?: number
  draftHint?: string
}

export interface ChoiceOption {
  value: string
  label: string
  description: string
  tone?: 'good' | 'warn' | 'danger' | 'normal'
  difficulty?: number
  tagline?: string
  example?: string
  note?: string
  disabled?: boolean
  warning?: boolean
  recommended?: boolean
  [extra: string]: unknown
}

export interface ChoiceFieldSpec {
  key: string
  type: 'choice'
  label: string
  help: string
  required: boolean
  options: ChoiceOption[]
  draftHint?: string
}

export interface RowsFieldSpec {
  key: string
  type: 'rows'
  label: string
  help: string
  required: boolean
  itemLabels: string[]
  placeholders: string[]
  minItems: number
  maxItems: number
  draftHint?: string
}

export type FieldSpec = TextFieldSpec | ChoiceFieldSpec | RowsFieldSpec

export interface StageCheck {
  key: string
  label: string
  required: boolean
}

export interface StageSpec {
  id: StageId
  order: number
  title: string
  phase: string
  tagline: string
  summary: string
  intro: string
  youGet: string[]
  forbidden: string[]
  tip: string
  artifacts: string[]
  fields: FieldSpec[]
  checks: StageCheck[]
  workOrder: boolean
  orchestration: boolean
  autoPass: boolean
}

export interface BlueprintOption {
  id: string
  label: string
  short?: string
  description: string
  example?: string
  difficulty: number
  recommended?: boolean
  warning?: boolean
  tagline?: string
  audience?: string
  fps?: boolean
  tps?: boolean
}

export interface ArchetypeOption extends BlueprintOption {
  allowed: Record<string, string[]>
}

export interface BlueprintSelection {
  archetype: string
  dimension: string
  perspective: string
  platform: string
  length: string
  multiplayer: string
}

export interface BlueprintGlossaryEntry {
  term: string
  meaning: string
}

export interface Blueprint {
  archetypes: Record<string, ArchetypeOption>
  dimensions: Record<string, BlueprintOption>
  perspectives: Record<string, BlueprintOption>
  platforms: Record<string, BlueprintOption>
  lengths: Record<string, BlueprintOption>
  multiplayers: Record<string, BlueprintOption>
  lists: {
    archetypes: ArchetypeOption[]
    dimensions: BlueprintOption[]
    perspectives: BlueprintOption[]
    platforms: BlueprintOption[]
    lengths: BlueprintOption[]
    multiplayers: BlueprintOption[]
  }
  recommended: BlueprintSelection
  glossary: BlueprintGlossaryEntry[]
}

export interface Complexity {
  level: number
  label: string
  reasons: string[]
}

export interface BlueprintSummary {
  styleName: string
  archetypeLabel: string
  dimensionLabel: string
  perspectiveLabel: string
  platformLabel: string
  lengthLabel: string
  multiplayerLabel: string
  complexity: Complexity
}

export interface StageReport {
  submittedAt: string
  summary: string
  checks: string
  risks: string
  teamSummary: string
}

export interface TeamPlan {
  submittedAt: string
  text: string
}

export interface TeamRole {
  name: string
  title: string
  mission: string
  owns: string
  whenToUse: string
  contextBrief: string
}

export type StudioStackId = 'vanilla' | 'vue3' | 'phaser' | 'pixi' | 'three' | 'godot'
export type StudioDimensionPreference = '2d' | '2.5d' | '3d' | 'unsure'
export type StudioPlatformPreference = 'mobile' | 'desktop' | 'web' | 'multi' | 'unsure'
export type StudioTechPreference =
  | 'no-preference' | 'vanilla' | 'vue3' | 'phaser' | 'pixi' | 'three' | 'godot' | 'cocos' | 'other'

/**
 * What the director learns from the user before any engine or architecture is
 * recommended. These are conversation answers, not a form the user has to fill.
 */
export interface StudioDiscovery {
  startedAt: string
  referenceGames: string | null
  dimension: StudioDimensionPreference | null
  visualStyle: string | null
  platform: StudioPlatformPreference | null
  techPreference: StudioTechPreference | null
  techPreferenceNote: string
  completedAt: string | null
  proposal: StudioStackProposal | null
}

/** One engine/framework option the director put in front of the user. */
export interface StudioStackCandidate {
  id: StudioStackId
  label: string
  reason: string
  tradeoff: string
  components: string[]
  recommended: boolean
}

export interface StudioStackProposal {
  createdAt: string
  recommended: StudioStackId
  rationale: string
  candidates: StudioStackCandidate[]
}
export type StudioSliceStatus = 'planned' | 'working' | 'review' | 'accepted' | 'rework'

/** A user-approved, independently playable and testable unit of work. */
export interface StudioSlice {
  id: string
  title: string
  userStory: string
  /** What the player can newly do or notice, in plain language. */
  playable: string
  /** Explicit scope and untouched neighbours. */
  change: string
  /** Concrete playable checks the user will perform. */
  verify: string[]
  /** Interactive scene/page, relative to the project root. */
  testScene: string
  /** Exact automated command(s) for module logic and integration. */
  testCommands: string
  /** Modules or directories expected to change; never an entire stack in one slice. */
  modules: string[]
  status: StudioSliceStatus
  workOrderId: string | null
  /** Number of completed rework rounds; the current work-order attempt is rounds + 1. */
  rounds: number
  startedAt: string | null
  submittedAt: string | null
  acceptedAt: string | null
  note: string
}

export interface StudioStackChoice {
  id: StudioStackId
  reason: string
  decidedAt: string
}

export interface StudioStyleChoice {
  index: number
  label: string
  path: string
  chosenAt: string
}

export interface StudioState {
  mode: 'studio'
  /**
   * Present on projects created with the discovery-first onboarding. Older
   * projects keep `null` so their in-flight stack decision is never blocked.
   */
  discovery: StudioDiscovery | null
  stack: StudioStackChoice | null
  /** When starter files were written and committed; the stack cannot be switched afterwards. */
  scaffoldedAt: string | null
  scaffoldCommit: string | null
  styleChoice: StudioStyleChoice | null
  slices: StudioSlice[]
  activeSliceId: string | null
  slicesLockedAt: string | null
  /** First baseline commit created by G0. */
  gitBaseline: string | null
  /** HEAD when the active slice was approved; acceptance requires a new commit. */
  activeSliceBase: string | null
}

export interface StudioRecommendation {
  stack: StudioStackId
  label: string
  reason: string
}

export interface GitSnapshot {
  available: boolean
  branch: string
  head: string
  /** Source/config changes outside plugin-generated docs. */
  clean: boolean
  changedPaths: string[]
  lastCommit: string
}

export interface StudioView extends StudioState {
  /** Legacy fallback only; discovery-first projects get a proposal from the director instead. */
  recommendation: StudioRecommendation | null
  git: GitSnapshot
}

/**
 * A project-specific production domain chosen by analyzing this game, not an
 * entry from a global template. Stable lower-case slugs; see journey.ts.
 */
export type ProductionDomainId = string

/**
 * One player-facing feature packet. A packet is the smallest unit that has its
 * own design, implementation and owner playtest — a map area, a backpack
 * flow, a character archetype, a story event, and so on.
 */
export type FeatureStatus =
  | 'designing' | 'design_review' | 'ready' | 'building' | 'rework' | 'playtest' | 'accepted' | 'parked'

export interface FeatureDelivery {
  summary: string
  checks: string
  files: string
  submittedAt: string
}

export interface FeaturePacket {
  id: string
  title: string
  domain: ProductionDomainId
  priority: RequirementPriority
  status: FeatureStatus
  summary: string
  /** What the player is trying to do and what makes it fun/meaningful. */
  experienceGoal: string
  /** Rules, states, numbers and edge cases. */
  rules: string
  /** Maps/zones/characters/story beats/items and content limits. */
  content: string
  /** Screens, controls and feedback flow. */
  uiFlow: string
  /** Data, modules, save format and dependencies. */
  technical: string
  /** Art, animation, audio and style needs (placeholders are allowed early). */
  artNeeds: string
  /** Observable results the owner can check while playing. */
  acceptance: string
  /** 2–5 concrete steps the beginner owner performs to try it. */
  playtestSteps: string
  outOfScope: string
  dependencies: string
  notes: string
  requirementIds: string[]
  workOrderId: string | null
  createdAt: string
  updatedAt: string
  designApprovedAt: string | null
  buildStartedAt: string | null
  /** Source commit at feature_start; delivery must add a new real commit after it. */
  buildBaseCommit: string | null
  playtestSubmittedAt: string | null
  acceptedAt: string | null
  changesRequestedAt: string | null
  lastFeedback: string
  reworkCount: number
  delivery: FeatureDelivery | null
}

export interface ProductionDomainPlan {
  /** Display metadata for this game's own domain (copied from legacy metadata during migration). */
  title: string
  short: string
  /** One of the supported icon names; the UI falls back to a generic flag. */
  icon: string
  /** The key design question this domain must answer. */
  question: string
  description: string
  deliverables: string[]
  promptPoints: string[]
  note: string
  applicable: boolean
  updatedAt: string | null
}

export interface ProductionState {
  version: 1
  vision: string
  pillars: string[]
  nonGoals: string[]
  /** Why this game needs exactly these domains (and not the omitted ones). */
  domainAnalysis: string
  domains: Record<ProductionDomainId, ProductionDomainPlan>
  features: FeaturePacket[]
  nextFeatureSeq: number
  updatedAt: string
}

export type JourneyStepState = 'done' | 'current' | 'pending'

/** One project-level milestone; independent from the per-feature design→playtest loop. */
export interface JourneyStepView {
  id: string
  index: number
  title: string
  short: string
  purpose: string
  beginnerTip: string
  deliverables: string[]
  state: JourneyStepState
  /** Stage currently used for this milestone (G6 covers both build and polish). */
  stageId: StageId | null
}

export interface ProductionDomainView {
  id: ProductionDomainId
  title: string
  short: string
  icon: string
  question: string
  description: string
  deliverables: string[]
  promptPoints: string[]
  plan: ProductionDomainPlan
  total: number
  accepted: number
  active: number
}

export interface ProductionSummary {
  total: number
  accepted: number
  designing: number
  designReview: number
  ready: number
  building: number
  rework: number
  playtest: number
  parked: number
  percent: number
}

export interface ProductionNextAction {
  kind: 'plan' | 'design' | 'approve_design' | 'build' | 'submit_playtest' | 'wait_playtest' | 'journey' | 'done'
  featureId: string | null
  text: string
}

/** The two-level beginner flow: project journey plus parallel domains and feature packets. */
export interface ProductionView {
  vision: string
  pillars: string[]
  nonGoals: string[]
  domainAnalysis: string
  domains: ProductionDomainView[]
  features: FeaturePacket[]
  journey: JourneyStepView[]
  summary: ProductionSummary
  nextAction: ProductionNextAction
}

export type LiveTeamAgentStatus = 'running' | 'idle' | 'inactive' | 'external'

/** One subagent actually created by this Session's DSH tree (not a registered but unused role). */
export interface LiveTeamAgentView {
  id: string
  name: string
  path: string | null
  parentId: string | null
  depth: number
  mode: 'continuable' | 'one-shot' | 'external' | 'unknown'
  label: string
  /** running = a turn is active; idle = loaded but no active turn; inactive = not loaded. */
  status: LiveTeamAgentStatus
  roleName: string | null
  roleTitle: string | null
  mission: string | null
  owns: string | null
  assignedTask: string
  currentTask: string | null
  latestTask: string | null
}

export type LiveTeamUnavailableReason =
  | 'subagents_unavailable'
  | 'session_unavailable'
  | 'read_failed'

/** Live, read-only view of the real DSH subagent tree attached to one game Session. */
export interface LiveTeamSnapshot {
  available: boolean
  reason: LiveTeamUnavailableReason | null
  sessionId: string
  updatedAt: string
  agents: LiveTeamAgentView[]
  total: number
  running: number
  diagnostics: number
}

export type RequirementKind = 'feature' | 'content' | 'fix' | 'polish' | 'tech'
export type RequirementPriority = 'P0' | 'P1' | 'P2'
export type RequirementStatus = 'backlog' | 'planned' | 'in_progress' | 'review' | 'done' | 'parked'

/** A user-owned requirement ticket in the persistent backlog. */
export interface RequirementItem {
  id: string
  title: string
  detail: string
  kind: RequirementKind
  priority: RequirementPriority
  status: RequirementStatus
  source: 'user' | 'agent'
  workOrderId: string | null
  originStage: StageId | null
  createdAt: string
  updatedAt: string
  /** User acceptance of this ticket (optional for legacy projects). */
  acceptedAt?: string | null
  /** Set when the user asks for changes; cleared when the work is resubmitted. */
  changesRequestedAt?: string | null
  reviewNote?: string
  reworkCount?: number
}

export interface StageState {
  fields: Record<string, FieldValue>
  checks: Record<string, boolean>
  passedAt: string | null
  approved: boolean
  approvedAt: string | null
  workOrderId: string | null
  report: StageReport | null
  plan: TeamPlan | null
  /** In-place revision rounds requested by the user after a report. */
  reworkCount?: number
}

export interface ArchivedWorkOrder {
  workOrderId: string
  stageId: StageId
  title: string
  batchKind: string | null
  fields: Record<string, FieldValue>
  approved: boolean
  approvedAt: string | null
  report: StageReport | null
  plan: TeamPlan | null
  archivedAt: string
  passed: boolean
  acceptedAt?: string | null
}

/** Five recurring beats of small-team indie development, not a one-way staircase. */
export type CycleBeatId = 'discover' | 'prototype' | 'validate' | 'produce' | 'ship'

export interface CycleBeatView {
  id: CycleBeatId
  title: string
  short: string
  purpose: string
  /** The question this beat answers before moving on. */
  question: string
  outputs: string[]
  stageIds: StageId[]
  status: 'done' | 'active' | 'next' | 'later'
  /** What a loop back into this beat means in practice. */
  loopBack: string
}

export type CycleEventKind =
  | 'gate_passed'
  | 'work_order_accepted'
  | 'work_order_rework'
  | 'requirement_accepted'
  | 'requirement_rework'
  | 'slice_accepted'
  | 'slice_rework'
  | 'playtest_locked'
  | 'playtest_rework'
  | 'art_decision'
  | 'art_accepted'
  | 'art_rework'

export interface CycleEvent {
  id: string
  at: string
  kind: CycleEventKind
  title: string
  detail: string
  requirementIds: string[]
  workOrderId: string | null
}

/** Derived, user-facing development rhythm for the progress panel. */
export interface CycleView {
  /** Attempt number of the current loop; each accepted/reworked delivery adds a round. */
  iteration: number
  stageId: StageId | 'done'
  stageLabel: string
  activeBeat: CycleBeatId | null
  beats: CycleBeatView[]
  events: CycleEvent[]
  /** Short invitation explaining which earlier loop the current work can return to. */
  loopHint: string
}

export type ArtAssetKind = 'character' | 'environment' | 'prop' | 'icon' | 'ui' | 'vfx' | 'other'
export type ArtPipeline = 'meshy_image' | 'meshy_3d' | 'blender_refine' | 'manual'
export type ArtAssetStatus = 'planned' | 'needs_decision' | 'ready' | 'producing' | 'review' | 'accepted' | 'rework'
export type ArtDecisionStatus = 'open' | 'decided' | 'withdrawn'

export interface ArtOutput {
  label: string
  /** Project-relative path of a preview file, e.g. .dsh-game-workflow/art/A-001/preview.png */
  path: string
  tool: 'meshy' | 'blender' | 'manual' | 'other'
  taskId: string
  note: string
  createdAt: string
}

export interface ArtAsset {
  id: string
  title: string
  requirementIds: string[]
  kind: ArtAssetKind
  pipeline: ArtPipeline
  /** Player-facing purpose, not a list of pretty adjectives. */
  purpose: string
  styleBrief: string
  acceptance: string
  prompt: string
  status: ArtAssetStatus
  decisionId: string | null
  outputs: ArtOutput[]
  note: string
  createdAt: string
  updatedAt: string
  submittedAt: string | null
  acceptedAt: string | null
}

export interface ArtDecisionOption {
  id: string
  label: string
  summary: string
  tradeoffs: string
  preview: string
}

export interface ArtDecision {
  id: string
  assetId: string
  requirementIds: string[]
  title: string
  question: string
  options: ArtDecisionOption[]
  recommendedOptionId: string | null
  status: ArtDecisionStatus
  chosenOptionId: string | null
  /** The user's own words, kept alongside the selected option. */
  note: string
  createdAt: string
  decidedAt: string | null
}

export interface ArtState {
  nextAssetSeq: number
  nextDecisionSeq: number
  assets: ArtAsset[]
  decisions: ArtDecision[]
}

export type ArtProviderState =
  | 'ready'
  | 'needs_auth'
  | 'not_configured'
  | 'not_running'
  | 'not_installed'
  | 'connecting'
  | 'unavailable'
  | 'unknown'

export interface ArtProviderView {
  id: 'meshy' | 'blender'
  label: string
  state: ArtProviderState
  detail: string
  nextStep: string
}

export interface ArtView {
  assets: ArtAsset[]
  decisions: ArtDecision[]
  openDecisions: number
  reviewAssets: number
  providers: ArtProviderView[]
}

export interface WorkflowState {
  schemaVersion: 1
  project: { name: string; createdAt: string; updatedAt: string }
  blueprint: BlueprintSelection | null
  currentStage: StageId | 'done'
  completedAt: string | null
  nextWorkOrderSeq: number
  nextRequirementSeq: number
  requirements: RequirementItem[]
  stages: Record<StageId, StageState>
  archive: { workOrders: ArchivedWorkOrder[] }
  team: { roster: TeamRole[]; updatedAt: string | null }
  /** Absent means a legacy project using the original single-work-order flow. */
  studio?: StudioState
  /** Requirement-driven art production ledger. */
  art?: ArtState
  /** Append-only record of user review decisions in the development loop. */
  journal?: CycleEvent[]
  /** Design domains, feature packets and owner playtests (additive for legacy projects). */
  production?: ProductionState
  updatedAt: string
}

export interface Readiness {
  /** Everything is satisfied, including every gate check. */
  ready: boolean
  /** The user may confirm in one click; only the gate checks are still unrecorded. */
  confirmable: boolean
  missingFields: string[]
  missingChecks: string[]
  blockingReasons: string[]
  usesArchiveOnly: boolean
}

export interface PromptInfo {
  available: boolean
  text: string
  reason: string
}

export type FieldView = FieldSpec & { value: FieldValue }
export type CheckView = StageCheck & { value: boolean }

export interface StageView extends Omit<StageSpec, 'fields' | 'checks'> {
  status: StageStatus
  index: number
  editable: boolean
  passedAt: string | null
  approved: boolean
  approvedAt: string | null
  workOrderId: string | null
  workOrderStatus: string | null
  report: StageReport | null
  plan: TeamPlan | null
  fields: FieldView[]
  checks: CheckView[]
  readiness: Readiness
  prompt: PromptInfo
  batchKind: string | null
  batchLabel: string | null
}

export interface ArchivedWorkOrderSummary {
  workOrderId: string
  stageId: StageId
  title: string
  batchKind: string | null
  archivedAt: string
  passed: boolean
  submittedAt: string | null
}

export interface ProjectView {
  name: string
  path: string
  currentStage: StageId | 'done'
  currentTitle: string
  completed: boolean
  completedAt: string | null
  updatedAt: string
  createdAt: string
  passedCount: number
  totalStages: number
  progress: number
  stages: StageView[]
  blueprint: BlueprintSelection | null
  blueprintSummary: BlueprintSummary | null
  reopenTarget: StageId | null
  nextStage: StageId | null
  archivedWorkOrders: ArchivedWorkOrderSummary[]
  requirements: RequirementItem[]
  team: {
    roster: TeamRole[]
    updatedAt: string | null
    count: number
  }
  studio?: StudioView
  /** Non-linear development rhythm derived from state (always present). */
  cycle: CycleView
  /** Requirement-driven art requests and user decisions (always present). */
  art: ArtView
  /** Beginner-friendly design and production board derived from persisted state. */
  production?: ProductionView
}

export interface TeamGuideStep {
  step: string
  detail: string
}

export interface SpecPayload {
  stages: StageSpec[]
  blueprint: Blueprint
  teamGuide: TeamGuideStep[]
}

export interface ProjectSummary {
  path: string
  name: string
  currentStage: StageId | 'done'
  currentTitle: string
  passedCount: number
  totalStages: number
  updatedAt: string
  lastOpenedAt: string
  completed: boolean
}

export interface BootstrapPayload {
  projects: ProjectSummary[]
  spec: SpecPayload
}

export interface ProjectResponse {
  project: ProjectView
  spec: SpecPayload
  warnings?: string[]
}

export interface MutationResponse {
  project: ProjectView
  message?: string
  changed?: boolean
  warnings?: string[]
  filled?: number
  added?: number
  updated?: number
  count?: number
}

export function isRowValue(value: unknown): value is RowValue {
  return typeof value === 'object' && value !== null && 'a' in value && 'b' in value
}
