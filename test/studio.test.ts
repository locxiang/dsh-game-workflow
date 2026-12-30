import { test } from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { createWorkflowService } from '../src/workflow/service'
import { WorkflowError } from '../src/workflow/errors'
import type { ProjectView, StudioSlice } from '../src/shared/contract'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=', 'base64')

async function expectCode(promise: Promise<unknown>, code: string): Promise<void> {
  await assert.rejects(promise, (error: any) => {
    assert.equal(error instanceof WorkflowError, true, `expected WorkflowError, got ${String(error)}`)
    assert.equal(error.code, code, `expected ${code}, got ${error.code}: ${error.message}`)
    return true
  })
}

const G1_FIELDS = {
  oneLiner: '玩家在黑夜里守住一座小营地，在天亮前取舍资源与防线。',
  audience: '单人、电脑浏览器、一局约 8 分钟。',
  pillars: [
    { a: '每一夜都是取舍', b: '资源有限，玩家必须放弃一部分目标。' },
    { a: '天亮前的紧张感', b: '防线和资源条实时变化。' },
    { a: '失败后能马上重开', b: '一局短，失败原因清楚。' },
  ],
  nonGoals: [
    { a: '联机', b: '首版不做服务器和同步。' },
    { a: '开放世界', b: '内容成本过高。' },
    { a: '技能树', b: '先证明核心循环。' },
  ],
  success: [
    { a: '新玩家 8 分钟能完成一局', b: '亲手按开局到结算流程验证。' },
    { a: '输一次后知道原因', b: '结算界面显示具体的失败原因。' },
    { a: '能不读说明完成第一次操作', b: '只观察不提示。' },
  ],
  artDirection: '俯视、低饱和月夜、剪影清晰；先不量产美术。',
}

const G2_FIELDS = {
  sliceGoal: '用 6–8 分钟守到天亮，并在资源耗尽前决定修防线还是外出搜集。',
  timeline: [
    { a: '开局 0–1 分钟', b: '玩家熟悉移动、采集和营地状态。' },
    { a: '中段 1–5 分钟', b: '夜晚逼近，玩家在修防线和搜集资源间取舍。' },
    { a: '收尾 5–8 分钟', b: '结算天亮或失守，并能立刻重开。' },
  ],
  loop: '采集 → 修防线/消耗 → 夜袭 → 天亮或失守 → 重开。',
  controls: 'WASD 移动，E 互动，鼠标左键确认；初始生命 3，木材 4，夜长 3 分钟。',
  firstVersionBudget: [
    { a: '资源种类', b: '2 种' },
    { a: '敌人种类', b: '2 种' },
  ],
  outOfScope: '首版不做联机、账号、交易、技能树和开放世界。',
  feedback: 'HUD 必须显示生命、木材、剩余夜晚和防线状态；受击时屏幕边缘闪烁，天亮/失守给出明确结算。',
  architectureRules: 'src/core 纯 TypeScript 规则不依赖引擎/DOM；src/data 只放数值；src/app 负责用例；src/platform 与 src/ui 只做引擎/DOM 适配。',
  acceptance: [
    { a: '从入口开始一局', b: '看到 HUD 中的生命、资源与夜晚倒计时。' },
    { a: '资源耗尽或防线被突破', b: '出现明确失败结算与原因。' },
    { a: '点击重新开始', b: '状态清空并立即开始新一局。' },
  ],
  styleFrames: [
    { a: 'A 月夜剪影营地', b: 'docs/style-a.png' },
    { a: 'B 低饱和纸片营地', b: 'docs/style-b.png' },
  ],
}

function makeSlices(): any[] {
  return [
    {
      title: '夜晚采集与天亮循环',
      userStory: '作为玩家，我想采集木材并守住营地直到天亮，这样我能完整玩完一局。',
      playable: '玩家能完成采集、修防线、受击、天亮或失守、重开这一条最小闭环。',
      change: '只实现 S-001 的最小循环、状态和独立验收场景；不接入天气、额外敌人或量产美术。',
      verify: ['从独立场景开始一局并看到 HUD。', '完成一次采集与修防线，触发一次失败或天亮结算后重开。'],
      testScene: 'tests/scenes/survival-core.html',
      testCommands: 'npm test',
      modules: ['src/core/survival', 'src/data/survival', 'tests/scenes/survival-core.html', 'tests/modules/survival.test.mjs'],
    },
    {
      title: '夜袭预警与天气变化',
      userStory: '作为玩家，我想提前看到夜袭预警并应对夜间天气，这样我能据此调整防守选择。',
      playable: '夜间出现明确的来袭前的倒计时与天气变化，玩家可据此调整防守并看到结果。',
      change: '只在现有循环上增加天气和预警模块；不改 S-001 已验证的基础规则，不新增完整敌人种类。',
      verify: ['打开独立场景，观察来袭前的明确预警。', '触发天气变化后看到对采集或防线的影响，并能结算重开。'],
      testScene: 'tests/scenes/weather-warning.html',
      testCommands: 'npm test',
      modules: ['src/core/weather', 'src/ui/warning', 'tests/scenes/weather-warning.html', 'tests/modules/weather.test.mjs'],
    },
    {
      title: '结算反馈与重开引导',
      userStory: '作为玩家，我想看懂为什么天亮或失守，并一键重开，这样我愿意再试一局。',
      playable: '结算页显示具体原因和统计；玩家一键重开，看到 3 秒内的可操作状态。',
      change: '只完善结算反馈与重开交互，不改已经验收的规则和天气。',
      verify: ['分别触发天亮与失守，看到不同的具体原因。', '点击重新开始，HUD 与资源恢复到新一局初值。'],
      testScene: 'tests/scenes/result-restart.html',
      testCommands: 'npm test',
      modules: ['src/ui/result', 'tests/scenes/result-restart.html', 'tests/modules/hud.test.mjs'],
    },
  ]
}

async function installFastScripts(projectDir: string): Promise<void> {
  const pkgPath = path.join(projectDir, 'package.json')
  const pkg = JSON.parse(await fs.readFile(pkgPath, 'utf8'))
  pkg.scripts = {
    dev: 'vite --host',
    typecheck: 'node --check src/core/survival/loop.mjs',
    test: 'node --test tests/modules/*.test.mjs',
    build: 'node scripts/build.mjs',
  }
  await fs.writeFile(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`)
  await fs.mkdir(path.join(projectDir, 'scripts'), { recursive: true })
  await fs.writeFile(path.join(projectDir, 'scripts', 'build.mjs'), [
    "import { mkdirSync, writeFileSync } from 'node:fs'",
    "mkdirSync('dist', { recursive: true })",
    "writeFileSync('dist/bundle.txt', 'studio fixture build ok')",
    "console.log('build ok: dist/bundle.txt')",
    '',
  ].join('\n'))
}

async function commitRound(service: ReturnType<typeof createWorkflowService>, projectDir: string, summary: string, team: string, expectUncommitted = true): Promise<ProjectView> {
  const before = (await service.getProject({ path: projectDir })).project
  const headBefore = before.studio!.git.head
  if (expectUncommitted) await expectCode(service.submitReport({
    path: projectDir, summary, checks: 'npm test: pass; npm run typecheck: pass; npm run build: pass; 团队分工已核对', risks: '测试夹具用轻量脚本验证流程，不等同真实游戏试玩。', teamSummary: team,
  }), 'GIT_COMMIT_REQUIRED')
  const checkpoint = await service.studioOp({ path: projectDir, op: 'checkpoint', message: `${summary}（独立提交）` })
  assert.notEqual(checkpoint.head, headBefore)
  assert.equal(checkpoint.project.studio!.git.clean, true)
  const report = await service.submitReport({
    path: projectDir, summary, checks: 'npm test: pass; npm run typecheck: pass; npm run build: pass; 团队分工已核对', risks: '测试夹具用轻量脚本验证流程，不等同真实游戏试玩。', teamSummary: team,
  })
  const stage = report.project.stages.find((item) => item.id === report.project.currentStage)!
  assert.match(stage.report!.checks, /插件实际复核通过/)
  assert.match(stage.report!.checks, /npm run test、npm run typecheck、npm run build/)
  assert.equal(report.project.studio!.git.clean, true)
  return report.project
}

test('Studio new projects follow visible style choices, runnable scaffolds, thin slices and verified Git rounds', async () => {
  const sandbox = await fs.mkdtemp(path.join(os.tmpdir(), 'gw-studio-'))
  const projectDir = path.join(sandbox, 'projects', 'night-camp')
  const service = createWorkflowService({ dataDir: path.join(sandbox, 'data'), resourceRoot: ROOT, mode: 'studio', onboarding: 'legacy' })
  try {
    const created = await service.createProject({ path: projectDir, name: '守夜小营地' })
    assert.equal(created.project.currentStage, 'G1')
    assert.equal(created.project.studio?.mode, 'studio')
    assert.equal(created.project.studio?.git.available, true, 'new Studio projects get a real Git baseline')
    assert.equal(created.project.studio?.git.clean, true)
    assert.ok(created.project.studio?.gitBaseline, 'baseline HEAD is persisted')
    assert.equal(created.spec.stages.find((item) => item.id === 'G2')!.title, '蓝图、风格与切片')
    assert.equal(created.spec.stages.find((item) => item.id === 'G3')!.title, '首个垂直切片')
    for (const file of ['DSH_RULES.md', 'PLAYBOOK.md', 'docs/STUDIO_PLAN.md', 'docs/SLICES.md', 'docs/ARCHITECTURE.md', 'docs/STYLE.md', 'docs/TESTING.md']) {
      assert.equal((await fs.stat(path.join(projectDir, file))).isFile(), true, `${file} exists`)
    }

    await service.saveFieldsFromAgent({ path: projectDir, stageId: 'G1', fields: G1_FIELDS })
    await service.passGate({ path: projectDir, confirmChecks: true })
    await fs.mkdir(path.join(projectDir, 'docs'), { recursive: true })
    await fs.writeFile(path.join(projectDir, 'docs', 'style-a.png'), PNG_1X1)
    await fs.writeFile(path.join(projectDir, 'docs', 'style-b.png'), PNG_1X1)
    await service.saveFieldsFromAgent({ path: projectDir, stageId: 'G2', fields: G2_FIELDS })

    // Style, scaffold and slice plan are all required before G2 can be passed.
    await expectCode(service.passGate({ path: projectDir, confirmChecks: true }), 'GATE_BLOCKED')
    await expectCode(service.chooseStyle({ path: projectDir, index: 9 }), 'INVALID_STYLE_CHOICE')
    const chosen = await service.chooseStyle({ path: projectDir, index: 1 })
    assert.equal(chosen.project.studio?.styleChoice?.index, 1)
    assert.equal(chosen.project.studio?.styleChoice?.label, 'B 低饱和纸片营地')
    assert.equal(chosen.project.studio?.styleChoice?.path, 'docs/style-b.png')
    assert.match(chosen.message, /已由用户看图选定/)

    const scaffold = await service.studioOp({ path: projectDir, op: 'scaffold', stack: 'phaser' })
    assert.equal(scaffold.project.studio?.stack?.id, 'phaser')
    assert.ok(scaffold.project.studio?.scaffoldCommit)
    assert.ok(scaffold.project.studio?.scaffoldedAt)
    for (const file of ['package.json', 'tsconfig.json', 'vite.config.ts', '.gitignore', 'index.html', 'src/main.ts', 'src/app/meta.ts', 'src/platform/bootstrap.ts', 'tests/modules/smoke.test.ts', 'tests/scenes/smoke.html']) {
      assert.equal((await fs.stat(path.join(projectDir, file))).isFile(), true, `scaffold wrote ${file}`)
    }
    assert.equal(scaffold.project.studio?.git.clean, true, 'scaffold has a clean independent baseline commit')
    await fs.mkdir(path.join(projectDir, 'node_modules'), { recursive: true }) // dependency-installed state, without network
    await expectCode(service.studioOp({ path: projectDir, op: 'scaffold', stack: 'three' }), 'STACK_LOCKED')
    await expectCode(service.passGate({ path: projectDir, confirmChecks: true }), 'GATE_BLOCKED') // still no slices

    const planned = await service.studioOp({ path: projectDir, op: 'plan_slices', slices: makeSlices() })
    assert.deepEqual(planned.project.studio?.slices.map((slice) => slice.id), ['S-001', 'S-002', 'S-003'])
    assert.equal(planned.project.studio?.slices.every((slice) => slice.status === 'planned'), true)
    assert.equal(planned.project.studio?.slicesLockedAt, null)
    const gateG2 = await service.passGate({ path: projectDir, confirmChecks: true })
    let view = gateG2.project
    assert.equal(view.currentStage, 'G3')
    assert.equal(view.studio?.slicesLockedAt !== null, true)
    assert.equal(view.studio?.activeSliceId, 'S-001')
    assert.equal(view.studio?.slices[0].status, 'working')
    assert.equal(view.studio?.slices[0].workOrderId, 'W-001')
    assert.equal(view.studio?.slices[1].status, 'planned')
    let stage = view.stages.find((item) => item.id === 'G3')!
    assert.equal(stage.approved, false)
    assert.match(stage.fields.find((field) => field.key === 'goal')!.value as string, /最小闭环/)
    await expectCode(service.studioOp({ path: projectDir, op: 'plan_slices', slices: makeSlices() }), 'STAGE_LOCKED')
    await expectCode(service.saveFieldsFromAgent({ path: projectDir, stageId: 'G3', fields: { goal: '偷改范围' } }), 'STUDIO_SLICE_LOCKED')
    await expectCode(service.studioOp({ path: projectDir, op: 'checkpoint', message: '未批准不应提交' }), 'NOT_APPROVED')
    await expectCode(service.sliceDecision({ path: projectDir, decision: 'accept' }), 'SLICE_NOT_REVIEW')

    const docs = await fs.readFile(path.join(projectDir, 'docs', 'SLICES.md'), 'utf8')
    assert.match(docs, /S-001.*夜晚采集与天亮循环/)
    assert.match(docs, /tests\/scenes\/weather-warning\.html/)
    assert.match(await fs.readFile(path.join(projectDir, 'docs', 'STYLE.md'), 'utf8'), /B 低饱和纸片营地/)
    assert.match(await fs.readFile(path.join(projectDir, 'docs', 'ARCHITECTURE.md'), 'utf8'), /src\/core.*纯 TypeScript/i)
    assert.match(await fs.readFile(path.join(projectDir, 'docs', 'TESTING.md'), 'utf8'), /tests\/scenes\/result-restart\.html/)

    // S-001: approve, implement in a real commit, submit evidence; then user accepts and passes G3.
    await service.approveWorkOrder({ path: projectDir })
    view = (await service.getProject({ path: projectDir })).project
    assert.ok(view.studio?.activeSliceBase)
    assert.equal(view.studio?.slices[0].status, 'working')
    await installFastScripts(projectDir)
    // Two user-visible tickets in this slice so one can pass while the other
    // is returned for a targeted fix within the same approved work order.
    const ticketA = (await service.addRequirement({ path: projectDir, title: '能完成一晚采集与重开', priority: 'P0' })).requirement.id
    const ticketB = (await service.addRequirement({ path: projectDir, title: 'HUD 一眼能看懂资源', priority: 'P1' })).requirement.id
    for (const id of [ticketA, ticketB]) await service.updateRequirement({ path: projectDir, id, status: 'planned', workOrderId: 'W-001' })
    await fs.mkdir(path.join(projectDir, 'src', 'core', 'survival'), { recursive: true })
    await fs.mkdir(path.join(projectDir, 'tests', 'modules'), { recursive: true })
    await fs.writeFile(path.join(projectDir, 'src', 'core', 'survival', 'loop.mjs'), 'export function tick(state) { return { ...state, remaining: Math.max(0, state.remaining - 1) } }\n')
    await fs.writeFile(path.join(projectDir, 'tests', 'modules', 'survival.test.mjs'), [
      "import test from 'node:test'",
      "import assert from 'node:assert/strict'",
      "import { tick } from '../../src/core/survival/loop.mjs'",
      "test('lamp tick reaches zero without going negative', () => { assert.equal(tick({ remaining: 1 }).remaining, 0); assert.equal(tick({ remaining: 0 }).remaining, 0) })",
      '',
    ].join('\n'))
    view = await commitRound(service, projectDir, '实现 S-001 最小夜晚循环', 'Lead 定接口；gameplay-engineer 写纯规则与测试；build-engineer 独立验证；Lead 整合并提交。')
    assert.equal(view.currentStage, 'G3')
    assert.equal(view.studio?.slices[0].status, 'review')
    assert.equal(view.requirements.find((item: any) => item.id === ticketA)!.status, 'review')
    assert.equal(view.requirements.find((item: any) => item.id === ticketB)!.status, 'review')
    const acceptedA = await service.reviewRequirement({ path: projectDir, id: ticketA, decision: 'accept', note: '能完成一晚并重开。' })
    assert.equal(acceptedA.requirement.status, 'done')
    await expectCode(service.reviewRequirement({ path: projectDir, id: ticketB, decision: 'rework', note: '再改' }), 'INVALID_NOTE')
    await service.reviewRequirement({
      path: projectDir, id: ticketB, decision: 'rework', note: '资源条和背景粘在一起；放到顶部深色底上，3 秒内能读清再通过。',
    })
    let afterPartial = (await service.getProject({ path: projectDir })).project
    assert.equal(afterPartial.requirements.find((item: any) => item.id === ticketA)!.status, 'done', 'accepted ticket is not reset')
    assert.equal(afterPartial.requirements.find((item: any) => item.id === ticketB)!.status, 'planned')
    assert.equal(afterPartial.studio?.slices[0].status, 'rework')
    assert.equal(afterPartial.stages.find((item: any) => item.id === 'G3')!.report, null)
    assert.equal(afterPartial.stages.find((item: any) => item.id === 'G3')!.approved, true, 'the same work order stays approved')
    await expectCode(service.sliceDecision({ path: projectDir, decision: 'accept' }), 'SLICE_NOT_REVIEW')
    await expectCode(service.passGate({ path: projectDir, confirmChecks: true }), 'GATE_BLOCKED')
    // AI fixes and resubmits without another approval round; only the returned ticket re-enters review.
    await fs.writeFile(path.join(projectDir, 'src', 'core', 'survival', 'loop.mjs'), 'export function tick(state) { return { ...state, remaining: Math.max(0, state.remaining - 1), warnAt: 2 } }\n')
  view = await commitRound(service, projectDir, '修复 S-001 HUD 可读性并重新提交', 'client-engineer 调整 HUD；gameplay-engineer 提供预警值；Lead 复核并提交。', false)
    assert.equal(view.studio?.slices[0].status, 'review')
    assert.equal(view.requirements.find((item: any) => item.id === ticketA)!.status, 'done')
    assert.equal(view.requirements.find((item: any) => item.id === ticketB)!.status, 'review')
    const g3Accepted = await service.sliceDecision({ path: projectDir, decision: 'accept' })
    assert.equal(g3Accepted.project.studio?.slices[0].status, 'accepted')
    const gateG3 = await service.passGate({ path: projectDir, confirmChecks: true })
    view = gateG3.project
    assert.equal(view.currentStage, 'G4')
    assert.equal(view.studio?.slices[0].status, 'accepted')
    assert.equal(view.studio?.slices[1].status, 'working')
    assert.equal(view.studio?.slices[1].workOrderId, 'W-002')
    assert.equal(view.studio?.activeSliceId, 'S-002')
    const archivedS1 = view.archivedWorkOrders?.find((entry) => entry.workOrderId === 'W-001')
    assert.ok(archivedS1)
    assert.equal(archivedS1!.passed, true)
    const rawAfterS1 = JSON.parse(await fs.readFile(path.join(projectDir, '.dsh-game-workflow', 'state.json'), 'utf8'))
    assert.ok(rawAfterS1.archive.workOrders.find((entry: any) => entry.workOrderId === 'W-001')?.report?.summary.includes('S-001'))
    assert.match(await fs.readFile(path.join(projectDir, 'docs', 'work-orders', 'W-001-G3.md'), 'utf8'), /插件实际复核通过/)

    // S-002 round 1 -> user asks for rework -> old work order/report is archived, a new W waits for approval.
    await service.approveWorkOrder({ path: projectDir })
    await fs.mkdir(path.join(projectDir, 'src', 'core', 'weather'), { recursive: true })
    await fs.writeFile(path.join(projectDir, 'src', 'core', 'weather', 'weather.mjs'), 'export function forecast(night) { return night === 1 ? "calm" : "wind" }\n')
    await fs.writeFile(path.join(projectDir, 'tests', 'modules', 'weather.test.mjs'), [
      "import test from 'node:test'",
      "import assert from 'node:assert/strict'",
      "import { forecast } from '../../src/core/weather/weather.mjs'",
      "test('first night is calm and later nights are windy', () => { assert.equal(forecast(1), 'calm'); assert.equal(forecast(2), 'wind') })",
      '',
    ].join('\n'))
    const pkgBeforeS2 = JSON.parse(await fs.readFile(path.join(projectDir, 'package.json'), 'utf8'))
    pkgBeforeS2.scripts.typecheck = 'node --check src/core/survival/loop.mjs && node --check src/core/weather/weather.mjs'
    await fs.writeFile(path.join(projectDir, 'package.json'), `${JSON.stringify(pkgBeforeS2, null, 2)}\n`)
    view = await commitRound(service, projectDir, '实现 S-002 第一轮天气与预警', 'gameplay-engineer 做预警规则；client-engineer 做提示；build-engineer 核对构建；Lead 整合。')
    assert.equal(view.studio?.slices[1].status, 'review')
    await expectCode(service.passGate({ path: projectDir, confirmChecks: true }), 'GATE_BLOCKED')
    const rework = await service.sliceDecision({ path: projectDir, decision: 'rework', note: '预警出现得太晚，玩家来不及改变防守；返工时优先修预警时机。' })
    view = rework.project
    assert.equal(view.currentStage, 'G4')
    assert.equal(view.studio?.activeSliceId, 'S-002')
    assert.equal(view.studio?.slices[1].status, 'rework')
    assert.equal(view.studio?.slices[1].rounds, 1)
    assert.equal(view.studio?.slices[1].workOrderId, 'W-003')
    assert.equal(view.studio?.slices[2].status, 'planned')
    stage = view.stages.find((item) => item.id === 'G4')!
    assert.equal(stage.workOrderId, 'W-003')
    assert.equal(stage.approved, false)
    assert.equal(stage.report, null)
    assert.match(stage.fields.find((field) => field.key === 'goal')!.value as string, /预警出现得太晚/)
    const oldS2 = view.archivedWorkOrders?.find((entry) => entry.workOrderId === 'W-002')
    assert.ok(oldS2)
    assert.equal(oldS2!.passed, false)
    const rawAfterRework = JSON.parse(await fs.readFile(path.join(projectDir, '.dsh-game-workflow', 'state.json'), 'utf8'))
    assert.ok(rawAfterRework.archive.workOrders.find((entry: any) => entry.workOrderId === 'W-002')?.report?.summary.includes('第一轮'))
    assert.match(await fs.readFile(path.join(projectDir, 'docs', 'work-orders', 'W-002-G4.md'), 'utf8'), /第一轮天气与预警/)
    assert.match(await fs.readFile(path.join(projectDir, 'docs', 'SLICES.md'), 'utf8'), /预警出现得太晚/)

    // S-002 round 2: explicitly re-approved, fixed, committed, verified and accepted.
    await service.approveWorkOrder({ path: projectDir })
    await fs.writeFile(path.join(projectDir, 'src', 'core', 'weather', 'weather.mjs'), 'export function forecast(night) { return night === 1 ? "calm" : "wind" }\nexport function warningSeconds(night) { return night <= 1 ? 12 : 8 }\n')
    view = await commitRound(service, projectDir, '修复 S-002 预警时机并回归', 'gameplay-engineer 修正预警时机；client-engineer 更新界面；build-engineer 回归；Lead 复核并提交。')
    assert.equal(view.studio?.slices[1].status, 'review')
    assert.equal(view.studio?.slices[1].rounds, 1)
    const s2Accepted = await service.sliceDecision({ path: projectDir, decision: 'accept' })
    view = s2Accepted.project
    assert.equal(view.currentStage, 'G4')
    assert.equal(view.studio?.slices[1].status, 'accepted')
    assert.equal(view.studio?.slices[2].status, 'working')
    assert.equal(view.studio?.slices[2].workOrderId, 'W-004')
    assert.equal(view.studio?.activeSliceId, 'S-003')
    assert.equal(view.archivedWorkOrders?.find((entry) => entry.workOrderId === 'W-003')?.passed, true)

    // S-003: last thin slice; after user acceptance G4 is confirmable as a completed batch and passes to G5.
    await service.approveWorkOrder({ path: projectDir })
    await fs.mkdir(path.join(projectDir, 'src', 'ui'), { recursive: true })
    await fs.writeFile(path.join(projectDir, 'src', 'ui', 'hud.mjs'), 'export function resultLabel(won) { return won ? "天亮了，营地守住了" : "营地失守：防线被突破" }\n')
    await fs.writeFile(path.join(projectDir, 'tests', 'modules', 'hud.test.mjs'), [
      "import test from 'node:test'",
      "import assert from 'node:assert/strict'",
      "import { resultLabel } from '../../src/ui/hud.mjs'",
      "test('win and loss have distinct readable reasons', () => { assert.notEqual(resultLabel(true), resultLabel(false)); assert.match(resultLabel(false), /失守/) })",
      '',
    ].join('\n'))
    const pkgBeforeS3 = JSON.parse(await fs.readFile(path.join(projectDir, 'package.json'), 'utf8'))
    pkgBeforeS3.scripts.typecheck = 'node --check src/core/survival/loop.mjs && node --check src/core/weather/weather.mjs && node --check src/ui/hud.mjs'
    await fs.writeFile(path.join(projectDir, 'package.json'), `${JSON.stringify(pkgBeforeS3, null, 2)}\n`)
    view = await commitRound(service, projectDir, '实现 S-003 结算反馈与重开', 'client-engineer 做结算界面；gameplay-engineer 提供统计；build-engineer 回归；Lead 整合并提交。')
    assert.equal(view.studio?.slices[2].status, 'review')
    const s3Accepted = await service.sliceDecision({ path: projectDir, decision: 'accept' })
    view = s3Accepted.project
    assert.equal(view.studio?.slices.every((slice: StudioSlice) => slice.status === 'accepted'), true)
    assert.equal(view.studio?.activeSliceId, null)
    assert.equal(view.currentStage, 'G4')
    stage = view.stages.find((item) => item.id === 'G4')!
    assert.equal(stage.readiness.confirmable, true, 'all slices accepted; only the final G4 checks remain')
    assert.equal(stage.readiness.blockingReasons.every((reason) => reason.startsWith('还有过关检查未确认')), true)
    const gateG4 = await service.passGate({ path: projectDir, confirmChecks: true })
    view = gateG4.project
    assert.equal(view.currentStage, 'G5')
    assert.equal(view.studio?.slices.every((slice) => slice.status === 'accepted'), true)
    assert.equal(view.archivedWorkOrders?.filter((entry) => entry.stageId === 'G4' && entry.passed).length, 2)
    const finalPlan = await fs.readFile(path.join(projectDir, 'docs', 'STUDIO_PLAN.md'), 'utf8')
    assert.match(finalPlan, /阶段：G5 · 整局试玩与锁循环/)
    assert.match(finalPlan, /S-001 夜晚采集与天亮循环 \| accepted \| 第 2 轮/)
    assert.match(finalPlan, /S-002 夜袭预警与天气变化 \| accepted \| 第 2 轮/)

    // A non-architecture callback: old classic projects stay classic when opened by the Studio-enabled service.
    const classicDir = path.join(sandbox, 'projects', 'classic')
    const classic = createWorkflowService({ dataDir: path.join(sandbox, 'data'), resourceRoot: ROOT, mode: 'classic' })
    const old = await classic.createProject({ path: classicDir, name: '旧流程项目' })
    assert.equal(old.project.studio, undefined)
    const reopened = await service.getProject({ path: classicDir })
    assert.equal(reopened.project.studio, undefined, 'Studio is not retrofitted onto classic state')
    await expectCode(service.studioOp({ path: classicDir, op: 'scaffold', stack: 'phaser' }), 'NOT_STUDIO')
    await expectCode(service.chooseStyle({ path: classicDir, index: 0 }), 'NOT_STUDIO')
  } finally {
    await fs.rm(sandbox, { recursive: true, force: true })
  }
})
