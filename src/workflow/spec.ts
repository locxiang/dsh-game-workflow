/**
 * Canonical stage specification for the Game Workflow plugin.
 *
 * The Host is the source of truth for gates, form fields, checks and stage
 * copy. The Client receives a serialisable copy and renders the whole UI from
 * it, so adding a field here does not require a matching Client change.
 */

import type {
  ChoiceFieldSpec, ChoiceOption, FieldSpec, RowsFieldSpec, StageCheck, StageId, StageSpec,
  TeamGuideStep, TextFieldSpec,
} from '../shared/contract'

const check = (key: string, label: string, required = true): StageCheck => ({ key, label, required })

const text = (key: string, label: string, help: string, extra: Partial<TextFieldSpec> = {}): TextFieldSpec => ({
  key, type: 'text', label, help, required: true, placeholder: '', ...extra,
})

const textarea = (key: string, label: string, help: string, extra: Partial<TextFieldSpec> = {}): TextFieldSpec => ({
  key, type: 'textarea', label, help, required: true, placeholder: '', rows: 3, ...extra,
})

const rows = (
  key: string, label: string, help: string, itemLabels: string[], minItems: number, maxItems: number,
  extra: Partial<RowsFieldSpec> = {},
): RowsFieldSpec => ({
  key,
  type: 'rows',
  label,
  help,
  required: true,
  itemLabels,
  placeholders: itemLabels.map(() => ''),
  minItems,
  maxItems,
  ...extra,
})

const choice = (
  key: string, label: string, help: string, options: ChoiceOption[], extra: Partial<ChoiceFieldSpec> = {},
): ChoiceFieldSpec => ({
  key, type: 'choice', label, help, required: true, options, ...extra,
})

const workOrderFields = (stageId: StageId): FieldSpec[] => {
  const stageHint: Record<string, string> = {
    G3: '只做骨架：能启动，能走通“开始 → 结束 → 重开”，画面全部用占位。',
    G4: '只做灰色可玩切片：5–10 分钟、有输有赢的完整循环，仍然用占位美术。',
    G6: '一次只做一批。先风格帧，再补齐一个内容单元，最后分批替换美术或音频。',
    G7: '只修阻断问题，冻结范围，产出可复现的发布构建；不再创作新内容。',
  }
  const hint = stageHint[stageId] ?? ''

  return [
    text('workOrderTitle', '工作单标题', '用“完成后我能看到什么结果”来命名，不要用“优化一下”“继续开发”这种模糊标题。', {
      placeholder: stageId === 'G3' ? '例如：从开始到重开能跑通的占位骨架' : '例如：5–10 分钟灰色可玩切片',
      help: `${hint} 标题要让人一眼知道这张单的终点。`,
    }),
    textarea('goal', '这一单要的结果', '一句话说清：完成后用户能看到或体验到什么。写不出这一句，说明单太大，先拆。', {
      placeholder: stageId === 'G3' ? '能启动游戏，从标题进入一局，触发结束，再重新开始；所有画面先用占位。' : '写出一句可验收的结果。',
    }),
    textarea('requiredReading', '必读材料（只列必要文件或章节）', '写给规划智能体看的最小上下文，不要写“读整个项目”。例如：docs/SLICE_SPEC.md §2–4、docs/STATUS.md。', {
      placeholder: 'docs/SLICE_SPEC.md §2–4、docs/STATUS.md；按需再读具体源码文件。',
      rows: 2,
    }),
    textarea('allowedScope', '允许改动哪里', '只列本单真正需要的文件、目录或模块。同一时间一个文件只交给一个子智能体写。', {
      placeholder: '例如：src/game.js、src/data.js、index.html；必要时在 src/ 下增加最小模块。',
      rows: 2,
    }),
    textarea('outOfScope', '明确不在本单内', '至少写一条“相邻但不做”的事，这是防止范围膨胀的护栏。', {
      placeholder: '例如：完整内容、正式美术、音效、额外模式、数值精调。',
      rows: 2,
    }),
    textarea('teamSplit', '任务—角色分工建议（可选）', '不会写就留空，由规划智能体按常驻团队编制安排。可以写角色名和任务的对应关系，例如“game-core 做主循环，interface 做 HUD，build-verifier 跑构建”。不要让两个角色同时改同一个文件。', {
      required: false,
      placeholder: '例如：game-core：主循环与状态机；player-input：输入和占位界面；build-verifier：构建与验收核对。',
      rows: 2,
    }),
    rows('acceptance', '用户能观察到的验收', '写用户能看见、能操作验证的结果，不写“代码质量好”。每一条都要能在试玩或检查里确认。', ['结果（用户看到/体验到什么）', '怎么验证'], 3, 3, {
      placeholders: ['例如：从标题可以进入一局并触发结束。', '例如：亲手点开始，完成一次失败和一次重开。'],
    }),
    textarea('checks', '自动检查命令（不知道就留空）', '例如类型检查、正式构建的命令。新项目可以在 G3 先让规划智能体配置好并在报告里写明；不要写自动游玩或截图巡检。', {
      required: false,
      placeholder: '类型检查：npm run typecheck\n正式构建：npm run build',
      rows: 2,
    }),
    rows('manualSteps', '给用户的人工验收卡（2–3 步）', '不会写？把“验收”里的结果拆成 2–3 步操作。用户在 1–3 分钟内能照着做。', ['我怎么做', '我应该看到什么'], 2, 3, {
      placeholders: ['例如：在浏览器打开游戏，点“开始”。', '例如：画面进入一局；生命和资源 HUD 出现。'],
    }),
    textarea('stopConditions', '停止条件（可留空）', '留空时仍适用通用停止条件：要改玩法/范围/美术方向、要加依赖或架构、同一失败修 2 轮还不行，就停下问用户。', {
      required: false,
      placeholder: '例如：需要新增依赖、改公开规则或改动范围外文件时，先停下来问我。',
      rows: 2,
    }),
  ]
}

/** The three G6 batches, in the order recommended by the playbook. */
export const G6_BATCH_OPTIONS: ChoiceOption[] = [
  {
    value: 'styleframe',
    label: '6.0 只做风格帧',
    description: '用现有灰色场景做一张最接近最终观感的游戏内画面，最多给 2 个版本，由用户选 1 个。选完再进入批量制作。',
    tone: 'good',
  },
  {
    value: 'content',
    label: '6.1 补齐一个内容单元',
    description: '复用已锁定的机制，只补一个内容单元（例如一种敌人、一件物品、一张小地图），仍然用占位美术。',
    tone: 'normal',
  },
  {
    value: 'art',
    label: '6.2 替换一批美术或音频',
    description: '按 ART_BIBLE 的清单，一次只做一个类别：关键角色/反馈 → 首版内容 → 环境装饰 → 动画与音乐。',
    tone: 'normal',
  },
]

export const WORK_ORDER_STAGE_IDS = ['G3', 'G4', 'G6', 'G7']
export const ORCHESTRATED_STAGE_IDS = ['G3', 'G4', 'G6', 'G7']

export const STAGES: StageSpec[] = [
  {
    id: 'G0',
    order: 0,
    title: '工作台',
    phase: '准备',
    tagline: '先把轨道铺好，再写第一行游戏代码',
    summary: '插件会自动创建项目目录、git 仓库、流程规则和文档模板。工作台就绪后不需要你手工填表，G0 会直接通过。',
    intro: '你可以把这一步理解成“开工前把桌子、文件夹和规则摆好”。这里不会写任何游戏功能，也不会替你决定做什么游戏。',
    youGet: ['一个带 git 的项目目录', '根目录的 DSH_RULES.md 与 docs/ 下的流程模板', '之后每个阶段都能接着用的状态文件（由插件维护）'],
    forbidden: ['在这里写游戏代码', '安装一堆还没用到的库', '让 DSH 调研十几个引擎'],
    tip: '你之后只需要记住三份文件：STATUS 看现在在哪，WORK_ORDER 看这一单做什么，BACKLOG 放新想法。',
    artifacts: ['DSH_RULES.md', 'docs/STATUS.md', 'docs/WORK_ORDER.md'],
    fields: [],
    checks: [
      check('workspace', '项目目录与流程文档由插件自动搭好'),
      check('git', 'git 已初始化（创建项目时自动完成）'),
      check('rules', '我已了解：一次只做一张工作单，未过阶段门不进入下一阶段'),
    ],
    workOrder: false,
    orchestration: false,
    autoPass: true,
  },
  {
    id: 'G1',
    order: 1,
    title: '方向与边界',
    phase: '设计',
    tagline: '只写一页：做什么、不做什么、为什么值得做',
    summary: '先别写代码。你要产出一份一页纸的产品简报，把最值得做的核心体验说清楚，并把最容易让范围失控的想法明确排除。',
    intro: '不会选游戏类型或 2D/3D？先用下面的“3 分钟方向向导”。每个选项都写了它是什么、适合谁、首版难不难；选完会生成一份可修改的草案，你不需要从空白开始。',
    youGet: ['一份不超过一页的 PRODUCT_BRIEF.md', '一句话、最多 3 条体验支柱、至少 3 条“不做”', '清晰的画面方向：维度、镜头、设备和一局时长'],
    forbidden: ['写完整 GDD、世界观或长期路线图', '让 DSH 替你决定游戏品味', '在这个阶段写代码或选技术栈'],
    tip: '过关时，你应该能不看文档，向朋友说清“做什么、不做什么、为什么值得做”。',
    artifacts: ['docs/PRODUCT_BRIEF.md'],
    fields: [
      textarea('oneLiner', '一句话说清你的游戏', '按这个句式填：玩家在〈场景〉扮演〈角色〉，反复做〈核心动作〉对抗〈阻力〉，争取〈目标〉。不用写得漂亮，具体比华丽重要。', {
        placeholder: '玩家在_____，扮演_____，通过_____对抗_____，争取_____。',
        draftHint: '可点上方方向向导自动生成草案。',
      }),
      textarea('audience', '给谁玩、在哪玩、一局多久', '把玩家、设备/平台、一局目标时长写在一起。第一次做游戏，优先选一个设备、单人、5–8 分钟。', {
        placeholder: '目标玩家：____；平台/设备：____；一局约____分钟。',
      }),
      rows('pillars', '核心体验支柱（最多 3 条）', '支柱是这款游戏最不能丢的 3 种体验。每条都要能对应到玩家看得见的行为，不要写“好玩、沉浸、精美”。', ['体验支柱（一句话）', '在游戏里怎么被看见 / 为什么删了会伤到游戏'], 3, 3, {
        placeholders: ['例如：每次出门都在赌时间。', '例如：白天搜刮，天黑前必须决定继续冒险还是回家。'],
      }),
      rows('nonGoals', '本版明确不做（至少 3 条）', '优先写最诱人、最容易让范围失控、最耗美术或时间的功能。每条都写清为什么不做。', ['本版不做', '为什么（范围 / 成本 / 与支柱冲突）'], 3, 3, {
        placeholders: ['例如：在线联机。', '例如：需要服务器和同步，第一版会被拖慢。'],
      }),
      rows('success', '成功标准（可观察，最多 3 条）', '写你能在试玩里观察到的结果，例如“新玩家不看说明，8 分钟内能活过一夜”。不要写“好玩、沉浸”。', ['成功标准', '怎么在试玩里确认'], 3, 3, {
        placeholders: ['例如：新玩家不看说明，8 分钟内能活过第一夜。', '例如：找一位没玩过的朋友试玩，只观察不提示。'],
      }),
      textarea('artDirection', '初始美术方向（可选）', '只写约束：镜头/构图、3 个氛围关键词、颜色与可读性、明确不要的风格。这里不做美术量产。', {
        required: false,
        placeholder: '视角/构图：____；3 个氛围词：____；玩家/威胁/资源必须一眼区分：____。',
      }),
      rows('risks', '主要风险与最小验证（可选）', '最多写 3 条最可能失败的地方，以及用切片最低成本验证它的办法。', ['可能失败的地方', '切片里怎么用最小成本验证'], 1, 3, {
        required: false,
        placeholders: ['例如：资源循环不好玩。', '例如：先用 2D 灰盒做一局，只保留 2 种资源。'],
      }),
      textarea('openQuestions', '仍需你决定的问题（可选）', '最多 3 条未决问题；未决项不要写进已确定的范围。没有就留空。', {
        required: false,
        placeholder: '例如：胜负节奏偏快还是偏慢？默认建议：先做 6 分钟一局。',
        rows: 2,
      }),
    ],
    checks: [
      check('clear', '我能不看文档，说清做什么、不做什么、为什么值得做'),
      check('notDo', '每条“不做”都有原因，而且不是伪装成范围的待办清单'),
      check('onePage', '这一页能写完；我没有把完整 GDD、世界观或路线图塞进来'),
    ],
    workOrder: false,
    orchestration: false,
    autoPass: false,
  },
  {
    id: 'G2',
    order: 2,
    title: '最小切片规格',
    phase: '设计',
    tagline: '设计“一局”，不是设计一堆系统',
    summary: '把一页方向变成一条 5–10 分钟能走通的体验路线，并冻结第一版的范围上限。玩家从按下开始，到输赢、结算、重开，每一步在做什么，都要写清楚。',
    intro: '切片是“只证明核心循环成立”的最小可玩版本。不会写？可以沿用方向向导生成的切片草案，再把数值改成你想要的；先求小和完整，不求多。',
    youGet: ['2–4 页的 SLICE_SPEC.md', '一局时间线、核心循环、胜负条件、操作和初始数值', '切片预算 + 首版预算，以及明确不做的系统'],
    forbidden: ['把背包、合成、技能树、多地图、联机一次性写进去', '把技术架构和美术量产计划塞进玩法规格', '在玩家可见规则里写“待定 / TBD”'],
    tip: '判断切片够不够小：删掉一个系统，这一局还完整吗？如果还完整，就删；如果某个机制删了会伤到核心体验，就留下它。',
    artifacts: ['docs/SLICE_SPEC.md'],
    fields: [
      textarea('sliceGoal', '切片目标（一句话）', '做出一个几分钟、从开始到胜利/失败能完整走通的循环，并说明它要证明哪条核心体验。', {
        placeholder: '做一个____分钟能完整走通一局的循环，证明：____。',
        rows: 2,
      }),
      rows('timeline', '一局时间线（开局 / 中段 / 收尾）', '写玩家在每一段做什么、看到什么、面对什么选择，不是功能列表。上面的时间只是示例，可按你的时长改。', ['阶段与时间', '玩家在做什么 / 面对什么选择'], 3, 4, {
        placeholders: ['开局 0–2 分钟', '醒来，看懂目标；学会移动和第一个动作。'],
      }),
      textarea('loop', '核心循环、胜负与重开', '写清：玩家每 10–30 秒重复什么；每 2–3 分钟发生什么变化；怎么赢、怎么输；重开时重置什么。', {
        placeholder: '30 秒循环：____ → ____ → ____。\n每 2–3 分钟变化：____。\n胜利：____；失败：____；重开：____。',
        rows: 4,
      }),
      textarea('controls', '操作方式与初始数值', '写确切数值，不写 TBD。不会定数值？先给“生命 3、资源 2 种、一局 6 分钟”这种小数字，G5 试玩后再调。', {
        placeholder: '电脑：WASD 移动，E 互动，鼠标左键确认。\n数值：生命__；开始资源__；目标时间__；____。',
        rows: 3,
      }),
      rows('sliceBudget', '切片预算（G4 必须做出来）', '这是 G4 的硬上限，不是愿望单。每行写一个内容类别和数量。第一次做，1 张地图、2 种资源、1 种威胁通常就够了。', ['内容类别', '切片上限（数字）'], 3, 6, {
        placeholders: ['例如：地图 / 关卡', '例如：1 张，固定大小'],
      }),
      rows('firstVersionBudget', '首版预算（G6 最多加厚到这里）', 'G6 只允许在同类内容上增加数量，不能新增机制。这里的上限到了就停，新想法放进 Parking Lot。', ['内容类别', '首版上限（数字）'], 2, 5, {
        placeholders: ['例如：敌人 / 威胁类型', '例如：3 种，不同速度与路线'],
      }),
      textarea('outOfScope', '明确不做的系统（护栏）', '继承 G1 的“不做”，写清楚哪些系统第一版坚决没有。写“联机、账号、交易、技能树”等比写“以后再说”有用。', {
        placeholder: '不做：____、____、____。新增想法先进 BACKLOG 的 Parking Lot。',
        rows: 2,
      }),
      textarea('feedback', '界面与关键反馈必需项', '玩家要做什么决定，就必须看见什么信息。先写信息和反馈，不写视觉装饰；占位阶段用色块和文字也要能看懂。', {
        placeholder: 'HUD 必须显示：____。\n关键反馈（声音/位移/闪烁/数字）：____。\n胜负时必须显示：____。',
        rows: 3,
      }),
      rows('acceptance', '切片人工验收（G4/G5 用）', '照这个口径亲手完整试一局，不写成自动测试。至少包含赢、输和重开；用户会在 G4 照着走一遍。', ['人工验收步骤', '期望看到的结果'], 3, 4, {
        placeholders: ['从标题开始一局，不看说明。', '8 分钟内能明白目标，并能开始第一个动作。'],
      }),
    ],
    checks: [
      check('paper', '我能用纸笔推演一局，知道为什么会赢、为什么会输'),
      check('budget', '切片预算小到几天内能做出来；首版预算有数字上限'),
      check('noTbd', '没有玩家可见规则写“待定”；每个机制都能说明删了会损失什么'),
      check('locked', '我确认这是 v1.0：之后只在阶段门处修改，不在开发中临时改规则'),
    ],
    workOrder: false,
    orchestration: false,
    autoPass: false,
  },
  {
    id: 'G3',
    order: 3,
    title: '可运行骨架',
    phase: '开发',
    tagline: '先让整条链路能跑，画面全部占位',
    summary: '从标题进入一局，能触发结束，能重新开始。所有画面都是明确占位，不做美术。这个阶段只证明“游戏能跑起来”。',
    intro: '这一阶段开始进入实现。你负责把这一单写成工作单并批准；DSH 里的规划智能体会拆任务、带子智能体并行实现，最后整合和跑自动检查。',
    youGet: ['一个能启动、能走完“开始 → 结束 → 重开”的占位版本', '一次由 DSH 执行的类型检查 + 正式构建结果', '由你亲手试玩的验收记录'],
    forbidden: ['提前量产美术或音效', '加入工作单之外的功能', '自动游玩、截图巡检代替用户试玩', '让主智能体一个人包揽所有实现'],
    tip: '骨架不漂亮是正常的。它只需要证明：整条路走得通，而且你知道怎么启动、怎么验收。',
    artifacts: ['docs/WORK_ORDER.md', 'docs/TEAM.md', 'docs/ARCHITECTURE.md'],
    orchestration: true,
    fields: workOrderFields('G3'),
    checks: [
      check('launch', '我能启动游戏，从开始进入一局，触发结束，再重新开始'),
      check('placeholder', '所有画面都是明确的占位，没有提前量产美术'),
      check('checks', '类型检查 + 正式构建由 DSH 执行并报告通过'),
      check('team', '规划智能体已按常驻团队编制复用子智能体并完成整合，报告里有团队分工'),
      check('noScope', '没有顺手加入本单之外的功能或内容'),
      check('played', '我已亲自试玩这个骨架；DSH 没有替我验收'),
    ],
    workOrder: true,
    autoPass: false,
  },
  {
    id: 'G4',
    order: 4,
    title: '灰色可玩切片',
    phase: '开发',
    tagline: '5–10 分钟、有输有赢的完整循环，仍然用占位美术',
    summary: '用占位美术做出能完整玩一局的切片：有资源或取舍，有赢也有输，能重开。好玩不好玩先不下结论，先确保循环完整、规则能执行。',
    intro: '这一单仍然由规划智能体带队完成。你要在 DSH 提交报告后，亲自从头到尾玩一局，再决定是否让它进入 G5 的正式试玩与锁循环。',
    youGet: ['能完整走通的一局灰色切片', '有输有赢、可重开的循环', 'DSH 的自动检查结果和人工验收卡'],
    forbidden: ['替换正式美术或音效', '新增切片规格以外的机制或系统', '让 DSH 自动试玩或截图替代你验收'],
    tip: '如果一局走不完，不要急着加系统。优先修阻断 → 改反馈/操作清晰度 → 调数值 → 删减；不要用加功能解决不好玩。',
    artifacts: ['docs/WORK_ORDER.md', 'docs/TEAM.md', 'docs/SLICE_SPEC.md'],
    orchestration: true,
    fields: workOrderFields('G4'),
    checks: [
      check('fullLoop', '我能不看说明，在 5–10 分钟内走完一局：开始 → 输/赢 → 重开'),
      check('bothEnds', '胜利和失败两条路都能触发，重开正常'),
      check('feedback', '核心操作、资源/威胁和胜负反馈在占位美术下也能看懂'),
      check('checks', '类型检查 + 正式构建由 DSH 执行并报告通过'),
      check('team', '规划智能体已按常驻团队编制复用子智能体并完成整合，报告里有团队分工'),
      check('played', '我完整试玩过这局切片；DSH 没有用自动试玩或截图代替我'),
    ],
    workOrder: true,
    autoPass: false,
  },
  {
    id: 'G5',
    order: 5,
    title: '试玩并锁循环',
    phase: '试玩',
    tagline: '你是唯一的玩家：值得继续，才进入量产',
    summary: '把灰色切片完整玩 2–3 轮，记录卡点、无聊和想重开的瞬间，然后由你拍板：锁定循环进入 G6，或回炉 G4，或先停下。',
    intro: '这一阶段没有实现工作单，DSH 不替你试玩。你每一轮只改最值得的一处：先修阻断 bug，再改反馈和操作清晰度，再调数值，最后才考虑删减。不要用加系统解决不好玩。',
    youGet: ['2–3 轮真实试玩记录', '一个明确结论：锁定循环 / 回炉 G4 / 停止', '锁定后的机制与数值记录，供 G6 内容与美术量产使用'],
    forbidden: ['让 DSH 自动试玩、截图巡检或替你判断“好不好玩”', '在循环没被认可时进入美术与内容量产', '在 G5 临时加新机制（那是范围变更，要回到 G2）'],
    tip: '“核心循环不成立，先停下”也是有效结论，比继续做美术和内容省钱得多。同一问题最多调 3 次，整个 G5 最多 2–3 轮“修改 → 你重玩”。',
    artifacts: ['docs/REVIEW_G5.md', 'docs/SLICE_SPEC.md', 'docs/DECISIONS.md'],
    orchestration: false,
    fields: [
      rows('rounds', '试玩轮次记录（至少 2 轮）', '每轮写下结论和你真实看到的东西：哪里卡住、哪里无聊、想不想再来一局。不要填你没玩过的结果；没做过的轮次就留着，过门会检查。', ['试玩轮次与结论', '这轮改了什么 / 我观察到了什么'], 2, 3, {
        placeholders: ['第 1 轮：完成一局，结论是回炉改清晰度。', '例如：采集按钮没有反馈，我在第 2 分钟卡了 30 秒才看懂。'],
      }),
      choice('decision', '我的拍板', '这是只有你能做的决定。选择“回炉”后可点本页底部的“退回上一阶段重做”；选择“停止”就停在这里，不必为了走完流程而继续。', [
        { value: 'lock', label: '锁定循环，进入 G6', description: '我确认核心循环值得继续做；机制冻结，之后只通过数值、内容和表现增强。', tone: 'good' },
        { value: 'rework', label: '回炉：退回 G4 继续修', description: '循环方向可能成立，但阻断、反馈、节奏或数值还需要一轮修改与试玩。', tone: 'warn' },
        { value: 'stop', label: '停止：核心循环不成立', description: '先不进入量产。可以改循环或放弃；这不是失败，是省下了后面更贵的返工。', tone: 'danger' },
      ]),
      textarea('notes', '试玩结论与下一步（可选）', '写一句你现在的判断，以及希望 DSH 下一轮只改哪一处。不要一次列十条修改。', {
        required: false,
        placeholder: '例如：循环成立，但天黑预警不够明显。下一轮只改预警反馈，不同时加新系统。',
        rows: 2,
      }),
    ],
    checks: [
      check('played', '我已完整试玩至少 2 轮，并如实记录了观察'),
      check('tuned', '每轮问题都按“修阻断 → 改反馈 → 调数值 → 删减”处理，没有用加系统掩盖不好玩'),
      check('worth', '我确认核心循环值得继续做，核心机制可以冻结'),
    ],
    workOrder: false,
    autoPass: false,
  },
  {
    id: 'G6',
    order: 6,
    title: '内容与美术量产',
    phase: '量产',
    tagline: '先风格帧，再整体可玩，后批量变美',
    summary: '机制已经锁定，现在按顺序把首版内容补齐，再把占位美术和音频一批批替换。每一步都有自己的工作单和你的验收，不一次做完才给你看。',
    intro: '这一页可能要用多张工作单：先做 6.0 风格帧，再做 6.1 内容补齐，最后做 6.2 美术音频替换。每完成一批，先让 DSH 提交报告、你验收，再点“归档并新建下一批”开下一张单。只有全部完成后才过 G6。',
    youGet: ['一张由你选定的游戏内风格帧', '首版预算内的内容全部补齐', '关键反馈与资产按批次替换，占位清零或明确延期'],
    forbidden: ['借美术/新内容之名重做循环或大重构', '同时开启多个内容/美术批次', '一次生成几十个没有验收的资产', '新增机制（新想法进 Parking Lot）'],
    tip: '风格帧是花小钱防止整套素材返工。每批资产都回到真实游戏画面里验收，不看孤立素材的“漂亮程度”。',
    artifacts: ['docs/WORK_ORDER.md', 'docs/TEAM.md', 'docs/ART_BIBLE.md', 'docs/work-orders/'],
    orchestration: true,
    fields: [
      choice('batchKind', '这一批做哪一步？', '按 6.0 → 6.1 → 6.2 的顺序推进。每张工作单只对应一批；切换批次时，先在上一批提交报告并点“归档并新建下一批”。', G6_BATCH_OPTIONS),
      ...workOrderFields('G6'),
    ],
    checks: [
      check('style', 'G6.0 风格帧已由我选定（最多 2 版中选 1 版），并写进 ART_BIBLE'),
      check('content', 'G6.1 首版预算内的内容已补齐，每一批都在游戏里由我验收'),
      check('art', 'G6.2 关键资产与音效已按批次替换，占位已清零或明确延期'),
      check('mechanism', '核心机制保持冻结，没有借内容/美术之名新增机制或大重构'),
      check('team', '规划智能体已按常驻团队编制复用子智能体并完成整合，报告里有团队分工'),
      check('target', '我能在目标设备上正常游玩，关键内容可一眼识别，性能可接受'),
    ],
    workOrder: true,
    autoPass: false,
  },
  {
    id: 'G7',
    order: 7,
    title: '加固与发布',
    phase: '发布',
    tagline: '只修阻断，不再创作；在目标环境验收发布',
    summary: '冻结范围，只修 P0/P1 阻断问题，产出可复现的发布构建；你回到 README，从目标环境完整玩一局，确认后发布。',
    intro: '最后一步不是“再加一点”。DSH 的规划智能体带队只修阻断、整理发布构建和 README；你只需要在目标环境用发布版本完整试玩，再决定是否发布。',
    youGet: ['没有未解决阻断问题的发布构建', '可复现的构建步骤、版本号与启动/游玩说明', '你在目标环境完整试玩通过的记录'],
    forbidden: ['加功能、加内容、重做数值', '顺手优化画面', '发布后立刻再加一轮内容', '未经你同意新增自动游玩或回归测试套件'],
    tip: '发布后先收集反馈，再决定是否发补丁。新功能进入下一版的 G1/G2，而不是在已发布版本上不断叠加。',
    artifacts: ['docs/WORK_ORDER.md', 'docs/TEAM.md', 'docs/RELEASE_CHECKLIST.md', 'docs/STATUS.md'],
    orchestration: true,
    fields: workOrderFields('G7'),
    checks: [
      check('blockers', '我列出的 P0/P1 阻断问题已修复，没有未解决的阻断问题'),
      check('build', '正式发布构建可复现，版本号、启动/游玩说明和已知限制已写清'),
      check('target', '我在目标环境用发布构建完整试玩通过（含刷新或重开）'),
      check('frozen', '范围已冻结：没有在本阶段新增功能、内容或重做数值'),
      check('team', '规划智能体已按常驻团队编制复用子智能体并完成整合，报告里有团队分工'),
    ],
    workOrder: true,
    autoPass: false,
  },
]

export const STAGE_BY_ID = Object.fromEntries(STAGES.map((stage) => [stage.id, stage]))
export const STAGE_IDS = STAGES.map((stage) => stage.id)
export const STAGE_INDEX = Object.fromEntries(STAGES.map((stage, index) => [stage.id, index]))

export const PROMPTS: Record<StageId, string> = {
  G0: '',
  G1: '你处于游戏开发模式，是用户的 AI 游戏导演。先调用 game_workflow status 读当前 G1 草案。像聊天一样一次只问一个关键问题，先问玩家想要的感觉；需要时用 game_reference_search 找 2–3 个同类游戏，每个只展示一张官方截图和预告片链接让用户选“哪个感觉更像”。用户每回答一次就用 update_fields 把对应方向字段代写好，不要要求用户填表。准备好后用 game_owner_decision 的 pass_gate 请用户在对话选择卡上确认进入 G2；用户没确认前不要声称已通过。',
  G2: '你处于 G2 最小切片设计。先读当前状态和方向，用对话一次只问一个会影响一局体验的问题，把用户的想法翻译成一局的时间线、核心循环、胜负与重开、操作/数值、切片预算、首版预算和人工验收，并用 update_fields 代写。不要保留 TBD，不要写代码，不要让用户填表。准备好后用 game_owner_decision 的 pass_gate 请用户亲自确认进入 G3。',
  G3: '当前是 G3 工作单阶段（工作单 {workOrderId}）。先用 status 读草案与团队编制；若工作单还没写好，根据方向和当前对话用 update_fields 代写完整工作单（目标、必读、允许范围、不做项、验收、人工步骤、团队分工），不要要求用户填表。然后用 game_owner_decision 的 approve_work_order 请用户亲自批准。用户批准后先用 submit_plan 登记计划，复用已有常驻角色（新专长才通过 upsert_team_roles 追加），按当前环境允许的并发分波实现骨架；实际并发受限于环境，同一文件只让一个角色写，Agent Teams 工具不可用要如实告诉用户并请其开启 Team 模式。完成后运行类型检查与正式构建，用 submit_report（必填 team_summary）登记结果，再请用户亲手试玩；用户认可后用 game_owner_decision 的 pass_gate 请用户在对话里确认过门，不要自行开始下一单。',
  G4: '当前是 G4 灰色可玩切片（工作单 {workOrderId}）。先读工作单、方向和 G3 反馈；如果草案不完整，用 update_fields 代写这一单，不要等用户填表，然后用 game_owner_decision 的 approve_work_order 请用户批准。批准后先 submit_plan，再复用常驻团队：把任务交给最匹配的已有角色，只有新专长才新增角色；同一文件同一时间只一个角色写，Agent Teams 工具不可用必须如实说并请用户开启根会话 Team 模式。做出 5–10 分钟有输有赢、能重开的占位美术完整循环，Lead 负责整合与检查，完成后 submit_report（必填 team_summary），请用户亲测；用户反馈后修最小必要处，最后用 game_owner_decision 的 pass_gate 请用户确认。严禁用自动试玩代替用户试玩。',
  G5: '',
  G6: '当前是 G6 内容与美术量产，一批一批来（本批 {batchLabel}，工作单 {workOrderId}）。先用 status，若本批工作单未写好则用 update_fields 代写（不要等用户填表），再用 game_owner_decision 的 approve_work_order 请用户批准。批准后 submit_plan，优先复用常驻团队，把互不重叠的资产/文件范围分波派发（并发受当前环境限制；Agent Teams 工具不可用要明说并请用户开启 Team 模式）；核心机制冻结，一次只做这一批。Lead 整合并运行检查后 submit_report（必填 team_summary），请用户逐批在真实游戏中验收。本批完成并获用户同意后，用 game_owner_decision 的 archive_work_order 请用户亲自归档，才能开始下一批；全部批次与检查满足后，用 game_owner_decision 的 pass_gate 请用户拍板进入 G7。',
  G7: '当前是 G7 加固与发布（工作单 {workOrderId}）。先用 status；如果工作单不完整，用 update_fields 代写只修 P0/P1 阻断的发布工作单，再用 game_owner_decision 的 approve_work_order 请用户批准。批准后 submit_plan，优先复用常驻角色负责阻断修复、发布构建、README/版本核对，Lead 审查整合并运行检查；Agent Teams 工具不可用必须如实说并请用户开启 Team 模式。完成后 submit_report（必填 team_summary 和实际检查结果），请用户在目标环境用发布构建亲手试玩；最后由用户通过 game_owner_decision 的 pass_gate 拍板完成，不自行发布或扩范围。',
}

export const TEAM_GUIDE: TeamGuideStep[] = [
  {
    step: '你：写结果和验收',
    detail: '你负责“做出什么结果、怎么算好”，不需要懂实现。不确定的技术细节交给规划智能体决定。',
  },
  {
    step: '规划智能体：先建常驻团队',
    detail: '开工时先设计子智能体编制：需要多少个角色、各管什么、能改哪些文件、什么时候调用、复用时带什么上下文。角色可以有几十个，每个都要有唯一名字和明确分工，并登记到 status 和 docs/TEAM.md。',
  },
  {
    step: '子智能体：常驻专长，持续复用',
    detail: '同一角色会被反复调用，保留自己的任务上下文，不用每次重读全部资料。新任务优先交给最匹配的已有角色；只有新专长才新增角色。实际并发按 DSH 当前限制分波执行，同一文件只交给一个角色写。',
  },
  {
    step: '规划智能体：整合和检查',
    detail: '所有子任务交回后，它亲自审查改动、解决冲突、整合代码并运行类型检查和正式构建，再把结果写进报告。',
  },
  {
    step: '你：试玩和拍板',
    detail: '你只对接规划智能体，不用逐个指挥子智能体。照着 2–3 步验收卡亲手试玩，再决定通过、修一轮或退回上一阶段。',
  },
]
