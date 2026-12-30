import { test } from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { createWorkflowService } from '../src/workflow/service'
import { WorkflowError } from '../src/workflow/errors'
import { createGameOwnerDecisionTool } from '../src/host/owner'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

async function expectCode(promise: Promise<unknown>, code: string): Promise<void> {
  await assert.rejects(promise, (error: any) => {
    assert.equal(error instanceof WorkflowError, true, `expected WorkflowError, got ${String(error)}`)
    assert.equal(error.code, code, `expected ${code}, got ${error.code}: ${error.message}`)
    return true
  })
}

const G1_FIELDS = {
  oneLiner: '玩家在黑夜里守住小营地，在天亮前取舍资源与防线。',
  audience: '单人、手机触屏为先，一局约 5 分钟。',
  pillars: [
    { a: '每一夜都是取舍', b: '资源有限，必须放弃一部分目标。' },
    { a: '天亮前的紧张感', b: '防线和资源条实时变化。' },
    { a: '失败后能马上重开', b: '一局短，失败原因清楚。' },
  ],
  nonGoals: [
    { a: '联机', b: '首版不做服务器和同步。' },
    { a: '开放世界', b: '内容成本过高。' },
    { a: '技能树', b: '先证明核心循环。' },
  ],
  success: [
    { a: '新玩家 5 分钟能完成一局', b: '亲手按开局到结算流程验证。' },
    { a: '输一次后知道原因', b: '结算界面显示具体的失败原因。' },
    { a: '能不读说明完成第一次操作', b: '只观察不提示。' },
  ],
  artDirection: '俯视、暖色手绘像素、剪影清晰；先不量产美术。',
}

const ANSWERS = {
  referenceGames: '喜欢《星露谷物语》的像素氛围，也想要《吸血鬼幸存者》那样几分钟一局的紧张感。',
  dimension: '2d',
  visualStyle: '暖色手绘像素风，夜里用深蓝剪影和篝火暖光对比',
  platform: 'mobile',
  techPreference: 'no-preference',
}

test('new Studio projects ask about games, dimension, style, platform and tech before proposing or choosing a stack', async () => {
  const sandbox = await fs.mkdtemp(path.join(os.tmpdir(), 'gw-onboarding-'))
  const projectDir = path.join(sandbox, 'projects', 'night-camp')
  const service = createWorkflowService({ dataDir: path.join(sandbox, 'data'), resourceRoot: ROOT, mode: 'studio' })
  try {
    const created = await service.createProject({ path: projectDir, name: '守夜小营地' })
    assert.equal(created.project.studio?.discovery !== null, true, 'new Studio projects start with discovery')
    assert.equal(created.project.studio?.discovery?.completedAt, null)
    assert.equal(created.project.studio?.stack, null)
    assert.equal(created.project.studio?.recommendation, null, 'no engine is preselected before asking')
    assert.equal(created.project.studio?.discovery?.referenceGames, null)
    await service.saveFieldsFromAgent({ path: projectDir, stageId: 'G1', fields: G1_FIELDS })
    const g1Before = (await service.getProject({ path: projectDir })).project.stages.find((stage) => stage.id === 'G1')!
    assert.equal(g1Before.readiness.confirmable, false)
    assert.ok(g1Before.readiness.blockingReasons.some((reason) => /开局访谈还没问完/.test(reason)))
    await expectCode(service.passGate({ path: projectDir, confirmChecks: true }), 'GATE_BLOCKED')

    let step = await service.studioOp({ path: projectDir, op: 'discover', key: 'referenceGames', value: ANSWERS.referenceGames })
    assert.equal(step.project.studio?.discovery?.referenceGames, ANSWERS.referenceGames)
    assert.match(step.message, /下一个还要问清/)
    assert.match(step.message, /一次只问一个问题/)
    assert.equal(step.project.studio?.recommendation, null)

    // A partial interview cannot be turned into an engine shortlist or scaffold.
    await assert.rejects(
      service.studioOp({ path: projectDir, op: 'propose_stack', candidates: [{ stack: 'phaser', reason: '想直接推荐' }], recommended: 'phaser' }),
      /先把开局访谈问完整/,
    )
    await expectCode(service.studioOp({ path: projectDir, op: 'scaffold', stack: 'phaser' }), 'STACK_NOT_CHOSEN')

    const progressed = await service.studioOp({ path: projectDir, op: 'discover', answers: {
      dimension: ANSWERS.dimension, visualStyle: ANSWERS.visualStyle, platform: ANSWERS.platform, techPreference: ANSWERS.techPreference,
    } })
    assert.equal(progressed.project.studio?.discovery?.completedAt !== null, true)
    assert.match(progressed.message, /开局访谈信息已齐/)
    assert.match(progressed.message, /propose_stack/)
    assert.equal(progressed.project.studio?.stack, null)
    assert.equal(progressed.project.studio?.discovery?.proposal, null)

    // The plugin does not pretend an engine it cannot scaffold is a selectable option.
    await assert.rejects(
      service.studioOp({ path: projectDir, op: 'propose_stack', candidates: [{ stack: 'godot', reason: '用户提过 Godot' }], recommended: 'godot' }),
      /不支持 godot.*当前插件可真实搭建并复核/,
    )

    const proposal = await service.studioOp({
      path: projectDir, op: 'propose_stack', recommended: 'phaser',
      rationale: '玩法偏实时 2D 小局 + 触屏操作，Phaser 自带场景、输入、音频和精灵系统；若更看重精致 HUD，Vue 3 也值得考虑但需补渲染组件。',
      candidates: [
        { stack: 'phaser', reason: '最适合以 2D 采集、战斗和短局循环为主的触屏游戏，常用游戏能力齐全。', tradeoff: '引擎对象体系较重，3D 表现不是它的强项。', components: ['Phaser 3 场景/输入/音频', 'Vite', 'TypeScript'] },
        { stack: 'vue3', reason: '如果 HUD 和菜单交互是核心体验，Vue 3 写界面最顺手。', tradeoff: '不是完整游戏引擎，实时渲染、输入和音频要另配组件。', components: ['Vue 3', '@vitejs/plugin-vue', 'Vite'] },
        { stack: 'vanilla', reason: '规则轻、想完全掌控页面时可从零搭。', tradeoff: '动画、输入、物理与资源管理都要自己写或找小库。', components: ['Vite', '原生 DOM/CSS'] },
      ],
    })
    assert.deepEqual(proposal.project.studio?.discovery?.proposal?.candidates.map((item) => item.id), ['phaser', 'vue3', 'vanilla'])
    assert.equal(proposal.project.studio?.discovery?.proposal?.recommended, 'phaser')
    assert.equal(proposal.project.studio?.discovery?.proposal?.candidates[0].recommended, true)
    assert.equal(proposal.project.studio?.stack, null, 'a proposal is not a user choice')
    assert.match(proposal.message, /choose_stack/)
    assert.match(proposal.message, /AI 不能替用户选定/)
    await expectCode(service.studioOp({ path: projectDir, op: 'scaffold' }), 'STACK_NOT_CHOSEN')

    // Changing an earlier answer invalidates the old shortlist and prior selection.
    const revised = await service.studioOp({ path: projectDir, op: 'discover', answers: { platform: 'multi' } })
    assert.equal(revised.project.studio?.discovery?.platform, 'multi')
    assert.equal(revised.project.studio?.discovery?.proposal, null)
    assert.equal(revised.project.studio?.stack, null)

    await service.studioOp({
      path: projectDir, op: 'propose_stack', recommended: 'phaser', rationale: '2D 小局循环为先，同时保留多端网页。',
      candidates: [
        { stack: 'phaser', reason: '2D 实时小局所需能力最齐全。', tradeoff: '需要按实体/场景组织代码。', components: ['Phaser 3', 'Vite'] },
        { stack: 'vue3', reason: 'HUD 与界面优先时更顺。', tradeoff: '实时渲染需另配。', components: ['Vue 3', 'Vite'] },
      ],
    })
    await expectCode(service.chooseStack({ path: projectDir, stack: 'three' }), 'INVALID_STACK_CHOICE')
    const chosen = await service.chooseStack({ path: projectDir, stack: 'vue3' })
    assert.equal(chosen.project.studio?.stack?.id, 'vue3')
    assert.match(chosen.project.studio?.stack?.reason || '', /用户从开局技术候选中选定/)
    assert.ok(chosen.project.studio?.stack?.decidedAt)
    assert.match(chosen.message, /已由用户本人选定技术路线/)
    await expectCode(service.studioOp({
      path: projectDir, op: 'propose_stack', recommended: 'phaser', rationale: '想覆盖用户选择',
      candidates: [{ stack: 'phaser', reason: '覆盖', tradeoff: '覆盖' }],
    }), 'STACK_LOCKED')
    assert.equal((await service.getProject({ path: projectDir })).project.studio?.stack?.id, 'vue3')
  } finally {
    await fs.rm(sandbox, { recursive: true, force: true })
  }
})

test('choose_stack owner card never chooses for the user; only the user-selected engine is scaffolded after G1', async () => {
  const sandbox = await fs.mkdtemp(path.join(os.tmpdir(), 'gw-onboarding-owner-'))
  const projectDir = path.join(sandbox, 'night-camp')
  const service = createWorkflowService({ dataDir: path.join(sandbox, 'data'), resourceRoot: ROOT, mode: 'studio' })
  const asked: any[] = []
  const responses: string[][] = []
  const ctx = {
    get: (name: string) => name === 'workingDirectory' ? { get: () => sandbox } : undefined,
    userQuestions: {
      ask: async (request: any) => {
        asked.push(request)
        return { answers: [{ id: request.questions[0].id, selected: responses.shift() || [] }] }
      },
    },
  }
  const tool: any = createGameOwnerDecisionTool(ctx, service)
  const exec = { agent: { id: 'director' }, callId: 'call-stack-test' }
  try {
    await service.createProject({ path: projectDir, name: '守夜小营地' })
    await service.studioOp({ path: projectDir, op: 'discover', answers: ANSWERS })
    await service.studioOp({
      path: projectDir, op: 'propose_stack', recommended: 'phaser', rationale: '2D 小局与触屏优先。',
      candidates: [
        { stack: 'phaser', reason: '游戏能力齐全。', tradeoff: '对象体系较重。', components: ['Phaser 3 场景/输入/音频', 'Vite'] },
        { stack: 'vue3', reason: '界面与 HUD 写起来顺。', tradeoff: '不是完整游戏引擎。', components: ['Vue 3', 'Vite'] },
      ],
    })

    responses.push([])
    let result: any = await tool.execute({ action: 'choose_stack', path: projectDir }, exec)
    assert.equal(result.decision, 'unanswered')
    assert.equal((await service.getProject({ path: projectDir })).project.studio?.stack, null, 'skip never chooses anything')
    assert.equal(asked[0].questions[0].header, '开局定路线 · 技术栈由你选')
    const options = asked[0].questions[0].options
    assert.equal(options.length, 2)
    assert.match(options[0].label, /^技术路线：Phaser 3/)
    assert.match(options[0].label, /（推荐）$/)
    assert.match(options[0].description, /可复用：Phaser 3 场景\/输入\/音频/)
    assert.match(options[1].description, /代价：不是完整游戏引擎/)

    responses.push([options[1].label])
    result = await tool.execute({ action: 'choose_stack', path: projectDir }, exec)
    assert.equal(result.decision, 'stack_chosen')
    assert.equal(result.stack, 'vue3')
    assert.equal(result.studio?.stack?.id, 'vue3')
    const compactProposal = result.studio?.discovery?.proposal as any[]
    assert.equal(compactProposal.find((item) => item.id === 'phaser').recommended, true)
    assert.equal(compactProposal.find((item) => item.id === 'vue3').recommended, false)

    // Before G1 is approved, the user may switch among proposed candidates.
    responses.push([options[0].label])
    result = await tool.execute({ action: 'choose_stack', path: projectDir }, exec)
    assert.equal(result.decision, 'stack_chosen')
    assert.equal(result.stack, 'phaser')

    await service.saveFieldsFromAgent({ path: projectDir, stageId: 'G1', fields: G1_FIELDS })
    const g1 = (await service.getProject({ path: projectDir })).project.stages.find((stage) => stage.id === 'G1')!
    assert.equal(g1.readiness.confirmable, true, 'interview, shortlist and user choice unblock G1')
    await service.passGate({ path: projectDir, confirmChecks: true })
    await expectCode(service.chooseStack({ path: projectDir, stack: 'vue3' }), 'STACK_LOCKED')
    await expectCode(service.studioOp({ path: projectDir, op: 'scaffold', stack: 'vue3' }), 'STACK_LOCKED')

    // No stack argument is needed: G2 builds exactly the user-selected route.
    const scaffold = await service.studioOp({ path: projectDir, op: 'scaffold' })
    assert.equal(scaffold.project.studio?.stack?.id, 'phaser')
    assert.equal((await fs.stat(path.join(projectDir, 'src/app/meta.ts'))).isFile(), true)
    assert.match(await fs.readFile(path.join(projectDir, 'package.json'), 'utf8'), /"phaser"/)
  } finally {
    await fs.rm(sandbox, { recursive: true, force: true })
  }
})

test('feature-packet projects also finish discovery and user stack selection before framework work', async () => {
  const sandbox = await fs.mkdtemp(path.join(os.tmpdir(), 'gw-onboarding-production-'))
  const projectDir = path.join(sandbox, 'night-camp')
  const service = createWorkflowService({ dataDir: path.join(sandbox, 'data'), resourceRoot: ROOT, mode: 'studio' })
  try {
    let view = (await service.createProject({ path: projectDir, name: '守夜小营地' })).project
    assert.equal(view.production?.vision, '')
    assert.equal(view.production?.nextAction?.kind, 'plan')
    assert.match(view.production?.nextAction?.text || '', /开局/)
    assert.match(view.production?.nextAction?.text || '', /一次只问一个/)
    assert.equal(view.studio?.stack, null)
    assert.equal(view.studio?.discovery?.completedAt, null)

    await expectCode(service.productionOp({ path: projectDir, op: 'set_vision', vision: '提前锁定愿景', pillars: ['一个支柱'] }), 'DISCOVERY_REQUIRED')
    assert.equal((await service.getProject({ path: projectDir })).project.production?.vision, '')
    await expectCode(service.productionOp({ path: projectDir, op: 'set_domains', analysis: '未问先拆', domains: [{ id: 'core', title: '核心', question: '核心问题？' }] }), 'DISCOVERY_REQUIRED')

    view = (await service.studioOp({ path: projectDir, op: 'discover', answers: ANSWERS })).project
    assert.match(view.production?.nextAction?.text || '', /propose_stack/)
    await expectCode(service.productionOp({
      path: projectDir, op: 'set_vision', vision: '在天亮前用有限资源守住营地，每一夜都要取舍。', pillars: ['每一夜都要取舍'],
    }), 'STACK_PROPOSAL_REQUIRED')
    await expectCode(service.productionOp({ path: projectDir, op: 'set_domains', analysis: '未选栈就拆域', domains: [{ id: 'core', title: '核心', question: '核心问题？' }] }), 'STACK_PROPOSAL_REQUIRED')

    view = (await service.studioOp({
      path: projectDir, op: 'propose_stack', recommended: 'phaser', rationale: '2D 实时小局，触屏输入优先；先复用 Phaser 的常用能力。',
      candidates: [
        { stack: 'phaser', reason: '2D 实时采集、战斗与短局所需能力齐全。', tradeoff: '需要遵守场景与实体分层。', components: ['Phaser 3 场景/输入/音频', 'Vite'] },
        { stack: 'vue3', reason: 'HUD 与界面优先时写起来顺。', tradeoff: '实时渲染和输入要另配组件。', components: ['Vue 3', 'Vite'] },
      ],
    })).project
    assert.match(view.production?.nextAction?.text || '', /choose_stack/)
    await expectCode(service.productionOp({
      path: projectDir, op: 'set_vision', vision: '在天亮前用有限资源守住营地，每一夜都要取舍。', pillars: ['每一夜都要取舍'],
    }), 'STACK_NOT_CHOSEN')
    await expectCode(service.productionOp({ path: projectDir, op: 'set_domains', analysis: '未选栈就拆域', domains: [{ id: 'core', title: '核心', question: '核心问题？' }] }), 'STACK_NOT_CHOSEN')

    view = (await service.chooseStack({ path: projectDir, stack: 'phaser' })).project
    assert.equal(view.studio?.stack?.id, 'phaser')
    assert.match(view.production?.nextAction?.text || '', /scaffold/)
    await expectCode(service.productionOp({
      path: projectDir, op: 'set_vision', vision: '在天亮前用有限资源守住营地，每一夜都要取舍。', pillars: ['每一夜都要取舍'],
    }), 'STACK_NOT_SCAFFOLDED')
    await expectCode(service.productionOp({ path: projectDir, op: 'feature_start', id: 'F-001' }), 'STACK_NOT_SCAFFOLDED')

    const scaffold = await service.studioOp({ path: projectDir, op: 'scaffold' })
    assert.match(scaffold.message, /脚手架|Phaser/)
    assert.equal(scaffold.project.studio?.scaffoldedAt !== null, true)
    assert.match(scaffold.project.production?.nextAction?.text || '', /愿景|set_vision/)
    const vision = await service.productionOp({
      path: projectDir, op: 'set_vision', vision: '在天亮前用有限资源守住营地，每一夜都要取舍。', pillars: ['每一夜都要取舍'],
    })
    assert.match(vision.project.production?.vision || '', /天亮前/)
    assert.match(vision.project.production?.nextAction?.text || '', /生产域|set_domains/)
    const domains = await service.productionOp({
      path: projectDir, op: 'set_domains', analysis: '一局 5 分钟，只需要核心守夜规则与一波波夜袭，暂不做背包养成与剧情。',
      domains: [
        { id: 'night-rules', title: '守夜规则', short: '规则', icon: 'target', question: '玩家每一夜如何分配资源、何时失败、怎样赢？', description: '核心循环与输赢规则。', note: '首版只做一局。' },
        { id: 'tools', title: '构建工具', short: '工具', icon: 'refresh', question: '脚手架与构建怎样稳定运行？', description: '依赖与测试入口。', note: '复用用户选的栈。' },
      ],
    })
    assert.equal(domains.project.production?.domains.length, 2)
  } finally {
    await fs.rm(sandbox, { recursive: true, force: true })
  }
})
