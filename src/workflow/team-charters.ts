/**
 * 常驻子智能体的角色章程与分层边界生成器。
 *
 * 本模块只依赖 TeamRole 契约与普通的项目参数（项目名、技术栈、领域/功能），
 * 不读取项目状态、不写文件，也不依赖 service/docs/contract 以外的任何东西。
 * 接线方负责把返回的 Markdown 写入 docs/TEAM_PROMPTS.md、
 * docs/team-prompts/<name>.md 与 docs/ARCHITECTURE_LAYERS.md。
 *
 * 设计目标：规范但不束缚手脚。角色在自己的层和写入范围内自主决策；
 * 只有跨层、契约、玩家口味、破坏性改动才需要先向 Lead 报备。
 */

import type { TeamRole } from '../shared/contract'

export type ArchitectureLayerId =
  | 'contract'
  | 'domain'
  | 'application'
  | 'platform'
  | 'ui'
  | 'content'
  | 'assets'
  | 'tests'
  | 'build'

export interface ArchitectureLayer {
  id: ArchitectureLayerId
  /** 中文层名，给新手和子智能体看的协作语言。 */
  title: string
  /** 这一层负责什么。 */
  responsibility: string
  /** 典型目录/文件/内容，帮助落到真实项目结构。 */
  examples: string[]
  /** 允许依赖的层；空数组表示不依赖任何业务层。 */
  allowedToDependOn: ArchitectureLayerId[]
  /** 这一层不负责什么，防止越界和重复实现。 */
  notResponsibleFor: string[]
}

/**
 * 通用分层模型：契约 → 规则 → 应用 → 平台/界面，另有内容、资产、测试与构建。
 *
 * 这不是企业级 DDD 模板，也不要求 2D Web、3D 或引擎小游戏照搬目录；
 * 它只约定“谁依赖谁”和“谁负责写什么”。小项目可以合并目录或暂缺某层，
 * 但不要打破依赖方向（规则不依赖 UI/引擎，内容只放数据）。
 */
export const ARCHITECTURE_LAYERS: ArchitectureLayer[] = [
  {
    id: 'contract',
    title: '共享契约与类型',
    responsibility: '定义跨层共享的数据形状、接口/端口和常量约定，是各层唯一的公共语言；只放约定，不放流程与规则实现。',
    examples: ['src/shared/**、src/contracts/**、src/types/**', '共享接口/端口定义、枚举、数据结构、schema'],
    allowedToDependOn: [],
    notResponsibleFor: ['玩法规则与流程决策', '渲染/输入/存档/网络实现', '具体内容数值与文案'],
  },
  {
    id: 'domain',
    title: '玩法规则核心',
    responsibility: '纯玩法规则核心：状态机、计算、约束、判定与结算；不依赖引擎节点、DOM、网络、存档，给定相同输入得到相同结果，可脱离界面在 Node 中单测。',
    examples: ['src/core/**、src/domain/**、src/rules/**、src/gameplay/**', '背包容量、伤害公式、回合判定、经济与成长规则'],
    allowedToDependOn: ['contract'],
    notResponsibleFor: ['界面展示、动画与输入监听', '引擎节点/场景/存档/网络 I/O', '内容数值本身（放 content，由应用传入）'],
  },
  {
    id: 'application',
    title: '应用流程与系统编排',
    responsibility: '应用流程与系统编排：把规则、内容与平台能力组装成可玩的流程（开局、回合、场景切换、结算、存档时机），通过接口协调各层。',
    examples: ['src/app/**、src/systems/**、src/flow/**、src/services/**', '对局流程、关卡推进、系统装配、依赖注入与存档时机'],
    allowedToDependOn: ['contract', 'domain', 'content', 'platform'],
    notResponsibleFor: ['凭空实现规则（调用 domain）', '直接操作引擎节点或 DOM', '复制平台/UI 的实现细节'],
  },
  {
    id: 'platform',
    title: '平台与引擎适配',
    responsibility: '平台与引擎适配：把引擎、DOM、输入、渲染、音频、存档、网络等能力封装成薄适配器，实现契约中声明的接口，供应用调用。',
    examples: ['src/platform/**、src/engine/**、src/input/**、src/save/**、src/network/**', 'Phaser/Pixi/Three 封装、引擎场景转发、输入映射、本地存档、资源加载'],
    allowedToDependOn: ['contract'],
    notResponsibleFor: ['玩法规则、数值判定与流程决策', '界面信息架构与文案', '在适配器里隐藏业务逻辑'],
  },
  {
    id: 'ui',
    title: '表现与界面',
    responsibility: '表现与界面：HUD、菜单、结算、提示与视觉/听觉反馈；把应用层给出的状态映射成玩家看得懂、点得动的界面，并把玩家操作转成应用层命令。',
    examples: ['src/ui/**、src/view/**、src/hud/**、src/components/**', 'HUD、菜单、弹窗、结算页、按钮、提示与屏幕反馈'],
    allowedToDependOn: ['contract', 'application', 'content', 'assets'],
    notResponsibleFor: ['持有规则真相或自己计算伤害/胜负', '直接读写存档、网络或引擎底层状态', '越级修改 domain/platform 实现'],
  },
  {
    id: 'content',
    title: '内容与数值数据',
    responsibility: '内容与数值数据：关卡、道具、敌人、数值表、文案、剧情、平衡与配置；数据驱动，改内容尽量不改代码。',
    examples: ['src/data/**、content/**、config/**、levels/**', 'JSON/CSV/TS 配置表、关卡定义、对话与文案、平衡参数'],
    allowedToDependOn: ['contract'],
    notResponsibleFor: ['流程控制、条件逻辑与计算公式', '导入引擎/UI/平台模块', '把规则写死在数据文件里'],
  },
  {
    id: 'assets',
    title: '美术与音频资产',
    responsibility: '美术与音频资产：贴图、模型、动画、图标、字体、音效与音乐等真实资源，按风格基准与命名约定交付。',
    examples: ['assets/**、public/assets/**、art/**、audio/**', '角色/场景/道具贴图、3D 模型、动画、UI 图标、音效与音乐'],
    allowedToDependOn: [],
    notResponsibleFor: ['业务代码与规则逻辑', '界面布局与交互流程', '伪造预览或未获授权的素材'],
  },
  {
    id: 'tests',
    title: '测试与验收场景',
    responsibility: '测试与验收场景：单元/集成/回归测试、可玩验收场景与复现用例；用真实证据证明行为正确，并守住已验收结果。',
    examples: ['tests/**、test/**、tests/scenes/**、**/*.test.ts', '规则单测、集成测试、可复现的交互验收场景、缺陷回归用例'],
    allowedToDependOn: ['contract', 'domain', 'application', 'platform', 'ui', 'content', 'assets'],
    notResponsibleFor: ['修改产品逻辑来让测试通过', '伪造测试结论或删除失败断言', '越界修复业务 bug（交回对应层/Lead）'],
  },
  {
    id: 'build',
    title: '构建与工程工具',
    responsibility: '构建与工程工具：工程配置、依赖、脚手架、构建/打包脚本、类型检查、lint、CI 与发布工具链；让项目可重复地安装、检查、构建和运行。',
    examples: ['package.json、tsconfig.json、vite.config.*、scripts/**、build/**', '构建/打包脚本、类型检查与 lint、测试运行器配置、CI 与发布脚本'],
    allowedToDependOn: [],
    notResponsibleFor: ['运行时玩法规则与内容数据', '界面实现与美术资产', '为过检查而放宽规则或绕过错误'],
  },
]

/** 每个角色都有的写入范围，绝不进入角色层推断。 */
export const TEAM_PROMPTS_DIR = 'docs/team-prompts'
export const TEAM_PROMPTS_INDEX_PATH = 'docs/TEAM_PROMPTS.md'
export const ARCHITECTURE_GUIDE_PATH = 'docs/ARCHITECTURE_LAYERS.md'

export function layerById(id: ArchitectureLayerId): ArchitectureLayer {
  const layer = ARCHITECTURE_LAYERS.find((candidate) => candidate.id === id)
  if (!layer) throw new Error(`未知架构层：${String(id)}`)
  return layer
}

const ALL_LAYER_IDS: ArchitectureLayerId[] = ARCHITECTURE_LAYERS.map((layer) => layer.id)
const LAYER_SHORT: Record<ArchitectureLayerId, string> = {
  contract: '契约',
  domain: '规则',
  application: '应用',
  platform: '平台',
  ui: '界面',
  content: '内容',
  assets: '资产',
  tests: '测试',
  build: '构建',
}

const ALL_SOURCE_LAYER_IDS: ArchitectureLayerId[] = [
  'contract', 'domain', 'application', 'platform', 'ui', 'content', 'assets',
]

export type RoleInferenceSource = 'layers' | 'scope-only' | 'fallback'

/** 从 owns 文本推断出的角色边界，是章程和文档的唯一数据来源。 */
export interface RoleBoundary {
  roleName: string
  /** 根据 owns 路径/关键词推断的主要拥有层（规范顺序、去重）。 */
  ownedLayers: ArchitectureLayerId[]
  /** 其余层：可读、可调用，但默认不直接改。 */
  readOnlyLayers: ArchitectureLayerId[]
  /** 未经协调禁止直接改写的层（等于 readOnlyLayers，单独命名便于读者理解）。 */
  forbiddenLayers: ArchitectureLayerId[]
  /** 从 owns 文本里识别出的路径/目录/文件（已忽略“不写/不改”等排除句）。 */
  writeScopes: string[]
  /** 推断信号，例如 path:src/core、keyword:玩法，便于调试与测试。 */
  signals: string[]
  /** layers=从路径或关键词得到层；scope-only=只有范围但没有层；fallback=owns 无有效信息。 */
  source: RoleInferenceSource
}

/** 兼容完整 TeamRole，也允许只传 owns 等部分字段（空角色也可安全生成）。 */
export type RoleLike = Partial<TeamRole>

export interface CharterContext {
  projectName?: string
  stack?: string
  /** 当前常驻角色编制；用于索引、所有权矩阵和跨角色说明。 */
  roles?: RoleLike[]
  /** 可选：项目领域/玩法系统（如“背包、战斗、经济”）。 */
  domains?: string[] | string
  /** 可选：当前功能/切片重点（如“第一关可玩闭环”）。 */
  features?: string[] | string
}

/* -------------------------------------------------------------------------- */
/* 文本与表格小工具                                                             */
/* -------------------------------------------------------------------------- */

const clean = (value: unknown): string => {
  if (value == null) return ''
  return String(value).replace(/\r\n?/g, '\n').trim()
}

const cleanName = (value: unknown): string => clean(value).replace(/`/g, "'").replace(/\s+/g, ' ')

const withoutTrailingPunctuation = (text: string): string => {
  const trimmed = text.trim()
  return /[。！？.!?：:；;，,、）)】」》]$/.test(trimmed) ? trimmed : `${trimmed}。`
}

const toList = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value.map((item) => clean(item)).filter(Boolean)
  }
  if (typeof value === 'string') {
    return value.split(/[、,，;；\n\r]+/).map((item) => item.trim()).filter(Boolean)
  }
  return []
}

const inlineCode = (value: unknown): string => {
  const text = clean(value).replace(/`/g, "'").replace(/\n+/g, ' ')
  return text ? `\`${text}\`` : '—'
}

const tableCell = (value: unknown): string => {
  const text = clean(value)
  if (!text) return '—'
  return text.replace(/\|/g, '\\|').replace(/\n/g, '<br>')
}

const table = (headers: string[], rows: string[][], placeholder?: string): string => {
  const lines = [
    `| ${headers.join(' | ')} |`,
    `| ${headers.map(() => '---').join(' | ')} |`,
    ...(rows.length > 0
      ? rows.map((row) => `| ${row.join(' | ')} |`)
      : [placeholder ? `| ${placeholder} |` : '']).filter(Boolean),
  ]
  return lines.join('\n')
}

const roleCell = (role: RoleLike): string => {
  const title = clean(role.title)
  const name = cleanName(role.name)
  if (!title && !name) return '未命名角色'
  if (title && name) return `**${title}**（\`${name}\`）`
  if (title) return `**${title}**`
  return `\`${name}\``
}

const layerTitles = (ids: ArchitectureLayerId[]): string =>
  ids.map((id) => layerById(id).title).join('、')

const layerTitlesWithIds = (ids: ArchitectureLayerId[]): string =>
  ids.map((id) => `${layerById(id).title}（${id}）`).join('、')

const normalizeRoles = (value: unknown): RoleLike[] => {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is RoleLike => Boolean(item) && typeof item === 'object')
}

/* -------------------------------------------------------------------------- */
/* 路径安全                                                                     */
/* -------------------------------------------------------------------------- */

/** 把任意角色名清洗成安全的文件名片段：只留小写字母、数字、连字符。 */
export function safeRoleSlug(name: unknown): string {
  const raw = clean(name).normalize('NFKC').toLowerCase()
  let slug = raw
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
  if (!slug) slug = 'role'
  if (!/^[a-z]/.test(slug)) slug = `role-${slug}`
  slug = slug.slice(0, 48).replace(/-+$/g, '')
  return slug || 'role'
}

/**
 * 角色章程的项目内路径，例如 docs/team-prompts/gameplay-core.md。
 * 名字先清洗，再拼接固定前缀；任何 `../`、绝对路径、反斜杠或中文名
 * 都不会逃出 docs/team-prompts/。
 */
export function charterPath(name: string): string {
  return `${TEAM_PROMPTS_DIR}/${safeRoleSlug(name)}.md`
}

/* -------------------------------------------------------------------------- */
/* owns → 层/范围推断                                                           */
/* -------------------------------------------------------------------------- */

// “不写/不改/不负责……”之后的排除内容不参与正向推断，避免把禁区当成职责。
const NEGATION_BREAK = /(不写死|不要写死|不硬编码|不直接改|不写(?!死)|不改(?!坏)|不动|不碰|不负责|不拥有|不参与|不维护|禁止|不得|不包括|不含|除外|除了|而非|而不是)/

function positiveScopeText(owns: string): string {
  return owns
    .split(/[，,。；;！!\n\r]/)
    .map((clause) => {
      const match = clause.match(NEGATION_BREAK)
      if (!match || match.index === undefined) return clause
      return clause.slice(0, match.index)
    })
    .join(' ')
}

const BARE_ROOTS = new Set([
  'src', 'app', 'core', 'domain', 'gameplay', 'rule', 'rules', 'ui', 'view', 'views', 'hud', 'shared',
  'contract', 'contracts', 'types', 'content', 'data', 'config', 'configs', 'level', 'levels', 'assets',
  'audio', 'art', 'test', 'tests', 'build', 'script', 'scripts', 'tool', 'tools', 'docs', 'public',
  'platform', 'engine', 'system', 'systems', 'service', 'services', 'style', 'styles', 'component',
  'components', 'client', 'frontend', 'scene', 'scenes',
])

const KNOWN_EXT = /\.(?:[cm]?[jt]sx?|jsonc?|html?|css|scss|sass|less|mdx?|ya?ml|toml|gd|cs|tscn|tres|unity|prefab|asset|png|jpe?g|webp|svg|gif|ico|bmp|avif|wav|mp3|ogg|flac|m4a|ttf|otf|woff2?|glb|gltf|fbx|obj|glsl|vert|frag|shader|txt|csv|xml|lock)$/i
const CONFIG_BASENAMES = /^(?:dockerfile|makefile|\.gitignore|\.npmrc|\.editorconfig)$/i

// 路径 token：带斜杠的路径、带已知扩展名的文件、或独立出现的常见根目录词。
const PATH_TOKEN_RE = /(?:[A-Za-z0-9_@.~-]+\/)+[A-Za-z0-9_@.*~-]*|[A-Za-z0-9_@~*-]+(?:\.[A-Za-z0-9_-]+)+|(?<![A-Za-z0-9_/-])(?:src|app|core|domain|gameplay|rules?|ui|view|views|hud|shared|contracts?|types|content|data|configs?|levels?|assets|audio|art|tests?|build|scripts?|tools|docs|public|platform|engine|systems?|services?|styles?|components?|client|frontend|scenes?)(?![A-Za-z0-9_/-])/gi

function isScopeToken(token: string): boolean {
  if (token.includes('/')) return true
  if (KNOWN_EXT.test(token) || CONFIG_BASENAMES.test(token)) return true
  return BARE_ROOTS.has(token.toLowerCase())
}

function extractWriteScopes(text: string): string[] {
  const scopes: string[] = []
  const seen = new Set<string>()
  const matches = text.match(PATH_TOKEN_RE) ?? []
  for (const raw of matches) {
    let token = raw.replace(/[.,;:!?]+$/g, '').replace(/^\.\//, '')
    token = token.replace(/^\.\.\//, '')
    if (!token || !isScopeToken(token)) continue
    const key = token.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    scopes.push(token)
  }
  return scopes
}

const DIR_LAYERS: Array<[ArchitectureLayerId, Set<string>]> = [
  ['tests', new Set(['__tests__', 'test', 'tests', 'spec', 'specs', 'e2e'])],
  ['build', new Set(['build', 'scripts', 'tools', 'tooling', 'ci', '.github', '.githooks'])],
  ['contract', new Set(['shared', 'contract', 'contracts', 'types'])],
  ['domain', new Set(['core', 'domain', 'domains', 'rules', 'rule', 'gameplay', 'logic', 'combat', 'inventory'])],
  ['application', new Set(['app', 'apps', 'application', 'systems', 'system', 'flow', 'flows', 'usecases', 'use-cases', 'services', 'service', 'sessions', 'session'])],
  ['platform', new Set(['platform', 'platforms', 'engine', 'engines', 'adapter', 'adapters', 'infra', 'infrastructure', 'input', 'inputs', 'render', 'rendering', 'renderer', 'save', 'saves', 'storage', 'persistence', 'network', 'net', 'audio', 'sdk', 'bridge', 'native', 'dom', 'scene', 'scenes'])],
  ['ui', new Set(['ui', 'view', 'views', 'hud', 'huds', 'menu', 'menus', 'screen', 'screens', 'components', 'component', 'widgets', 'widget', 'styles', 'style', 'presentation', 'pages', 'page', 'panels', 'panel', 'overlays', 'overlay', 'client', 'frontend'])],
  ['content', new Set(['data', 'content', 'contents', 'config', 'configs', 'levels', 'level', 'maps', 'map', 'dialogues', 'dialogue', 'story', 'stories', 'quests', 'quest', 'balance', 'tuning', 'locales', 'locale', 'i18n', 'texts'])],
]

const ASSET_ROOTS = new Set(['assets', 'art', 'public', 'static', 'fonts', 'textures', 'sprites', 'animations', 'models', 'audio'])
const ASSET_SEGMENTS = new Set(['assets', 'art', 'fonts', 'textures', 'sprites', 'animations'])
const ASSET_EXT = /\.(?:png|jpe?g|webp|gif|svg|ico|bmp|avif|glb|gltf|fbx|obj|exr|hdr|wav|mp3|ogg|flac|m4a|ttf|otf|woff2?|atlas|anim)$/i
const BUILD_FILE = /^(?:package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|package-lock\.json|yarn\.lock|tsconfig(?:[\w.-]*)?\.json|[\w.-]+\.config\.[cm]?[jt]s|[\w.-]+\.config\.json|dockerfile|makefile|\.gitignore|\.npmrc|\.editorconfig|\.prettierrc(?:[\w.-]*)?|eslint\.config\.[cm]?[jt]s)$/i
const CONTENT_EXT = /\.(?:json|jsonc|csv|ya?ml)$/i
const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/

function layersForDir(segment: string): ArchitectureLayerId[] {
  const key = segment.toLowerCase()
  for (const [layer, dirs] of DIR_LAYERS) {
    if (dirs.has(key)) return [layer]
  }
  return []
}

function classifyScopeToken(raw: string): ArchitectureLayerId[] {
  const token = raw.toLowerCase().replace(/^\.\//, '').replace(/^\.\.\//, '')
  const rawSegments = token.split('/').filter((segment) => segment && segment !== '.' && segment !== '..' && segment !== '**')
  const segments = rawSegments
    .map((segment) => segment.replace(/^\*+/, '').replace(/\*+$/g, ''))
    .filter(Boolean)
  if (segments.length === 0) return []
  const first = segments[0]
  const base = (segments[segments.length - 1] ?? '').replace(/\.+$/g, '')

  // 测试路径优先：tests/scenes/*.html、src/**/__tests__ 等都属于 tests。
  const joined = segments.join('/')
  if (/(^|\/)(__tests__|tests?|specs?|e2e)(\/|$)/.test(joined) || TEST_FILE.test(base)) return ['tests']

  // owns 直接写 src 或 src/**：视为拥有 src 下的全部产品层，测试与构建仍不自动归入。
  if (segments.length === 1 && first === 'src') return [...ALL_SOURCE_LAYER_IDS]
  if (first === 'src' && segments.every((segment) => segment === 'src')) return [...ALL_SOURCE_LAYER_IDS]

  const hasSrc = first === 'src'
  const layerRoot = hasSrc ? segments[1] ?? '' : first

  // 构建配置文件优先于其内容扩展名（如 vite.config.ts、tsconfig.json）。
  if (BUILD_FILE.test(base) || DIR_LAYERS.find(([layer]) => layer === 'build')?.[1].has(layerRoot)) {
    return ['build']
  }

  // 资源先于规则/平台判断：src/audio 是平台适配，audio/ 或 assets/audio 才是资产。
  if (hasSrc && layerRoot === 'audio') return ['platform']
  const assetRoots = hasSrc ? new Set(['assets', 'art']) : ASSET_ROOTS
  if (assetRoots.has(layerRoot) || segments.slice(1).some((segment) => ASSET_SEGMENTS.has(segment)) || ASSET_EXT.test(base)) {
    return ['assets']
  }

  // 先看目录根（src 的下一级，否则第一级），再看更深的首个已知层目录。
  const rootLayers = layersForDir(layerRoot)
  if (rootLayers.length) return rootLayers
  const deeper = segments.slice(hasSrc ? 2 : 1)
  for (const segment of deeper) {
    const found = layersForDir(segment)
    if (found.length) return found
  }

  if (CONTENT_EXT.test(base)) return ['content']
  return []
}

const neverMask = /(?!)/g

// 关键词会互相“串味”：工程配置不该算内容配置，数据模型不该算美术模型等。
const KEYWORD_MASKS: Partial<Record<ArchitectureLayerId, RegExp>> = {
  domain: /工程规则|构建规则|打包规则|发布规则|测试规则|代码规范|编码规范|设计规范/g,
  content: /数据模型|领域模型|规则模型|工程配置|构建配置|打包配置|发布配置|测试配置|测试数据|脚手架|依赖配置/g,
  assets: /数据模型|领域模型|规则模型/g,
  ui: /接口契约|共享接口/g,
}

const KEYWORD_RULES: Record<ArchitectureLayerId, RegExp> = {
  contract: /契约|共享类型|公共类型|类型定义|接口定义|共享接口|数据模型|schema|协议/gi,
  domain: /玩法|规则|状态机|公式|判定|核心逻辑|战斗逻辑|领域模型|求解|寻路|combat|gameplay|domain/gi,
  application: /应用层|用例|流程编排|游戏流程|局内流程|回合流程|主循环|状态切换|场景切换|关卡流程|系统集成|编排|调度|game loop|usecase/gi,
  platform: /平台适配|引擎适配|适配层|适配器|引擎接口|输入处理|输入|渲染|存档|网络|本地存储|资源加载|phaser|pixi|three\.?js|webgl|canvas|dom|音频播放|音频集成|platform|engine/gi,
  ui: /界面|hud|菜单|按钮|面板|弹窗|提示框|交互反馈|视觉表现|动效|客户端表现|前端表现|文字排版|血条|反馈表现|\bui\b/gi,
  content: /内容数据|内容配置|数值|配置表|配置数据|关卡数据|关卡配置|地图数据|文案|剧情|对话|台词|平衡|规则数据|数据表|数据驱动|内容|配置|数据|level design/gi,
  assets: /美术|素材|贴图|模型|立绘|图标|音效|音乐|配乐|资产|美术资源|动画资源|sprites?|textures?|audio|assets/gi,
  tests: /测试|验收场景|验收用例|回归|质量保障|\bqa\b|复现|\btest\b/gi,
  build: /构建|打包|工程配置|脚手架|工具链|工程化|类型检查|代码检查|\blint\b|\bci\b|构建脚本|发布脚本|工具脚本|依赖管理/gi,
}

function keywordLayersIn(text: string): { layers: ArchitectureLayerId[]; signals: string[] } {
  const lower = text.toLowerCase()
  const layers: ArchitectureLayerId[] = []
  const signals: string[] = []
  for (const layer of ARCHITECTURE_LAYERS) {
    const masked = lower.replace(KEYWORD_MASKS[layer.id] ?? neverMask, ' ')
    const matches = masked.match(KEYWORD_RULES[layer.id])
    if (matches && matches.length > 0) {
      layers.push(layer.id)
      for (const term of matches.slice(0, 3)) signals.push(`keyword:${term}`)
    }
  }
  return { layers, signals }
}

function canonicalLayers(ids: ArchitectureLayerId[]): ArchitectureLayerId[] {
  const wanted = new Set(ids)
  return ALL_LAYER_IDS.filter((id) => wanted.has(id))
}

/**
 * 推断角色主要拥有层（按 ARCHITECTURE_LAYERS 顺序去重）。
 *
 * 路径优先：owns 里出现可识别的目录/文件时只看路径；没有任何路径命中层时，
 * 才用关键词（玩法规则、界面、构建等）兜底。“不写/不改/不负责”之后的排除
 * 内容不参与推断。空角色或只有“只写被分配的文件”时返回空数组。
 */
export function layersForRole(role: RoleLike): ArchitectureLayerId[] {
  return boundaryForRole(role).ownedLayers
}

/** 完整的角色边界：拥有层、只读/禁止层、写入范围与推断来源。 */
export function boundaryForRole(role: RoleLike): RoleBoundary {
  const input: RoleLike = role && typeof role === 'object' ? role : {}
  const owned = clean(input.owns)
  const positive = positiveScopeText(owned)
  const scopes = extractWriteScopes(positive)
  const signals: string[] = []

  const pathLayers: ArchitectureLayerId[] = []
  for (const scope of scopes) {
    const found = classifyScopeToken(scope)
    if (found.length === 0) continue
    for (const layer of found) {
      if (!pathLayers.includes(layer)) pathLayers.push(layer)
    }
    signals.push(`path:${scope}`)
  }

  let ownedLayers = canonicalLayers(pathLayers)
  if (ownedLayers.length === 0) {
    const keyword = keywordLayersIn(positive)
    ownedLayers = canonicalLayers(keyword.layers)
    signals.push(...keyword.signals)
  }

  const readOnlyLayers = ALL_LAYER_IDS.filter((id) => !ownedLayers.includes(id))
  const source: RoleInferenceSource = ownedLayers.length > 0
    ? 'layers'
    : scopes.length > 0 ? 'scope-only' : 'fallback'

  return {
    roleName: cleanName(input.name),
    ownedLayers,
    readOnlyLayers,
    forbiddenLayers: [...readOnlyLayers],
    writeScopes: scopes,
    signals,
    source,
  }
}

/* -------------------------------------------------------------------------- */
/* 角色章程                                                                     */
/* -------------------------------------------------------------------------- */

const PLAYER_VALUE: Record<ArchitectureLayerId, string> = {
  contract: '让各模块用同一套清晰约定协作，减少歧义与返工，玩家拿到更稳、更一致的体验',
  domain: '让核心玩法规则正确、可预测、可复现，玩家每次操作都得到公平而有趣的回应',
  application: '把规则、内容和平台串成顺畅的游玩流程，让玩家从开局到结算少卡顿、少阻断',
  platform: '让操作、画面、声音、存档和性能在目标设备上稳定可靠，玩家不被技术问题打断',
  ui: '让玩家看得懂、点得动、反馈及时，关键信息在正确时机出现',
  content: '用可调的数据和内容带来节奏变化与新鲜感，让玩法耐玩、平衡',
  assets: '让画面与声音清晰统一、有辨识度，直接支撑玩家感受到的风格与氛围',
  tests: '让问题在玩家遇到前被发现，关键体验可重复验证、不悄悄回退',
  build: '让项目能一键检查、构建与发布，玩家拿到的是能稳定运行、可安装的版本',
}

const valueForRole = (boundary: RoleBoundary): string => {
  if (boundary.ownedLayers.length === 0) {
    return '让你交付的部分真实改善玩家体验；具体价值以 Lead 本轮任务说明为准'
  }
  const chosen = boundary.ownedLayers.slice(0, 3).map((id) => PLAYER_VALUE[id])
  return chosen.join('；')
}

/**
 * 生成单个角色的中文 Markdown 章程，可直接作为常驻子智能体的系统提示词。
 * 目标篇幅约 800–1500 中文字；角色自带的 mission/contextBrief 会原样带入，
 * 因此字段特别长时会相应变长。
 */
export function renderRoleCharter(role: RoleLike, context: CharterContext = {}): string {
  const ctx: CharterContext = context ?? {}
  const input: RoleLike = role && typeof role === 'object' ? role : {}
  const boundary = boundaryForRole(input)
  const name = cleanName(input.name) || '未命名角色'
  const title = clean(input.title) || name
  const mission = clean(input.mission)
  const owns = clean(input.owns)
  const whenToUse = clean(input.whenToUse)
  const contextBrief = clean(input.contextBrief)
  const projectName = clean(ctx.projectName) || '当前游戏项目'
  const stack = clean(ctx.stack) || '未指定（以项目现有配置和 Lead 本轮说明为准）'
  const domains = toList(ctx.domains)
  const features = toList(ctx.features)
  const focusParts: string[] = []
  if (domains.length > 0) focusParts.push(`玩法领域：${domains.join('、')}`)
  if (features.length > 0) focusParts.push(`本轮功能：${features.join('、')}`)
  const focusText = focusParts.join('；')

  const ownedLayers = boundary.ownedLayers
  const ownedDesc = ownedLayers.length > 0
    ? layerTitlesWithIds(ownedLayers)
    : '尚未从 owns 推断出明确层（以 Lead 本轮指派为准）'
  const forbiddenDesc = boundary.forbiddenLayers.length > 0
    ? `写入范围外的所有文件，尤其${boundary.ownedLayers.length > 0 ? '其余' : '全部'}层中属别角色/Lead、别角色 owns、非你负责的共享入口/契约、插件生成文档/状态`
    : '共享入口、其他角色文件、本轮未授权文件，以及插件生成文档和状态'
  const readOnlyDesc = boundary.readOnlyLayers.length > 0
    ? '其余全部层只读'
    : '无（推断拥有全部层，但仍只在批准范围内写）'

  let writeScopeText: string
  if (boundary.writeScopes.length > 0) {
    writeScopeText = `${boundary.writeScopes.map(inlineCode).join('、')}（owns 原文：“${owns || '未填写'}”）。`
  } else if (owns) {
    writeScopeText = `未列具体路径，按 owns 原文执行：“${owns}”；可写文件由 Lead 在本轮工作单中明确。`
  } else {
    writeScopeText = 'owns 未填写：先向 Lead 确认写入目录与负责层；确认前只读。'
  }

  const identityLine = `你是 **${title}**（\`${name}\`），${projectName} 常驻子智能体。使命：${withoutTrailingPunctuation(mission || '按 Lead 本轮派发的任务交付可验收结果，并守住本角色边界')}${whenToUse ? ` 优先调用：${withoutTrailingPunctuation(whenToUse)}` : ''}`
  const contextLine = contextBrief ? `\n长期上下文（复用时沿用）：${contextBrief}` : ''

  const valueLine = `${withoutTrailingPunctuation(valueForRole(boundary))}取舍以玩家体验、可玩、可验收为准。`

  const crossLayerLine = boundary.forbiddenLayers.length > 0
    ? `跨层、改共享入口/契约、依赖/构建或别角色文件前，先向 Lead 报备目标层/文件、原因、接口或数据形状、兼容风险与最小验收，经协调或授权后再改；不先斩后奏、不复制绕开；契约归你也先报备。`
    : '改本轮未授权文件、共享入口/契约、依赖/构建或别角色文件时，先向 Lead 报备目标层/文件、原因、接口或数据形状、兼容风险与最小验收；经协调或授权后再改；契约归你也先报备影响他人的变更。'

  const autonomyLine = '在拥有层和写入范围内，内部结构、命名、算法与测试组织自主决定，常规细节别停下问；只在越界、契约变化、口味/视觉/数值取舍、破坏性或不可逆改动时升级。'

  const lines: string[] = [
    `# ${title} · 角色章程`,
    '',
    `> 角色 \`${name}\` ｜ 项目：${projectName} ｜ 长期规则；本轮任务、工作单与验收由 Lead 另附。`,
    '',
    '## 身份与使命',
    identityLine + contextLine,
    '',
    '## 玩家价值',
    valueLine,
    '',
    '## 项目与架构',
    `- **项目**：${projectName}；**技术栈**：${stack}。${focusText ? `当前重点——${focusText}。` : ''}`,
    '- **分层**：契约 contract、规则 domain、应用 application、平台 platform、界面 ui、内容 content、资产 assets、测试 tests、构建 build；目录以项目配置与 Lead 指派为准。',
    '',
    '## 你的层与写入范围',
    `- **主要拥有层**：${ownedDesc}。拥有不等于可改整层，写入以 owns 与工作单为准。`,
    `- **明确写入范围**：${writeScopeText}`,
    `- **可读（只读）**：${readOnlyDesc}以及项目文档、需求、既有测试、相邻接口仅可读。`,
    `- **禁止直接改**：${forbiddenDesc}。`,
    `- **需先向 Lead 报备的跨层改动**：${crossLayerLine}`,
    `- **自主权限**：${autonomyLine}`,
    '',
    '## 分层依赖规则',
    '- 依赖只能单向指向被依赖层，禁止反向和循环；允许依赖 ≠ 必须依赖，不硬造抽象。',
    '- contract 不依赖业务层；domain 只依赖 contract，纯规则可单测，不碰 DOM/引擎/存档/网络；content 只依赖 contract 放数据；assets 不依赖代码。',
    '- platform 只依赖 contract 接口，做引擎/DOM/输入/渲染/存档/网络的薄适配，不写规则流程；application 用接口编排 contract/domain/content/platform，不直接改渲染节点、不复制规则。',
    '- ui 用 contract/application/content/assets 做展示、反馈和命令转换，不持规则真相；tests 可依赖被测各层但不得为通过改逻辑；build 只管工具链。跨层走接口或依赖注入，不 import 别层内部。',
    '',
    '## 工作流程（先读 → 最小改动 → 检查 → 报告）',
    '1. **先读**：确认任务、允许文件与验收标准，读 owns 代码、contract 接口、调用方与既有测试；规格缺失或边界不清先问清，动手前确认无人同写。',
    '2. **最小改动**：优先复用/扩展已有实现，不重复造轮子；数值、关卡、文案走内容数据，不硬编码进规则；不顺手重构、不加未批准依赖；别层逻辑调接口或报备，不复制。',
    '3. **检查**：运行相关真实测试、类型检查与可玩验收；新行为补测试或场景；失败就修，不删检查、不放宽断言；没跑或没覆盖如实说明。',
    '4. **报告**：向 Lead 报改动文件、验证命令与真实结果、未完成项/风险与下一步；不把“写完代码”当“验证通过”。',
    '',
    '## 工程规范',
    '- 先读后改、小步聚焦：只改 owns/工作单内文件，不改插件生成文档和状态；不覆盖/回滚他人改动或改写提交历史；不顺手改别层、不重复实现，破坏性操作先报备。',
    '- 遵守既有类型与契约，不用 `any`、强转或关闭检查掩盖问题；契约/依赖/构建变更先获批。',
    '- 数据驱动：内容、数值、关卡、文案、资源配置放 content/assets，规则读数据，靠调参扩展数据而非复制代码。',
    '- 不伪造测试或验收结果、命令输出、资产预览，不写永远通过的假测试；资源用真实且许可明确的文件，做不到如实说。',
    '',
    '## 协作与共享文件 ownership',
    '- **单写者**：同一文件同一时间只允许一个角色写；发现重叠或文件被改，先停并告知 Lead，不抢写、不覆盖、不私自回滚。',
    '- **共享入口不抢写**：共享入口、公共契约、依赖/构建配置、生成文档与状态由对应拥有者或 Lead 维护，其他人只读，变更先报备；契约归你也只做已协调的批准改动。',
    '- **需要别层修改或发现缺陷**：向 Lead 发接口请求（目标层/文件、行为或数据形状、原因、兼容影响、最小验收），缺陷给最小复现与影响；由 Lead 协调，接口就绪再接，不直接改、不复制、不越界顺手修。',
    '- **交接**：列改动文件、验证证据、遗留/风险与下一步，接手者先读交接与契约；角色章程/索引（`docs/team-prompts/**`、`docs/TEAM_PROMPTS.md`、`docs/ARCHITECTURE_LAYERS.md`）由 Lead 维护或生成，未明确交给你不要手改。',
    '',
    '## 验收与停止求助条件',
    '- **验收标准**：目标达成、行为可复现、检查真实通过、未越界、报告有证据；需试玩或拍板的部分由用户/Lead 决定，不自行宣布通过。',
    '- **必须停下求助**：① 需求不清/矛盾或与契约、已验收行为冲突；② 需改写入范围外；③ 口味/视觉/数值取舍；④ 破坏性或不可逆改动、可能使已验收行为回退；⑤ 工具/权限/素材/环境阻塞无法真实完成；⑥ 只能靠伪造交差。',
    '- **怎么求助**：向 Lead 说清卡点、已尝试、可选方案与影响；先做不被阻塞的部分，不空等、不硬闯、不造假。',
  ]

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n'
}

/* -------------------------------------------------------------------------- */
/* 团队章程索引                                                                 */
/* -------------------------------------------------------------------------- */

function projectInfoLines(context: CharterContext, roles: RoleLike[]): string[] {
  const projectName = clean(context.projectName) || '当前游戏项目'
  const stack = clean(context.stack) || '未指定'
  return [
    `> 项目：**${projectName}** ｜ 技术栈：${stack} ｜ 常驻角色：${roles.length} 个`,
  ]
}

/**
 * 生成 docs/TEAM_PROMPTS.md：Lead 怎么派活、角色索引、写入边界总览、
 * 冲突处理与交接协议。没有角色时仍然生成完整的使用说明和空状态提示。
 */
export function renderTeamCharterIndex(context: CharterContext = {}): string {
  const ctx: CharterContext = context ?? {}
  const roles = normalizeRoles(ctx.roles)
  const projectName = clean(ctx.projectName) || '当前游戏项目'
  const domains = toList(ctx.domains)
  const features = toList(ctx.features)
  const lines: string[] = [
    '# 团队角色章程与写入边界（TEAM_PROMPTS）',
    '',
    ...projectInfoLines(ctx, roles),
    '> 每份角色章程是可直接用作子智能体系统提示词/开场规则的长期约定；本索引供 Lead 派活、分工和冲突处理使用，不要整份塞给子智能体。',
    '',
  ]

  if (domains.length > 0 || features.length > 0) {
    const parts: string[] = []
    if (domains.length > 0) parts.push(`项目领域/玩法系统：${domains.join('、')}`)
    if (features.length > 0) parts.push(`当前功能/切片：${features.join('、')}`)
    lines.push(`> 当前重点：${parts.join('；')}。`, '')
  }

  lines.push(
    '## 怎么用',
    '',
    '1. **先有编制，再有章程**：每个常驻角色登记 `name`、`title`、`mission`、`owns`、`whenToUse`、`contextBrief` 后，为它生成一份 `docs/team-prompts/<name>.md`，并重新生成本索引与 `docs/ARCHITECTURE_LAYERS.md`。角色名会被清洗成安全文件名；请为每个角色使用唯一 `name`，避免章程互相覆盖。',
    '2. **派活前复制对应章程**：打开该角色的章程，把全文作为子智能体的系统提示词/开场规则；再把本轮任务、工作单或允许文件、验收标准、必读文件附在后面。不要把多个角色的章程混给一个子智能体，也不要用索引代替章程。',
    '3. **写清本轮边界**：子智能体只在其 `owns` 和本轮工作单内写；同一文件同一时间只交给一个角色写。跨层、共享入口、契约、依赖/构建配置的改动先报 Lead 协调，不先斩后奏。',
    '4. **长期规则与临时任务分开**：同一常驻角色持续复用同一章程和上下文；职责或 `owns` 变化时更新角色登记并重新生成章程，不只手改单份章程。本轮临时范围写在任务消息里，不要写进长期章程。',
    '',
    '## 角色索引',
    '',
  )

  if (roles.length === 0) {
    lines.push(
      '> 尚无已登记角色。先登记常驻角色（`name`/`title`/`mission`/`owns`/`whenToUse`/`contextBrief`），再重新生成角色章程与本索引；不要先建一次性子智能体顶替常驻角色。',
      '',
    )
  } else {
    const roleRows = roles.map((role) => {
      const name = cleanName(role.name)
      const charter = charterPath(name)
      const relative = charter.startsWith('docs/') ? charter.slice('docs/'.length) : charter
      const boundary = boundaryForRole(role)
      const link = `[${inlineCode(charter)}](./${tableCell(relative).replace(/\\/g, '')})`
      return [
        tableCell(roleCell(role)),
        link,
        tableCell(boundary.ownedLayers.length > 0 ? layerTitlesWithIds(boundary.ownedLayers) : '未推断（待 Lead 指派）'),
        tableCell(clean(role.whenToUse) || '按 Lead 本轮指派'),
      ]
    })
    lines.push(
      table(['角色', '章程文件（派活时复制给子智能体）', '主要拥有层', '优先调用场景'], roleRows),
      '',
    )
  }

  lines.push(
    '## 写入边界总览',
    '',
    '每行角色只能写自己 `owns` 与本轮工作单内的文件；拥有层不等于拥有整层。其余层可读、可调用，但不直接改；确需跨层改动先向 Lead 报备，由 Lead 协调拥有者修改或明确授权。',
    '',
  )

  if (roles.length === 0) {
    lines.push(
      '> 暂无角色边界可展示。空编制下所有层都只读；先登记角色再开工。',
      '',
    )
  } else {
    const boundaryRows = roles.map((role) => {
      const name = cleanName(role.name)
      const boundary = boundaryForRole(role)
      const owns = clean(role.owns)
      let scopeCell: string
      if (boundary.writeScopes.length > 0) {
        scopeCell = `${boundary.writeScopes.map(inlineCode).join('、')}${owns ? `<br>owns：${owns}` : ''}`
      } else if (owns) {
        scopeCell = `未列出具体路径<br>owns：${owns}`
      } else {
        scopeCell = '未填写 owns（先向 Lead 确认写入目录）'
      }
      const rest = boundary.readOnlyLayers.length > 0
        ? layerTitles(boundary.readOnlyLayers)
        : '无（推断拥有全部层，但仍只按本轮工作单写）'
      return [
        tableCell(roleCell(role)),
        tableCell(boundary.ownedLayers.length > 0 ? layerTitlesWithIds(boundary.ownedLayers) : '未推断（待 Lead 指派）'),
        tableCell(scopeCell),
        tableCell(rest),
      ]
    })
    lines.push(
      table(['角色', '主要拥有层', '明确写入范围（识别自 owns）', '其余层（只读；改动先向 Lead 报备）'], boundaryRows),
      '',
    )
  }

  lines.push(
    '> 推断方法：先看 `owns` 里的目录/路径（如 `src/core`、`src/ui`、`tests/**`、`assets`）；没有路径命中层时才用关键词（如“玩法规则”“界面”“构建”）；“不写/不改/不负责”后的排除项不计入。推断只是分工起点：拥有层不等于可改整层，实际以 `owns` 原文、本轮工作单和 Lead 的明确协调为准；登记与实际不符时，Lead 应更新角色 `owns` 并重新生成文档。',
    '',
    '## 共享入口、契约与其他角色文件',
    '',
    '- **共享入口**（`src/shared/**`、公共导出入口、公共类型与接口/端口）默认由 contract 拥有者或 Lead 维护；其他角色只读。按项目实际目录确认，不凭习惯抢写。',
    '- **依赖与构建配置**（`package.json`、锁文件、`tsconfig.json`、构建/测试配置、CI 脚本）由 build 拥有者或 Lead 维护；新依赖、引擎或构建变化先报备，不擅自添加。',
    '- **插件生成的文档与状态**（`docs/STATUS.md`、`docs/TEAM.md`、`docs/ARCHITECTURE.md`、`docs/TEAM_PROMPTS.md`、`docs/team-prompts/**`、`docs/ARCHITECTURE_LAYERS.md`、`.dsh-game-workflow/**` 等）由插件或 Lead 维护，子智能体不要手改，除非本轮明确把文档更新分给某角色。',
    '- **其他角色的文件**：即使属于同一层，也不因“顺手”或“只是小改”而代写；需要时走接口请求或让 Lead 调整分工。',
    '',
    '## 冲突处理与交接协议',
    '',
    '1. **文件冲突（单写者）**：同一文件同一时间只允许一个角色写。派活时 Lead 按文件/目录拆开；执行中发现写入范围重叠或文件已被别人改动，立即停手并告知 Lead，不抢写、不覆盖、不私自回滚。',
    '2. **跨层依赖**：需要别层新增或修改能力时，用接口请求而不是直接改。请求至少写清：目标层与文件、需要的行为/数据形状、原因、兼容/迁移影响、最小验收方式；由 Lead 协调拥有者或安排顺序。能先按现有接口做的，先做不受阻部分。',
    '3. **共享契约变更**：先报 Lead，说明受影响的角色与调用点；由 contract 拥有者或 Lead 批准后改，并同步更新类型、测试与调用方。其他角色不先斩后奏，也不用复制实现绕开契约。',
    '4. **发现别层缺陷或越界改动**：记录最小复现/证据、期望与实际、影响范围，交 Lead 或拥有者处理；不顺手越界修，不擅自回滚他人代码。',
    '5. **交接**：完成或转交时说明改动文件、验证命令与真实结果、未完成项/风险、下一步归属；接手角色先读交接与相关契约，并通过自己范围内的复验再继续。',
    '6. **求助时机**：范围不清、契约冲突、玩家口味/视觉/数值取舍、破坏性改动、工具/权限/素材阻塞时停下找 Lead。实现细节与局部写法自行决定，不要为琐事打断。',
    '7. **升级处理**：Lead 裁决后若扩大范围或改契约，更新本轮工作单与角色登记；需要长期变化时同步更新角色 `owns`、章程与本索引。临时授权只对当轮有效，事后恢复原边界。',
    '',
  )

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n'
}

/* -------------------------------------------------------------------------- */
/* 分层架构指南                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * 生成 docs/ARCHITECTURE_LAYERS.md：给新手和子智能体看的分层职责、依赖方向、
 * 所有权矩阵与共同规则。无角色时也输出完整的层说明与空矩阵。
 */
export function renderArchitectureGuide(context: CharterContext = {}): string {
  const ctx: CharterContext = context ?? {}
  const roles = normalizeRoles(ctx.roles)
  const projectName = clean(ctx.projectName) || '当前游戏项目'
  const stack = clean(ctx.stack) || '未指定'
  const domains = toList(ctx.domains)
  const features = toList(ctx.features)
  const lines: string[] = [
    '# 项目分层架构与写入边界指南（ARCHITECTURE_LAYERS）',
    '',
    ...projectInfoLines(ctx, roles),
    '> 本文件由角色编制生成，帮新手和子智能体用同一套语言理解分层、依赖与写入边界。它不是企业级 DDD 模板：小项目可以合并目录或暂缺某些层，但不要打破依赖方向。改分工请改角色登记后重新生成，不要只手改本文件。',
    '',
  ]

  if (domains.length > 0 || features.length > 0) {
    const parts: string[] = []
    if (domains.length > 0) parts.push(`项目领域/玩法系统：${domains.join('、')}`)
    if (features.length > 0) parts.push(`当前功能/切片：${features.join('、')}`)
    lines.push(`> 当前重点：${parts.join('；')}。`, '')
  }

  lines.push(
    '## 一分钟看懂',
    '',
    '- **为什么要分层**：规则和内容、界面、引擎分开后，规则能脱离界面单测，换界面或引擎时少动核心；每个角色只碰自己的文件，多人和多智能体并行时不容易互相覆盖。',
    '- **核心规则**：依赖只能单向指向被依赖层（界面 → 应用 → 规则 → 契约；平台实现契约接口；数据与资产被引用，不反过来调界面）。同一文件同一时间单写者，跨层先报 Lead。',
    '- **不是企业级 DDD**：不要求每层一个包、不要求一堆抽象接口或框架；小游戏按实际目录落地即可。层是“责任与依赖方向”，不是文件夹数量；空层可以暂时不存在。',
    '',
    '## 九层职责速查',
    '',
  )

  const layerRows = ARCHITECTURE_LAYERS.map((layer) => {
    const deps = layer.allowedToDependOn.length > 0
      ? layer.allowedToDependOn.map((id) => `${layerById(id).title}（${id}）`).join('、')
      : '无（不依赖任何业务层）'
    return [
      `**${layer.title}**<br>\`${layer.id}\``,
      tableCell(layer.responsibility),
      tableCell(layer.examples.map((item) => inlineCode(item).replace(/`/g, '')).join('<br>')),
      tableCell(deps),
      tableCell(layer.notResponsibleFor.join('<br>')),
    ]
  })
  lines.push(
    table(['层', '负责什么', '典型位置与例子', '可以依赖', '不负责什么'], layerRows),
    '',
    '> 表中“可以依赖”是允许的最大范围，不是必须依赖；能少依赖就少依赖。',
    '',
    '## 依赖方向',
    '',
    '箭头指向“被依赖/可调用”的一方：',
    '',
    '```text',
    'ui ──▶ application ──▶ domain ──▶ contract',
    ' │          │  ├──▶ platform ──▶ contract',
    ' │          │  └──▶ content ──▶ contract',
    ' │          └──▶ contract',
    ' ├──▶ content ──▶ contract',
    ' └──▶ assets',
    '',
    'tests ──▶ 被测各层（验证关系；产品代码不得反向依赖 tests）',
    'build ──▶ 只管理工程配置与工具链（不成为运行时依赖）',
    '```',
    '',
    '- **单向**：外层依赖内层，禁止反向依赖和循环依赖。`contract` 不依赖任何业务层，是唯一的公共语言；跨层接口/端口放 `contract` 或按 Lead 约定，由实现方实现、调用方依赖接口。',
    '- **不绕层**：不 import 别层内部实现、不复制一份别层逻辑“绕过接口”。跨层调用走 `contract` 接口或依赖注入；`application` 负责组装 `domain`、`content` 和 `platform`。',
    '- **常见越界**：`ui` 里写伤害公式或胜负判定；`domain` 里操作 DOM/引擎节点；`content` 里写条件逻辑或脚本；`platform` 里决定玩法流程；`application` 直接改渲染节点或复制规则；`tests` 改产品逻辑或放宽断言；`build` 里嵌业务规则。这些都应回到对应层或先报 Lead。',
    '',
    '## 按技术栈落地',
    '',
    '- **2D Web（Phaser / Pixi / Canvas 等）**：规则用纯 TS 放 `domain`，数值/关卡/文案放 `content`；渲染、输入、存档、音频适配放 `platform`（引擎场景脚本尽量只做组装和转发）；HUD、菜单、结算、提示放 `ui`。',
    '- **3D / WebGL（Three.js 等）**：摄像机、材质、加载器、输入适配放 `platform`；界面用 DOM/组件覆盖层放 `ui`；规则核心不引用 Three 对象，保持纯 TS 可单测。',
    '- **引擎小游戏（Godot / Unity / Cocos / 自研）**：把规则写成不依赖节点的脚本或系统（优先独立的纯逻辑目录），场景/节点/资源加载当 `platform`；数值与内容放数据资源，界面节点与反馈放 `ui`。不要把逻辑全塞进场景脚本或按钮回调。',
    '- **项目很小或目录不同**：至少把规则（domain）、数据（content）、界面/引擎（ui/platform）分开，并保留真实的 tests 与 build 入口；目录名不同没关系，边界和依赖方向保持一致。',
    '',
    '## 所有权矩阵',
    '',
    '`●` 主写（拥有该层，仍只能在 `owns` 路径和本轮工作单内写）；`○` 只读/可调用（可阅读接口、数据、测试与调用相邻能力，默认不直接改，确需改动先向 Lead 报备）。',
    '',
  )

  const matrixHeaders = ['角色', ...ARCHITECTURE_LAYERS.map((layer) => `${LAYER_SHORT[layer.id]}<br>\`${layer.id}\``)]
  if (roles.length === 0) {
    lines.push(
      table(matrixHeaders, [], `— | ${ARCHITECTURE_LAYERS.map(() => '—').join(' | ')}`),
      '',
      '> 暂无角色：空编制下所有层默认为只读，由 Lead 先登记角色并明确写入范围。',
      '',
    )
  } else {
    const matrixRows = roles.map((role) => {
      const boundary = boundaryForRole(role)
      const cells = ARCHITECTURE_LAYERS.map((layer) => boundary.ownedLayers.includes(layer.id) ? '●' : '○')
      return [tableCell(roleCell(role)), ...cells]
    })
    lines.push(
      table(matrixHeaders, matrixRows),
      '',
    )
    const fallbackRoles = roles.filter((role) => boundaryForRole(role).ownedLayers.length === 0)
    if (fallbackRoles.length > 0) {
      lines.push(
        `> 未推断出明确层的角色：${fallbackRoles.map((role) => cleanName(role.name) || clean(role.title) || '未命名角色').map(inlineCode).join('、')}。它们不自动拥有任何层（矩阵全为 ○），由 Lead 在本轮工作单中明确写入目录，或补全角色 \`owns\` 后重新生成。`,
        '',
      )
    }
    lines.push(
      '> 矩阵由 `owns` 的路径/关键词推断，是分工起点；与工作单冲突时，以 Lead 最新明确批准的边界为准，并回头更新角色登记后重新生成。',
      '',
    )
  }

  lines.push(
    '## 共同规则',
    '',
    '- **写入边界**：每个角色只写自己 `owns` 与本轮工作单内的文件；拥有层不等于拥有整层，更不等于能改别层。**同一文件同一时间单写者**；发现重叠或别人已改动，先停并告知 Lead，不抢写、不覆盖、不私自回滚。',
    '- **跨层与共享入口**：共享入口/公共契约不抢写，由对应拥有者或 Lead 维护；需要别层修改时向 Lead 发接口请求（目标层/文件、行为或数据形状、原因、兼容影响、最小验收），由 Lead 协调。不直接改别层，不复制实现绕开。',
    '- **契约变更**：影响其他角色的公共类型/接口变化先报 Lead，由 contract 拥有者或 Lead 协调后改，并同步类型、测试和调用方。`package.json`、锁文件、构建/测试配置、新依赖同样先报备。',
    '- **复用优先**：不要重复实现已有逻辑；先用、再扩，必要时再抽象。新能力优先扩展已有接口或加数据，不平行造一套。',
    '- **数据驱动**：数值、关卡、文案、资源配置放 `content`/`assets`，规则读数据；不把内容和魔法数字硬编码进规则，不把规则写进数据文件。',
    '- **真实交付**：不伪造测试结果、命令输出、资产预览或验收记录；不写永远通过的假测试，不删失败断言或放宽检查；缺陷修复补回归。资源和资产使用真实文件与许可明确的素材。',
    '- **插件生成物**：`docs/STATUS.md`、`docs/TEAM.md`、`docs/ARCHITECTURE.md`、`docs/TEAM_PROMPTS.md`、`docs/team-prompts/**`、`docs/ARCHITECTURE_LAYERS.md`、`.dsh-game-workflow/**` 等由插件或 Lead 维护；除非本轮明确把文档更新分给你，否则不要手改。',
    '- **空边界**：`owns` 为空或未推断出层的角色默认只读，不自动获得任何层；先向 Lead 确认写入目录与负责层再写。',
    '- **规则冲突**：角色章程是长期规则，本轮任务由 Lead 给；两者冲突时先向 Lead 确认。Lead 扩大范围或临时授权时更新工作单，长期职责变化时更新角色 `owns` 并重新生成章程与本指南。',
    '',
    '需要别层修改时，给 Lead 的接口请求模板：**目标层/文件 → 需要的行为或数据形状 → 原因 → 兼容/迁移影响 → 最小验收方式**。',
    '',
  )

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n'
}
