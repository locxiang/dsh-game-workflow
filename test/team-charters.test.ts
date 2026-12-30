import { test } from 'node:test'
import assert from 'node:assert/strict'

import {
  ARCHITECTURE_LAYERS,
  boundaryForRole,
  charterPath,
  layersForRole,
  renderArchitectureGuide,
  renderRoleCharter,
  renderTeamCharterIndex,
  safeRoleSlug,
  type ArchitectureLayerId,
  type CharterContext,
  type RoleLike,
} from '../src/workflow/team-charters'

const CJK = /[\u3400-\u9fff]/g
const cjkCount = (text: string): number => (text.match(CJK) ?? []).length

const gameplay = {
  name: 'gameplay-core',
  title: '核心玩法工程师',
  mission: '实现并保护核心循环与规则。',
  owns: 'src/core, src/data',
  whenToUse: '核心规则。',
  contextBrief: '规则边界与已有测试。',
}

const ui = {
  name: 'ui-feedback',
  title: '界面反馈工程师',
  mission: '实现 HUD 与操作反馈。',
  owns: 'src/ui, src/view',
  whenToUse: '界面。',
  contextBrief: '风格帧。',
}

const contract = {
  name: 'contract-engineer',
  title: '契约工程师',
  mission: '维护共享契约。',
  owns: 'src/shared/contract.ts',
  whenToUse: '契约。',
  contextBrief: '接口稳定。',
}

const build = {
  name: 'build-engineer',
  title: '构建工程师',
  mission: '维护构建。',
  owns: 'build, package.json, scripts/',
  whenToUse: '工程。',
  contextBrief: '构建命令。',
}

const docs = {
  name: 'docs-writer',
  title: '文档记录员',
  mission: '维护交付记录。',
  owns: 'docs/**, README.md',
  whenToUse: '文档。',
  contextBrief: '记录。',
}

const roles: RoleLike[] = [gameplay, ui, contract, build, docs]

const context: CharterContext = {
  projectName: '星尘背包',
  stack: 'Phaser 3 + TypeScript',
  roles,
  domains: ['背包', '战斗'],
  features: ['第一关可玩闭环'],
}

test('架构模型覆盖九层，职责完整且依赖方向单向无环', () => {
  const ids = ARCHITECTURE_LAYERS.map((layer) => layer.id)
  const expected: ArchitectureLayerId[] = [
    'contract', 'domain', 'application', 'platform', 'ui', 'content', 'assets', 'tests', 'build',
  ]
  assert.deepEqual([...ids].sort(), [...expected].sort())
  assert.equal(new Set(ids).size, ids.length)

  const byId = new Map(ARCHITECTURE_LAYERS.map((layer) => [layer.id, layer]))
  for (const layer of ARCHITECTURE_LAYERS) {
    assert.ok(layer.title.trim().length > 0, `${layer.id} 缺少标题`)
    assert.ok(layer.responsibility.trim().length > 0, `${layer.id} 缺少职责`)
    assert.ok(layer.examples.length > 0, `${layer.id} 缺少示例`)
    assert.ok(layer.notResponsibleFor.length > 0, `${layer.id} 缺少“不负责”边界`)
    for (const dep of layer.allowedToDependOn) {
      assert.ok(byId.has(dep), `${layer.id} 依赖了不存在的层 ${dep}`)
      assert.notEqual(dep, layer.id, `${layer.id} 不应依赖自身`)
    }
  }

  // 依赖图必须是无环 DAG（依赖边只允许指向更内层）。
  const visiting = new Set<ArchitectureLayerId>()
  const visited = new Set<ArchitectureLayerId>()
  const visit = (id: ArchitectureLayerId): void => {
    if (visited.has(id)) return
    assert.ok(!visiting.has(id), `检测到循环依赖：${id}`)
    visiting.add(id)
    for (const dep of byId.get(id)?.allowedToDependOn ?? []) visit(dep)
    visiting.delete(id)
    visited.add(id)
  }
  for (const id of ids) visit(id)
  assert.equal(visited.size, ids.length)

  // 关键依赖边界：规则/内容/平台只依赖契约；业务层不能反向依赖 UI/引擎/测试。
  assert.deepEqual(byId.get('contract')?.allowedToDependOn, [])
  assert.deepEqual(byId.get('domain')?.allowedToDependOn, ['contract'])
  assert.deepEqual(byId.get('content')?.allowedToDependOn, ['contract'])
  assert.deepEqual(byId.get('platform')?.allowedToDependOn, ['contract'])
  assert.deepEqual(byId.get('assets')?.allowedToDependOn, [])
  assert.deepEqual(byId.get('build')?.allowedToDependOn, [])
  const appDeps = byId.get('application')?.allowedToDependOn ?? []
  assert.ok(appDeps.includes('domain') && appDeps.includes('content') && appDeps.includes('platform'))
  assert.ok(!appDeps.includes('ui'))
  const uiDeps = byId.get('ui')?.allowedToDependOn ?? []
  assert.ok(uiDeps.includes('application') && uiDeps.includes('assets'))
  assert.ok(!uiDeps.includes('domain') && !uiDeps.includes('platform'))
  for (const layer of ARCHITECTURE_LAYERS) {
    assert.ok(!layer.allowedToDependOn.includes('tests'), `${layer.id} 不应依赖测试层`)
  }
  assert.ok((byId.get('tests')?.allowedToDependOn ?? []).includes('domain'))
})

test('根据 owns 的路径与关键词推断拥有层，并尊重否定句和空边界', () => {
  const cases: Array<[string, ArchitectureLayerId[]]> = [
    ['src/core, src/data', ['domain', 'content']],
    ['src/ui, src/view', ['ui']],
    ['src/platform, src/input, src/save', ['platform']],
    ['build, package.json, scripts/', ['build']],
    ['assets', ['assets']],
    ['tests/**', ['tests']],
    ['src/shared/contract.ts', ['contract']],
    ['src/app, src/systems', ['application']],
  ]
  for (const [owns, expected] of cases) {
    assert.deepEqual(layersForRole({ owns }), expected, `owns=${owns}`)
    const boundary = boundaryForRole({ owns })
    assert.equal(boundary.source, 'layers')
    assert.equal(boundary.ownedLayers.length + boundary.readOnlyLayers.length, ARCHITECTURE_LAYERS.length)
    assert.deepEqual(boundary.forbiddenLayers, boundary.readOnlyLayers)
    assert.ok(boundary.writeScopes.length > 0, `owns=${owns} 应识别出路径`)
  }

  // 路径优先：同时提到“测试玩法规则和界面”时有 tests 路径，就不再按关键词扩层。
  const qa = boundaryForRole({ owns: 'tests/**, 测试玩法规则和界面' })
  assert.deepEqual(qa.ownedLayers, ['tests'])
  assert.ok(qa.signals.includes('path:tests/**'))

  // 没有路径命中时用关键词兜底；“不改/不碰”后的内容不计入。
  const content = boundaryForRole({ owns: '只写游戏玩法规则与关卡数值，不改界面' })
  assert.deepEqual(content.ownedLayers, ['domain', 'content'])
  assert.equal(content.source, 'layers')
  assert.ok(content.signals.some((signal) => signal.startsWith('keyword:')))
  assert.deepEqual(boundaryForRole({ owns: '负责界面，不碰玩法规则' }).ownedLayers, ['ui'])
  assert.deepEqual(boundaryForRole({ owns: '负责工程配置与构建脚本，不改测试' }).ownedLayers, ['build'])

  // 只有非代码范围（文档）时不臆造层，但仍保留写入路径；空角色/无信息角色安全返回空集。
  const docsOnly = boundaryForRole({ owns: 'docs/**, README.md' })
  assert.deepEqual(docsOnly.ownedLayers, [])
  assert.equal(docsOnly.source, 'scope-only')
  assert.deepEqual(docsOnly.writeScopes, ['docs/**', 'README.md'])
  assert.equal(docsOnly.readOnlyLayers.length, ARCHITECTURE_LAYERS.length)

  const empty = boundaryForRole({})
  assert.deepEqual(empty.ownedLayers, [])
  assert.deepEqual(empty.writeScopes, [])
  assert.equal(empty.source, 'fallback')
  const vague = boundaryForRole({ owns: '只写被分配的文件。' })
  assert.deepEqual(vague.ownedLayers, [])
  assert.equal(vague.source, 'fallback')
})

test('角色章程包含使命、拥有/禁止/报备/自主、流程、规范与验收，篇幅合规', () => {
  const charter = renderRoleCharter(gameplay, context)

  assert.ok(charter.startsWith('# 核心玩法工程师 · 角色章程\n'))
  assert.ok(charter.endsWith('\n'))
  for (const heading of [
    '## 身份与使命',
    '## 玩家价值',
    '## 项目与架构',
    '## 你的层与写入范围',
    '## 分层依赖规则',
    '## 工作流程（先读 → 最小改动 → 检查 → 报告）',
    '## 工程规范',
    '## 协作与共享文件 ownership',
    '## 验收与停止求助条件',
  ]) {
    assert.ok(charter.includes(heading), `章程缺少 ${heading}`)
  }

  // 身份使命与项目上下文。
  assert.match(charter, /核心玩法工程师/)
  assert.match(charter, /`gameplay-core`/)
  assert.match(charter, /实现并保护核心循环与规则/)
  assert.match(charter, /核心规则/)
  assert.match(charter, /规则边界与已有测试/)
  assert.match(charter, /星尘背包/)
  assert.match(charter, /Phaser 3 \+ TypeScript/)
  assert.match(charter, /背包、战斗/)
  assert.match(charter, /第一关可玩闭环/)
  assert.match(charter, /玩家/)
  assert.match(charter, /可验收/)

  // 拥有/可读/禁止/报备/自主。
  assert.match(charter, /主要拥有层\*\*：玩法规则核心（domain）、内容与数值数据（content）/)
  assert.match(charter, /明确写入范围\*\*：`src\/core`、`src\/data`/)
  assert.match(charter, /可读（只读）/)
  assert.match(charter, /禁止直接改/)
  assert.match(charter, /其余层中属别角色\/Lead/)
  assert.match(charter, /需先向 Lead 报备的跨层改动/)
  assert.match(charter, /不先斩后奏、不复制绕开/)
  assert.match(charter, /自主权限/)
  assert.match(charter, /自主决定/)
  assert.match(charter, /常规细节别停下问/)
  assert.match(charter, /只在越界、契约变化、口味\/视觉\/数值取舍、破坏性或不可逆改动时升级/)

  // 分层依赖规则。
  assert.match(charter, /禁止反向和循环/)
  assert.match(charter, /domain 只依赖 contract/)
  assert.match(charter, /content 只依赖 contract 放数据/)
  assert.match(charter, /platform 只依赖 contract 接口/)
  assert.match(charter, /tests 可依赖被测各层但不得为通过改逻辑/)

  // 工作流程顺序与内容。
  const flow = ['**先读**', '**最小改动**', '**检查**', '**报告**'].map((step) => charter.indexOf(step))
  assert.ok(flow.every((index) => index > 0), '工作流程四步缺失')
  assert.deepEqual([...flow].sort((a, b) => a - b), flow, '工作流程应按先读→最小改动→检查→报告排列')
  assert.match(charter, /不删检查、不放宽断言/)
  assert.match(charter, /不予伪造|不伪造|不把“写完代码”当“验证通过”/)

  // 工程规范、协作单写者、复用与数据驱动、不造假。
  assert.match(charter, /优先复用\/扩展已有实现，不重复造轮子/)
  assert.match(charter, /不改硬编码|不硬编码进规则/)
  assert.match(charter, /数据驱动/)
  assert.match(charter, /不伪造测试或验收结果/)
  assert.match(charter, /假测试/)
  assert.match(charter, /不做顺手改别层|不顺手改别层|不重复实现/)
  assert.match(charter, /单写者/)
  assert.match(charter, /同一文件同一时间只允许一个角色写/)
  assert.match(charter, /共享入口不抢写/)
  assert.match(charter, /交接/)

  // 验收与停止求助。
  assert.match(charter, /必须停下求助/)
  assert.match(charter, /只能靠伪造交差/)
  assert.match(charter, /先做不被阻塞的部分/)

  assert.doesNotMatch(charter, /undefined|NaN|\[object Object\]|\bnull\b/)

  const count = cjkCount(charter)
  assert.ok(count >= 800, `章程过短：${count}`)
  assert.ok(count <= 1500, `章程超过 1500 中文字：${count}`)
})

test('不同角色得到不同的层、禁止范围与章程内容', () => {
  const gameplayBoundary = boundaryForRole(gameplay)
  const uiBoundary = boundaryForRole(ui)
  const contractBoundary = boundaryForRole(contract)
  const buildBoundary = boundaryForRole(build)
  const docsBoundary = boundaryForRole(docs)

  assert.deepEqual(gameplayBoundary.ownedLayers, ['domain', 'content'])
  assert.ok(gameplayBoundary.readOnlyLayers.includes('ui'))
  assert.ok(gameplayBoundary.readOnlyLayers.includes('platform'))
  assert.ok(gameplayBoundary.readOnlyLayers.includes('build'))
  assert.ok(!gameplayBoundary.readOnlyLayers.includes('domain'))

  assert.deepEqual(uiBoundary.ownedLayers, ['ui'])
  assert.deepEqual(uiBoundary.readOnlyLayers, [
    'contract', 'domain', 'application', 'platform', 'content', 'assets', 'tests', 'build',
  ])
  assert.ok(!uiBoundary.readOnlyLayers.includes('ui'))

  assert.deepEqual(contractBoundary.ownedLayers, ['contract'])
  assert.ok(contractBoundary.readOnlyLayers.includes('domain'))
  assert.ok(contractBoundary.readOnlyLayers.includes('ui'))

  assert.deepEqual(buildBoundary.ownedLayers, ['build'])
  assert.ok(buildBoundary.readOnlyLayers.includes('tests'))

  assert.deepEqual(docsBoundary.ownedLayers, [])
  assert.equal(docsBoundary.source, 'scope-only')
  assert.deepEqual(docsBoundary.readOnlyLayers, ARCHITECTURE_LAYERS.map((layer) => layer.id))

  const gameplayCharter = renderRoleCharter(gameplay, context)
  const uiCharter = renderRoleCharter(ui, context)
  const contractCharter = renderRoleCharter(contract, context)
  const buildCharter = renderRoleCharter(build, context)
  const docsCharter = renderRoleCharter(docs, context)

  assert.notEqual(gameplayCharter, uiCharter)
  assert.notEqual(uiCharter, contractCharter)
  assert.match(gameplayCharter, /\*\*主要拥有层\*\*：玩法规则核心（domain）、内容与数值数据（content）/)
  assert.match(uiCharter, /\*\*主要拥有层\*\*：表现与界面（ui）/ )
  assert.match(contractCharter, /\*\*主要拥有层\*\*：共享契约与类型（contract）/)
  assert.match(buildCharter, /\*\*主要拥有层\*\*：构建与工程工具（build）/)
  assert.match(docsCharter, /尚未从 owns 推断出明确层/)

  // 每个角色只在自己的范围内写，路径写入章程。
  assert.ok(gameplayCharter.includes('`src/core`') && gameplayCharter.includes('`src/data`'))
  assert.ok(uiCharter.includes('`src/ui`') && !uiCharter.includes('`src/core`'))
  assert.ok(contractCharter.includes('`src/shared/contract.ts`'))
  assert.ok(buildCharter.includes('`package.json`') && buildCharter.includes('`scripts/`'))
  assert.ok(docsCharter.includes('`docs/**`') && docsCharter.includes('`README.md`'))

  // 章程不是模板套话：各自拥有层的标题/价值/禁止层不同。
  assert.match(gameplayCharter, /玩家每次操作都得到公平而有趣的回应/)
  assert.match(uiCharter, /玩家看得懂、点得动、反馈及时/)
  assert.match(contractCharter, /同一套清晰约定协作/)
  assert.match(buildCharter, /一键检查、构建与发布/)
  assert.match(uiCharter, /其余层中属别角色\/Lead/)
  assert.ok(buildBoundary.forbiddenLayers.includes('content'))
  assert.ok(!uiBoundary.forbiddenLayers.includes('ui'))
})

test('charterPath 清洗角色名，任何输入都不能目录穿越或变成绝对路径', () => {
  assert.equal(charterPath('gameplay-core'), 'docs/team-prompts/gameplay-core.md')
  assert.equal(charterPath('../../etc/passwd'), 'docs/team-prompts/etc-passwd.md')
  assert.equal(charterPath('..\\..\\x'), 'docs/team-prompts/x.md')
  assert.equal(charterPath('a/b'), 'docs/team-prompts/a-b.md')
  assert.equal(charterPath('UPPER Case'), 'docs/team-prompts/upper-case.md')
  assert.equal(charterPath('核心玩法'), 'docs/team-prompts/role.md')
  assert.equal(charterPath(''), 'docs/team-prompts/role.md')
  assert.equal(charterPath('   '), 'docs/team-prompts/role.md')

  assert.equal(safeRoleSlug('UPPER Case'), 'upper-case')
  assert.equal(safeRoleSlug('123'), 'role-123')
  assert.equal(safeRoleSlug(null), 'role')
  assert.equal(safeRoleSlug('x'.repeat(200)).length, 48)

  const hostile = [
    '..', '../..', '../../etc/passwd', '/etc/passwd', 'C:\\Windows\\System32\\cmd',
    '..\\..\\x', 'docs/../secret', 'a//b', '／etc/passwd', '%2e%2e%2fsecret',
    '核心玩法', '--..--', '', '   ', '\0', 'x'.repeat(200), 'a/../../b',
  ]
  for (const name of hostile) {
    const path = charterPath(name)
    assert.ok(path.startsWith('docs/team-prompts/'), `${JSON.stringify(name)} → ${path}`)
    assert.ok(path.endsWith('.md'), `${JSON.stringify(name)} → ${path}`)
    assert.ok(!path.includes('..'), `路径含 ..：${path}`)
    assert.ok(!path.includes('\\'), `路径含反斜杠：${path}`)
    assert.ok(!path.includes('\0'), `路径含空字节：${path}`)
    assert.equal(path.split('/').length, 3, `路径层级异常：${path}`)
    const slug = path.slice('docs/team-prompts/'.length, -'.md'.length)
    assert.match(slug, /^[a-z][a-z0-9-]*$/, `slug 不合法：${slug}`)
    assert.ok(slug.length <= 48, `slug 过长：${slug}`)
  }
})

test('章程索引讲清用法、覆盖全部角色与写入边界、冲突和交接，空编制也能用', () => {
  const index = renderTeamCharterIndex(context)

  assert.ok(index.startsWith('# 团队角色章程与写入边界（TEAM_PROMPTS）'))
  for (const heading of [
    '## 怎么用', '## 角色索引', '## 写入边界总览',
    '## 共享入口、契约与其他角色文件', '## 冲突处理与交接协议',
  ]) {
    assert.ok(index.includes(heading), `索引缺少 ${heading}`)
  }

  // 用法：派活前复制对应章程并附本轮任务/边界；长期规则与临时任务分开。
  assert.match(index, /把全文作为子智能体的系统提示词\/开场规则/)
  assert.match(index, /本轮任务/)
  assert.match(index, /允许文件/)
  assert.match(index, /验收标准/)
  assert.match(index, /同一文件同一时间只交给一个角色写/)
  assert.match(index, /长期规则与临时任务分开/)
  assert.match(index, /docs\/team-prompts\/<name>\.md/)
  assert.ok(index.includes('星尘背包') && index.includes('Phaser 3 + TypeScript'))
  assert.ok(index.includes('背包、战斗') && index.includes('第一关可玩闭环'))

  // 角色索引 + 写入边界总览覆盖每个角色的标题、名字、章程路径、拥有层与路径。
  for (const role of [gameplay, ui, contract, build, docs]) {
    assert.ok(index.includes(role.title), `索引缺少角色 ${role.title}`)
    assert.ok(index.includes(role.name), `索引缺少角色名 ${role.name}`)
    assert.ok(index.includes(charterPath(role.name)), `索引缺少章程路径 ${charterPath(role.name)}`)
    for (const scope of boundaryForRole(role).writeScopes) {
      assert.ok(index.includes(scope), `索引边界缺少 ${scope}`)
    }
  }
  assert.match(index, /玩法规则核心（domain）、内容与数值数据（content）/)
  assert.match(index, /表现与界面（ui）/)
  assert.match(index, /共享契约与类型（contract）/)
  assert.match(index, /构建与工程工具（build）/)
  assert.match(index, /未推断（待 Lead 指派）/)

  // 共享入口、契约、依赖/构建、生成物与其他角色文件。
  assert.match(index, /共享入口/)
  assert.match(index, /不抢写/)
  assert.match(index, /依赖与构建配置/)
  assert.match(index, /插件生成的文档与状态/)
  assert.match(index, /其他角色的文件/)
  assert.match(index, /接口请求/)

  // 冲突与交接协议。
  for (const phrase of [
    '文件冲突（单写者）', '跨层依赖', '共享契约变更',
    '发现别层缺陷或越界改动', '交接', '求助时机', '升级处理',
  ]) {
    assert.ok(index.includes(phrase), `冲突协议缺少 ${phrase}`)
  }
  assert.match(index, /不抢写、不覆盖、不私自回滚/)
  assert.match(index, /实现细节与局部写法自行决定/)
  assert.match(index, /临时授权只对当轮有效/)

  const emptyIndex = renderTeamCharterIndex({})
  assert.match(emptyIndex, /尚无已登记角色/)
  assert.match(emptyIndex, /暂无角色边界可展示/)
  assert.match(emptyIndex, /## 怎么用/)
  assert.match(emptyIndex, /## 角色索引/)
  assert.match(emptyIndex, /## 写入边界总览/)
  assert.match(emptyIndex, /## 冲突处理与交接协议/)
  assert.doesNotMatch(emptyIndex, /undefined|NaN|\[object Object\]|\bnull\b/)
})

test('架构指南覆盖九层、依赖方向、所有权矩阵与共同规则，并适配多种游戏技术栈', () => {
  const guide = renderArchitectureGuide(context)

  assert.ok(guide.startsWith('# 项目分层架构与写入边界指南（ARCHITECTURE_LAYERS）'))
  for (const heading of [
    '## 一分钟看懂', '## 九层职责速查', '## 依赖方向', '## 按技术栈落地',
    '## 所有权矩阵', '## 共同规则',
  ]) {
    assert.ok(guide.includes(heading), `架构指南缺少 ${heading}`)
  }

  // 每一层的标题、id、职责、示例与“不负责”都进入指南。
  for (const layer of ARCHITECTURE_LAYERS) {
    assert.ok(guide.includes(layer.title), `架构指南缺少层标题 ${layer.title}`)
    assert.ok(guide.includes('`' + layer.id + '`'), `架构指南缺少层 id ${layer.id}`)
    assert.ok(guide.includes(layer.responsibility), `架构指南缺少 ${layer.id} 职责`)
    assert.ok(guide.includes(layer.examples[0]), `架构指南缺少 ${layer.id} 示例`)
    assert.ok(guide.includes(layer.notResponsibleFor[0]), `架构指南缺少 ${layer.id} 不负责项`)
  }

  // 依赖方向与常见越界。
  assert.match(guide, /ui ──▶ application ──▶ domain ──▶ contract/)
  assert.match(guide, /platform ──▶ contract/)
  assert.match(guide, /tests ──▶ 被测各层/)
  assert.match(guide, /build ──▶ 只管理工程配置与工具链/)
  assert.match(guide, /禁止反向依赖和循环依赖/)
  assert.match(guide, /不绕层/)
  assert.match(guide, /常见越界/)
  assert.match(guide, /ui` 里写伤害公式|`ui` 里写伤害公式/)

  // 适配 2D Web / 3D / 引擎小游戏，且不是企业 DDD 模板。
  assert.match(guide, /2D Web/)
  assert.match(guide, /3D \/ WebGL/)
  assert.match(guide, /引擎小游戏/)
  assert.match(guide, /不是企业级 DDD/)
  assert.ok(guide.includes('星尘背包') && guide.includes('Phaser 3 + TypeScript'))
  assert.ok(guide.includes('背包、战斗') && guide.includes('第一关可玩闭环'))

  // 所有权矩阵逐角色逐层与推断结果一致（● 主写，○ 只读/可调用）。
  for (const role of [gameplay, ui, contract, build, docs]) {
    const boundary = boundaryForRole(role)
    const expectedCells = ARCHITECTURE_LAYERS.map((layer) =>
      boundary.ownedLayers.includes(layer.id) ? '●' : '○')
    const row = guide.split('\n').find((line) => line.startsWith(`| **${role.title}**（\`${role.name}\`） |`))
    assert.ok(row, `所有权矩阵缺少 ${role.name}`)
    const cells = row.split('|').slice(2, -1).map((cell) => cell.trim())
    assert.deepEqual(cells, expectedCells, `${role.name} 的所有权矩阵行不符`)
  }
  assert.match(guide, /未推断出明确层的角色/)
  assert.match(guide, /docs-writer/)
  assert.match(guide, /空编制下所有层默认为只读|空边界/)

  // 共同规则与接口请求模板。
  for (const phrase of [
    '**写入边界**', '**跨层与共享入口**', '**契约变更**', '**复用优先**',
    '**数据驱动**', '**真实交付**', '**插件生成物**', '**空边界**', '**规则冲突**',
  ]) {
    assert.ok(guide.includes(phrase), `共同规则缺少 ${phrase}`)
  }
  assert.match(guide, /同一文件同一时间单写者|同一文件同一时间只允许一个角色写/)
  assert.match(guide, /不伪造测试结果/)
  assert.match(guide, /不写永远通过的假测试/)
  assert.match(guide, /接口请求模板/)

  const emptyGuide = renderArchitectureGuide({})
  assert.match(emptyGuide, /## 九层职责速查/)
  assert.match(emptyGuide, /## 所有权矩阵/)
  assert.match(emptyGuide, /## 共同规则/)
  assert.match(emptyGuide, /暂无角色/)
  assert.match(emptyGuide, /空编制下所有层默认为只读/)
  assert.doesNotMatch(emptyGuide, /undefined|NaN|\[object Object\]|\bnull\b/)
})