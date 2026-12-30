/**
 * Beginner-first game development flow, layered on top of the existing stage
 * gates for compatibility:
 *
 *   outer loop  — 8 project milestones (concept → release)
 *   inner loop  — parallel production domains, each holding feature packets
 *                 that move design → owner design review → build → owner playtest
 *
 * The project stage machine still owns work orders and milestone gates. This
 * module owns detailed design and per-feature owner acceptance. It never lets
 * the agent approve a design or accept its own implementation.
 */

import type {
  FeatureDelivery, FeaturePacket, FeatureStatus, JourneyStepView, ProductionDomainId,
  ProductionDomainPlan, ProductionDomainView, ProductionNextAction, ProductionState,
  ProductionSummary, ProductionView, StageId, WorkflowState,
} from '../shared/contract'
import { WorkflowError } from './errors'
import { missingDiscoveryAnswers, nextDiscoveryQuestion } from './studio'

export interface ProductionDomainMeta {
  id: ProductionDomainId
  title: string
  short: string
  icon: string
  question: string
  description: string
  deliverables: string[]
  promptPoints: string[]
}

/** Icon names supported by the studio board; a domain chooses one suitable for this game. */
export const PRODUCTION_DOMAIN_ICONS = [
  'flag', 'target', 'folder', 'users', 'book', 'image', 'refresh',
  'gamepad', 'sparkles', 'play', 'clock', 'list', 'message', 'edit', 'file',
] as const

export const MAX_PRODUCTION_DOMAINS = 10
export const PRODUCTION_DOMAIN_ID_PATTERN = /^[a-z][a-z0-9-]{0,31}$/

/**
 * Reference metadata for the seven domains used by pre-1.4 projects. These
 * are ONLY used to migrate old state or as optional starter wording when an
 * AI deliberately reuses a familiar id. They are never the default domain
 * list for a new game; a game's own analysis decides its domains.
 */
export const LEGACY_PRODUCTION_DOMAINS: ProductionDomainMeta[] = [
  {
    id: 'world', title: '世界与地图', short: '世界', icon: 'flag',
    question: '玩家在哪里探索？区域、路线、资源点和危险区怎么分布？',
    description: '先把世界画成玩家真的能走通的空间：起点、去处、回来、地标和节奏。地图不是背景图，它决定资源、遭遇和故事在哪里发生。',
    deliverables: ['地图拓扑草图（区域与连接）', '分区表：氛围、资源、敌人/事件、地标', '出生点、资源点、危险点与返回路线', '单局探索时长与可读性备注'],
    promptPoints: ['区域清单与连接关系（不是一句“开放世界”）', '玩家从哪里出生、去哪里、怎么回来', '资源/敌人/事件/地标如何分布到区域', '走一圈预计多久，哪条路线是主体验', '镜头、碰撞、边界与可读性约束'],
  },
  {
    id: 'core', title: '核心玩法', short: '玩法', icon: 'target',
    question: '玩家每一回合在做什么决定？什么算赢、输、继续？',
    description: '把“好玩”拆成动作、选择、代价和反馈。先验证一个完整循环，再加系统。',
    deliverables: ['一句话核心循环', '规则与状态图（开始/进行/成功/失败/重开）', '关键数值与保护区间', '最小原型与试玩观察'],
    promptPoints: ['玩家重复做的主要动作和每次选择', '资源/风险/时间的取舍', '成功、失败、重开与恢复条件', '关键数值初值和防止卡死的边界', '哪些反馈让玩家知道自己做对了'],
  },
  {
    id: 'inventory', title: '背包与经济', short: '背包', icon: 'folder',
    question: '物品从哪里来、放在哪里、怎么用/丢/合成？为什么值得取舍？',
    description: '物品从源到用途的全链路：获取、容量、堆叠、消耗、制作、掉落与存档。最容易被忽略的是满仓和部分成功。',
    deliverables: ['物品分类与数据字段', '背包/仓库界面与操作流程', '容量、堆叠、满仓与部分拾取规则', '来源与消耗闭合表（腐烂/掉率/合成）'],
    promptPoints: ['物品种类、稀有度、堆叠与容量上限', '获取/拾取/使用/丢弃/合成/分解/出售路径', '满仓、部分入库、快捷操作与误操作保护', '配方、产出与消耗是否形成循环', '存档读档后数量与耐久是否一致'],
  },
  {
    id: 'characters', title: '角色与队伍', short: '角色', icon: 'users',
    question: '玩家扮演谁、会遇到谁？他们的能力、行为、关系和成长是什么？',
    description: '角色不是一张立绘：写清定位、能力、行为决策、与玩家和其他角色的关系，以及玩家如何读懂他们。',
    deliverables: ['角色表：定位/能力/弱点/一句话人设', '状态与行为规则（敌人 AI、同伴、NPC）', '成长、关系、编队与互动', '角色在界面中的信息呈现'],
    promptPoints: ['角色数量和每个角色的叙事/玩法职责', '能力、弱点、数值与成长路径', '行为状态与决策优先级（何时攻击/逃跑/帮忙）', '关系、对话与态度如何变化', '玩家怎样在界面里认出并理解角色'],
  },
  {
    id: 'narrative', title: '剧情与事件', short: '剧情', icon: 'book',
    question: '故事为什么让玩家在意？开头、冲突、事件触发和结局怎么发生？',
    description: '剧情先写节拍和因果，再写台词。每个事件都要有触发条件、参与者、玩家选择和失败/分支后果。',
    deliverables: ['主题、前提与冲突', '节拍表/事件图：开场→转折→高潮→结局', '触发条件与状态前置表', '台词/文本清单与估计字数', '分支与结局检查'],
    promptPoints: ['开头前几分钟玩家看到/经历什么', '主要人物、关系、欲望与冲突', '事件触发的前置条件、顺序与可重复性', '玩家有哪些选择，后果是什么', '文本量、呈现方式（对话/旁白/环境叙事）与分支边界'],
  },
  {
    id: 'experience', title: '界面与视听', short: '表现', icon: 'image',
    question: '每个关键操作玩家看到什么、听到什么、怎么知道自己正在做什么？',
    description: '界面、镜头、反馈、美术和音频是一起服务的。先画关键屏和状态，再定风格帧与资产清单。',
    deliverables: ['关键屏线框与状态流', '设计系统与视觉规范', '反馈/动效/镜头清单', '资产与音频清单（含占位策略）'],
    promptPoints: ['关键界面和每屏让玩家完成的一件事', '操作路径、按钮状态、错误与空状态', '信息层级、配色、字体与可读性', '视觉风格帧/参考与禁止方向', '美术资产、动画、音效和音乐的优先级'],
  },
  {
    id: 'tech', title: '技术与发布', short: '技术', icon: 'refresh',
    question: '游戏跑在什么设备？怎么保存、构建、验证并交付给玩家？',
    description: '为新手选择最少而可靠的技术：明确平台、数据契约、存档兼容、自动检查、构建和发布清单。',
    deliverables: ['平台/技术栈与目录分层', '数据契约、存档格式与迁移', '自动检查与构建命令', '性能预算与设备验证', '发布/许可/版本清单'],
    promptPoints: ['目标设备、分辨率和输入方式', '模块分层与唯一数据来源', '存档字段、版本迁移、损坏恢复', '哪些自动测试/构建必须通过', '性能、包体、图标、许可以及怎么安装给别人玩'],
  },
]

export const LEGACY_PRODUCTION_DOMAIN_BY_ID: Record<ProductionDomainId, ProductionDomainMeta> = Object.fromEntries(
  LEGACY_PRODUCTION_DOMAINS.map((domain) => [domain.id, domain]),
) as Record<ProductionDomainId, ProductionDomainMeta>

interface JourneyMeta {
  id: string
  title: string
  short: string
  purpose: string
  beginnerTip: string
  deliverables: string[]
}

/** Eight plain-language project milestones. The first is purpose, the last is shipping. */
export const JOURNEY_STEPS: JourneyMeta[] = [
  {
    id: 'concept', title: '想清楚做什么', short: '想清楚',
    purpose: '用一句话说清玩家要做什么、为什么好玩，以及这次明确不做什么。',
    beginnerTip: '不要先选引擎或写代码。先决定“玩家的一局是什么体验”，再看参考游戏验证感觉。',
    deliverables: ['玩家幻想与核心循环', '设计支柱（最多 3 条）', '最小可行范围与明确不做项'],
  },
  {
    id: 'blueprint', title: '画出游戏设计蓝图', short: '设计蓝图',
    purpose: '根据这款游戏真正要玩的体验，分析需要哪几个生产域；不套固定清单，与玩法无关的系统不立项。',
    beginnerTip: '先看玩家反复做什么，再决定哪些域值得独立开发、试玩和验收。每个域只回答最关键的问题，写清第一批功能的设计包。',
    deliverables: ['按本作分析的领域清单与取舍依据', '每个领域的关键问题、不做项与验收重点', '第一批功能包（每个都有玩家目标、规则、内容、界面、验收）'],
  },
  {
    id: 'prototype', title: '做风险原型', short: '风险原型',
    purpose: '用最快、允许丢弃的占位验证最不确定的玩法或操作是否成立。',
    beginnerTip: '原型难看没关系，只验证一个风险假设；不要在这里堆内容。',
    deliverables: ['可运行的最小体验', '一条完整开始→结束→重开路径', '用户试玩结论：继续/换方向'],
  },
  {
    id: 'slice', title: '做出垂直切片', short: '垂直切片',
    purpose: '做一段从头到尾完整、有真实界面和品质的体验，定下整款游戏的品质基准。',
    beginnerTip: '“一小段完整”胜过“很多系统只有半成品”。每个切片都要亲手试玩验收。',
    deliverables: ['一段完整可玩流程', '稳定的数据与分层架构', '真实界面/美术/音频标杆', '用户确认品质基准'],
  },
  {
    id: 'plan', title: '锁定玩法并排好生产', short: '排生产',
    purpose: '确认核心循环值得扩成完整游戏，把本作后续要加的内容拆成有优先级的独立功能包；具体是什么由游戏类型决定。',
    beginnerTip: '每个功能包要能单独试玩和验收；不要列“做完所有内容”这种大泥球。',
    deliverables: ['核心循环试玩拍板', '功能包清单与优先级', '依赖、范围预算与产能计划', '每包的设计/验收方式'],
  },
  {
    id: 'build', title: '逐项做成可玩功能', short: '功能量产',
    purpose: '按本作实际拆出的生产域逐项推进；每个功能包独立走完设计→你定稿→AI 实现→你试玩→通过/返工。',
    beginnerTip: '不要一次开工十件事。每次只让一小批功能进入实现，其余排队。',
    deliverables: ['功能包逐个被用户试玩通过', '本作的每个领域都有可独立验证的结果', '自动检查与构建保持通过'],
  },
  {
    id: 'polish', title: '内容完整与打磨', short: '打磨',
    purpose: '补齐剩余内容，做新手引导、平衡、音频、性能、兼容和完整试玩；不再偷偷扩基础范围。',
    beginnerTip: '让第一次玩的人能自己完成一局；修阻断与困惑，停止加“再加一个就更好了”的系统。',
    deliverables: ['全部规划功能与内容完成', '完整流程多轮试玩与问题清零', '平衡、引导、音频、性能和兼容检查'],
  },
  {
    id: 'release', title: '发布候选', short: '发布',
    purpose: '冻结范围，只修阻断问题，打包、许可检查、版本标记并交给真实玩家。',
    beginnerTip: '发布不是“再优化一下”。先把能安装、能启动、能完成、能重开的版本交出去。',
    deliverables: ['可复现的正式构建', '安装/权限/许可/版本检查', '发布说明与已知问题', '用户确认发布'],
  },
]

const FEATURE_STATUSES: FeatureStatus[] = [
  'designing', 'design_review', 'ready', 'building', 'rework', 'playtest', 'accepted', 'parked',
]
const PRIORITIES = ['P0', 'P1', 'P2'] as const
const clean = (value: unknown): string => typeof value === 'string' ? value.replace(/\r\n/g, '\n').trim() : ''

/** Ops routed through game_workflow action="studio" fields_json without changing the wire schema. */
export const PRODUCTION_AGENT_OPS = [
  'set_vision', 'set_domains', 'plan_domain', 'upsert_feature', 'feature_review',
  'feature_start', 'feature_submit', 'feature_park', 'feature_restore',
] as const

function limit(value: unknown, max: number, label: string, required = false, code = 'INVALID_FEATURE'): string {
  const text = clean(value)
  if (required && !text) throw new WorkflowError(code, `${label}不能为空`)
  if (text.length > max) throw new WorkflowError(code, `${label}最多 ${max} 字，请写得更聚焦`)
  return text
}

function strings(value: unknown, maxItems: number, maxLength: number): string[] {
  if (!Array.isArray(value)) return []
  return value.map((item) => clean(item)).filter(Boolean).slice(0, maxItems).map((item) => item.slice(0, maxLength))
}

function isDomainId(value: unknown): value is ProductionDomainId {
  return typeof value === 'string' && PRODUCTION_DOMAIN_ID_PATTERN.test(value)
}

export function defaultProductionState(now = new Date().toISOString()): ProductionState {
  return {
    version: 1,
    vision: '',
    pillars: [],
    nonGoals: [],
    domainAnalysis: '',
    // Deliberately empty: the director analyzes this game before proposing
    // production domains. A fixed seven-domain template is never imposed.
    domains: {},
    features: [],
    nextFeatureSeq: 1,
    updatedAt: now,
  }
}

function featureSeq(id: unknown): number {
  const match = /^F-(\d+)$/.exec(String(id ?? ''))
  return match ? Number(match[1]) : 0
}

function normalizeDelivery(raw: any): FeatureDelivery | null {
  if (!raw || typeof raw !== 'object') return null
  return {
    summary: clean(raw.summary).slice(0, 3000),
    checks: clean(raw.checks).slice(0, 3000),
    files: clean(raw.files).slice(0, 3000),
    submittedAt: clean(raw.submittedAt) || new Date().toISOString(),
  }
}

function normalizeFeature(raw: any, fallbackDomain = 'core'): FeaturePacket {
  const status: FeatureStatus = FEATURE_STATUSES.includes(raw?.status) ? raw.status : 'designing'
  const domain: ProductionDomainId = isDomainId(clean(raw?.domain)) ? clean(raw?.domain) : fallbackDomain
  const priority = (PRIORITIES as readonly string[]).includes(raw?.priority) ? raw.priority : 'P1'
  return {
    id: clean(raw?.id),
    title: clean(raw?.title),
    domain,
    priority,
    status,
    summary: clean(raw?.summary),
    experienceGoal: clean(raw?.experienceGoal),
    rules: clean(raw?.rules),
    content: clean(raw?.content),
    uiFlow: clean(raw?.uiFlow),
    technical: clean(raw?.technical),
    artNeeds: clean(raw?.artNeeds),
    acceptance: clean(raw?.acceptance),
    playtestSteps: clean(raw?.playtestSteps),
    outOfScope: clean(raw?.outOfScope),
    dependencies: clean(raw?.dependencies),
    notes: clean(raw?.notes),
    requirementIds: strings(raw?.requirementIds, 40, 20),
    workOrderId: clean(raw?.workOrderId) || null,
    createdAt: clean(raw?.createdAt) || new Date().toISOString(),
    updatedAt: clean(raw?.updatedAt) || new Date().toISOString(),
    designApprovedAt: clean(raw?.designApprovedAt) || null,
    buildStartedAt: clean(raw?.buildStartedAt) || null,
    buildBaseCommit: clean(raw?.buildBaseCommit) || null,
    playtestSubmittedAt: clean(raw?.playtestSubmittedAt) || null,
    acceptedAt: clean(raw?.acceptedAt) || null,
    changesRequestedAt: clean(raw?.changesRequestedAt) || null,
    lastFeedback: clean(raw?.lastFeedback),
    reworkCount: Number.isFinite(Number(raw?.reworkCount)) ? Math.max(0, Math.floor(Number(raw.reworkCount))) : 0,
    delivery: normalizeDelivery(raw?.delivery),
  }
}

function normalizeDomainPlan(id: ProductionDomainId, raw: any, legacy: ProductionDomainMeta | undefined): ProductionDomainPlan {
  const source = raw && typeof raw === 'object' ? raw : {}
  const title = (clean(source.title) || legacy?.title || id).slice(0, 60)
  const short = (clean(source.short) || legacy?.short || title).slice(0, 16)
  const requestedIcon = clean(source.icon)
  const icon = (PRODUCTION_DOMAIN_ICONS as readonly string[]).includes(requestedIcon)
    ? requestedIcon : legacy?.icon || 'flag'
  const list = (key: 'deliverables' | 'promptPoints') => source[key] !== undefined
    ? strings(source[key], key === 'deliverables' ? 6 : 8, 200)
    : [...(legacy?.[key] ?? [])]
  return {
    title,
    short,
    icon,
    question: (clean(source.question) || legacy?.question || '').slice(0, 300),
    description: (clean(source.description) || legacy?.description || '').slice(0, 1200),
    deliverables: list('deliverables'),
    promptPoints: list('promptPoints'),
    note: (clean(source.note) || '').slice(0, 2000),
    applicable: source.applicable !== false,
    updatedAt: clean(source.updatedAt) || null,
  }
}

/**
 * Additive, lossless normalization. Legacy seven-domain state keeps its exact
 * domain ids/metadata; a new project begins with no domains until the AI
 * analyzes the game. Unknown-but-valid custom ids are preserved if a feature
 * already references them.
 */
export function normalizeProductionState(raw: any, now = new Date().toISOString()): ProductionState {
  if (!raw || typeof raw !== 'object') return defaultProductionState(now)
  const rawDomains = raw.domains && typeof raw.domains === 'object' && !Array.isArray(raw.domains) ? raw.domains : {}
  const rawFeatures = Array.isArray(raw.features)
    ? raw.features.filter((item: any) => item && typeof item === 'object' && clean(item.id))
    : []
  const ids: ProductionDomainId[] = []
  const addId = (id: string) => { if (isDomainId(id) && !ids.includes(id)) ids.push(id) }
  for (const id of Object.keys(rawDomains)) addId(id)
  for (const item of rawFeatures) addId(clean(item.domain))
  // A malformed old draft with a feature but no usable domain still needs one
  // coherent home instead of dangling.
  if (rawFeatures.length > 0 && ids.length === 0) ids.push('core')

  const domains: Record<ProductionDomainId, ProductionDomainPlan> = {}
  for (const id of ids) {
    domains[id] = normalizeDomainPlan(id, rawDomains[id], LEGACY_PRODUCTION_DOMAIN_BY_ID[id])
  }
  const fallbackDomain = ids[0] || 'core'
  const features = rawFeatures.map((item: any) => normalizeFeature(item, fallbackDomain))
  const seen = new Set<string>()
  const unique = features.filter((item: FeaturePacket) => {
    if (seen.has(item.id)) return false
    seen.add(item.id)
    return true
  })
  const highest = unique.reduce((max: number, item: FeaturePacket) => Math.max(max, featureSeq(item.id)), 0)
  return {
    version: 1,
    vision: clean(raw.vision).slice(0, 3000),
    pillars: strings(raw.pillars, 5, 200),
    nonGoals: strings(raw.nonGoals, 16, 240),
    domainAnalysis: clean(raw.domainAnalysis).slice(0, 2000),
    domains,
    features: unique,
    nextFeatureSeq: Math.max(Number.isInteger(raw.nextFeatureSeq) ? raw.nextFeatureSeq : 1, highest + 1),
    updatedAt: clean(raw.updatedAt) || now,
  }
}

function findFeature(production: ProductionState, id: unknown): FeaturePacket {
  const key = clean(id)
  const feature = production.features.find((item) => item.id === key)
  if (!feature) throw new WorkflowError('FEATURE_NOT_FOUND', `找不到功能包 ${key || '（未填写 id）'}`)
  return feature
}

function assertStatus(feature: FeaturePacket, allowed: FeatureStatus[], message: string): void {
  if (!allowed.includes(feature.status)) {
    throw new WorkflowError('FEATURE_STATE', `${feature.id}「${feature.title}」现在${statusLabel(feature.status)}，${message}`)
  }
}

export function statusLabel(status: FeatureStatus): string {
  return {
    designing: '正在写设计',
    design_review: '等用户拍板设计',
    ready: '设计已通过、待开工',
    building: '正在实现',
    rework: '已退回、等待返工',
    playtest: '等用户亲手试玩',
    accepted: '已验收通过',
    parked: '已暂缓',
  }[status]
}

const DESIGN_FIELDS: Array<[keyof FeaturePacket, string, number]> = [
  ['summary', '一句话结果', 500],
  ['experienceGoal', '玩家目标与体验', 5000],
  ['rules', '规则与边界', 8000],
  ['content', '内容与素材清单', 8000],
  ['uiFlow', '界面与操作流程', 5000],
  ['technical', '数据、模块与依赖', 5000],
  ['artNeeds', '美术与音频需求', 5000],
  ['acceptance', '验收清单', 5000],
  ['playtestSteps', '亲手试玩步骤', 5000],
  ['outOfScope', '明确不做什么', 3000],
  ['dependencies', '依赖与顺序', 3000],
  ['notes', '补充说明', 3000],
]

function domainPlanFor(production: ProductionState, value: unknown): ProductionDomainPlan | undefined {
  const id = clean(value)
  return isDomainId(id) ? production.domains[id] : undefined
}

function domainChoices(production: ProductionState): string {
  const entries = Object.entries(production.domains).map(([id, plan]) => `${plan.title}（${id}）`)
  return entries.length ? entries.join(' / ') : '还没有定义生产域，请先根据本作调用 set_domains'
}

/** Agent-side vision/domains/feature packet operations. Owner-only transitions live below. */
export function applyProductionAgentOp(
  production: ProductionState,
  input: any,
  now: string,
): { production: ProductionState; message: string; feature?: FeaturePacket; created?: boolean } {
  // Normalize/rebuild before editing so callers never see their previous
  // snapshot mutated (the service persists the returned production only).
  production = normalizeProductionState(production, now)
  const op = clean(input?.op)
  if (op === 'set_vision') {
    const vision = limit(input.vision, 3000, '游戏愿景')
    const pillars = strings(input.pillars, 5, 200)
    const nonGoals = strings(input.nonGoals, 16, 240)
    if (!vision) throw new WorkflowError('INVALID_PRODUCTION', '请用一两句话写清玩家要做什么、为什么好玩（vision）')
    if (pillars.length === 0) throw new WorkflowError('INVALID_PRODUCTION', '至少写 1 条设计支柱（pillars），最多 3 条')
    production.vision = vision
    production.pillars = pillars
    production.nonGoals = nonGoals
    production.updatedAt = now
    return { production, message: '已更新游戏愿景、设计支柱与明确不做项；可在设计工坊继续拆功能包。' }
  }

  if (op === 'set_domains') {
    if (!clean(production.vision)) {
      throw new WorkflowError('INVALID_PRODUCTION', '先用 set_vision 写清玩家要做什么、为什么好玩，再根据这个游戏分析生产域。')
    }
    const analysis = limit(input.analysis, 2000, '生产域拆分依据', true, 'INVALID_PRODUCTION')
    const list = Array.isArray(input.domains) ? input.domains : []
    if (list.length < 1 || list.length > MAX_PRODUCTION_DOMAINS) {
      throw new WorkflowError('INVALID_PRODUCTION', `请根据本作实际需要列出 1–${MAX_PRODUCTION_DOMAINS} 个生产域；不要套固定模板，也不要为了配额凑无关的域。`)
    }
    const next: Record<ProductionDomainId, ProductionDomainPlan> = {}
    for (const item of list) {
      if (!item || typeof item !== 'object') throw new WorkflowError('INVALID_PRODUCTION', 'domains 的每一项都必须是生产域定义对象。')
      const id = limit(item.id, 32, '生产域 id', true, 'INVALID_PRODUCTION')
      if (!PRODUCTION_DOMAIN_ID_PATTERN.test(id)) {
        throw new WorkflowError('INVALID_PRODUCTION', `生产域 id「${id}」必须小写字母开头，只含小写字母、数字和连字符，最长 32 字符（例如 core-rules、enemy-waves）。`)
      }
      if (next[id]) throw new WorkflowError('INVALID_PRODUCTION', `生产域 id 重复：${id}`)
      const known = LEGACY_PRODUCTION_DOMAIN_BY_ID[id]
      const title = limit(item.title || known?.title, 60, `${id} 的名称`, true, 'INVALID_PRODUCTION')
      const short = limit(item.short || known?.short || title, 16, `${id} 的简称`, false, 'INVALID_PRODUCTION') || title.slice(0, 16)
      const icon = clean(item.icon) || known?.icon || 'flag'
      if (!(PRODUCTION_DOMAIN_ICONS as readonly string[]).includes(icon)) {
        throw new WorkflowError('INVALID_PRODUCTION', `${id} 的 icon 只能从以下选：${PRODUCTION_DOMAIN_ICONS.join(' / ')}`)
      }
      const question = limit(item.question || known?.question, 300, `${id} 的关键问题`, true, 'INVALID_PRODUCTION')
      const description = limit(item.description || known?.description, 1200, `${id} 的说明`, false, 'INVALID_PRODUCTION')
      const deliverables = item.deliverables !== undefined
        ? strings(item.deliverables, 6, 200) : [...(known?.deliverables ?? [])]
      const promptPoints = item.promptPoints !== undefined
        ? strings(item.promptPoints, 8, 200) : [...(known?.promptPoints ?? [])]
      const previous = production.domains[id]
      const note = limit(item.note, 2000, `${id} 的取舍说明`, false, 'INVALID_PRODUCTION')
        || previous?.note || clean(description || question)
      if (item.applicable === false && !note) {
        throw new WorkflowError('INVALID_PRODUCTION', `${id} 标记为本游戏不做时，note 要写清为什么不做，避免以后误以为漏做。`)
      }
      next[id] = {
        title, short, icon, question, description, deliverables, promptPoints,
        note, applicable: item.applicable !== false, updatedAt: now,
      }
    }
    const missing = [...new Set(production.features.map((item) => item.domain))].filter((id) => !next[id])
    if (missing.length) {
      throw new WorkflowError('DOMAIN_IN_USE', `这些已有功能包引用的生产域不能移除：${missing.join('、')}。请保留它们并更新定义；若要改归属，先把功能包转到仍保留的域。`)
    }
    production.domains = next
    production.domainAnalysis = analysis
    production.updatedAt = now
    return {
      production,
      message: `已根据这款游戏的实际玩法分析出 ${list.length} 个生产域：${Object.entries(next).map(([id, plan]) => `${plan.title}（${id}）`).join('、')}。接下来把第一批可独立试玩的功能包写完整，并分别归到这些域。`,
    }
  }

  if (op === 'plan_domain') {
    const domainId = clean(input.domain)
    const plan = domainPlanFor(production, domainId)
    if (!plan) throw new WorkflowError('INVALID_PRODUCTION', `domain 必须是本作已定义的生产域：${domainChoices(production)}`)
    const note = limit(input.note, 2000, '生产域说明', false, 'INVALID_PRODUCTION')
    const applicable = input.applicable !== false
    if (!applicable && !note) throw new WorkflowError('INVALID_PRODUCTION', '标记本游戏不做这个域时，note 要写清楚为什么不做，避免以后误以为漏做')
    production.domains[domainId] = { ...plan, note, applicable, updatedAt: now }
    production.updatedAt = now
    return { production, message: `已更新生产域「${plan.title}」的取舍说明。` }
  }

  if (op === 'upsert_feature') {
    const payload = input.feature && typeof input.feature === 'object'
      // Accept both `{feature:{id,...}}` and `{id, feature:{...}}`; the id
      // belongs to the feature being edited, not a second new packet.
      ? { ...input.feature, ...(input.feature.id === undefined && input.id !== undefined ? { id: input.id } : {}) }
      : input
    const requestedId = clean(payload.id)
    if (requestedId) {
      const feature = findFeature(production, requestedId)
      if (feature.status === 'design_review') {
        // Editing a submitted proposal withdraws it from the owner's review queue.
        feature.status = 'designing'
      } else {
        assertStatus(feature, ['designing', 'parked'], '；设计已定稿或进入实现后不能静默改设计，需要用户退回设计或新建功能包。')
        if (feature.status === 'parked') feature.status = 'designing'
      }
      if (payload.title !== undefined) feature.title = limit(payload.title, 120, '功能标题', true)
      if (payload.domain !== undefined) {
        const domainId = clean(payload.domain)
        if (!domainPlanFor(production, domainId)) throw new WorkflowError('INVALID_PRODUCTION', `domain 必须是本作已定义的生产域：${domainChoices(production)}`)
        feature.domain = domainId
      }
      if (payload.priority !== undefined) {
        if (!(PRIORITIES as readonly string[]).includes(payload.priority)) throw new WorkflowError('INVALID_PRODUCTION', 'priority 只能是 P0、P1 或 P2')
        feature.priority = payload.priority
      }
      for (const [key, label, max] of DESIGN_FIELDS) {
        if (payload[key] !== undefined) (feature as any)[key] = limit(payload[key], max, label)
      }
      if (payload.requirementIds !== undefined) feature.requirementIds = strings(payload.requirementIds, 40, 20)
      feature.changesRequestedAt = null
      feature.updatedAt = now
      production.updatedAt = now
      return { production, feature, message: `已更新功能包 ${feature.id}「${feature.title}」。它还是设计草案；写完整后用 feature_review 提交给用户拍板。` }
    }
    const title = limit(payload.title, 120, '功能标题', true)
    const domain = clean(payload.domain)
    if (!domainPlanFor(production, domain)) {
      throw new WorkflowError('INVALID_PRODUCTION', `请先定义并选择本作的生产域 domain：${domainChoices(production)}`)
    }
    const priority = payload.priority === undefined ? 'P1' : payload.priority
    if (!(PRIORITIES as readonly string[]).includes(priority)) throw new WorkflowError('INVALID_PRODUCTION', 'priority 只能是 P0、P1 或 P2')
    let seq = Math.max(1, production.nextFeatureSeq || 1)
    const used = new Set(production.features.map((item) => item.id))
    while (used.has(`F-${String(seq).padStart(3, '0')}`)) seq += 1
    const feature: FeaturePacket = normalizeFeature({
      id: `F-${String(seq).padStart(3, '0')}`,
      title, domain, priority, status: 'designing', createdAt: now, updatedAt: now,
    }, domain)
    for (const [key, label, max] of DESIGN_FIELDS) {
      if (payload[key] !== undefined) (feature as any)[key] = limit(payload[key], max, label)
    }
    if (payload.requirementIds !== undefined) feature.requirementIds = strings(payload.requirementIds, 40, 20)
    production.features.push(feature)
    production.nextFeatureSeq = seq + 1
    production.updatedAt = now
    return { production, feature, created: true, message: `已新建设计草案 ${feature.id}「${feature.title}」；它还不算开工，补完整设计后用 feature_review 请用户拍板。` }
  }

  if (op === 'feature_review') {
    const feature = findFeature(production, input.id)
    assertStatus(feature, ['designing'], '只有设计中的功能包可以提交设计评审；请先查看 feature 当前状态。')
    const missing: string[] = []
    if (!feature.title) missing.push('标题')
    for (const [key, label] of DESIGN_FIELDS) {
      if (key === 'notes' || key === 'dependencies') continue
      if (!clean(feature[key])) missing.push(label)
    }
    if (missing.length) throw new WorkflowError('FEATURE_DESIGN_INCOMPLETE', `${feature.id} 的设计还缺：${missing.join('、')}。补齐后再请用户拍板；不知道的项目也要明确写“沿用现有/无新增”，不能留空。`)
    feature.status = 'design_review'
    feature.changesRequestedAt = null
    feature.lastFeedback = ''
    feature.updatedAt = now
    production.updatedAt = now
    return { production, feature, message: `设计包 ${feature.id}「${feature.title}」已提交。现在等用户本人拍板；AI 不得把设计判为通过或开始实现。` }
  }

  if (op === 'feature_start') {
    const feature = findFeature(production, input.id)
    assertStatus(feature, ['ready', 'rework'], '只有用户已通过设计或要求返工的功能包可以开始实现。')
    if (feature.status === 'ready' && !feature.designApprovedAt) {
      throw new WorkflowError('FEATURE_STATE', `${feature.id} 缺少用户设计通过记录，不能开工。`)
    }
    const workOrderId = clean(input.workOrderId)
    if (workOrderId && !/^W-\d+$/.test(workOrderId)) throw new WorkflowError('INVALID_PRODUCTION', 'workOrderId 应类似 W-001')
    if (workOrderId) feature.workOrderId = workOrderId
    feature.status = 'building'
    feature.buildStartedAt = now
    // Optional here for pure state tests; the service fills it with the real
    // Git HEAD before applying the operation and refuses an unchanged commit.
    feature.buildBaseCommit = clean(input.buildBaseCommit) || null
    feature.changesRequestedAt = null
    feature.delivery = null
    feature.playtestSubmittedAt = null
    feature.updatedAt = now
    production.updatedAt = now
    return { production, feature, message: `已登记 ${feature.id} 开始实现（AI 自己实现，不代表用户已验收）。完成后运行真实检查，再用 feature_submit 提交给用户试玩。` }
  }

  if (op === 'feature_submit') {
    const feature = findFeature(production, input.id)
    assertStatus(feature, ['building', 'rework'], '只有正在实现/返工的功能包可以提交试玩。')
    const summary = limit(input.summary, 3000, '实现结果说明', true)
    const checks = limit(input.checks, 3000, '自动检查结果', true)
    const files = limit(input.files, 3000, '改动文件')
    feature.delivery = { summary, checks, files, submittedAt: now }
    feature.status = 'playtest'
    feature.playtestSubmittedAt = now
    feature.changesRequestedAt = null
    feature.updatedAt = now
    production.updatedAt = now
    return { production, feature, message: `${feature.id} 已提交给用户亲手试玩。只有用户能点“验收通过”或“退回”；在用户反馈前不要替用户宣布完成。` }
  }

  if (op === 'feature_park') {
    const feature = findFeature(production, input.id)
    assertStatus(feature, ['designing', 'design_review', 'ready'], '只有尚未开始实现的功能包可以暂缓；正在实现或待试玩的需求请让用户决定。')
    feature.status = 'parked'
    feature.updatedAt = now
    production.updatedAt = now
    return { production, feature, message: `已暂缓 ${feature.id}。它会保留设计，但不会进入实现。` }
  }

  if (op === 'feature_restore') {
    const feature = findFeature(production, input.id)
    assertStatus(feature, ['parked'], '只有已暂缓的功能包可以恢复。')
    feature.status = 'designing'
    feature.updatedAt = now
    production.updatedAt = now
    return { production, feature, message: `已恢复 ${feature.id} 到设计草案。` }
  }

  throw new WorkflowError('UNKNOWN_PRODUCTION_OP', '未知生产操作；AI 可用 set_vision / set_domains / plan_domain / upsert_feature / feature_review / feature_start / feature_submit / feature_park / feature_restore。')
}

/**
 * Owner-only decisions. These are never called from game_workflow; the route
 * (right-side buttons) invokes them after the real user clicks.
 */
export function applyProductionOwnerDecision(
  production: ProductionState,
  input: any,
  now: string,
): { production: ProductionState; message: string; feature: FeaturePacket } {
  production = normalizeProductionState(production, now)
  const decision = clean(input?.decision)
  const feature = findFeature(production, input?.id)
  const note = limit(input?.note, 2000, '反馈')

  if (decision === 'approve_design') {
    assertStatus(feature, ['design_review'], '当前不在“等你定设计”状态，不能批准设计。')
    feature.status = 'ready'
    feature.designApprovedAt = now
    feature.changesRequestedAt = null
    feature.lastFeedback = note
    feature.updatedAt = now
    production.updatedAt = now
    return { production, feature, message: `你已通过 ${feature.id}「${feature.title}」的设计。它已进入可开工队列；AI 可以开始实现，但完成实现后仍需你亲手试玩验收。` }
  }

  if (decision === 'request_design_change') {
    assertStatus(feature, ['design_review'], '当前不在“等你定设计”状态，不能退回设计。')
    if (!note) throw new WorkflowError('FEATURE_FEEDBACK_REQUIRED', '退回设计时请写一句具体想改什么，AI 才知道下一版改哪里。')
    feature.status = 'designing'
    feature.changesRequestedAt = now
    feature.lastFeedback = note
    feature.reworkCount += 1
    feature.updatedAt = now
    production.updatedAt = now
    return { production, feature, message: `已退回 ${feature.id} 的设计：${note}。等 AI 按反馈改好重新提交，你再决定是否通过。` }
  }

  if (decision === 'accept') {
    assertStatus(feature, ['playtest'], '只有“等你亲手试玩”的功能包可以验收通过。')
    feature.status = 'accepted'
    feature.acceptedAt = now
    feature.changesRequestedAt = null
    feature.lastFeedback = note
    feature.updatedAt = now
    production.updatedAt = now
    return { production, feature, message: `你已亲手试玩并验收通过 ${feature.id}「${feature.title}」。这个功能包完成，不再因为旧反馈被反复退回。` }
  }

  if (decision === 'rework') {
    assertStatus(feature, ['playtest'], '只有“等你亲手试玩”的功能包可以退回返工。')
    if (!note) throw new WorkflowError('FEATURE_FEEDBACK_REQUIRED', '退回返工时请写清具体现象、复现步骤或希望看到的结果。')
    feature.status = 'rework'
    feature.changesRequestedAt = now
    feature.lastFeedback = note
    feature.reworkCount += 1
    feature.acceptedAt = null
    feature.updatedAt = now
    production.updatedAt = now
    return { production, feature, message: `已退回 ${feature.id} 返工：${note}。AI 修好后会再次提交，仍由你亲手验收；设计不变。` }
  }

  if (decision === 'redesign') {
    assertStatus(feature, ['playtest', 'rework', 'ready'], '只有待试玩、返工中或待开工的功能包可以退回重新设计。')
    if (!note) throw new WorkflowError('FEATURE_FEEDBACK_REQUIRED', '退回重新设计时请写清新方向或不能接受的地方。')
    feature.status = 'designing'
    feature.designApprovedAt = null
    feature.buildStartedAt = null
    feature.buildBaseCommit = null
    feature.playtestSubmittedAt = null
    feature.acceptedAt = null
    feature.delivery = null
    feature.changesRequestedAt = now
    feature.lastFeedback = note
    feature.reworkCount += 1
    feature.updatedAt = now
    production.updatedAt = now
    return { production, feature, message: `已把 ${feature.id} 退回重新设计：${note}。旧设计批准失效，AI 必须改设计并重新请你拍板。` }
  }

  throw new WorkflowError('INVALID_DECISION', '功能包决定只能是 approve_design、request_design_change、accept、rework 或 redesign。')
}

function journeyState(state: WorkflowState, production: ProductionState): JourneyStepView[] {
  if (state.studio?.mode !== 'studio') return legacyJourneyState(state, production)

  // New Studio projects are driven by the feature packets the owner sees,
  // not by legacy G1–G7 gates. Earlier guidance steps become done when the
  // real planning evidence exists; prototype/slice/build reflect accepted
  // playtests. Release remains a human decision (legacy final gate or done).
  const planned = production.features.filter((item) => item.status !== 'parked')
  const total = planned.length
  const accepted = planned.filter((item) => item.status === 'accepted').length
  const vision = Boolean(clean(production.vision))
  const domainPlans = Object.values(production.domains)
  const domainsDecided = domainPlans.length > 0 && domainPlans.every((plan) => Boolean(plan.updatedAt))
  const blueprintDone = vision && domainsDecided && total > 0
  const implementationStarted = planned.some((item) => (
    Boolean(item.designApprovedAt)
    && ['ready', 'building', 'rework', 'playtest', 'accepted'].includes(item.status)
  ))
  const prototypeDone = blueprintDone && implementationStarted
  const sliceDone = prototypeDone && accepted >= 1
  const allDesignApproved = total > 0 && planned.every((item) => Boolean(item.designApprovedAt) || item.status === 'accepted')
  const planDone = sliceDone && allDesignApproved
  const buildDone = planDone && accepted === total
  const released = Boolean(state.completedAt) || state.currentStage === 'done' || Boolean(state.stages.G7?.passedAt)

  const stageOf: Record<string, StageId | null> = {
    concept: 'G1', blueprint: 'G2', prototype: 'G3', slice: 'G4', plan: 'G5',
    build: 'G6', polish: 'G6', release: 'G7',
  }
  const doneFlags: Record<string, boolean> = {
    concept: vision,
    blueprint: blueprintDone,
    prototype: prototypeDone,
    slice: sliceDone,
    plan: planDone,
    build: buildDone,
    polish: buildDone,
    release: released,
  }
  const states: Record<string, { state: JourneyStepView['state']; stageId: StageId | null }> = {}
  let priorDone = true
  for (const step of JOURNEY_STEPS) {
    // A later milestone cannot jump ahead of an earlier unfinished one.
    const done = priorDone && doneFlags[step.id]
    states[step.id] = {
      stageId: stageOf[step.id] || null,
      state: done ? 'done' : priorDone ? 'current' : 'pending',
    }
    priorDone = done
  }
  return JOURNEY_STEPS.map((step, index) => ({
    ...step, index: index + 1, ...states[step.id],
  }))
}

function legacyJourneyState(state: WorkflowState, production: ProductionState): JourneyStepView[] {
  const done = (stageId: StageId) => Boolean(state.stages[stageId]?.passedAt)
  const current = state.currentStage
  const completed = state.currentStage === 'done'
  const total = production.features.length
  const accepted = production.features.filter((item) => item.status === 'accepted').length
  const buildDone = total > 0 && accepted === total
  const states: Record<string, { state: JourneyStepView['state']; stageId: StageId | null }> = {}

  const simple: Array<[string, StageId]> = [
    ['concept', 'G1'], ['blueprint', 'G2'], ['prototype', 'G3'], ['slice', 'G4'], ['plan', 'G5'],
  ]
  for (const [id, stageId] of simple) {
    states[id] = {
      stageId,
      state: done(stageId) || completed ? 'done' : current === stageId ? 'current' : 'pending',
    }
  }
  if (completed || done('G6')) {
    states.build = { stageId: 'G6', state: 'done' }
    states.polish = { stageId: 'G6', state: 'done' }
  } else if (current === 'G6') {
    states.build = { stageId: 'G6', state: buildDone ? 'done' : 'current' }
    states.polish = { stageId: 'G6', state: buildDone ? 'current' : 'pending' }
  } else {
    states.build = { stageId: 'G6', state: 'pending' }
    states.polish = { stageId: 'G6', state: 'pending' }
  }
  states.release = {
    stageId: 'G7',
    state: done('G7') || completed ? 'done' : current === 'G7' ? 'current' : 'pending',
  }

  return JOURNEY_STEPS.map((step, index) => ({
    ...step, index: index + 1, ...states[step.id],
  }))
}

function summarize(features: FeaturePacket[]): ProductionSummary {
  const count = (status: FeatureStatus) => features.filter((item) => item.status === status).length
  const accepted = count('accepted')
  return {
    total: features.length,
    accepted,
    designing: count('designing'),
    designReview: count('design_review'),
    ready: count('ready'),
    building: count('building'),
    rework: count('rework'),
    playtest: count('playtest'),
    parked: count('parked'),
    percent: features.length ? Math.round((accepted / features.length) * 100) : 0,
  }
}

function nextActionFor(state: WorkflowState, production: ProductionState): ProductionNextAction {
  const first = (status: FeatureStatus) => production.features.find((item) => item.status === status)
  const domainPlans = Object.values(production.domains)
  const playtest = first('playtest')
  if (playtest) return { kind: 'wait_playtest', featureId: playtest.id, text: `请你亲手试玩 ${playtest.id}「${playtest.title}」，再决定通过或退回` }
  const design = first('design_review')
  if (design) return { kind: 'approve_design', featureId: design.id, text: `请你看 ${design.id}「${design.title}」的设计方案，决定通过或要改什么` }
  const rework = first('rework')
  if (rework) return { kind: 'build', featureId: rework.id, text: `AI 按你的反馈返工 ${rework.id}「${rework.title}」` }
  const ready = first('ready')
  if (ready) return { kind: 'build', featureId: ready.id, text: `AI 可以开始实现 ${ready.id}「${ready.title}」` }
  const building = first('building')
  if (building) return { kind: 'submit_playtest', featureId: building.id, text: `AI 正在实现 ${building.id}「${building.title}」，完成后提交给你试玩` }
  const designing = first('designing')
  if (designing) return { kind: 'design', featureId: designing.id, text: `AI 正在完善 ${designing.id}「${designing.title}」的设计` }
  if (state.currentStage === 'done') return { kind: 'done', featureId: null, text: '所有阶段与功能都已完成，可以发布或开始下一款游戏' }
  // Discovery-first onboarding for projects created after 1.5: ask before
  // choosing an engine, then let the owner pick among the director's shortlist.
  const discovery = state.studio?.discovery
  if (discovery) {
    if (!discovery.completedAt) {
      const next = nextDiscoveryQuestion(discovery)
      const missing = missingDiscoveryAnswers(discovery).length
      return {
        kind: 'plan', featureId: null,
        text: `先像游戏导演一样聊清开局，不要先定引擎或写代码。${next ? `一次只问一个：${next.question}` : '把剩余偏好问完。'}用户回答后用 studio op="discover" 记录（还差 ${missing} 项）。`,
      }
    }
    if (!discovery.proposal) {
      return {
        kind: 'plan', featureId: null,
        text: '开局回答已齐。结合用户偏好和相似游戏参考，用 studio op="propose_stack" 给出 2–3 个有真实取舍的技术候选（写清适用理由、可复用框架/组件和代价），并推荐其中一个；不要预设引擎。',
      }
    }
    if (!state.studio?.stack) {
      return {
        kind: 'plan', featureId: null,
        text: '技术候选已给出，但用户还没选定。调用 game_owner_decision action="choose_stack" 请用户本人选择；不要先写代码、生成脚手架或使用某个引擎。',
      }
    }
  }
  if (production.features.length === 0) {
    if (state.studio?.mode === 'studio') {
      if (discovery && !state.studio.scaffoldedAt) {
        return {
          kind: 'plan', featureId: null,
          text: '用户已选定技术路线。先用 studio op="scaffold" 按该栈生成并验证可运行脚手架（不传 stack），再按本作玩法写愿景与生产域。',
        }
      }
      if (!clean(production.vision)) {
        return { kind: 'plan', featureId: null, text: '先用一两句话写清游戏愿景与设计支柱，不用先选引擎或写代码' }
      }
      if (domainPlans.length === 0) {
        return { kind: 'plan', featureId: null, text: '根据这款游戏真正要玩的体验，分析需要哪些生产域；用 set_domains 写清拆分依据与每个域的关键问题，不要套固定清单' }
      }
      return { kind: 'plan', featureId: null, text: `已定下 ${domainPlans.length} 个生产域：${domainPlans.map((plan) => plan.title).join('、')}；现在把第一批可独立试玩的功能包写成完整设计` }
    }
    return { kind: 'plan', featureId: null, text: state.currentStage === 'G5' || state.currentStage === 'G6'
      ? '先在设计工坊拆出可独立试玩的功能包，明确每包的世界/规则/界面/验收'
      : '先写清游戏愿景，再把想法拆成地图、玩法、角色、剧情、背包、表现、技术等功能包' }
  }
  if (state.studio?.mode === 'studio') {
    const plannedCount = production.features.filter((item) => item.status !== 'parked').length
    if (plannedCount === 0) return { kind: 'plan', featureId: null, text: '当前只有暂缓的功能包；从待办里恢复一个最值得做的，或补一个新功能包' }
    return { kind: 'journey', featureId: null, text: '计划中的功能包都已由你验收；先完整试玩一局确认内容与打磨，再确认发布候选（AI 不替你决定发布）' }
  }
  return { kind: 'journey', featureId: null, text: '功能包都已验收；回到上方流程，完成当前阶段门并进入下一步' }
}

/** Assemble the read-only dashboard view from persisted state. */
export function buildProductionView(state: WorkflowState, now = new Date().toISOString()): ProductionView {
  const production = normalizeProductionState(state.production, now)
  const summary = summarize(production.features)
  return {
    vision: production.vision,
    pillars: production.pillars,
    nonGoals: production.nonGoals,
    domainAnalysis: production.domainAnalysis,
    domains: Object.entries(production.domains).map(([id, plan]) => {
      const items = production.features.filter((item) => item.domain === id)
      return {
        id,
        title: plan.title,
        short: plan.short,
        icon: plan.icon,
        question: plan.question,
        description: plan.description,
        deliverables: plan.deliverables,
        promptPoints: plan.promptPoints,
        plan,
        total: items.length,
        accepted: items.filter((item) => item.status === 'accepted').length,
        active: items.filter((item) => !['accepted', 'parked'].includes(item.status)).length,
      }
    }),
    features: production.features,
    journey: journeyState(state, production),
    summary,
    nextAction: nextActionFor(state, production),
  }
}

const md = (value: string): string => value || '（待补充）'

function featureStatusView(status: FeatureStatus): string {
  return {
    designing: 'AI 设计草稿中', design_review: '等你拍板设计', ready: '设计已通过，待实现',
    building: 'AI 实现中', rework: '已退回，AI 返工中', playtest: '待你亲手试玩验收',
    accepted: '已由你验收通过', parked: '已暂缓',
  }[status]
}

/** Reusable per-feature design document; stable path based on F-NNN. */
export function renderFeatureDesignDoc(feature: FeaturePacket, production?: ProductionState): string {
  const domain = production?.domains[feature.domain]
    || LEGACY_PRODUCTION_DOMAINS.find((item) => item.id === feature.domain)
  const domainTitle = domain?.title || feature.domain
  const domainShort = domain?.short || domainTitle
  const promptPoints = domain?.promptPoints || []
  return [
    `# ${feature.id} ${feature.title}`,
    '',
    '> 由游戏开发插件根据状态自动生成。不要手改；修订设计请让 AI 用生产工具更新，设计是否通过由用户本人在右侧或对话里决定。',
    '',
    `- 生产域：${domainTitle}（${domainShort}）`,
    `- 优先级：${feature.priority}`,
    `- 当前状态：${featureStatusView(feature.status)}`,
    `- 关联需求：${feature.requirementIds.length ? feature.requirementIds.join('、') : '无'}`,
    `- 关联工作单：${feature.workOrderId || '尚未关联'}`,
    '',
    '## 一句话结果',
    md(feature.summary),
    '',
    '## 玩家要做什么、为什么好玩',
    md(feature.experienceGoal),
    '',
    '## 规则、状态、数值与边界',
    md(feature.rules),
    '',
    '## 内容清单 / 世界、角色、剧情素材',
    md(feature.content),
    '',
    '## 界面与操作流程',
    md(feature.uiFlow),
    '',
    '## 数据、模块与依赖',
    md(feature.technical),
    '',
    '## 美术与音频需求',
    md(feature.artNeeds),
    '',
    '## 验收清单（用户能观察到的结果）',
    md(feature.acceptance),
    '',
    '## 给用户的亲手试玩步骤',
    md(feature.playtestSteps),
    '',
    '## 本包明确不做什么',
    md(feature.outOfScope),
    '',
    '## 依赖与顺序',
    md(feature.dependencies),
    '',
    '## 补充说明',
    md(feature.notes),
    '',
    '## 交付与用户反馈',
    feature.delivery
      ? `- 实现结果：${feature.delivery.summary}\n- 自动检查：${feature.delivery.checks}\n- 改动文件：${feature.delivery.files || '未记录'}\n- 提交时间：${feature.delivery.submittedAt}`
      : '- 尚未提交实现结果',
    feature.lastFeedback ? `- 用户最近反馈：${feature.lastFeedback}` : '- 用户最近反馈：无',
    `- 返工/退回次数：${feature.reworkCount}`,
    '',
    ...(promptPoints.length ? ['## 本域设计检查点', ...promptPoints.map((point) => `- ${point}`), ''] : []),
  ].join('\n')
}

/** The human-readable beginner plan: macro journey + domain map + feature queue. */
export function renderGamePlanDoc(state: WorkflowState, now = new Date().toISOString()): string {
  const view = buildProductionView(state, now)
  return [
    `# ${state.project.name} · 游戏开发计划`,
    '',
    '> 自动生成，不要手改。状态真源是 `.dsh-game-workflow/state.json`；通过对话里的 AI 导演或右侧按钮推进。',
    '',
    '## 游戏愿景',
    md(view.vision),
    '',
    '## 设计支柱',
    ...(view.pillars.length ? view.pillars.map((item) => `- ${item}`) : ['（待补充）']),
    '',
    '## 这次明确不做什么',
    ...(view.nonGoals.length ? view.nonGoals.map((item) => `- ${item}`) : ['（待补充）']),
    '',
    '## 外层：项目里程碑',
    ...view.journey.map((step) => {
      const mark = step.state === 'done' ? 'x' : ' '
      return `- [${mark}] ${step.index}. ${step.title} — ${step.purpose}`
    }),
    '',
    `## 内层：${view.domains.length} 个生产域（按本作分析，并行推进）`,
    '',
    `- 拆分依据：${view.domainAnalysis || '（待 AI 根据游戏玩法分析）'}`,
    '',
    ...(view.domains.length === 0 ? ['（还没有生产域。先分析这款游戏实际需要什么，不套固定模板。）'] : view.domains.map((domain) => [
      `### ${domain.title}`,
      `- 关键问题：${domain.question}`,
      `- 取舍：${domain.plan.applicable ? '本游戏要做' : '本游戏刻意不做'} — ${domain.plan.note || '待 AI 与用户确认'}`,
      `- 功能包：${domain.total} 个，已验收 ${domain.accepted} 个`,
      ...domain.deliverables.map((item) => `  - 交付：${item}`),
    ].join('\n'))),
    '',
    '## 功能包队列（每个都按设计→用户定稿→实现→用户试玩）',
    ...(view.features.length
      ? view.features.map((item) => `- ${item.id}「${item.title}」[${view.domains.find((domain) => domain.id === item.domain)?.title || item.domain} · ${item.priority}] — ${featureStatusView(item.status)}${item.designApprovedAt ? ' · 设计已由用户通过' : ''}${item.acceptedAt ? ' · 已由用户验收' : ''}\n  - 结果：${item.summary || '待补充'}\n  - 设计详情：docs/design/${item.id}.md`)
      : ['（还没有功能包。先在对话里说清想做的游戏体验，再建立设计草案。）']),
    '',
    '## 下一步',
    view.nextAction.text,
    '',
  ].join('\n')
}

/** Render feature docs and game plan into the normal docs bundle. */
export function productionDocuments(state: WorkflowState, now?: string): Record<string, string> {
  if (!state.production) return {}
  const production = normalizeProductionState(state.production, now)
  const files: Record<string, string> = {
    'docs/GAME_PLAN.md': renderGamePlanDoc(state, now),
  }
  for (const feature of production.features) {
    if (!/^F-\d+$/.test(feature.id)) continue
    files[`docs/design/${feature.id}.md`] = renderFeatureDesignDoc(feature, production)
  }
  return files
}
