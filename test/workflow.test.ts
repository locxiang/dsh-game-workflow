import { test } from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { BLUEPRINT, validateBlueprint, allowedPerspectives, blueprintSummary } from '../src/workflow/blueprint'
import { createWorkflowService, type WorkflowService } from '../src/workflow/service'
import { WorkflowError } from '../src/workflow/errors'
import type { ProjectView, StageSpec, StageView } from '../src/shared/contract'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BLUEPRINT_INPUT = BLUEPRINT.recommended

interface Harness {
  service: WorkflowService
  dataDir: string
  projectDir: string
  otherDir: string
  close(): Promise<void>
}

async function makeHarness(): Promise<Harness> {
  const sandbox = await fs.mkdtemp(path.join(os.tmpdir(), 'gw-test-'))
  const dataDir = path.join(sandbox, 'data')
  const projectDir = path.join(sandbox, 'projects', 'tiny-farm')
  const otherDir = path.join(sandbox, 'scratch')
  let tick = 0
  const base = Date.parse('2026-01-02T03:04:05.000Z')
  const service = createWorkflowService({
    dataDir,
    resourceRoot: ROOT,
    now: () => new Date(base + (tick++) * 1000),
  })
  return {
    service, dataDir, projectDir, otherDir,
    async close() {
      await fs.rm(sandbox, { recursive: true, force: true })
    },
  }
}

async function expectCode(promise: Promise<unknown>, code: string): Promise<void> {
  await assert.rejects(promise, (error: any) => {
    assert.equal(error instanceof WorkflowError, true)
    assert.equal(error.code, code)
    return true
  })
}

function stageOf(project: ProjectView, id: string): StageView {
  const stage = project.stages.find((item) => item.id === id)
  assert.ok(stage, `stage ${id} exists`)
  return stage
}

async function passCurrent(service: WorkflowService, projectDir: string, spec: StageSpec[]): Promise<ProjectView> {
  const current = await service.getProject({ path: projectDir })
  const id = current.project.currentStage
  assert.notEqual(id, 'done')
  const stageSpec = spec.find((item) => item.id === id)
  assert.ok(stageSpec, `spec ${id}`)
  let next: { project: ProjectView } = current
  for (const check of stageSpec.checks.filter((item) => item.required)) {
    next = await service.setCheck({ path: projectDir, stageId: id, key: check.key, value: true })
  }
  return (await service.passGate({ path: projectDir })).project
}

async function start(harness: Harness): Promise<{ project: ProjectView; spec: StageSpec[] }> {
  const created = await harness.service.createProject({ path: harness.projectDir, name: '小小农场' })
  assert.equal(created.project.currentStage, 'G1', 'git is available, so G0 auto-passes')
  const blueprint = await harness.service.applyBlueprint({
    path: harness.projectDir, blueprint: BLUEPRINT_INPUT, overwrite: true, targets: ['G1', 'G2'],
  })
  return { project: blueprint.project, spec: created.spec.stages as StageSpec[] }
}

async function reachG3(harness: Harness): Promise<{ project: ProjectView; spec: StageSpec[] }> {
  const started = await start(harness)
  await passCurrent(harness.service, harness.projectDir, started.spec)
  const project = await passCurrent(harness.service, harness.projectDir, started.spec)
  assert.equal(project.currentStage, 'G3')
  return { project, spec: started.spec }
}

const role = (name: string) => ({
  name,
  title: `角色 ${name}`,
  mission: '负责一个小而明确的游戏实现范围，不负责产品决策。',
  owns: '只写被分配的文件。',
  whenToUse: '遇到对应专长任务时优先复用。',
  contextBrief: '记住当前工作单范围与项目约定。',
})

async function approveAndReport(
  service: WorkflowService,
  projectDir: string,
  teamSummary = 'Lead 拆分任务，复用常驻角色执行并整合检查。',
): Promise<ProjectView> {
  let view = (await service.getProject({ path: projectDir })).project
  const id = view.currentStage
  assert.notEqual(id, 'done')
  if (!stageOf(view, id).approved) {
    await service.approveWorkOrder({ path: projectDir })
    await service.submitPlan({ path: projectDir, text: 'Lead 先拆分，再按角色专长派活并整合。' })
  }
  await service.submitReport({
    path: projectDir,
    summary: '完成了本轮实现并附上检查证据。',
    checks: 'typecheck 通过；build 通过',
    risks: '暂无阻断风险',
    team_summary: teamSummary,
  })
  return (await service.getProject({ path: projectDir })).project
}

test('blueprint onboarding data: clear explanations, FPS rules and beginner recommendation', async () => {
  assert.equal(BLUEPRINT.recommended.archetype, 'survival')
  assert.equal(BLUEPRINT.dimensions['2d'].difficulty, 1)
  assert.ok(BLUEPRINT.perspectives.firstPerson.description.includes('第一人称'))
  const fps = validateBlueprint({ ...BLUEPRINT_INPUT, archetype: 'shooter', dimension: '2d', perspective: 'firstPerson' })
  assert.equal(fps.ok, false)
  assert.ok(fps.errors.length > 0)
  assert.equal(validateBlueprint({ ...BLUEPRINT_INPUT, archetype: 'shooter', dimension: '3d', perspective: 'firstPerson' }).ok, true)
  assert.equal(validateBlueprint({ ...BLUEPRINT_INPUT, perspective: 'firstPerson' }).ok, false)
  assert.ok(allowedPerspectives('shooter', '2d').length > 0)
  const summary = blueprintSummary(BLUEPRINT_INPUT)
  assert.ok(summary)
  assert.ok(summary!.styleName.includes('生存'))
  assert.ok(BLUEPRINT.glossary.some((item) => item.term.includes('FPS')))
})

test('create scaffolds a project, protects non-empty folders and persists registry/data', async () => {
  const harness = await makeHarness()
  try {
    const created = await harness.service.createProject({ path: harness.projectDir, name: '小小农场' })
    assert.equal(created.project.name, '小小农场')
    assert.equal(created.project.totalStages, 8)
    assert.equal(created.project.passedCount, 1)
    assert.equal(created.project.team.count, 0)
    assert.deepEqual(created.warnings, [])
    for (const file of ['DSH_RULES.md', 'PLAYBOOK.md', 'docs/STATUS.md', 'docs/TEAM.md', '.dsh-game-workflow/state.json', '.gitignore']) {
      await fs.access(path.join(harness.projectDir, file))
    }
    const state = JSON.parse(await fs.readFile(path.join(harness.projectDir, '.dsh-game-workflow/state.json'), 'utf8'))
    assert.equal(state.schemaVersion, 1)
    assert.equal(state.stages.G0.passedAt !== null, true)
    await expectCode(harness.service.createProject({ path: harness.projectDir }), 'ALREADY_EXISTS')

    await fs.mkdir(harness.otherDir, { recursive: true })
    await fs.writeFile(path.join(harness.otherDir, 'mine.txt'), 'do not touch')
    await expectCode(harness.service.createProject({ path: harness.otherDir, name: '占用目录' }), 'NOT_EMPTY')
    assert.equal(await fs.readFile(path.join(harness.otherDir, 'mine.txt'), 'utf8'), 'do not touch')

    await expectCode(harness.service.createProject({ path: '/' }), 'INVALID_PATH')
    const boot = await harness.service.bootstrap()
    assert.equal(boot.projects.length, 1)
    assert.equal(boot.projects[0].name, '小小农场')
    assert.equal(boot.spec.stages.length, 8)
    assert.ok(boot.spec.blueprint.glossary.length >= 4)
  } finally {
    await harness.close()
  }
})

test('direction drafts are editable, checks block gates, and G1/G2 pass only by user sign-off', async () => {
  const harness = await makeHarness()
  try {
    const { project, spec } = await start(harness)
    const g1 = stageOf(project, 'G1')
    const g2 = stageOf(project, 'G2')
    assert.equal(g1.status, 'current')
    assert.equal(g1.fields.filter((field) => field.required).every((field) => field.value !== ''), true)
    assert.equal(g2.fields.every((field) => field.value !== ''), true)
    assert.equal(g1.readiness.ready, false)
    assert.ok(g1.readiness.blockingReasons.some((reason) => reason.includes('过关检查')))
    await expectCode(harness.service.passGate({ path: harness.projectDir }), 'GATE_BLOCKED')
    await expectCode(harness.service.applyStageDraft({ path: harness.projectDir }), 'DRAFT_NOT_AVAILABLE')
    await expectCode(harness.service.approveWorkOrder({ path: harness.projectDir }), 'NOT_WORK_ORDER')
    const designReport = await harness.service.submitReport({ path: harness.projectDir, summary: '已整理方向草案，等待用户确认。' })
    assert.equal(stageOf(designReport.project, 'G1').report?.summary, '已整理方向草案，等待用户确认。')
    assert.equal(designReport.project.currentStage, 'G1', 'a report never passes a gate')

    const edited = await harness.service.saveFieldsFromAgent({
      path: harness.projectDir, stageId: 'G1', fields: { oneLiner: '经营一小块会呼吸的农场。' },
    })
    assert.equal(stageOf(edited.project, 'G1').fields.find((field) => field.key === 'oneLiner')?.value, '经营一小块会呼吸的农场。')
    await expectCode(harness.service.saveFieldsFromAgent({
      path: harness.projectDir, stageId: 'G2', fields: { sliceGoal: '一局 3 分钟。' },
    }), 'STAGE_LOCKED')

    let current = await harness.service.setCheck({ path: harness.projectDir, stageId: 'G1', key: spec[1].checks[0].key, value: true })
    await expectCode(harness.service.passGate({ path: harness.projectDir }), 'GATE_BLOCKED')
    await passCurrent(harness.service, harness.projectDir, spec)
    const g2pass = await passCurrent(harness.service, harness.projectDir, spec)
    assert.equal(g2pass.currentStage, 'G3')
    assert.equal(stageOf(g2pass, 'G1').passedAt !== null, true)
    assert.equal(stageOf(g2pass, 'G2').passedAt !== null, true)
    await expectCode(harness.service.reopenStage({ path: harness.projectDir, stageId: 'G1' }), 'CANNOT_REOPEN')
    const reopened = await harness.service.reopenStage({ path: harness.projectDir })
    assert.equal(reopened.project.currentStage, 'G2')
    assert.equal(stageOf(reopened.project, 'G2').passedAt, null)
    assert.equal(stageOf(reopened.project, 'G2').checks.every((item) => item.value === false), true)
    assert.equal(stageOf(reopened.project, 'G3').checks.every((item) => item.value === false), true)
    const revised = await harness.service.applyBlueprint({ path: harness.projectDir, blueprint: { ...BLUEPRINT_INPUT, length: '8-10' }, overwrite: false })
    assert.equal(revised.project.blueprint?.length, '8-10')
    assert.equal(revised.project.currentStage, 'G2')
    assert.equal(revised.project.blueprintSummary?.lengthLabel, BLUEPRINT.lengths['8-10'].label)
  } finally {
    await harness.close()
  }
})

test('implementation stages: team roster, work-order approval, plan/report, user-owned gate and archive', async () => {
  const harness = await makeHarness()
  try {
    const { project, spec } = await reachG3(harness)
    const g3 = stageOf(project, 'G3')
    assert.equal(g3.id, 'G3')
    assert.equal(g3.status, 'current')
    assert.equal(g3.fields.length > 0, true)
    const agentDraft = await harness.service.saveFieldsFromAgent({
      path: harness.projectDir, stageId: 'G3', fields: { goal: 'AI 导演代写的工作单目标' },
    })
    assert.equal(stageOf(agentDraft.project, 'G3').fields.find((field) => field.key === 'goal')?.value, 'AI 导演代写的工作单目标')
    assert.ok(stageOf(agentDraft.project, 'G3').workOrderId, 'AI-written work-order content receives an id but remains unapproved')

    const fresh = await harness.service.applyStageDraft({ path: harness.projectDir })
    assert.ok(stageOf(fresh.project, 'G3').workOrderId?.startsWith('W-'))
    assert.equal(stageOf(fresh.project, 'G3').fields.every((field) => field.value !== ''), true)
    await expectCode(harness.service.passGate({ path: harness.projectDir }), 'GATE_BLOCKED')
    await expectCode(harness.service.submitPlan({ path: harness.projectDir, text: 'early' }), 'NOT_APPROVED')
    await expectCode(harness.service.submitReport({
      path: harness.projectDir, summary: 'x', team_summary: 'x',
    }), 'NOT_APPROVED')

    let updated = await harness.service.upsertTeamRoles({
      path: harness.projectDir,
      roles_json: JSON.stringify([role('gameplay-core'), role('ui-feedback')]),
    })
    assert.equal(updated.project.team.count, 2)
    assert.deepEqual(updated.project.team.roster.map((item) => item.name), ['gameplay-core', 'ui-feedback'])
    await expectCode(harness.service.upsertTeamRoles({
      path: harness.projectDir, roles_json: JSON.stringify([role('gameplay-core'), role('gameplay-core')]),
    }), 'INVALID_ROLE')
    await expectCode(harness.service.upsertTeamRoles({
      path: harness.projectDir, roles_json: JSON.stringify([role('Bad Name')]),
    }), 'INVALID_ROLE')
    await expectCode(harness.service.upsertTeamRoles({
      path: harness.projectDir, roles_json: JSON.stringify([{ ...role('empty-mission'), mission: '' }]),
    }), 'INVALID_ROLE')
    await expectCode(harness.service.upsertTeamRoles({
      path: harness.projectDir, roles_json: '[]',
    }), 'INVALID_ROSTER')
    await expectCode(harness.service.upsertTeamRoles({
      path: harness.projectDir, roles_json: 'not json',
    }), 'INVALID_ROSTER')
    updated = await harness.service.upsertTeamRoles({
      path: harness.projectDir, roles: [{ ...role('gameplay-core'), title: '核心玩法工程师' }, role('qa-builder')],
    })
    assert.equal(updated.project.team.count, 3)
    assert.equal(updated.added, 1)
    assert.equal(updated.updated, 1)
    assert.equal(updated.project.team.roster.find((item) => item.name === 'gameplay-core')?.title, '核心玩法工程师')

    const approved = await harness.service.approveWorkOrder({ path: harness.projectDir })
    assert.equal(stageOf(approved.project, 'G3').approved, true)
    assert.equal(stageOf(approved.project, 'G3').prompt.available, true)
    assert.ok(stageOf(approved.project, 'G3').prompt.text.includes(stageOf(approved.project, 'G3').workOrderId!))
    const planned = await harness.service.submitPlan({ path: harness.projectDir, text: 'Lead 复用两个常驻角色，分两波实现并整合。' })
    assert.ok(stageOf(planned.project, 'G3').plan)
    await expectCode(harness.service.submitReport({
      path: harness.projectDir, summary: '做了骨架', checks: 'build ok', risks: '无', team_summary: '   ',
    }), 'TEAM_SUMMARY_REQUIRED')
    const reported = await harness.service.submitReport({
      path: harness.projectDir, summary: '做了可运行骨架', checks: 'typecheck + build 通过', risks: '无阻断', team_summary: 'gameplay-core 实现，ui-feedback 检查，Lead 整合。',
    })
    assert.equal(reported.project.currentStage, 'G3')
    assert.equal(stageOf(reported.project, 'G3').status, 'current')
    assert.equal(stageOf(reported.project, 'G3').readiness.ready, false)
    const report = stageOf(reported.project, 'G3').report
    assert.ok(report?.teamSummary.includes('gameplay-core'))

    const docs = await fs.readFile(path.join(harness.projectDir, 'docs/TEAM.md'), 'utf8')
    assert.ok(docs.includes('gameplay-core'))
    assert.ok(docs.includes('核心玩法工程师'))
    const order = await fs.readFile(path.join(harness.projectDir, 'docs/WORK_ORDER.md'), 'utf8')
    assert.ok(order.includes(stageOf(reported.project, 'G3').workOrderId!))

    const g4 = await passCurrent(harness.service, harness.projectDir, spec)
    assert.equal(g4.currentStage, 'G4')
    assert.equal(g4.archivedWorkOrders.length, 1)
    assert.equal(g4.archivedWorkOrders[0].stageId, 'G3')
    assert.equal(g4.archivedWorkOrders[0].passed, true)
    const archivedOrder = await fs.readFile(path.join(harness.projectDir, `docs/work-orders/${g4.archivedWorkOrders[0].workOrderId}-G3.md`), 'utf8')
    assert.ok(archivedOrder.includes('团队'))
    assert.equal(g4.team.count, 3, 'next stage receives the same persistent roster')
    const g3Archive = await fs.readFile(path.join(harness.projectDir, 'docs/STATUS.md'), 'utf8')
    assert.ok(g3Archive.includes('G3'))
  } finally {
    await harness.close()
  }
})

test('G4/G5/G6/G7 loop: user playtest lock, reopen, multiple G6 batches and release', async () => {
  const harness = await makeHarness()
  try {
    const { spec } = await reachG3(harness)
    // G3 -> G4
    await harness.service.applyStageDraft({ path: harness.projectDir })
    await approveAndReport(harness.service, harness.projectDir)
    let view: any = await harness.service.getProject({ path: harness.projectDir })
    view = { project: await passCurrent(harness.service, harness.projectDir, spec) }
    assert.equal(view.project.currentStage, 'G4')
    assert.equal(view.project.archivedWorkOrders[0].stageId, 'G3')

    // G4 -> G5
    await harness.service.applyStageDraft({ path: harness.projectDir })
    await approveAndReport(harness.service, harness.projectDir)
    view = { project: await passCurrent(harness.service, harness.projectDir, spec) }
    assert.equal(view.project.currentStage, 'G5')
    assert.equal(view.project.archivedWorkOrders.length, 2)
    assert.equal(stageOf(view.project, 'G5').prompt.available, false)
    assert.equal(stageOf(view.project, 'G5').fields.some((field) => field.key === 'decision'), true)
    await expectCode(harness.service.submitReport({ path: harness.projectDir, summary: '不该接受', team_summary: 'x' }), 'REPORT_NOT_SUPPORTED')

    const rounds = [
      { a: '第 1 轮：完成一局，食物刷新点看不清。', b: '把食物轮廓提亮后，找到食物时间缩短。' },
      { a: '第 2 轮：完整玩到夜晚，节奏成立。', b: '加入夜晚提示后，整局有紧有松。' },
    ]
    let saved: { project: ProjectView } = await harness.service.saveFieldsFromAgent({ path: harness.projectDir, stageId: 'G5', fields: { rounds } })
    assert.equal((stageOf(saved.project, 'G5').fields.find((field) => field.key === 'rounds')?.value as unknown[])?.length, 2)
    await expectCode(harness.service.saveFieldsFromAgent({ path: harness.projectDir, stageId: 'G5', fields: { decision: 'lock' } }), 'AGENT_SCOPE')
    await expectCode(harness.service.saveFieldsFromAgent({ path: harness.projectDir, stageId: 'G5', fields: { rounds, decision: 'rework' } }), 'AGENT_SCOPE')
    saved = await harness.service.saveFields({ path: harness.projectDir, stageId: 'G5', fields: { decision: 'rework' } })
    assert.equal(stageOf(saved.project, 'G5').fields.find((field) => field.key === 'decision')?.value, 'rework')
    for (const checkSpec of spec.find((item) => item.id === 'G5')!.checks) {
      saved = await harness.service.setCheck({ path: harness.projectDir, stageId: 'G5', key: checkSpec.key, value: true })
    }
    await expectCode(harness.service.passGate({ path: harness.projectDir }), 'GATE_BLOCKED')
    saved = await harness.service.saveFields({ path: harness.projectDir, stageId: 'G5', fields: { decision: 'lock' } })
    const g6 = await harness.service.passGate({ path: harness.projectDir })
    assert.equal(g6.project.currentStage, 'G6')
    assert.equal(stageOf(g6.project, 'G6').status, 'current')

    // Reopen G5 from G6: G6 sign-offs clear, G5 keeps its draft but loses its gate.
    const back = await harness.service.reopenStage({ path: harness.projectDir })
    assert.equal(back.project.currentStage, 'G5')
    const g5Again = stageOf(back.project, 'G5')
    assert.equal(g5Again.passedAt, null)
    assert.equal(g5Again.fields.find((field) => field.key === 'decision')?.value, 'lock')
    assert.equal(g5Again.readiness.ready, false)
    assert.equal(stageOf(back.project, 'G6').checks.every((item) => item.value === false), true)
    for (const checkSpec of spec.find((item) => item.id === 'G5')!.checks) {
      await harness.service.setCheck({ path: harness.projectDir, stageId: 'G5', key: checkSpec.key, value: true })
    }
    view = await harness.service.passGate({ path: harness.projectDir })
    assert.equal(view.project.currentStage, 'G6')
    assert.equal(view.project.archivedWorkOrders.length, 2)

    // G6 first batch: draft -> user approval -> report -> user archive.
    let batch: { project: ProjectView } = await harness.service.applyStageDraft({ path: harness.projectDir })
    const order1 = stageOf(batch.project, 'G6').workOrderId!
    assert.equal(stageOf(batch.project, 'G6').batchKind, 'styleframe')
    await expectCode(harness.service.passGate({ path: harness.projectDir }), 'GATE_BLOCKED')
    await expectCode(harness.service.archiveWorkOrder({ path: harness.projectDir }), 'NOT_APPROVED')
    batch = await harness.service.approveWorkOrder({ path: harness.projectDir })
    await expectCode(harness.service.archiveWorkOrder({ path: harness.projectDir }), 'NO_REPORT')
    await harness.service.submitReport({
      path: harness.projectDir, summary: '交付第一批风格帧', checks: 'build 通过', risks: '风格待用户选择',
      team_summary: '复用 art-director 与 technical-artist 两个常驻角色，Lead 整合。',
    })
    const archived1 = await harness.service.archiveWorkOrder({ path: harness.projectDir })
    assert.equal(archived1.project.archivedWorkOrders.length, 3)
    const first = archived1.project.archivedWorkOrders.find((item) => item.stageId === 'G6' && item.passed === false)
    assert.ok(first)
    assert.equal(first!.workOrderId, order1)
    assert.equal(first!.batchKind, 'styleframe')
    assert.equal(stageOf(archived1.project, 'G6').workOrderId, null)
    assert.equal(stageOf(archived1.project, 'G6').approved, false)
    await expectCode(harness.service.archiveWorkOrder({ path: harness.projectDir }), 'NO_WORK_ORDER')
    await fs.access(path.join(harness.projectDir, `docs/work-orders/${order1}-G6.md`))

    // Second batch has a new id and can also be archived.
    batch = await harness.service.applyStageDraft({ path: harness.projectDir, overwrite: true })
    const order2 = stageOf(batch.project, 'G6').workOrderId!
    assert.notEqual(order2, order1)
    await harness.service.saveFields({ path: harness.projectDir, stageId: 'G6', fields: { batchKind: 'content' } })
    batch = await harness.service.getProject({ path: harness.projectDir })
    assert.equal(stageOf(batch.project, 'G6').batchKind, 'content')
    await approveAndReport(harness.service, harness.projectDir)
    const archived2 = await harness.service.archiveWorkOrder({ path: harness.projectDir })
    assert.equal(archived2.project.archivedWorkOrders.filter((item) => item.stageId === 'G6').length, 2)
    assert.equal(stageOf(archived2.project, 'G6').status, 'current')

    // Passing with archived batches and an empty active slot.
    view = { project: await passCurrent(harness.service, harness.projectDir, spec) }
    assert.equal(view.project.currentStage, 'G7')
    assert.equal(view.project.archivedWorkOrders.filter((item) => item.stageId === 'G6').length, 2)
    await expectCode(harness.service.reopenStage({ path: harness.projectDir, stageId: 'G5' }), 'CANNOT_REOPEN')
    const reopenedG6 = await harness.service.reopenStage({ path: harness.projectDir })
    assert.equal(reopenedG6.project.currentStage, 'G6')
    assert.equal(stageOf(reopenedG6.project, 'G6').workOrderId, null)
    assert.equal(reopenedG6.project.archivedWorkOrders.filter((item) => item.stageId === 'G6').length, 2)
    await expectCode(harness.service.archiveWorkOrder({ path: harness.projectDir }), 'NO_WORK_ORDER')
    view = { project: await passCurrent(harness.service, harness.projectDir, spec) }
    assert.equal(view.project.currentStage, 'G7')

    // G7 -> done
    batch = await harness.service.applyStageDraft({ path: harness.projectDir })
    assert.ok(stageOf(batch.project, 'G7').workOrderId?.startsWith('W-'))
    await approveAndReport(harness.service, harness.projectDir)
    const done = await passCurrent(harness.service, harness.projectDir, spec)
    assert.equal(done.currentStage, 'done')
    assert.equal(done.completed, true)
    assert.equal(done.passedCount, 8)
    assert.equal(done.progress, 1)
    assert.ok(done.completedAt)
    assert.equal(done.archivedWorkOrders.filter((item) => item.stageId !== 'G6').every((item) => item.passed === true), true)
    assert.equal(done.archivedWorkOrders.filter((item) => item.stageId === 'G6').length, 2)
    assert.equal(stageOf(done, 'G7').prompt.available, false)
    await expectCode(harness.service.passGate({ path: harness.projectDir }), 'ALREADY_COMPLETED')
    await expectCode(harness.service.reopenStage({ path: harness.projectDir }), 'CANNOT_REOPEN')
    await expectCode(harness.service.upsertTeamRoles({
      path: harness.projectDir, roles: [role('late-role')],
    }), 'TEAM_STAGE')
    const checklist = await fs.readFile(path.join(harness.projectDir, 'docs/RELEASE_CHECKLIST.md'), 'utf8')
    assert.ok(checklist.includes('发布验收清单'))
    assert.ok(checklist.includes('确认通过'))
  } finally {
    await harness.close()
  }
})

test('reopening clears implementation sign-offs; editing an approved work order voids approval', async () => {
  const harness = await makeHarness()
  try {
    const { spec } = await reachG3(harness)
    await harness.service.upsertTeamRoles({ path: harness.projectDir, roles: [role('gameplay-core')] })
    const drafted = await harness.service.applyStageDraft({ path: harness.projectDir })
    const orderId = stageOf(drafted.project, 'G3').workOrderId!
    let view: { project: ProjectView } = await harness.service.approveWorkOrder({ path: harness.projectDir })
    await harness.service.submitPlan({ path: harness.projectDir, text: 'first plan' })
    await harness.service.submitReport({
      path: harness.projectDir, summary: 'first report', checks: 'ok', risks: 'none', team_summary: '复用了 gameplay-core。',
    })
    // A user-owned edit after approval voids approval and the report.
    view = await harness.service.saveFields({
      path: harness.projectDir, stageId: 'G3', fields: { goal: '扩大范围的目标' },
    })
    const edited = stageOf(view.project, 'G3')
    assert.equal(edited.approved, false)
    assert.equal(edited.report, null)
    assert.equal(edited.plan, null)
    assert.equal(edited.workOrderId, orderId, 'work order id survives edits')

    await harness.service.approveWorkOrder({ path: harness.projectDir })
    await harness.service.submitReport({
      path: harness.projectDir, summary: 'final report', checks: 'ok', risks: 'none', team_summary: '复用了 gameplay-core。',
    })
    for (const checkSpec of spec.find((item) => item.id === 'G3')!.checks) {
      await harness.service.setCheck({ path: harness.projectDir, stageId: 'G3', key: checkSpec.key, value: true })
    }
    const g4 = await harness.service.passGate({ path: harness.projectDir })
    const g4Stage = stageOf(g4.project, 'G4')
    await harness.service.applyStageDraft({ path: harness.projectDir })
    await harness.service.approveWorkOrder({ path: harness.projectDir })
    await harness.service.submitReport({
      path: harness.projectDir, summary: 'g4 report', checks: 'ok', risks: 'none', team_summary: '复用了 gameplay-core。',
    })
    await harness.service.setCheck({ path: harness.projectDir, stageId: 'G4', key: stageOf(g4.project, 'G4').checks[0].key, value: true })
    const reopened = await harness.service.reopenStage({ path: harness.projectDir })
    assert.equal(reopened.project.currentStage, 'G3')
    const g3Again = stageOf(reopened.project, 'G3')
    assert.equal(g3Again.passedAt, null)
    assert.equal(g3Again.approved, false)
    assert.equal(g3Again.report, null)
    assert.equal(g3Again.readiness.ready, false)
    assert.equal(stageOf(reopened.project, 'G4').approved, false)
    assert.equal(stageOf(reopened.project, 'G4').report, null)
    assert.equal(reopened.project.archivedWorkOrders.some((item) => item.stageId === 'G3'), false, 'old pass archive is replaced on re-pass')
    assert.equal(g3Again.workOrderId, orderId)
    assert.equal(g4Stage.id, 'G4')
  } finally {
    await harness.close()
  }
})

test('router-safe service exposes no agent gate actions; agent lookup and registry survive reload', async () => {
  const harness = await makeHarness()
  try {
    await harness.service.createProject({ path: harness.projectDir, name: '重开验证' })
    const keys = Object.keys(harness.service)
    for (const agentOnly of ['approveWorkOrder', 'passGate', 'reopenStage', 'archiveWorkOrder', 'setCheck']) {
      assert.ok(!keys.includes(`agent_${agentOnly}`))
    }
    for (const action of ['bootstrap', 'createProject', 'openProject', 'getProject', 'getProjectForAgent', 'saveFields', 'saveFieldsFromAgent', 'setCheck', 'approveWorkOrder', 'passGate', 'reopenStage', 'archiveWorkOrder', 'submitPlan', 'submitReport', 'upsertTeamRoles', 'applyBlueprint', 'applyStageDraft']) {
      assert.equal(typeof (harness.service as unknown as Record<string, unknown>)[action], 'function')
    }
    const agentView = await harness.service.getProjectForAgent({ path: path.join(harness.projectDir, 'some-child') })
    assert.equal(agentView.project.name, '重开验证')
    // projectDir may not exist yet, but lookup walks ancestors by path string.
    await expectCode(harness.service.getProjectForAgent({ path: harness.otherDir }), 'NOT_A_PROJECT')

    const fresh = createWorkflowService({ dataDir: harness.dataDir, resourceRoot: ROOT })
    const reloaded = (await fresh.getProject({ path: harness.projectDir })).project
    assert.equal(reloaded.name, '重开验证')
    assert.equal(reloaded.currentStage, 'G1')
    const opened = await fresh.openProject({ path: harness.projectDir })
    assert.equal(opened.project.name, '重开验证')
    await expectCode(fresh.getProject({ path: path.join(harness.otherDir, 'missing') }), 'NOT_A_PROJECT')
  } finally {
    await harness.close()
  }
})

test('one-click user confirmation records checks only for a confirmable stage', async () => {
  const harness = await makeHarness()
  try {
    const { project, spec } = await start(harness)
    let view = project
    const g1 = stageOf(view, 'G1')
    assert.equal(g1.readiness.ready, false)
    assert.equal(g1.readiness.confirmable, true)
    assert.ok(g1.readiness.missingChecks.length > 0)
    await expectCode(harness.service.passGate({ path: harness.projectDir }), 'GATE_BLOCKED')
    const afterG1 = await harness.service.passGate({ path: harness.projectDir, confirmChecks: true })
    assert.equal(afterG1.project.currentStage, 'G2')
    assert.equal(stageOf(afterG1.project, 'G1').checks.every((check) => check.value === true), true)
    assert.equal(stageOf(afterG1.project, 'G1').status, 'passed')
    assert.equal(stageOf(afterG1.project, 'G1').readiness.ready, false, 'passed stages are locked')

    const afterG2 = await harness.service.passGate({ path: harness.projectDir, confirmChecks: true })
    assert.equal(afterG2.project.currentStage, 'G3')
    // G3 is not confirmable before a work order exists, is approved and has a team report.
    assert.equal(stageOf(afterG2.project, 'G3').readiness.confirmable, false)
    await expectCode(harness.service.passGate({ path: harness.projectDir, confirmChecks: true }), 'GATE_BLOCKED')
    await harness.service.applyStageDraft({ path: harness.projectDir })
    await harness.service.approveWorkOrder({ path: harness.projectDir })
    await harness.service.submitReport({
      path: harness.projectDir, summary: '骨架完成', checks: 'typecheck + build 通过', risks: '无',
      team_summary: '复用了常驻角色并完成整合检查。',
    })
    const prepared = (await harness.service.getProject({ path: harness.projectDir })).project
    assert.equal(stageOf(prepared, 'G3').readiness.ready, false)
    assert.equal(stageOf(prepared, 'G3').readiness.confirmable, true)
    const confirmed = await harness.service.passGate({ path: harness.projectDir, confirmChecks: true })
    assert.equal(confirmed.project.currentStage, 'G4')
    assert.equal(stageOf(confirmed.project, 'G4').checks.every((check) => check.value === false), true, 'the next stage starts unchecked')
    assert.equal(confirmed.project.archivedWorkOrders[0].passed, true)
    assert.equal(spec[0].id, 'G0')
  } finally {
    await harness.close()
  }
})

test('managed guidance refreshes in place while custom user rules are preserved', async () => {
  const harness = await makeHarness()
  try {
    await harness.service.createProject({ path: harness.projectDir, name: '规则更新验证' })
    const rulesPath = path.join(harness.projectDir, 'DSH_RULES.md')
    const playbookPath = path.join(harness.projectDir, 'PLAYBOOK.md')
    const rootRules = await fs.readFile(path.join(ROOT, 'DSH_RULES.md'), 'utf8')
    const rootPlaybook = await fs.readFile(path.join(ROOT, 'PLAYBOOK.md'), 'utf8')
    assert.equal(rootRules.startsWith('<!-- dsh-game-workflow:guidance v2 -->'), true)
    assert.equal(rootPlaybook.startsWith('<!-- dsh-game-workflow:guidance v2 -->'), true)

    // A managed copy from an older plugin release is refreshed on project access.
    await fs.writeFile(rulesPath, '<!-- dsh-game-workflow:guidance v2 -->\nold stale rules', 'utf8')
    // A file the user rewrote (no managed marker) must never be overwritten.
    await fs.writeFile(playbookPath, '# 我自己改写的玩法手册\n不要覆盖我。', 'utf8')
    const view = await harness.service.getProjectForAgent({ path: harness.projectDir })
    assert.equal(view.project.currentStage, 'G1')
    assert.equal(await fs.readFile(rulesPath, 'utf8'), rootRules)
    assert.equal(await fs.readFile(playbookPath, 'utf8'), '# 我自己改写的玩法手册\n不要覆盖我。')
  } finally {
    await harness.close()
  }
})

test('session workspace resolves its enclosing or child project and never resolves an unrelated folder', async () => {
  const harness = await makeHarness()
  try {
    await harness.service.createProject({ path: harness.projectDir, name: '右侧进度' })
    const workspace = path.dirname(harness.projectDir)
    // A blank Session in the parent workspace adopts the newly created child project.
    const fromParent = await harness.service.resolveSessionProject({ cwd: workspace })
    assert.equal(fromParent.project?.path, harness.projectDir)
    assert.equal(fromParent.project?.name, '右侧进度')
    // A Session inside the project (e.g. its src folder) resolves the ancestor.
    const nested = path.join(harness.projectDir, 'src')
    await fs.mkdir(nested, { recursive: true })
    const fromNested = await harness.service.resolveSessionProject({ cwd: nested })
    assert.equal(fromNested.project?.path, harness.projectDir)
    // Unrelated or missing workspaces stay unbound instead of guessing.
    assert.equal((await harness.service.resolveSessionProject({ cwd: harness.otherDir })).project, null)
    assert.equal((await harness.service.resolveSessionProject({ cwd: undefined })).project, null)
  } finally {
    await harness.close()
  }
})

test('right-sidebar G5 decisions: reject incomplete notes, stop, rework and lock are user-owned', async () => {
  const harness = await makeHarness()
  try {
    const { spec } = await reachG3(harness)
    // Reach G5 through the same normal gates as a user would.
    await harness.service.applyStageDraft({ path: harness.projectDir })
    await approveAndReport(harness.service, harness.projectDir)
    await passCurrent(harness.service, harness.projectDir, spec)
    await harness.service.applyStageDraft({ path: harness.projectDir })
    await approveAndReport(harness.service, harness.projectDir)
    let view: { project: ProjectView } = { project: await passCurrent(harness.service, harness.projectDir, spec) }
    assert.equal(view.project.currentStage, 'G5')

    await expectCode(harness.service.playtestDecision({ path: harness.projectDir, decision: 'maybe' }), 'INVALID_DECISION')
    await expectCode(harness.service.playtestDecision({ path: harness.projectDir, decision: 'lock' }), 'FIELDS_INCOMPLETE')

    const rounds = [
      { a: '第 1 轮：完整玩了一局，入口提示不清楚。', b: '补上入口提示后更容易开始。' },
      { a: '第 2 轮：再次完整游玩，节奏成立，愿意继续。', b: '没有新的阻断问题。' },
    ]
    await harness.service.saveFieldsFromAgent({ path: harness.projectDir, stageId: 'G5', fields: { rounds } })

    // Stop stays in G5, but records the user's decision instead of pretending to pass.
    view = await harness.service.playtestDecision({ path: harness.projectDir, decision: 'stop' })
    assert.equal(view.project.currentStage, 'G5')
    assert.equal(stageOf(view.project, 'G5').fields.find((field) => field.key === 'decision')?.value, 'stop')
    assert.equal(stageOf(view.project, 'G5').readiness.confirmable, false)

    // Rework sends the project back to G4; no AI approval was involved.
    view = await harness.service.playtestDecision({ path: harness.projectDir, decision: 'rework' })
    assert.equal(view.project.currentStage, 'G4')
    assert.equal(stageOf(view.project, 'G5').fields.find((field) => field.key === 'decision')?.value, 'rework')
    await approveAndReport(harness.service, harness.projectDir)
    view = { project: await passCurrent(harness.service, harness.projectDir, spec) }
    assert.equal(view.project.currentStage, 'G5')

    // Lock records all G5 checks on the user's click and moves to G6.
    view = await harness.service.playtestDecision({ path: harness.projectDir, decision: 'lock' })
    assert.equal(view.project.currentStage, 'G6')
    assert.equal(stageOf(view.project, 'G5').fields.find((field) => field.key === 'decision')?.value, 'lock')
    assert.equal(stageOf(view.project, 'G5').checks.every((check) => check.value), true)
  } finally {
    await harness.close()
  }
})

test('roster supports dozens of persistent roles and enforces the 200-role ceiling', async () => {
  const harness = await makeHarness()
  try {
    await reachG3(harness)
    const many = Array.from({ length: 200 }, (_, index) => role(`specialist-${String(index + 1).padStart(3, '0')}`))
    const saved = await harness.service.upsertTeamRoles({ path: harness.projectDir, roles: many })
    assert.equal(saved.project.team.count, 200)
    assert.equal(saved.added, 200)
    await expectCode(harness.service.upsertTeamRoles({ path: harness.projectDir, roles: [role('specialist-201')] }), 'INVALID_ROSTER')
    const updated = await harness.service.upsertTeamRoles({
      path: harness.projectDir, roles: [{ ...role('specialist-001'), title: '更新后的专长' }],
    })
    assert.equal(updated.updated, 1)
    assert.equal(updated.added, 0)
    assert.equal(updated.project.team.count, 200)
    const docs = await fs.readFile(path.join(harness.projectDir, 'docs/TEAM.md'), 'utf8')
    assert.ok(docs.includes('specialist-200'))
    assert.ok(docs.includes('更新后的专长'))
  } finally {
    await harness.close()
  }
})