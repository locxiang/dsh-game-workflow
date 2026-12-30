import { test } from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { BLUEPRINT } from '../src/workflow/blueprint'
import { createWorkflowService, type WorkflowService } from '../src/workflow/service'
import { createGameOwnerDecisionTool } from '../src/host/owner'
import type { StageSpec } from '../src/shared/contract'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

async function settle(service: WorkflowService, projectDir: string, expected: string): Promise<void> {
  const view = (await service.getProject({ path: projectDir })).project
  assert.equal(view.currentStage, expected)
  const stage = view.stages.find((item) => item.id === expected)!
  for (const check of stage.checks) {
    await service.setCheck({ path: projectDir, stageId: expected, key: check.key, value: true })
  }
  await service.passGate({ path: projectDir, confirmChecks: true })
}

test('owner decision tool asks the human, never acts on skip, and performs only the chosen action', async () => {
  const sandbox = await fs.mkdtemp(path.join(os.tmpdir(), 'gw-owner-'))
  const projectDir = path.join(sandbox, 'cozy-farm')
  const service = createWorkflowService({ dataDir: path.join(sandbox, 'data'), resourceRoot: ROOT })
  const asked: any[] = []
  const responses: string[][] = []
  const ctx = {
    get: (name: string) => name === 'workingDirectory' ? { get: () => path.dirname(projectDir) } : undefined,
    userQuestions: {
      ask: async (request: any) => {
        asked.push(request)
        const selected = responses.shift() || []
        return { answers: [{ id: request.questions[0].id, selected }] }
      },
    },
  }
  const tool: any = createGameOwnerDecisionTool(ctx, service)
  const exec = { agent: { id: 'director' }, callId: 'call-owner-test' }
  try {
    assert.deepEqual(tool.parameters.action.enum, [
      'approve_work_order', 'pass_gate', 'archive_work_order', 'playtest_decision', 'reopen_stage',
      'choose_stack', 'choose_style', 'slice_decision', 'feature_design_review', 'feature_playtest_review', 'confirm_release',
    ])
    const created = await service.createProject({ path: projectDir, name: '暖烘烘的小农场' })
    const spec = created.spec.stages as StageSpec[]
    await service.applyBlueprint({ path: projectDir, blueprint: BLUEPRINT.recommended, overwrite: true, targets: ['G1', 'G2'] })
    let view = (await service.getProject({ path: projectDir })).project
    assert.equal(view.stages.find((stage) => stage.id === 'G1')!.readiness.confirmable, true)

    // First ask the user to pass G1; they decline. Nothing is ticked or passed.
    responses.push(['先不通过，继续修改'])
    let result: any = await tool.execute({
      action: 'pass_gate', summary: 'G1 方向草案已写好：2D 俯视的轻松生存采集。', path: projectDir,
    }, exec)
    assert.equal(result.decision, 'not_passed')
    assert.equal(asked.length, 1)
    assert.equal(asked[0].wait.callId, 'call-owner-test')
    assert.equal(asked[0].questions[0].header, '游戏流程 · 由你拍板')
    assert.ok(asked[0].questions[0].detail.includes('G1 方向草案已写好'))
    assert.equal(asked[0].questions[0].options[0].label, '确认通过，进入 G2 最小切片规格（推荐）')
    const afterDecline = (await service.getProject({ path: projectDir })).project
    assert.equal(afterDecline.currentStage, 'G1')
    assert.equal(afterDecline.stages.find((stage) => stage.id === 'G1')!.checks.every((check) => !check.value), true)

    // A free-form/empty answer is not consent, even if the model hoped for approval.
    responses.push([])
    result = await tool.execute({ action: 'pass_gate', path: projectDir }, exec)
    assert.equal(result.decision, 'unanswered')
    assert.equal((await service.getProject({ path: projectDir })).project.currentStage, 'G1')

    // Real DSH cards submit the selected label with the recommendation suffix
    // stripped. The host must recognise that click, not treat it as a refusal.
    responses.push(['确认通过，进入 G2 最小切片规格'])
    result = await tool.execute({ action: 'pass_gate', path: projectDir }, exec)
    assert.equal(result.decision, 'passed')
    assert.equal(result.project.currentStage, 'G2')
    view = (await service.getProject({ path: projectDir })).project
    assert.equal(view.currentStage, 'G2')
    assert.equal(view.stages.find((stage) => stage.id === 'G1')!.checks.every((check) => check.value), true)

    // G5 must never use generic pass_gate.
    await settle(service, projectDir, 'G2')
    await service.applyStageDraft({ path: projectDir })
    await service.approveWorkOrder({ path: projectDir })
    await service.submitReport({
      path: projectDir, summary: 'G3 骨架完成', checks: 'typecheck/build 通过', risks: '无', team_summary: '复用角色并整合。',
    })
    await settle(service, projectDir, 'G3')
    await service.applyStageDraft({ path: projectDir })
    await service.approveWorkOrder({ path: projectDir })
    await service.submitReport({
      path: projectDir, summary: 'G4 切片完成', checks: 'typecheck/build 通过', risks: '无', team_summary: '复用角色并整合。',
    })
    await settle(service, projectDir, 'G4')
    assert.equal((await service.getProject({ path: projectDir })).project.currentStage, 'G5')

    const asksBefore = asked.length
    await assert.rejects(tool.execute({ action: 'pass_gate', path: projectDir }, exec), /playtest_decision/)
    assert.equal(asked.length, asksBefore, 'an invalid G5 pass never bothers the user with a card')

    // The director may record real playtest notes, but not choose the outcome.
    const rounds = [
      { a: '第 1 轮：完整玩了一局，操作有点难找。', b: '把采集提示做得更明显。' },
      { a: '第 2 轮：又玩了两局，节奏能接受。', b: '整体比上一轮清楚，愿意再来一局。' },
    ]
    await service.saveFieldsFromAgent({ path: projectDir, stageId: 'G5', fields: { rounds, notes: '整体喜欢，但希望操作更顺手。' } })
    await assert.rejects(service.saveFieldsFromAgent({ path: projectDir, stageId: 'G5', fields: { decision: 'lock' } }), /只属于用户/)

    let lastAskedIndex = asked.length
    responses.push([])
    result = await tool.execute({ action: 'playtest_decision', path: projectDir, summary: '你玩了两轮，说整体喜欢、希望操作更顺手。' }, exec)
    assert.equal(result.decision, 'unanswered')
    assert.equal((await service.getProject({ path: projectDir })).project.currentStage, 'G5')
    assert.equal(asked[lastAskedIndex].questions[0].options.length, 4)
    assert.ok(asked[lastAskedIndex].questions[0].detail.includes('第 2 轮'))

    // Rework choice is the user's decision; it reopens G4.
    responses.push(['回炉 G4，再改一轮'])
    result = await tool.execute({ action: 'playtest_decision', path: projectDir }, exec)
    assert.equal(result.decision, 'rework')
    assert.equal(result.project.currentStage, 'G4')
    let afterRework = (await service.getProject({ path: projectDir })).project
    assert.equal(afterRework.stages.find((stage) => stage.id === 'G5')!.fields.find((field) => field.key === 'decision')?.value, 'rework')

    // After reworking and replaying, the user can choose to lock in the chat.
    await service.approveWorkOrder({ path: projectDir })
    await service.submitPlan({ path: projectDir, text: '根据试玩反馈只修操作清晰度。' })
    await service.submitReport({
      path: projectDir, summary: '改善操作提示后重新提交', checks: 'typecheck/build 通过', risks: '无', team_summary: '复用同一常驻角色。',
    })
    await settle(service, projectDir, 'G4')
    lastAskedIndex = asked.length
    responses.push(['锁定循环，进入 G6'])
    result = await tool.execute({ action: 'playtest_decision', path: projectDir }, exec)
    assert.equal(result.decision, 'lock')
    assert.equal(result.project.currentStage, 'G6')
    assert.ok(asked[lastAskedIndex].questions[0].options[0].label.includes('锁定循环'))
    afterRework = (await service.getProject({ path: projectDir })).project
    assert.equal(afterRework.currentStage, 'G6')
    assert.equal(afterRework.stages.find((stage) => stage.id === 'G5')!.checks.every((check) => check.value), true)

    // Work-order approval asks the user and only starts after their explicit click.
    await service.applyStageDraft({ path: projectDir })
    lastAskedIndex = asked.length
    responses.push(['先不批准，继续聊'])
    result = await tool.execute({ action: 'approve_work_order', path: projectDir }, exec)
    assert.equal(result.decision, 'not_approved')
    assert.equal((await service.getProject({ path: projectDir })).project.stages.find((stage) => stage.id === 'G6')!.approved, false)
    assert.ok(asked[lastAskedIndex].questions[0].detail.includes('这一单要的结果'))

    responses.push(['批准，开始实现'])
    result = await tool.execute({ action: 'approve_work_order', path: projectDir }, exec)
    assert.equal(result.decision, 'approved')
    const approved = (await service.getProject({ path: projectDir })).project.stages.find((stage) => stage.id === 'G6')!
    assert.equal(approved.approved, true)
    assert.ok(approved.workOrderId?.startsWith('W-'))

    // The tool needs DSH's real user-question service; without it there is no fallback that can fake consent.
    const noQuestions: any = createGameOwnerDecisionTool({ get: () => undefined }, service)
    await assert.rejects(noQuestions.execute({ action: 'approve_work_order', path: projectDir }, exec), /无法显示用户选择卡/)
  } finally {
    await fs.rm(sandbox, { recursive: true, force: true })
  }
})

test('Studio owner style card never lets the director choose and locks only the user-selected frame', async () => {
  const sandbox = await fs.mkdtemp(path.join(os.tmpdir(), 'gw-owner-style-'))
  const projectDir = path.join(sandbox, 'night-camp')
  const service = createWorkflowService({ dataDir: path.join(sandbox, 'data'), resourceRoot: ROOT, mode: 'studio', onboarding: 'legacy' })
  const asked: any[] = []
  const responses: string[][] = []
  const ctx = {
    get: (name: string) => name === 'workingDirectory' ? { get: () => sandbox } : undefined,
    userQuestions: {
      ask: async (request: any) => {
        asked.push(request)
        const selected = responses.shift() || []
        return { answers: [{ id: request.questions[0].id, selected }] }
      },
    },
  }
  const tool: any = createGameOwnerDecisionTool(ctx, service)
  const exec = { agent: { id: 'director' }, callId: 'call-style-test' }
  try {
    await service.createProject({ path: projectDir, name: '守夜小营地' })
    await service.applyBlueprint({ path: projectDir, blueprint: BLUEPRINT.recommended, overwrite: true, targets: ['G1', 'G2'] })
    await service.passGate({ path: projectDir, confirmChecks: true })
    await fs.mkdir(path.join(projectDir, 'docs'), { recursive: true })
    await fs.writeFile(path.join(projectDir, 'docs', 'style-a.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]))
    await fs.writeFile(path.join(projectDir, 'docs', 'style-b.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]))
    await service.saveFieldsFromAgent({
      path: projectDir, stageId: 'G2', fields: {
        styleFrames: [
          { a: '月夜剪影营地', b: 'docs/style-a.png' },
          { a: '低饱和纸片营地', b: 'docs/style-b.png' },
        ],
      },
    })

    responses.push([])
    let result: any = await tool.execute({ action: 'choose_style', path: projectDir, summary: '两张完整风格帧都放在项目里了。' }, exec)
    assert.equal(result.decision, 'unanswered')
    assert.equal((await service.getProject({ path: projectDir })).project.studio?.styleChoice, null)
    assert.equal(asked[0].questions[0].header, '游戏审美 · 由你看图选')
    assert.deepEqual(asked[0].questions[0].options.map((item: any) => item.label), ['风格 A · 月夜剪影营地', '风格 B · 低饱和纸片营地'])
    assert.match(asked[0].questions[0].options[0].description, /docs\/style-a\.png/)

    responses.push(['风格 B · 低饱和纸片营地'])
    result = await tool.execute({ action: 'choose_style', path: projectDir }, exec)
    assert.equal(result.decision, 'style_chosen')
    const chosen = (await service.getProject({ path: projectDir })).project.studio?.styleChoice
    assert.equal(chosen?.index, 1)
    assert.equal(chosen?.path, 'docs/style-b.png')
    assert.match(result.message, /用户已看图选定|已由用户看图选定/)
  } finally {
    await fs.rm(sandbox, { recursive: true, force: true })
  }
})
