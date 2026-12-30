/**
 * Beginner-friendly game direction options.
 *
 * Every option explains itself in plain language and carries a difficulty
 * hint. Compatibility is data, so the Client can filter perspectives before
 * submitting a choice; the Host validates the same rules again.
 */

import type {
  ArchetypeOption, Blueprint, BlueprintKey, BlueprintOption, BlueprintSelection, BlueprintSummary, Complexity,
} from '../shared/contract'

export const BLUEPRINT_KEYS = ['archetype', 'dimension', 'perspective', 'platform', 'length', 'multiplayer'] as const

const dims = {
  '2d': {
    id: '2d',
    label: '2D 平面画面',
    short: '2D',
    description: '只有长和宽，像在纸上画出来的世界。最容易做、最省时间，第一次做游戏优先选它。',
    example: '例如《星露谷物语》的 2D 部分、《贪吃蛇》、横版马里奥。',
    difficulty: 1,
    recommended: true,
  },
  '2.5d': {
    id: '2.5d',
    label: '2.5D 等距画面',
    short: '2.5D',
    description: '用 2D 素材画出斜 45° 的立体感，像从斜上方看房间。比 2D 多一层坐标和遮挡处理，仍比真 3D 简单。',
    example: '例如《星露谷物语》的农场、等距视角的塔防。',
    difficulty: 2,
    recommended: false,
  },
  '3d': {
    id: '3d',
    label: '3D 立体世界',
    short: '3D',
    description: '有长、宽、高，镜头可以真正移动。表现力强，但建模、镜头、碰撞和性能都更复杂，首版难度最高。',
    example: '例如 3D 射击、第三人称冒险；画面更有空间感，也更容易卡在镜头和性能上。',
    difficulty: 3,
    recommended: false,
  },
}

const perspectives = {
  topdown: {
    id: 'topdown',
    label: '俯视（顶视角）',
    short: '俯视',
    description: '镜头从正上方往下看，适合生存、塔防、肉鸽；玩家能一眼看到周围一圈，镜头最简单。',
    difficulty: 1,
    recommended: true,
  },
  side: {
    id: 'side',
    label: '横版侧视',
    short: '横版',
    description: '镜头从侧面看，适合平台跳跃和 2D 动作；跳跃、重力和关卡节奏是核心。',
    difficulty: 1,
    recommended: false,
  },
  isometric: {
    id: 'isometric',
    label: '等距斜视（2.5D）',
    short: '等距',
    description: '镜头固定斜 45°，同时看到地面和物体侧面；适合经营、策略、塔防，要处理遮挡与前后层级。',
    difficulty: 2,
    recommended: false,
  },
  firstPerson: {
    id: 'firstPerson',
    label: '第一人称（FPS 射击用这个）',
    short: '第一人称',
    description: '镜头就是玩家眼睛，看不到自己身体。FPS=第一人称射击（First-Person Shooter）；瞄准、镜头晃动和空间判断更难，第一次做游戏不建议一上来就选。',
    difficulty: 3,
    recommended: false,
    fps: true,
  },
  thirdPerson: {
    id: 'thirdPerson',
    label: '第三人称',
    short: '第三人称',
    description: '镜头跟在角色背后，能看到角色和周围环境；TPS 第三人称射击和 3D 动作冒险常用，要额外处理镜头碰撞。',
    difficulty: 3,
    recommended: false,
    tps: true,
  },
}

const platforms = {
  desktop: {
    id: 'desktop',
    label: '电脑键鼠（推荐）',
    short: '电脑键鼠',
    description: '用键盘和鼠标操作。输入准确、调试方便，不需要额外适配触屏，最适合第一版。',
    difficulty: 1,
    recommended: true,
  },
  mobile: {
    id: 'mobile',
    label: '手机触屏',
    short: '手机触屏',
    description: '用手指点、拖或虚拟摇杆操作。发布面广，但屏幕小、手指会挡住画面，按钮要重新布局，难度中等。',
    difficulty: 2,
    recommended: false,
  },
  both: {
    id: 'both',
    label: '电脑 + 手机都要',
    short: '电脑和手机',
    description: '同时支持键盘和触屏。第一版要做两套操作和两套布局，工作量接近翻倍；核心循环稳定后再加。',
    difficulty: 3,
    recommended: false,
    warning: true,
  },
}

const lengths = {
  '5-8': {
    id: '5-8',
    label: '5–8 分钟（推荐）',
    short: '5–8 分钟',
    description: '短到能反复试玩、快速改完，也足够容纳一个完整的开始→输赢→重开循环。阶段门的切片目标就是这个长度。',
    difficulty: 1,
    recommended: true,
  },
  '8-10': {
    id: '8-10',
    label: '8–10 分钟',
    short: '8–10 分钟',
    description: '仍然是可控的切片上限，但需要更完整的内容、数值和节奏，第一次做会稍微吃力。',
    difficulty: 2,
    recommended: false,
  },
  '15+': {
    id: '15+',
    label: '15 分钟以上',
    short: '15 分钟以上',
    description: '第一版不建议。时长越长，需要的内容、存档、引导和数值越多，很容易在 G4 做不完。先做一个短循环，再考虑加长。',
    difficulty: 3,
    recommended: false,
    warning: true,
  },
}

const multiplayers = {
  solo: {
    id: 'solo',
    label: '单人单机（推荐）',
    short: '单人单机',
    description: '一个人玩，不需要账号、服务器或网络同步。能做完整循环的最省力方式。',
    difficulty: 1,
    recommended: true,
  },
  local: {
    id: 'local',
    label: '本地双人',
    short: '本地双人',
    description: '两个人用同一台设备轮流或同屏玩。需要第二套输入、分屏或回合规则，工作量明显增加。',
    difficulty: 2,
    recommended: false,
  },
  online: {
    id: 'online',
    label: '在线联机',
    short: '在线联机',
    description: '需要服务器、账号、匹配和断线处理。第一版基本不建议：它会把一个小项目拖长很多倍，先把单机循环做好。',
    difficulty: 3,
    recommended: false,
    warning: true,
  },
}

const archetypes = {
  survival: {
    id: 'survival',
    label: '生存采集',
    tagline: '找资源、做取舍、活过一晚',
    description: '玩家在有限时间里采集、建造或防守，资源总是不够用。规则少、循环短，最适合第一次做游戏。',
    example: '像《饥荒》或《吸血鬼幸存者》的最简版本：一张小地图、两三种资源、一个夜晚威胁。',
    difficulty: 1,
    audience: '喜欢短局、愿意多试几次的轻度玩家',
    allowed: {
      '2d': ['topdown'],
      '2.5d': ['isometric'],
      '3d': ['topdown', 'thirdPerson'],
    },
  },
  platformer: {
    id: 'platformer',
    label: '平台跳跃',
    tagline: '跳过障碍，抵达终点',
    description: '玩家控制角色跑、跳、躲开危险，从起点到终点。看得懂、反馈直接，但关卡节奏和跳跃手感要反复调。',
    example: '像 2D 马里奥的最简关卡：三段平台、一种危险、一个终点。',
    difficulty: 2,
    audience: '喜欢短关卡、挑战自己操作的人',
    allowed: {
      '2d': ['side'],
      '2.5d': ['side'],
    },
  },
  towerdefense: {
    id: 'towerdefense',
    label: '塔防',
    tagline: '放塔、守路、撑过一波波',
    description: '玩家在路边摆塔，拦住一波波敌人。规则清楚，但塔的数值、敌人路线和波次设计需要多轮试玩。',
    example: '一条通往村口的路、两种塔、三波敌人，守住最后一波就赢。',
    difficulty: 2,
    audience: '喜欢慢慢观察、做布置决策的人',
    allowed: {
      '2d': ['topdown'],
      '2.5d': ['isometric'],
      '3d': ['topdown'],
    },
  },
  shooter: {
    id: 'shooter',
    label: '射击（FPS / TPS / 俯视射击）',
    tagline: '瞄准、走位、控制弹药',
    description: '玩家用远程武器对抗敌人。FPS（第一人称射击）通常就是 3D + 第一人称；TPS 是第三人称射击；2D 也能做俯视射击。射击的镜头、手感和难度曲线更难，第一次做要控制规模。',
    example: 'FPS：3D 第一人称，手持一把枪守住三波；TPS：第三人称，能看到自己的角色；2D：俯视平面射击。',
    difficulty: 3,
    audience: '喜欢即时反应、瞄准和一点点紧张感的玩家',
    allowed: {
      '2d': ['topdown'],
      '3d': ['firstPerson', 'thirdPerson'],
    },
  },
  puzzle: {
    id: 'puzzle',
    label: '解谜',
    tagline: '看懂规则，找到那一步',
    description: '玩家观察规则，用有限的步骤解开机关。不需要快速反应，规则清楚就能好玩，适合第一次做游戏；难点在谜题设计而不是技术。',
    example: '一间房、三面镜子、一个出口；限 5 步内把光引到机关上。',
    difficulty: 1,
    audience: '喜欢动脑、不追求快速反应的人',
    allowed: {
      '2d': ['topdown', 'side'],
      '2.5d': ['isometric'],
    },
  },
  roguelike: {
    id: 'roguelike',
    label: '动作肉鸽',
    tagline: '一局一局来，每次都不一样',
    description: '每局地图或奖励随机，失败后重新开始，但每次能选到不同的强化。重复可玩性高，不过“随机”会放大数值和内容量，第一版只做少量房间和强化。',
    example: '一间会重排的小地牢、三种敌人、打完三层就赢；每层给一次三选一强化。',
    difficulty: 2,
    audience: '喜欢反复挑战、研究不同搭配的玩家',
    allowed: {
      '2d': ['topdown', 'side'],
      '2.5d': ['isometric'],
      '3d': ['topdown', 'thirdPerson'],
    },
  },
  management: {
    id: 'management',
    label: '经营模拟',
    tagline: '在有限资源里做安排',
    description: '玩家安排资源、时间和顺序，让一个小店或小基地运转下去。适合喜欢规划和看数字变化的人，但要小心内容膨胀。',
    example: '一家小餐馆、三种食材、三天营业；每天交房租，撑过去就赢。',
    difficulty: 3,
    audience: '喜欢规划、整理和慢慢变强的玩家',
    allowed: {
      '2d': ['topdown'],
      '2.5d': ['isometric'],
      '3d': ['topdown'],
    },
  },
  casual: {
    id: 'casual',
    label: '休闲点击 / 放置',
    tagline: '规则一眼懂，五分钟一局',
    description: '点一下、拖一下或摆一摆，马上能看到反馈。技术门槛最低，但要让玩家愿意再来一局，目标、节奏和奖励要设计清楚。',
    example: '一块小画板、三种颜色、五分钟内按要求摆出三个图案。',
    difficulty: 1,
    audience: '想放松几分钟、不想记复杂操作的玩家',
    allowed: {
      '2d': ['topdown', 'side'],
      '2.5d': ['isometric'],
    },
  },
}

export const BLUEPRINT: Blueprint = {
  archetypes,
  dimensions: dims,
  perspectives,
  platforms,
  lengths,
  multiplayers,
  lists: {
    archetypes: Object.values(archetypes),
    dimensions: Object.values(dims),
    perspectives: Object.values(perspectives),
    platforms: Object.values(platforms),
    lengths: Object.values(lengths),
    multiplayers: Object.values(multiplayers),
  },
  recommended: {
    archetype: 'survival',
    dimension: '2d',
    perspective: 'topdown',
    platform: 'desktop',
    length: '5-8',
    multiplayer: 'solo',
  },
  /** A quick "what is this?" glossary for the onboarding guide. */
  glossary: [
    { term: '2D / 2.5D / 3D', meaning: '2D 是平面画面；2.5D 是用 2D 素材画出的斜 45° 立体感；3D 是真正的立体世界。第一次做游戏，2D 最省力。' },
    { term: '视角', meaning: '视角是摄像机从哪里看。俯视像从天上往下看，横版像从侧面看，第一人称就是玩家自己的眼睛。' },
    { term: 'FPS / TPS', meaning: 'FPS 是第一人称射击（First-Person Shooter），镜头在眼睛里；TPS 是第三人称射击，能看到角色背后。FPS 一定是 3D + 第一人称。' },
    { term: '切片', meaning: '只做一个能完整走通的最小版本，用来证明核心循环成立；它不是正式版，更不是功能大全。' },
    { term: '阶段门', meaning: '每个阶段都有一道门：你和 DSH 都确认过关后，才进入下一阶段，避免做到一半才发现方向错了。' },
  ],
}

const KEY_TO_COLLECTION: Record<BlueprintKey, 'archetypes' | 'dimensions' | 'perspectives' | 'platforms' | 'lengths' | 'multiplayers'> = {
  archetype: 'archetypes',
  dimension: 'dimensions',
  perspective: 'perspectives',
  platform: 'platforms',
  length: 'lengths',
  multiplayer: 'multiplayers',
}

/**
 * Validate a blueprint and return normalized ids plus readable errors.
 * Missing selections are reported rather than filled in, because the user
 * should knowingly choose a direction (or explicitly use the recommendation).
 */
export interface BlueprintValidation {
  ok: boolean
  errors: string[]
  blueprint?: BlueprintSelection
}

export function validateBlueprint(input: unknown): BlueprintValidation {
  const bp = (input !== null && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const errors: string[] = []
  for (const key of BLUEPRINT_KEYS) {
    const collection = BLUEPRINT[KEY_TO_COLLECTION[key]] as Record<string, unknown>
    const value = bp[key]
    if (typeof value !== 'string' || !Object.hasOwn(collection, value)) {
      errors.push(`请选择${keyLabel(key)}`)
    }
  }
  if (errors.length > 0) return { ok: false, errors }
  const normalized = Object.fromEntries(BLUEPRINT_KEYS.map((key) => [key, String(bp[key])])) as unknown as BlueprintSelection
  const archetype = archetypes[normalized.archetype]
  const allowedViews = archetype.allowed[normalized.dimension]
  if (!allowedViews) {
    errors.push(`“${archetype.label}”不支持 ${dims[normalized.dimension].label}，请换一个画面维度或玩法类型`)
  } else if (!allowedViews.includes(normalized.perspective)) {
    errors.push(`“${archetype.label} + ${dims[normalized.dimension].label}”不支持“${perspectives[normalized.perspective].label}”这个视角，请重新选择`)
  }
  if (errors.length > 0) return { ok: false, errors }
  return { ok: true, errors: [], blueprint: normalized }
}

function keyLabel(key: BlueprintKey): string {
  return {
    archetype: '玩法原型',
    dimension: '画面维度',
    perspective: '镜头视角',
    platform: '操作设备',
    length: '一局时长',
    multiplayer: '联机人数',
  }[key] as string
}

/** Human name of the selected combination, e.g. "3D 第一人称射击（FPS）". */
export function styleName(bp: BlueprintSelection): string {
  const archetype = archetypes[bp.archetype]
  const dimension = dims[bp.dimension]
  const perspective = perspectives[bp.perspective]
  if (archetype.id === 'shooter') {
    if (perspective.id === 'firstPerson') return '3D 第一人称射击（FPS）'
    if (perspective.id === 'thirdPerson') return '3D 第三人称射击（TPS）'
    return '2D 俯视射击'
  }
  if (bp.perspective === 'isometric') return `${dimension.short} 等距 · ${archetype.label}`
  return `${dimension.short} ${perspective.short} · ${archetype.label}`
}

/** What the selected combination asks of a first-time developer. */
export function complexityOf(bp: BlueprintSelection): Complexity {
  const picks: Array<[string, BlueprintOption]> = [
    ['玩法原型', archetypes[bp.archetype]],
    ['画面维度', dims[bp.dimension]],
    ['镜头视角', perspectives[bp.perspective] as BlueprintOption],
    ['操作设备', platforms[bp.platform]],
    ['一局时长', lengths[bp.length]],
    ['联机方式', multiplayers[bp.multiplayer]],
  ]
  const level = Math.max(...picks.map(([, option]) => option.difficulty ?? 1))
  const reasons = picks
    .filter(([, option]) => (option.difficulty ?? 1) >= 3 || option.warning)
    .map(([name, option]) => `${name}：${option.label}`)
  return {
    level,
    label: level >= 3 ? '首版挑战较大' : level === 2 ? '需要多一点耐心' : '新手友好',
    reasons,
  }
}

/** Perspectives that are valid for the current archetype + dimension. */
export function allowedPerspectives(archetypeId: string, dimensionId: string): string[] {
  const archetype = archetypes[archetypeId]
  const allowed = archetype?.allowed?.[dimensionId] ?? []
  return allowed
}

export function blueprintSummary(bp: BlueprintSelection | null | undefined): BlueprintSummary | null {
  if (!bp || !bp.archetype) return null
  const archetype = archetypes[bp.archetype]
  const dimension = dims[bp.dimension]
  const perspective = perspectives[bp.perspective]
  const platform = platforms[bp.platform]
  const length = lengths[bp.length]
  const multiplayer = multiplayers[bp.multiplayer]
  if (!archetype || !dimension || !perspective || !platform || !length || !multiplayer) return null
  return {
    styleName: styleName(bp),
    archetypeLabel: archetype.label,
    dimensionLabel: dimension.label,
    perspectiveLabel: perspective.label,
    platformLabel: platform.label,
    lengthLabel: length.label,
    multiplayerLabel: multiplayer.label,
    complexity: complexityOf(bp),
  }
}
