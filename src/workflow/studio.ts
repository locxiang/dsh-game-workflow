/**
 * Studio mode: the default workflow for new projects.
 *
 * The design reduces rework by making four structural choices explicit:
 * 1. G0 writes the project rules and commits a real version-control baseline.
 * 2. G2 chooses one stack, generates a buildable/testable starter and plans
 *    small independently playable slices, each with its own test scene.
 * 3. The user picks the visual direction from real reference frames at G2.
 * 4. G3/G4/G5/G6 iterate one slice at a time; G7 hardens and releases.
 *
 * Legacy projects have no `state.studio` and keep the original single-slot flow.
 */

import type {
  BlueprintSelection, FieldSpec, FieldValue, ProjectView, StageCheck, StageSpec, StudioRecommendation,
  StudioDimensionPreference, StudioDiscovery, StudioPlatformPreference, StudioSlice, StudioStackCandidate,
  StudioStackChoice, StudioStackId, StudioStackProposal, StudioState, StudioStyleChoice,
  StudioTechPreference, WorkflowState,
} from '../shared/contract'
import { G6_BATCH_OPTIONS, STAGE_BY_ID, STAGE_IDS, STAGES } from './spec'

export interface StudioStackDefinition {
  id: StudioStackId
  label: string
  strongestFor: string
  tradeoff: string
  runtime: string
  deps: Record<string, string>
  devDeps: Record<string, string>
  architecture: string
  modules: string[]
}

export const STUDIO_STACKS: StudioStackDefinition[] = [
  {
    id: 'vanilla',
    label: '纯网页 TypeScript + Vite（不引游戏引擎）',
    strongestFor: '界面/文字/回合/经营等轻量 2D 网页游戏；想少引框架、先快速验证玩法，团队熟悉 Web。',
    tradeoff: '没有现成的场景、精灵、物理、音频系统，动画和输入要自己写或按需加小库；不适合把复杂动作或 3D 当卖点的项目。',
    runtime: 'Vite + TypeScript + DOM/CSS 或按需 Canvas2D；平台层承载界面与输入，游戏规则保持纯 TypeScript。',
    deps: {},
    devDeps: {},
    architecture: [
      '`src/core/`：纯 TypeScript 状态、规则、数值计算；禁止 import DOM 或界面代码。',
      '`src/content/`：关卡、文案、物品、事件等数据表；只放数据与校验。',
      '`src/app/`：一局游戏的用例编排与命令/查询接口；依赖 core 与端口。',
      '`src/platform/`：浏览器 DOM/Canvas、输入、存储与音频适配。',
      '`src/ui/`：可复用界面与视觉组件；不直接改核心状态，通过命令/选择器交互。',
      '`tests/`：`modules/` 放纯逻辑测试，`scenes/` 放每个切片可独立打开的交互测试页。',
    ].join('\n'),
    modules: ['core', 'content', 'app', 'platform', 'ui'],
  },
  {
    id: 'vue3',
    label: 'Vue 3 + Vite + TypeScript',
    strongestFor: '界面、信息面板、经营/卡牌/文字/解谜等 2D 素材驱动游戏；希望快速做精致 HUD、菜单和状态反馈。',
    tradeoff: 'Vue 不是游戏引擎：高频 Canvas/WebGL 精灵渲染、物理、音频与相机要另选组件或自己实现，不适合复杂实时动作或 3D。',
    runtime: 'Vue 3 负责声明式界面与 HUD；游戏状态和规则在纯 TypeScript 领域层，平台适配层按需挂 Canvas/WebGL 组件，规则不 import Vue。',
    deps: { vue: '^3.5.0' },
    devDeps: { '@vitejs/plugin-vue': '^6.0.0', 'vue-tsc': '^3.0.0' },
    architecture: [
      '`src/core/`：纯 TypeScript 状态、规则、数值计算；禁止 import Vue 或 DOM。',
      '`src/content/`：关卡、文案、物品、事件等数据表；只放数据与校验。',
      '`src/app/`：游戏流程与用例编排；依赖 core 与端口，不依赖 Vue 组件实现。',
      '`src/platform/`：浏览器、输入、存储、音频及按需的 Canvas/WebGL 适配器。',
      '`src/ui/`：Vue 组件与样式，只读选择器/派发命令，不直接改核心状态。',
      '`tests/`：`modules/` 放纯逻辑测试，`scenes/` 放每个切片可独立打开的交互测试页。',
    ].join('\n'),
    modules: ['core', 'content', 'app', 'platform', 'ui'],
  },
  {
    id: 'phaser',
    label: 'Phaser 3 + Vite + TypeScript',
    strongestFor: '2D 生存、建造、模拟经营、轻量 RPG；需要场景、输入、精灵、音频等游戏常用能力时首选。',
    tradeoff: '内部游戏对象体系较重，不适合把大量 3D 渲染作为核心卖点。',
    runtime: 'Phaser 负责场景/输入/显示，业务规则保持纯 TypeScript，不直接依赖 Phaser。',
    deps: { phaser: '^3.90.0' },
    devDeps: {},
    architecture: [
      '`src/core/`：纯 TypeScript 游戏状态、规则、数值计算；禁止 import Phaser 或 DOM。',
      '`src/content/`：地图、配方、敌人、物品等数据表；只放数据与校验，不放规则分支。',
      '`src/app/`：一次游戏的流程、核心与世界/背包/时间等用例编排；依赖 core 与端口接口。',
      '`src/platform/`：Phaser 场景、输入、显示、音频适配器；把引擎对象挡在 core 之外。',
      '`src/ui/`：HUD、菜单、可复用视觉组件；不直接改核心状态，通过命令/选择器交互。',
      '`tests/`：`modules/` 放纯逻辑测试，`scenes/` 放每个切片可独立打开的交互测试页。',
    ].join('\n'),
    modules: ['core', 'content', 'app', 'platform', 'ui'],
  },
  {
    id: 'three',
    label: 'Three.js + Vite + TypeScript',
    strongestFor: '3D 视角、3D 场景/角色/光照是玩法卖点的项目；需要直接控制相机、材质和渲染管线。',
    tradeoff: '没有现成游戏对象/场景系统，碰撞、输入、资源生命周期与近裁剪需要自己搭，测试更依赖分层。',
    runtime: 'Three.js 只负责渲染与输入适配，业务规则、背包、时间、建筑逻辑保持纯 TypeScript。',
    deps: { three: '^0.188.0' },
    devDeps: { '@types/three': '^0.188.0' },
    architecture: [
      '`src/core/`：纯 TypeScript 状态、规则、数值、空间坐标计算（不 import three）。',
      '`src/content/`：地形、资源点、配方、敌人、建筑等数据表。',
      '`src/app/`：游戏流程与世界/背包/建造/战斗用例编排；依赖 core 与平台接口。',
      '`src/platform/`：Three.js 场景、渲染循环、输入、材质/模型加载适配器，管理资源释放。',
      '`src/ui/`：DOM HUD、菜单、提示；不直接操作场景对象，通过选择器与命令交互。',
      '`tests/`：`modules/` 放纯逻辑测试，`scenes/` 放每个切片可独立打开的交互测试页。',
    ].join('\n'),
    modules: ['core', 'content', 'app', 'platform', 'ui'],
  },
  {
    id: 'pixi',
    label: 'PixiJS + Vite + TypeScript',
    strongestFor: '以 2D 高表现力渲染、大量精灵、自定义 UI/动效为主的项目；团队愿意自己搭建场景与对象系统。',
    tradeoff: '比 Phaser 更底层，输入、场景、对象、音频等需要自己组合，不适合直接照搬引擎模板。',
    runtime: 'PixiJS 负责 2D 显示与交互适配，业务规则保持纯 TypeScript。',
    deps: { 'pixi.js': '^8.24.0' },
    devDeps: {},
    architecture: [
      '`src/core/`：纯 TypeScript 状态、规则与数值计算；不 import PixiJS。',
      '`src/content/`：数据表配置；不写规则分支。',
      '`src/app/`：游戏流程与用例编排；依赖 core 与平台接口。',
      '`src/platform/`：PixiJS Application、舞台层、输入、动画与资源适配器。',
      '`src/ui/`：可复用界面组件与文字/HUD；通过命令和选择器交互。',
      '`tests/`：`modules/` 放纯逻辑测试，`scenes/` 放每个切片可独立打开的交互测试页。',
    ].join('\n'),
    modules: ['core', 'content', 'app', 'platform', 'ui'],
  },
]

export function studioStack(id: unknown): StudioStackDefinition | null {
  return STUDIO_STACKS.find((stack) => stack.id === id) ?? null
}

/** A recommendation the director must still justify against the chosen direction. */
export function recommendStudioStack(blueprint: BlueprintSelection | null): StudioRecommendation {
  const archetype = blueprint?.archetype
  const perspective = blueprint?.perspective
  if (archetype === 'simulation' || archetype === 'survival' || perspective === '2D') {
    return {
      stack: 'phaser', label: 'Phaser 3 + Vite + TypeScript',
      reason: '这类项目以 2D 规则循环、输入与反馈为主，Phaser 的常用游戏能力齐全，能少搭一套底层。',
    }
  }
  if (perspective === '3D') {
    return {
      stack: 'three', label: 'Three.js + Vite + TypeScript',
      reason: '3D 场景是玩法卖点，直接使用 Three.js 可以控制相机、材质和渲染；代价是对象与碰撞系统需要自己分层实现。',
    }
  }
  return {
    stack: 'phaser', label: 'Phaser 3 + Vite + TypeScript',
    reason: '默认选生态成熟的 2D 游戏框架；如果核心卖点是 3D 或自定义高表现渲染，可改选 Three.js 或 PixiJS。',
  }
}

const DISCOVERY_TEXT_KEYS = ['referenceGames', 'visualStyle', 'techPreferenceNote'] as const
const DISCOVERY_REQUIRED_KEYS = [
  'referenceGames', 'dimension', 'visualStyle', 'platform', 'techPreference',
] as const
type DiscoveryRequiredKey = typeof DISCOVERY_REQUIRED_KEYS[number]

export const DISCOVERY_QUESTION: Record<DiscoveryRequiredKey, string> = {
  referenceGames: '你想做的游戏最像哪些作品？喜欢它们哪一点？（如果没有具体参考，可以说“你来推荐”）',
  dimension: '你脑海里的画面是 2D、2.5D 还是 3D？还没想好也可以说“听你建议”。',
  visualStyle: '你希望它看起来是什么风格？（例如像素、手绘、低多边形、写实、国风、特定配色；没有偏好可让你推荐）',
  platform: '第一版主要在哪里玩？手机触屏、电脑/网页键鼠，还是多端都要？',
  techPreference: '技术工具上你有偏好吗？（例如 Godot、Cocos Creator、纯网页 TypeScript、Vue 3，或“没偏好，听你建议”）',
}

export function startStudioDiscovery(now: string): StudioDiscovery {
  return {
    startedAt: now,
    referenceGames: null,
    dimension: null,
    visualStyle: null,
    platform: null,
    techPreference: null,
    techPreferenceNote: '',
    completedAt: null,
    proposal: null,
  }
}

const DIMENSIONS: StudioDimensionPreference[] = ['2d', '2.5d', '3d', 'unsure']
const PLATFORMS: StudioPlatformPreference[] = ['mobile', 'desktop', 'web', 'multi', 'unsure']
const TECH_PREFERENCES: StudioTechPreference[] = [
  'no-preference', 'vanilla', 'vue3', 'phaser', 'pixi', 'three', 'godot', 'cocos', 'other',
]

/**
 * Merge one or more user answers into the discovery record. The director asks
 * one question at a time in conversation and records only what the user
 * actually said; uncertainty is a valid answer and never silently becomes a
 * default engine.
 */
export function patchStudioDiscovery(
  current: StudioDiscovery, patch: Record<string, unknown>, now: string,
): StudioDiscovery {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    throw new StudioInputError('answers 必须是对象，例如 {"dimension":"2d"}')
  }
  const next: StudioDiscovery = { ...current }
  const allowed = new Set<string>([...DISCOVERY_REQUIRED_KEYS, 'techPreferenceNote'])
  for (const key of Object.keys(patch)) {
    if (!allowed.has(key)) {
      throw new StudioInputError(`未知的开局问题“${key}”；可用：${[...allowed].join('、')}`)
    }
  }
  for (const key of DISCOVERY_TEXT_KEYS) {
    if (patch[key] === undefined) continue
    const value = text(patch[key], key, key === 'techPreferenceNote' ? 360 : 600, false)
    ;(next as any)[key] = value || null
  }
  if (next.techPreferenceNote === null) next.techPreferenceNote = ''
  if (patch.dimension !== undefined) {
    if (patch.dimension !== null && !DIMENSIONS.includes(patch.dimension as StudioDimensionPreference)) {
      throw new StudioInputError(`dimension 只能是 ${DIMENSIONS.join(' / ')}`)
    }
    next.dimension = patch.dimension as StudioDimensionPreference | null
  }
  if (patch.platform !== undefined) {
    if (patch.platform !== null && !PLATFORMS.includes(patch.platform as StudioPlatformPreference)) {
      throw new StudioInputError(`platform 只能是 ${PLATFORMS.join(' / ')}`)
    }
    next.platform = patch.platform as StudioPlatformPreference | null
  }
  if (patch.techPreference !== undefined) {
    if (patch.techPreference !== null && !TECH_PREFERENCES.includes(patch.techPreference as StudioTechPreference)) {
      throw new StudioInputError(`techPreference 只能是 ${TECH_PREFERENCES.join(' / ')}`)
    }
    next.techPreference = patch.techPreference as StudioTechPreference | null
  }
  if (next.techPreference === 'other' && !next.techPreferenceNote.trim()) {
    throw new StudioInputError('techPreference 为 other 时，请在 techPreferenceNote 写清用户偏好的工具或约束')
  }
  const missing = DISCOVERY_REQUIRED_KEYS.filter((key) => {
    if (key === 'referenceGames' || key === 'visualStyle') return !text(next[key], key, 600, false)
    return !next[key]
  })
  next.completedAt = missing.length === 0 ? (current.completedAt || now) : null
  // Once answers change, an earlier technology proposal is stale and must be
  // generated again from the updated answers. The caller also clears any
  // previously chosen stack before this proposal is replaced.
  if (Object.keys(patch).length > 0) {
    next.proposal = null
  }
  return next
}

export function missingDiscoveryAnswers(discovery: StudioDiscovery | null | undefined): DiscoveryRequiredKey[] {
  if (!discovery) return [...DISCOVERY_REQUIRED_KEYS]
  return DISCOVERY_REQUIRED_KEYS.filter((key) => {
    if (key === 'referenceGames' || key === 'visualStyle') return !text(discovery[key], key, 600, false)
    return !discovery[key]
  })
}

export function nextDiscoveryQuestion(discovery: StudioDiscovery | null | undefined): {
  key: DiscoveryRequiredKey
  question: string
} | null {
  const key = missingDiscoveryAnswers(discovery)[0]
  return key ? { key, question: DISCOVERY_QUESTION[key] } : null
}

/** Validate and materialize the director's 2–3 candidate technology proposal. */
export function buildStudioStackProposal(
  discovery: StudioDiscovery, input: any, now: string,
): StudioStackProposal {
  if (missingDiscoveryAnswers(discovery).length > 0) {
    throw new StudioInputError('先把开局访谈问完整，再推荐技术；还缺：'
      + missingDiscoveryAnswers(discovery).map((key) => DISCOVERY_QUESTION[key]).join(' / '))
  }
  let raw = input?.candidates
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw) } catch { throw new StudioInputError('candidates 必须是数组，例如 [{"stack":"vanilla","reason":"...","components":["..."]}]') }
  }
  if (!Array.isArray(raw)) throw new StudioInputError('candidates 必须是 1–3 个技术候选的数组')
  if (raw.length < 1 || raw.length > 3) throw new StudioInputError('技术候选请给 1–3 个；通常给 2–3 个有真实取舍的方案')
  const seen = new Set<string>()
  const candidates: StudioStackCandidate[] = raw.map((item: any, index: number) => {
    const prefix = `第 ${index + 1} 个技术候选：`
    if (!item || typeof item !== 'object') throw new StudioInputError(`${prefix}必须是对象 {stack, reason, tradeoff?, components?}`)
    const stackId = String(item.stack ?? item.id ?? '').trim()
    const definition = studioStack(stackId)
    if (!definition) {
      throw new StudioInputError(`${prefix}不支持 ${stackId || '空'}。当前插件可真实搭建并复核的技术栈：${STUDIO_STACKS.map((stack) => stack.id).join(' / ')}；若用户的偏好不在其中，必须如实说明插件边界，不能把未支持的引擎写成可自动落地的选项`)
    }
    if (seen.has(stackId)) throw new StudioInputError(`${prefix}技术栈重复：${stackId}`)
    seen.add(stackId)
    const reason = text(item.reason ?? item.why, `${prefix}reason`, 360)
    const tradeoff = text(item.tradeoff, `${prefix}tradeoff`, 260, false) || definition.tradeoff
    const componentInput = Array.isArray(item.components) ? item.components : text(item.components, `${prefix}components`, 300, false).split(/[、,，;；\n]/)
    const components = componentInput.map((value: unknown) => text(value, `${prefix}components`, 90, false)).filter(Boolean).slice(0, 5)
    return { id: definition.id, label: definition.label, reason, tradeoff, components, recommended: false }
  })
  const recommendedId = String(input?.recommended ?? input?.stack ?? '').trim()
  if (!recommendedId || !seen.has(recommendedId)) {
    throw new StudioInputError('recommended 必须是候选列表中的一个技术栈 id')
  }
  const rationale = text(input?.rationale ?? input?.summary, 'rationale', 600, false)
  for (const candidate of candidates) candidate.recommended = candidate.id === recommendedId
  return { createdAt: now, recommended: recommendedId as StudioStackId, rationale, candidates }
}

export function defaultStudioState(): StudioState {
  return {
    mode: 'studio',
    discovery: null,
    stack: null,
    scaffoldedAt: null,
    scaffoldCommit: null,
    styleChoice: null,
    slices: [],
    activeSliceId: null,
    slicesLockedAt: null,
    gitBaseline: null,
    activeSliceBase: null,
  }
}

export function isStudio(state: WorkflowState): boolean {
  return state.studio?.mode === 'studio'
}

export function activeSliceOf(state: WorkflowState): StudioSlice | null {
  if (!isStudio(state) || !state.studio!.activeSliceId) return null
  return state.studio!.slices.find((slice) => slice.id === state.studio!.activeSliceId) ?? null
}

export function nextPlannedSlice(state: WorkflowState): StudioSlice | null {
  if (!isStudio(state)) return null
  return state.studio!.slices.find((slice) => slice.status === 'planned') ?? null
}

export function allSlicesAccepted(state: WorkflowState): boolean {
  return isStudio(state) && state.studio!.slices.length > 0
    && state.studio!.slices.every((slice) => slice.status === 'accepted')
}

export function sliceStatusLabel(status: StudioSlice['status']): string {
  return {
    planned: '待排期', working: '实现中', review: '待你试玩', accepted: '已验收', rework: '需返工',
  }[status]
}

export const STUDIO_ACCEPTANCE_MARK = '切片验收：通过'

const SAFE_SCENE = /^tests\/scenes\/[A-Za-z0-9][A-Za-z0-9._/-]*\.html$/
const SAFE_MODULE = /^(src\/[A-Za-z0-9_@.-][A-Za-z0-9_@./-]*|tests\/[A-Za-z0-9_@.-][A-Za-z0-9_@./-]*)$/

function text(value: unknown, label: string, max: number, required = true): string {
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string') throw new StudioInputError(`${label}必须是文字`)
  const clean = value.replace(/\r\n/g, '\n').trim()
  if (required && !clean) throw new StudioInputError(`${label}必填`)
  if (clean.length > max) throw new StudioInputError(`${label}请控制在 ${max} 字以内`)
  return clean
}

export class StudioInputError extends Error {
  code: string
  constructor(message: string, code = 'INVALID_STUDIO_INPUT') {
    super(message)
    this.code = code
  }
}

function stringList(value: unknown): string[] {
  if (typeof value === 'string') return value.split(/[\n；;]/).map((item) => item.trim()).filter(Boolean)
  if (Array.isArray(value)) return value.map((item) => typeof item === 'string' ? item.trim() : '').filter(Boolean)
  return []
}

function safeRelative(value: string, label: string, max = 180): string {
  const normalized = value.replaceAll('\\', '/').replace(/^\.\//, '')
  if (!normalized || normalized.length > max || normalized.startsWith('/') || /^[A-Za-z]:\//.test(normalized)
    || normalized.split('/').some((part) => !part || part === '..' || part === '.' || /[\u0000-\u001f]/.test(part))) {
    throw new StudioInputError(`${label}必须是项目内的相对路径，不能包含 .. 或绝对路径`)
  }
  return normalized
}

/** Validate a proposed slice plan. Files do not need to exist until implementation starts. */
export function validateSlicePlan(raw: unknown): Array<Omit<StudioSlice, 'status' | 'workOrderId' | 'rounds' | 'startedAt' | 'submittedAt' | 'acceptedAt' | 'note'>> {
  if (!Array.isArray(raw)) throw new StudioInputError('slices 必须是数组；每个切片包含 title、userStory、playable、change、verify、testScene、testCommands、modules')
  if (raw.length < 3) throw new StudioInputError('至少规划 3 个可独立试玩的切片：一个薄垂直切片建立主循环，其余每个增加一个可感知的玩法价值')
  if (raw.length > 8) throw new StudioInputError('一次最多规划 8 个切片；先交付前 3–5 个，剩下的等真实试玩后追加，避免大爆炸式设计')
  const scenes = new Set<string>()
  const titles = new Set<string>()
  return raw.map((item, index) => {
    const prefix = `第 ${index + 1} 个切片：`
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new StudioInputError(`${prefix}必须是对象`)
    const record = item as Record<string, unknown>
    const title = text(record.title, `${prefix}title`, 80)
    if (titles.has(title)) throw new StudioInputError(`${prefix}title 与前一个切片重复`)
    titles.add(title)
    const userStory = text(record.userStory, `${prefix}userStory`, 300)
    const playable = text(record.playable, `${prefix}playable`, 500)
    const change = text(record.change, `${prefix}change`, 800)
    const verify = stringList(record.verify).map((value) => text(value, `${prefix}verify`, 220))
    if (verify.length < 1 || verify.length > 6) throw new StudioInputError(`${prefix}verify 需要 1–6 条用户能实际操作的验收动作`)
    const testScene = safeRelative(text(record.testScene, `${prefix}testScene`, 180), `${prefix}testScene`)
    if (!SAFE_SCENE.test(testScene)) throw new StudioInputError(`${prefix}testScene 必须位于 tests/scenes/ 下并以 .html 结尾，例如 tests/scenes/inventory.html`)
    if (scenes.has(testScene)) throw new StudioInputError(`${prefix}testScene 与另一个切片重复：每个模块必须有自己的独立交互测试页`)
    scenes.add(testScene)
    const testCommands = text(record.testCommands, `${prefix}testCommands`, 500)
    if (!/npm\s+(?:run\s+)?test|npx\s+vitest/.test(testCommands)) {
      throw new StudioInputError(`${prefix}testCommands 必须以 npm test / npm run test / npx vitest 运行项目里的自动逻辑测试`)
    }
    const modules = stringList(record.modules).map((value) => safeRelative(value, `${prefix}modules`))
    if (modules.length < 1 || modules.length > 8) throw new StudioInputError(`${prefix}modules 需要 1–8 个明确的写入范围`)
    for (const value of modules) {
      if (value === 'src' || value === 'src/' || value === 'tests' || value === 'tests/'
        || !SAFE_MODULE.test(value) || !value.replace(/^src\//, '').replace(/^tests\//, '').split('/').some(Boolean)
        || (!value.includes('/') && !/^src\/[^/]+\.(?:ts|tsx|css|html)$/.test(value))) {
        throw new StudioInputError(`${prefix}modules 的范围太宽泛：写具体模块/目录（如 src/core/inventory）或入口文件，不要只写 src 或 tests`)
      }
    }
    return { id: '', title, userStory, playable, change, verify, testScene, testCommands, modules: [...new Set(modules)] }
  })
}

export function planSlices(startSeq: number, raw: unknown): StudioSlice[] {
  return validateSlicePlan(raw).map((slice, index) => ({
    ...slice,
    id: `S-${String(startSeq + index).padStart(3, '0')}`,
    status: 'planned' as const,
    workOrderId: null,
    rounds: 0,
    startedAt: null,
    submittedAt: null,
    acceptedAt: null,
    note: '',
  }))
}

export function validateStyleFrames(value: FieldValue | undefined): Array<{ label: string; path: string; note: string }> {
  if (!Array.isArray(value)) return []
  return value.map((row) => ({
    label: String(row?.a ?? '').trim(),
    path: String(row?.b ?? '').trim(),
    note: '',
  })).filter((row) => row.label || row.path)
}

export function parseStyleFrameRow(value: FieldValue | undefined): Array<{ label: string; path: string }> {
  if (!Array.isArray(value)) return []
  return value.map((row) => ({
    label: String(row?.a ?? '').trim(),
    path: String(row?.b ?? '').trim(),
  })).filter((row) => row.label || row.path)
}

export function styleFrameImagePath(projectDir: string, value: string): string | null {
  try {
    const rel = safeRelative(value, '风格帧路径')
    if (!/\.(png|jpe?g|webp|gif)$/i.test(rel)) return null
    return `${projectDir.replace(/[\\/]+$/, '')}/${rel}`
  } catch {
    return null
  }
}

/** Fields for the G3/G4 work order generated from one approved slice. */
export function sliceWorkOrderFields(slice: StudioSlice, index: number, total: number, round: number): Record<string, FieldValue> {
  const row = (a: string, b: string) => ({ a, b })
  const verify = slice.verify.length > 0 ? slice.verify : ['按用户故事完成一次核心操作，能看到预期结果']
  const moduleList = slice.modules.map((item) => `\`${item}\``).join('、')
  return {
    workOrderTitle: `[${slice.id}] ${slice.title}${round > 1 ? `（第 ${round} 轮返工）` : ''}`,
    goal: `只交付切片 ${slice.id}（第 ${index + 1}/${total} 个）：${slice.playable}\n用户故事：${slice.userStory}${round > 1 ? `\n上一轮验收未通过：${slice.note || '按用户反馈修复后再验收'}` : ''}`,
    requiredReading: `docs/ARCHITECTURE.md、docs/STYLE.md、docs/SLICES.md 中 ${slice.id} 这一行、docs/TESTING.md、docs/STATUS.md；以及 ${moduleList} 的现有代码与测试。`,
    allowedScope: `只改这些模块/文件：${moduleList}，以及对应测试 ${slice.testScene} 和它使用的 tests/ 下文件；如确需共享接口或新依赖，先停下来向用户说明，不跨到其他切片。\n本切片变化：${slice.change}`,
    outOfScope: `其余切片的玩法与界面、未批准的额外系统、重做已验收模块、正式量产内容、与 ${slice.id} 无关的重构、发布部署。可以移动/拆分本切片模块内部职责，但不能破坏既有公共行为。`,
    teamSplit: `按 docs/TEAM.md 复用最匹配的常驻角色，并把实际子智能体 name 设为角色名：规则/数据→gameplay-engineer 类，界面/渲染→client-engineer 类，工程/构建/独立验收→build-engineer 类；只有新专长才 upsert_team_roles。每名角色只写自己的模块与测试，不共享同一文件；Lead 负责接口约定、审查、整合与最终检查。`,
    acceptance: [
      row(`${slice.id} 的可玩目标做到：${slice.playable}`, `打开 ${slice.testScene} 与正常游戏入口，按人工步骤亲手确认。`),
      ...verify.map((item) => row(`用户可验证：${item}`, '在对应的切片测试场景里真实操作，观察结果与状态回读。')),
      row('已有行为不回退，测试与检查有真实记录', `运行 \`${slice.testCommands}\`、类型检查、正式构建与完整测试，并保存命令和结果。`),
    ],
    checks: `必须真实运行并原样写进报告 checks：\n1. \`${slice.testCommands}\`（本切片自动化逻辑/集成测试）\n2. \`npm test\`（完整回归）\n3. \`npm run typecheck\`\n4. \`npm run build\`\n任何一项失败先修好再重跑；报告只写实际输出/退出码，不写推测。提交前确认 git status 只剩本切片预期源码，并创建独立 commit；不要提交 vite/vitest 缓存。`,
    manualSteps: [
      row(`运行 npm run dev，打开 ${slice.testScene}`, '该切片交互测试页可独立打开，不依赖尚未完成的其他切片；见 docs/TESTING.md 的入口说明。'),
      ...verify.map((item) => row(`按验收动作操作：${item}`, '可重复完成，结果清楚；失败/边界提示可理解。')),
      row('按同样步骤再走一遍，并验证相邻已有切片', '重置/重进后状态正确；相邻模块没有回退。'),
    ],
    stopConditions: `需要新增依赖/引擎、改变已锁定的核心循环或视觉基准、扩大写入范围到其他切片、需要重写他模块，或同一失败修 2 轮仍不通过时，停下来向用户说明并等待决定。不要以“先合并一版”跳过失败测试。`,
  }
}

function packageName(name: string): string {
  const ascii = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32)
  return ascii || 'game-studio-project'
}

function json(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`
}

function runtimeBootstrap(stack: StudioStackId, name: string): string {
  const title = JSON.stringify(name)
  const meta = `GAME_META.name`
  if (stack === 'vanilla') {
    return `import { GAME_META } from '../app/meta'\n\n/** Scaffold baseline only. Replace with the first approved slice's real DOM/Canvas scene. */\nexport function mountPrototype(root: HTMLElement): void {\n  root.innerHTML = '<main class="gw-baseline"><p class="gw-kicker">纯网页 TypeScript + Vite · 可运行基线</p><h1></h1><p class="gw-note">用 S-001 替换为真实玩法。先读 docs/ARCHITECTURE.md 的分层边界。</p></main>'\n  const heading = root.querySelector('h1')\n  if (heading) heading.textContent = GAME_META.name\n}\n`
  }
  if (stack === 'phaser') {
    return `import Phaser from 'phaser'\nimport { GAME_META } from '../app/meta'\n\n/** Scaffold baseline only. Replace with the first approved slice's real scene. */\nexport function mountPrototype(root: HTMLElement): void {\n  root.innerHTML = '<div id="game-root"></div>'\n  new Phaser.Game({\n    type: Phaser.AUTO,\n    parent: 'game-root',\n    width: 960,\n    height: 540,\n    backgroundColor: '#17142a',\n    scene: {\n      create() {\n        const scene = this as Phaser.Scene\n        scene.add.text(48, 42, ${meta}, { color: '#ffffff', fontSize: '38px', fontStyle: 'bold' })\n        scene.add.text(48, 110, '可运行基线 · 用 S-001 替换为真实玩法', { color: '#b8c4ff', fontSize: '22px' })\n        scene.add.text(48, 170, 'F5 重载 · docs/ARCHITECTURE.md 约定模块边界', { color: '#8b93b8', fontSize: '18px' })\n      },\n    },\n  })\n}\n`
  }
  if (stack === 'three') {
    return `import * as THREE from 'three'\nimport { GAME_META } from '../app/meta'\n\n/** Scaffold baseline only. Replace with the first approved slice's real 3D scene. */\nexport function mountPrototype(root: HTMLElement): void {\n  root.innerHTML = '<div id="scene-root"></div>'\n  const container = root.querySelector('#scene-root') as HTMLElement\n  const renderer = new THREE.WebGLRenderer({ antialias: true })\n  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))\n  renderer.setSize(window.innerWidth, window.innerHeight)\n  renderer.setClearColor(0x17142a)\n  container.appendChild(renderer.domElement)\n\n  const scene = new THREE.Scene()\n  const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 100)\n  camera.position.set(2.4, 2.0, 3.2)\n  camera.lookAt(0, 0, 0)\n  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 1.4), new THREE.MeshStandardMaterial({ color: 0x7a5be4, roughness: 0.45 }))\n  mesh.rotation.set(0.3, 0.5, 0)\n  scene.add(mesh)\n  scene.add(new THREE.AmbientLight(0xffffff, 1.3))\n  const light = new THREE.DirectionalLight(0xffffff, 3)\n  light.position.set(3, 4, 5)\n  scene.add(light)\n\n  const label = document.createElement('div')\n  label.textContent = ${meta} + ' · 可运行基线 · 用 S-001 替换为真实玩法'\n  label.style.cssText = 'position:fixed;left:32px;top:28px;color:#ffffff;font:600 24px/1.4 system-ui,sans-serif'\n  container.appendChild(label)\n  renderer.setAnimationLoop(() => {\n    mesh.rotation.y += 0.006\n    renderer.render(scene, camera)\n  })\n}\n`
  }
  return `import { Application, Graphics, Text } from 'pixi.js'\nimport { GAME_META } from '../app/meta'\n\n/** Scaffold baseline only. Replace with the first approved slice's real 2D scene. */\nexport async function mountPrototype(root: HTMLElement): Promise<void> {\n  root.innerHTML = '<div id="scene-root"></div>'\n  const container = root.querySelector('#scene-root') as HTMLElement\n  const app = new Application()\n  await app.init({ background: '#17142a', resizeTo: window })\n  container.appendChild(app.canvas)\n  const panel = new Graphics().roundRect(40, 40, 560, 210, 24).fill({ color: 0x25204d })\n  const title = new Text({ text: GAME_META.name, style: { fill: '#ffffff', fontSize: 34, fontWeight: 'bold' } })\n  title.position.set(64, 68)\n  const note = new Text({ text: '可运行基线 · 用 S-001 替换为真实玩法', style: { fill: '#b8c4ff', fontSize: 20 } })\n  note.position.set(64, 136)\n  app.stage.addChild(panel, title, note)\n}\n`
}

function stackDeps(stack: StudioStackId): { deps: Record<string, string>; devDeps: Record<string, string> } {
  const definition = studioStack(stack)!
  return {
    deps: { ...definition.deps },
    devDeps: { ...definition.devDeps },
  }
}

/** Buildable, testable starter files written by `studio scaffold` at G2. Existing files are preserved. */
export function starterFiles(name: string, stack: StudioStackId): Record<string, string> {
  const definition = studioStack(stack)
  if (!definition) throw new StudioInputError(`未知技术栈：${String(stack)}。可选：${STUDIO_STACKS.map((item) => item.id).join(' / ')}`)
  const deps = stackDeps(stack)
  const slug = packageName(name)
  const isVue = stack === 'vue3'
  return {
    'package.json': json({
      name: slug, private: true, version: '0.0.0', type: 'module',
      scripts: { dev: 'vite --host', typecheck: isVue ? 'vue-tsc --noEmit' : 'tsc --noEmit', test: 'vitest run', build: 'vite build' },
      dependencies: deps.deps,
      devDependencies: { ...deps.devDeps, '@types/node': '^24.0.0', typescript: '^7.1.2', vite: '^8.4.6', vitest: '^5.1.2' },
    }),
    'tsconfig.json': json({
      compilerOptions: {
        target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler',
        lib: ['ES2022', 'DOM', 'DOM.Iterable'], types: ['node', 'vite/client'],
        strict: true, noEmit: true, skipLibCheck: true, isolatedModules: true,
        esModuleInterop: true, resolveJsonModule: true, forceConsistentCasingInFileNames: true,
      },
      include: isVue ? ['src/**/*.ts', 'src/**/*.vue', 'tests', 'vite.config.ts'] : ['src', 'tests', 'vite.config.ts'],
    }),
    'vite.config.ts': isVue
      ? `import { defineConfig } from 'vitest/config'\nimport vue from '@vitejs/plugin-vue'\n\nexport default defineConfig({\n  plugins: [vue()],\n  server: { host: true, port: 5173 },\n  build: { target: 'es2022' },\n  test: { include: ['tests/modules/**/*.test.ts'], environment: 'node' },\n})\n`
      : `import { defineConfig } from 'vitest/config'\n\nexport default defineConfig({\n  server: { host: true, port: 5173 },\n  build: { target: 'es2022' },\n  test: { include: ['tests/modules/**/*.test.ts'], environment: 'node' },\n})\n`,
    '.gitignore': 'node_modules/\ndist/\ncoverage/\n.vite/\n*.tsbuildinfo\n*.log\n.DS_Store\n',
    'index.html': `<!doctype html>\n<html lang="zh-CN">\n  <head>\n    <meta charset="UTF-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n    <title>${name.replace(/[<>&"]/g, '')}</title>\n    <style>html,body{margin:0;min-height:100%;background:#17142a;color:#f4f2ff;font-family:system-ui,sans-serif}#app{min-height:100vh}.gw-baseline{box-sizing:border-box;max-width:720px;margin:0 auto;padding:20vh 28px 40px}.gw-kicker{color:#a99cff;font-size:14px;letter-spacing:.06em}.gw-baseline h1{margin:14px 0 12px;font-size:42px;line-height:1.15}.gw-note{color:#b8c4ff;font-size:16px;line-height:1.7}</style>\n  </head>\n  <body>\n    <div id="app"></div>\n    <script type="module" src="/src/main.ts"></script>\n  </body>\n</html>\n`,
    'src/main.ts': isVue
      ? `import { createApp } from 'vue'\nimport App from './ui/App.vue'\nimport { GAME_META } from './app/meta'\n\ndocument.title = GAME_META.name\ncreateApp(App).mount('#app')\n`
      : `import { GAME_META } from './app/meta'\nimport { mountPrototype } from './platform/bootstrap'\n\nconst root = document.querySelector<HTMLElement>('#app')\nif (!root) throw new Error('missing #app mount point')\ndocument.title = GAME_META.name\nvoid mountPrototype(root)\n`,
    'src/app/meta.ts': `/** Stable metadata only. Gameplay belongs in domain modules, not this file. */\nexport const GAME_META = ${json({ name, stage: 'scaffold' })} as const\n`,
    ...(isVue
      ? {
        'src/env.d.ts': `/// <reference types="vite/client" />\n\ndeclare module '*.vue' {\n  import type { DefineComponent } from 'vue'\n  const component: DefineComponent<Record<string, never>, Record<string, never>, any>\n  export default component\n}\n`,
        'src/ui/App.vue': `<script setup lang="ts">\nimport { ref } from 'vue'\nimport { GAME_META } from '../app/meta'\n\nconst name = ref(GAME_META.name)\n</script>\n\n<template>\n  <main class="baseline">\n    <p class="kicker">Vue 3 + Vite + TypeScript · 可运行基线</p>\n    <h1>{{ name }}</h1>\n    <p class="note">用 S-001 替换为真实玩法。界面只读状态、派发命令；规则留在纯 TypeScript 领域层。</p>\n  </main>\n</template>\n\n<style scoped>\n.baseline { box-sizing: border-box; max-width: 720px; margin: 0 auto; padding: 20vh 28px 40px; }\n.kicker { color: #a99cff; font-size: 14px; letter-spacing: .06em; }\nh1 { margin: 14px 0 12px; font-size: 42px; line-height: 1.15; }\n.note { color: #b8c4ff; font-size: 16px; line-height: 1.7; }\n</style>\n`,
      }
      : { 'src/platform/bootstrap.ts': runtimeBootstrap(stack, name) }),
    'tests/modules/smoke.test.ts': `import { describe, expect, it } from 'vitest'\nimport { GAME_META } from '../../src/app/meta'\n\ndescribe('scaffold baseline', () => {\n  it('loads the game metadata and test runner', () => {\n    expect(GAME_META.name.length).toBeGreaterThan(0)\n    expect(GAME_META.stage).toBe('scaffold')\n  })\n})\n`,
    'tests/scenes/smoke.html': `<!doctype html>\n<html lang="zh-CN"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><title>${name.replace(/[<>&"]/g, '')} · 测试场景基线</title><style>body{margin:0;padding:40px;background:#17142a;color:#f4f2ff;font:16px/1.7 system-ui,sans-serif}a{color:#a99cff}</style></head><body><h1>${name.replace(/[<>&"]/g, '')} · 测试场景基线</h1><p>这个页面只证明 Vite 能独立承载测试场景。真正的玩法验收页由每个切片在 <code>tests/scenes/</code> 下单独创建，互不替代。</p><p><a href="/">回到正常入口</a></p></body></html>\n`,
    'README.md': `# ${name}\n\n由 Game Workflow 工作室模式在 G2 生成的 **${definition.label}** 可运行基线。当前只有占位启动页与测试底座，尚未实现已批准切片的玩法。\n\n## 命令\n\n- \`npm install\` 安装依赖\n- \`npm run dev\` 启动开发服务器（Vite 会打印真实地址）\n- \`npm test\` 运行自动逻辑测试\n- \`npm run typecheck\` 类型检查\n- \`npm run build\` 正式构建到 \`dist/\`\n\n## 测试场景\n\n开发服务器启动后，打开 \`/tests/scenes/<module>.html\` 可单独访问每个切片的交互验收页（例如 \`/tests/scenes/smoke.html\` 是脚手架基线）。切片的验收动作、测试命令和写入边界见 \`docs/SLICES.md\`、\`docs/TESTING.md\` 与当前工作单。\n\n架构与模块边界见 \`docs/ARCHITECTURE.md\`，风格基准见 \`docs/STYLE.md\`。\n`,
  }
}

function studioRows(key: string, label: string, help: string, itemLabels: string[], minItems: number, maxItems: number, required = true): FieldSpec {
  return {
    key, type: 'rows', label, help, required, itemLabels,
    placeholders: itemLabels.map(() => ''), minItems, maxItems,
  }
}

const G2_STUDIO_FIELDS: FieldSpec[] = [
  {
    key: 'sliceGoal', type: 'textarea', label: '游戏目标与反复玩的理由', required: true,
    help: '一句话说清玩家想做什么、为什么愿意再开一局。G2 锁定后不再临场改基础玩法。',
    placeholder: '玩家在____分钟内，为了____反复尝试；赢/输/重开都围绕____。', rows: 2,
  },
  studioRows('timeline', '一局时间线', '按时间写玩家在做什么、面对什么选择；只写首版真正会做的。', ['阶段与时间', '玩家在做什么 / 面对什么选择'], 3, 6),
  {
    key: 'loop', type: 'textarea', label: '核心循环、胜负与重开', required: true,
    help: '写清每轮重复的决策、反馈和结果，以及胜利、失败和重开条件。',
    placeholder: '循环：采集/选择 → 建设/消耗 → 威胁回应 → 结算。\n胜利：____；失败：____；重开：____。', rows: 4,
  },
  {
    key: 'controls', type: 'textarea', label: '操作、规则与初始数值', required: true,
    help: '写确切操作和初始数值，不留 TBD；这些是后续切片实现与验证的依据。',
    placeholder: '操作：____。\n初始数值：生命__，资源__，时间__；规则边界：____。', rows: 3,
  },
  studioRows('firstVersionBudget', '首版内容上限（G6 最多加厚到这里）', '写数字上限；G6 只加内容与表现，不新增机制。', ['内容类别', '首版上限（数字）'], 2, 5),
  {
    key: 'outOfScope', type: 'textarea', label: '明确不做的系统（护栏）', required: true,
    help: '写清首版坚决不做的系统；新想法先进需求池/后续版本，不夹带实现。',
    placeholder: '首版不做：____、____、____。', rows: 2,
  },
  {
    key: 'feedback', type: 'textarea', label: '界面与关键反馈必需项', required: true,
    help: '玩家做决定时必须看到什么信息和反馈；先信息、后装饰。',
    placeholder: 'HUD 必须显示：____。\n关键反馈：____。\n胜负/失败时必须显示：____。', rows: 3,
  },
  {
    key: 'architectureRules', type: 'textarea', label: '架构与测试护栏', required: true,
    help: '业务规则保持纯 TypeScript，引擎/DOM 只放在适配层；每个切片有独立测试场景和自动化逻辑测试。',
    placeholder: 'core 规则不依赖引擎/DOM；content 只放数据；app 负责用例；platform/ui 只做适配。\n每个切片的 tests/scenes/*.html 可独立打开，tests/modules/* 测纯规则与边界。', rows: 2,
  },
  studioRows('acceptance', '整局人工验收', '最终整局要亲手验证的胜利、失败、重开；至少 3 条。', ['人工验收步骤', '期望看到的结果'], 3, 6),
  studioRows('styleFrames', '完整游戏风格帧（2–3 张，由用户看图选定）', '必须是同一游戏的真实完整画面：场景、角色/物件、HUD、明暗与材质都能看出；不是情绪板或单独素材。图片先保存到项目内，每行一个方案。', ['风格方案（名字 + 一句关键差异）', '项目内图片路径，如 docs/style-a.png'], 2, 3),
]

const G2_STUDIO_CHECKS: StageCheck[] = [
  { key: 'paper', label: '核心循环、胜负和重开能用纸笔推演，我知道为什么会赢/输', required: true },
  { key: 'blueprint', label: '技术栈、模块边界、测试策略和 3–8 个垂直切片已经写成可执行蓝图', required: true },
  { key: 'style', label: '我已经亲眼看图并选定一套完整游戏风格帧；不是 AI 口头代选', required: true },
  { key: 'starter', label: '脚手架是生成的可运行基线，依赖已安装，自动测试/类型检查/正式构建可复现', required: true },
  { key: 'noTbd', label: '没有玩家可见规则写“待定”；每个机制都能说明删了会损失什么', required: true },
  { key: 'slices', label: '我确认切片顺序和每片写入边界：一次只交付一个用户可亲手试玩的切片', required: true },
]

/**
 * Stage specs for studio projects. Classic projects keep the original STAGES
 * untouched (including their field schemas, checks and examples).
 */
export function studioStageSpecs(): StageSpec[] {
  const core = studioStack('phaser')
  return STAGES.map((base) => {
    if (base.id === 'G2') {
      return {
        ...base,
        title: '蓝图、风格与切片',
        phase: '设计',
        tagline: '先定画面、技术栈和切片；确认后再写实现',
        summary: '把玩法规则、首版范围和验收写清；从真实完整画面中选定一套风格；确定技术栈、模块边界、测试方式和 3–8 个独立可试玩的垂直切片。G2 结束不再临时改基础玩法、换风格或推翻架构。',
        intro: '这是花小钱防止大返工的一步。你只需要看、选、确认；蓝图、风格帧、脚手架和切片计划由 AI 导演代写与生成。真正写玩法从 G3 开始。',
        youGet: ['一份锁定核心循环、范围和验收的 G2 蓝图', '2–3 张同一游戏的完整风格帧，由你亲自选定一套基准', '可运行、可测试的工程脚手架与 3–8 个独立可试玩的垂直切片计划'],
        forbidden: ['跳过看图选风格，直接开写代码', '在 G2 实现正式玩法或量产素材', '写含糊 TBD 或按旧单时临时扩范围', '一份验收集把全部切片捆绑在一起'],
        tip: '风格由你看图选，不由 AI 代选。切片要小到能单独试玩：先一个最薄的垂直切片建立主循环，之后每个切片只增加一个能感知的玩法价值。',
        artifacts: ['docs/SLICE_SPEC.md', 'docs/ARCHITECTURE.md', 'docs/STYLE.md', 'docs/SLICES.md', 'docs/TESTING.md'],
        fields: G2_STUDIO_FIELDS,
        checks: G2_STUDIO_CHECKS,
      }
    }
    if (base.id === 'G3') {
      return {
        ...base,
        title: '首个垂直切片',
        tagline: '一个能用手玩的最小闭环；不是所有系统的骨架',
        summary: '只实现切片队列 S-001：从真实操作到可观察的结果，能独立打开它的测试场景验收。自动化测试、类型检查和正式构建必须真实通过，改动在一个独立 Git 提交中。',
        intro: 'G2 的蓝图、风格和切片顺序已锁定。AI 导演把 S-001 当成唯一一张工作单，Lead 复用常驻角色在既定模块边界内实现；你打开这一片的独立测试场景亲手验收，通过或要求返工。',
        youGet: ['一个独立可试玩、可重复验收的首个垂直切片', '该切片的逻辑/交互测试、真实命令结果与独立 Git 提交', '相邻模块的回归检查'],
        forbidden: ['提前实现后续切片的功能', '擅换风格、架构或技术栈', '让主智能体独自包揽；或让 AI 代替用户试玩验收', '用测试桩/截图假充真实交互'],
        tip: '首个垂直切片的价值是打通“真实操作 → 状态变化 → 玩家看到结果”的闭环。返工不可怕，范围不能扩散。',
        artifacts: ['docs/SLICES.md', 'docs/TESTING.md', 'docs/ARCHITECTURE.md', 'docs/STYLE.md', 'docs/WORK_ORDER.md'],
        fields: base.fields,
        checks: [
          { key: 'see', label: '我打开了这个切片自己的测试场景，亲手完成核心操作并看到预期结果', required: true },
          { key: 'checks', label: '本切片自动测试、完整 npm test、类型检查与正式构建已真实运行并报告通过', required: true },
          { key: 'commit', label: '本轮改动在独立 Git 提交中，未夹带其他切片或无关重构', required: true },
          { key: 'team', label: '规划智能体复用常驻角色完成实现与整合，报告里有真实团队分工', required: true },
          { key: 'scope', label: '只交付了当前这个切片，没有提前做后续切片', required: true },
          { key: 'played', label: '我亲自验收了这个切片；AI 没有用自动试玩或截图代替我', required: true },
        ],
      }
    }
    if (base.id === 'G4') {
      return {
        ...base,
        title: '逐片迭代可玩切片',
        tagline: '一次一片；每片由你验收或返工',
        summary: '按 G2 锁定的顺序，一次只实现、测试并交付一个垂直切片。每片都有独立测试场景、自动化测试、独立 Git 提交和你亲手验收；通过后才解锁下一片，不通过只返工当前片。',
        intro: '每张工作单只对应一个切片和一轮返工。你验收通过就继续下一片，不符合就当场返工——不把问题留到量产。全部切片验收后才进入整局试玩。',
        youGet: ['一个完整实现、可独立测试并已提交的垂直切片', '自动测试/类型检查/构建证据与独立 Git 提交', '该片用户验收记录和相邻切片回归结果'],
        forbidden: ['同时偷做多个切片', '为通过测试削弱断言或跳过真实命令', '返工时顺手重构其他已验收模块', '在 G4 擅自换风格或新增机制'],
        tip: '每片结束都问：这一片真的独立可玩吗？下一片是否过度拥挤？范围变化先回到切片规格，不要塞进当前返工。',
        artifacts: ['docs/SLICES.md', 'docs/TESTING.md', 'docs/ARCHITECTURE.md', 'docs/STYLE.md', 'docs/WORK_ORDER.md'],
        fields: base.fields,
        checks: [
          { key: 'slice', label: '当前切片已在我的亲手操作下通过它自己的测试场景验收', required: true },
          { key: 'checks', label: '当前切片的自动测试、完整回归、类型检查与正式构建已真实运行并报告通过', required: true },
          { key: 'commit', label: '当前切片/本轮返工有独立 Git 提交，没有夹带无关改动', required: true },
          { key: 'team', label: '规划智能体复用常驻角色完成实现与整合，报告里有真实团队分工', required: true },
          { key: 'scope', label: '只做了当前一个切片或当前返工；没有提前做下一片', required: true },
          { key: 'regression', label: '相邻已验收切片没有回退，完整回归通过', required: true },
        ],
      }
    }
    if (base.id === 'G5') {
      return {
        ...base,
        title: '整局试玩与锁循环',
        tagline: '全部切片验收后，完整玩两轮再拍板',
        summary: '把全部已验收切片连成真实整局，至少进行两轮完整试玩；只修阻断和关键体验问题，最后由用户拍板锁定循环、回炉或停止。',
        youGet: ['至少两轮真实完整试玩记录', '一个由用户拍板的决定：锁定循环进入 G6、回炉继续迭代或暂停', '锁定的机制/数值/风格基线供量产使用'],
        forbidden: ['在存在未验收切片时进入 G5', '让 AI 代替试玩或判断好不好玩', '在 G5 偷加新机制改变锁定范围', '跳过用户拍板进入量产'],
        tip: '只有全部切片验收后你才会看到这一步。锁定前确认完整入口能开启这一局、能结束、能重开，风格与 G2 选择一致。',
        fields: base.fields,
        checks: base.checks,
      }
    }
    if (base.id === 'G6') {
      return {
        ...base,
        title: '内容、美术与打磨量产',
        tagline: '循环与风格已锁定；只批量加内容与表现',
        summary: '在已锁定循环、架构和风格上，完成首版内容预算并替换关键占位美术/音频。按批交付、按批验收；不再重新定义玩法、换风格或重做架构。',
        intro: 'G2 已经选定风格，G5 已经锁定循环。G6 按批次补齐内容和美术，每批有独立工作单、完整回归和你亲手验收；有返工只修本批。',
        youGet: ['在首版预算内可稳定游玩的完整内容', '统一沿用已选风格的真实美术/音频与HUD', '每批自动检查与用户验收记录，未决项清楚'],
        forbidden: ['重新选风格、重写核心循环或架构大爆炸', '一次生成几十个未验收资产', '借量产之名新增机制', '同时在多个批次里改动同一文件'],
        tip: '每批都回到完整游戏里验收，视觉始终对照 G2 选定的风格帧；新的玩法想法进需求池，不混进本批。',
        artifacts: base.artifacts,
        fields: [
          {
            key: 'batchKind', type: 'choice', label: '这一批做哪一步？', required: true,
            help: '按内容补齐 → 美术/音频替换与打磨的顺序推进；每批一张工作单，用户验收归档后再开下一批。',
            options: G6_BATCH_OPTIONS.filter((option) => option.value !== 'styleframe'),
          },
          ...base.fields.slice(1),
        ],
        checks: base.checks.filter((item) => item.key !== 'style').map((item) => (
          item.key === 'mechanism'
            ? { ...item, label: '核心机制与 G2 选定的风格基准保持冻结，没有借量产之名换风格、新增机制或大重构' }
            : item.key === 'art' ? { ...item, label: '关键资产与音效沿用已选风格按批次替换，占位已清零或明确延期' } : item
        )),
      }
    }
    if (base.id === 'G7') {
      return {
        ...base,
        title: '加固、打包与发布',
        tagline: '只修阻断，不换风格；在目标环境亲手验收',
        summary: '冻结范围，只修跨切片回归、性能/兼容性等 P0/P1 阻断，产出可复现的正式构建与交付说明；用户在目标环境亲手验收后发布。',
        youGet: ['可复现的正式构建与明确版本/已知限制', '跨切片回归、性能/兼容性证据与独立修复提交', '用户在目标环境的亲手试玩/发布确认'],
        forbidden: ['加功能、加内容或重做数值', '借发布名义做视觉改版', '新增玩法来掩盖不稳定', '未经用户同意发布或扩范围'],
        tip: '发布前对照 G2 选定风格与 G5 锁定循环做一次真实整局验收；任何不阻断发布的问题记录进已知限制或需求池。',
        fields: base.fields,
        checks: [
          ...base.checks.filter((item) => item.key !== 'target'),
          { key: 'target', label: '用户在目标环境亲手完整试玩/使用发布构建通过（含重开或刷新），不是 AI 代验', required: true },
        ],
      }
    }
    return base
  })
}

export function studioStageSpec(stageId: string): StageSpec {
  return studioStageSpecs().find((spec) => spec.id === stageId) ?? STAGE_BY_ID[stageId]
}

/** Human/agent instructions tailored to the default studio flow (classic mode keeps PROMPTS). */
export function studioStagePrompt(stageId: string, state: WorkflowState): string {
  const slice = activeSliceOf(state)
  const total = state.studio?.slices.length ?? 0
  const index = slice ? state.studio!.slices.findIndex((item) => item.id === slice.id) + 1 : 0
  if (stageId === 'G1') {
    return `你是这间小游戏工作室的导演/制作人。G1 只做产品方向，不写代码、不选框架。\n- 先读 docs/STATUS.md 和右侧现有信息，一次只问一个最有影响的选择；主动用 game_reference_search 找 2–3 张真实参考画面/视频，用 Markdown 图片给出，参考只帮助表达感觉，不照抄。\n- 用 game_workflow update_fields（fields_json）把用户的回答代写成可修改草案。字段齐后用 game_owner_decision pass_gate 请用户确认；不要替用户拍板。\n- 不要在 G1 过早承诺实现细节；把“我想玩什么、为什么反复玩、可观察的赢/输或目标、第一版边界”谈清。`
  }
  if (stageId === 'G2') {
    return `你是工作室导演兼技术负责人。G2 交付一份**可开发蓝图**，不是代码实现：\n1. 读 docs/STATUS.md、当前字段、蓝图和已有代码（若有）。用 update_fields 补齐核心循环、单局目标、操作、范围与验收；G2 结束后不再回头讨论基础玩法。\n2. 用 game_reference_search 和可用图片能力生成 2–3 张**同一游戏的完整画面风格帧**（有场景、角色/物件、HUD，能看出明暗与材质），不是模糊情绪板。保存到项目相对路径并写进 styleFrames，每行 {a: 风格名/一句差异, b: 图片相对路径}。用户必须真的看图选择：在助手回复里用 Markdown 图片嵌入这些本地文件，再调用 game_owner_decision choose_style，由用户选一个基准；不要口头说“用户选了”。\n3. 用 studio（fields_json 为 JSON）选择并生成脚手架：{"op":"scaffold","stack":"phaser|three|pixi","reason":"为什么适合这个游戏和团队，说明取舍"}。如字段不全先用 update_fields；不得手写脚手架冒充生成。之后可安装依赖并跑 typecheck/build/test。\n4. 从 G3 开始按**3–8 个可独立试玩的切片**规划，用 studio {"op":"plan_slices","slices":[...]}。第一个必须是最薄的垂直切片：从启动到一次核心操作和可观察反馈/结果，能立刻亲手试玩；不要先做一堆系统最后拼起来。后续每个切片只增加一个用户可感知价值，3–5 个足够先做出首版；每片写 userStory/playable/change/verify[]/testScene（tests/scenes/ 下独立 .html）/testCommands（npm test 跑该模块逻辑）/modules（具体写入边界）。避免同一文件跨切片并行；共享接口/核心状态在首片或最先需要的切片定义并测试。\n5. 用 update_fields 写清测试与范围，把上述切片事实同步写进 fields。调用 game_owner_decision pass_gate 请用户确认整份 G2 蓝图、风格和切片顺序。不要用普通 update_fields 修改切片队列或脚手架。`
  }
  if (stageId === 'G3' || stageId === 'G4') {
    return `你是工作室 Lead，当前只做切片 ${slice?.id ?? '（尚未生成，先运行 studio plan 或请用户重新规划）'}${slice ? `（${index}/${total}）「${slice.title}」` : ''}，不要顺手做其他切片。\n- 先读 docs/ARCHITECTURE.md、docs/STYLE.md、docs/TESTING.md、docs/SLICES.md 对应行、docs/STATUS.md 与当前工作单。复用 docs/TEAM.md 里匹配的常驻角色；把实际子智能体 name 设为角色名（同类第二实例加 -2），description 写这一轮任务；只在根会话开启 Team 时用任务板并维护 in_progress/completed。\n- 本切片只改工作单 allowedScope 的模块与它自己的测试场景；不允许为了省事重写其他模块，也不能跳过测试重构。开始前用 studio {"op":"checkpoint"} 或直接开始实现；按模块拆子任务，Lead 先定共享接口/数据形状，各角色写入范围不重叠，再分波开发与审查。\n- 编码期间按 docs/TESTING.md：为纯规则写自动测试，为切片做独立交互测试场景。完整实现后真实运行本切片命令、完整 npm test、npm run typecheck、npm run build；失败先修、不要降低断言或跳过。最后检查 git diff 只含预期模块与测试，提交一个独立 commit（docs/ 和插件状态可单独一并提交）；再由 game_workflow submit_report 写清结果、实际 checks 原文、风险、team_summary。\n- 提交报告后请用户亲手试玩 tests/scenes 中该切片。${stageId === 'G3' ? 'G3 用 game_owner_decision pass_gate 确认过门并同时验收首个切片。' : 'G4 的每一片先用 game_owner_decision slice_decision 由用户选择通过/返工/稍后决定；不要直接 pass_gate，除非全部切片已通过。'} 若用户指出缺陷或测试失败，直接登记修改再返工，不把问题留到 G6。`
  }
  if (stageId === 'G5') {
    return 'G5 是整局试玩与锁循环。你只整理用户真实试玩记录、具体观察与待改进项，不替用户判断好不好玩。至少请用户完成两轮真实整局试玩；多问具体操作与感受。最后由 game_owner_decision playtest_decision 让用户选择锁定、回炉或停止，AI 不能代选。锁定前确认所有切片已验收、整局入口仍可启动。'
  }
  if (stageId === 'G6') {
    return 'G6 是在已锁定循环和风格上做内容/美术量产与打磨，不再重新定义基础玩法或换风格。每轮只做一个内容或打磨批次，复用已验收模块、docs/STYLE.md 和风格基准，新增数据/场景/UI 尽量不改核心规则。每批都要保持完整测试、正式构建和回归通过，由用户验收；不得重新打开架构大爆炸或无故重写已验证模块。风格已在 G2 锁定，无需再选风格帧。'
  }
  return 'G7 是加固与发布：先读 docs/STATUS.md、docs/RELEASE_CHECKLIST.md、docs/ARCHITECTURE.md 与真实包配置。补齐跨切片回归、构建/发布检查、移动目标平台真实环境验证和未决风险；禁止新增玩法来掩盖不稳定。每个问题有复现、根因、修复与回归；修复提交独立 commit，由用户最终在主页确认发布。'
}

export function studioUpdateSummary(view: ProjectView): string {
  return `核心循环已锁定，切片共 ${view.studio?.slices.length ?? 0} 个，当前 ${view.currentTitle}`
}
