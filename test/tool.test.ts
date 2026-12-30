import { test } from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { BLUEPRINT } from '../src/workflow/blueprint'
import { createWorkflowService, type WorkflowService } from '../src/workflow/service'
import { createGameWorkflowTool } from '../src/host/tool'
import type { StageSpec } from '../src/shared/contract'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

async function passGate(service: WorkflowService, projectDir: string, spec: StageSpec[], expected: string): Promise<void> {
  const view = (await service.getProject({ path: projectDir })).project
  assert.equal(view.currentStage, expected)
  for (const check of spec.find((item) => item.id === expected)!.checks) {
    await service.setCheck({ path: projectDir, stageId: expected, key: check.key, value: true })
  }
  await service.passGate({ path: projectDir })
}

test('game_workflow tool exposes only planning actions and returns actionable status', async () => {
  const sandbox = await fs.mkdtemp(path.join(os.tmpdir(), 'gw-tool-'))
  const projectDir = path.join(sandbox, 'tiny-game')
  const service = createWorkflowService({ dataDir: path.join(sandbox, 'data'), resourceRoot: ROOT })
  const ctx = { get: (name: string) => name === 'workingDirectory' ? { get: () => projectDir } : undefined }
  const tool = createGameWorkflowTool(ctx, service)
  const exec = { agent: { id: 'planner' } }
  try {
    const created = await service.createProject({ path: projectDir, name: '工具验证' })
    const spec = created.spec.stages as StageSpec[]
    assert.equal(tool.name, 'game_workflow')
    assert.equal(tool.host, 'independent')
    assert.deepEqual(tool.parameters.action.enum, ['status', 'create_project', 'update_fields', 'upsert_team_roles', 'submit_plan', 'submit_report', 'add_requirement', 'update_requirement', 'studio'])
    // DSH + Baidu Qianfan rejected the expanded 17-parameter schema with HTTP
    // 400 even though the model and all other tools were unchanged. Keep the
    // wire schema within the previously accepted envelope: ten parameters and
    // no more bytes than the old tool definition.
    assert.deepEqual(Object.keys(tool.parameters), [
      'action', 'path', 'name', 'fields_json', 'roles_json', 'plan', 'summary', 'checks', 'risks', 'team_summary',
    ])
    const wire = JSON.stringify({ name: tool.name, description: tool.description, parameters: tool.parameters })
    assert.ok(wire.length <= 4351, `game_workflow wire schema grew to ${wire.length} chars; keep it within the provider-safe 4351-char envelope`)
    for (const forbidden of ['approveWorkOrder', 'approve_work_order', 'passGate', 'pass_gate', 'reopenStage', 'archiveWorkOrder', 'setCheck']) {
      assert.equal(tool.parameters.action.enum.includes(forbidden), false)
    }
    const rendered = tool.output.render({ action: 'status' }, { ok: true, message: 'ok' })
    assert.equal(rendered[0].type, 'text')
    assert.ok(JSON.parse(rendered[0].text).ok)

    const status: any = await tool.execute({ action: 'status' }, exec)
    assert.equal(status.ok, true)
    assert.equal(status.project.currentStage, 'G1')
    assert.equal(status.project.path, projectDir)
    assert.equal(status.stage.id, 'G1')
    assert.equal(status.stage.fields.some((field: any) => field.key === 'oneLiner'), true)
    assert.equal(status.teamRosterCount, 0)
    assert.ok(status.stage.fields.length >= 5, 'status returns the current stage fields with values')
    assert.deepEqual(status.requirements, [])
    assert.equal(status.requirementCounts.backlog, 0)

    // The director can capture a user idea in the shared requirement backlog.
    const addedRequirement: any = await tool.execute({
      action: 'add_requirement',
      fields_json: JSON.stringify({ title: '加入背包和物品栏', detail: '玩家应该能看见捡到的物品。', kind: 'feature', priority: 'P1' }),
    }, exec)
    assert.equal(addedRequirement.requirement.id, 'R-001')
    assert.equal(addedRequirement.requirement.status, 'backlog')
    assert.equal(addedRequirement.requirement.source, 'agent')
    assert.equal(addedRequirement.requirements.length, 1)
    assert.equal(addedRequirement.requirementCounts.backlog, 1)
    await assert.rejects(tool.execute({
      action: 'update_requirement', fields_json: JSON.stringify({ id: 'R-001', status: 'done' }),
    }, exec), /已完成/)
    await assert.rejects(tool.execute({ action: 'add_requirement', fields_json: '{broken' }, exec), /fields_json/)
    await assert.rejects(tool.execute({ action: 'add_requirement', fields_json: '[]' }, exec), /JSON 对象/)
    const plannedRequirement: any = await tool.execute({
      action: 'update_requirement', fields_json: JSON.stringify({ id: 'R-001', priority: 'P0', status: 'planned' }),
    }, exec)
    assert.equal(plannedRequirement.requirement.status, 'planned')
    assert.equal(plannedRequirement.requirement.priority, 'P0')
    assert.equal(plannedRequirement.changed, true)

    const updated: any = await tool.execute({
      action: 'update_fields', fields_json: JSON.stringify({ oneLiner: '用工具修订的一句话方向。' }),
    }, exec)
    assert.equal(updated.ok, true)
    assert.equal(updated.changed, true)
    assert.equal((await service.getProject({ path: projectDir })).project.stages.find((stage) => stage.id === 'G1')!.fields.find((field) => field.key === 'oneLiner')?.value, '用工具修订的一句话方向。')
    await assert.rejects(tool.execute({ action: 'update_fields', fields_json: '{broken' }, exec), /fields_json/)
    await assert.rejects(tool.execute({ action: 'update_fields', fields_json: '[]' }, exec), /字段/)
    await assert.rejects(tool.execute({ action: 'upsert_team_roles', roles_json: '[]' }, exec), /团队编制只在实现阶段/)
    await assert.rejects(tool.execute({ action: 'pass_gate' }, exec), /未知 action/)

    await service.applyBlueprint({ path: projectDir, blueprint: BLUEPRINT.recommended, overwrite: true, targets: ['G1', 'G2'] })
    await passGate(service, projectDir, spec, 'G1')
    await passGate(service, projectDir, spec, 'G2')
    assert.equal((await tool.execute({ action: 'status' }, exec)).project.currentStage, 'G3')

    const draftOrder: any = await tool.execute({
      action: 'update_fields', fields_json: JSON.stringify({ goal: 'AI 导演代写的这一单目标' }),
    }, exec)
    assert.equal(draftOrder.ok, true)
    assert.equal(draftOrder.changed, true)
    assert.match(draftOrder.message, /AI 导演/)
    const draftedStage: any = await tool.execute({ action: 'status' }, exec)
    assert.equal(draftedStage.stage.workOrderId.startsWith('W-'), true)
    assert.equal(draftedStage.stage.fields.find((field: any) => field.key === 'goal').value, 'AI 导演代写的这一单目标')
    const linkedRequirement: any = await tool.execute({
      action: 'update_requirement',
      fields_json: JSON.stringify({ id: 'R-001', workOrderId: draftedStage.stage.workOrderId }),
    }, exec)
    assert.equal(linkedRequirement.requirement.workOrderId, draftedStage.stage.workOrderId)

    const role = {
      name: 'gameplay-core', title: '核心玩法工程师', mission: '实现并保护核心循环。', owns: '只写游戏玩法模块。',
      whenToUse: '实现核心玩法时优先复用。', contextBrief: '记住当前工作单的冻结范围。',
    }
    const roster: any = await tool.execute({
      action: 'upsert_team_roles', roles_json: JSON.stringify([role]),
    }, exec)
    assert.equal(roster.teamRosterCount, 1)
    assert.equal(roster.teamRoster[0].name, 'gameplay-core')
    assert.equal(roster.added, 1)
    assert.match(roster.message, /常驻角色/)

    await service.applyStageDraft({ path: projectDir })
    const unapproved = await tool.execute({ action: 'submit_plan', plan: '想提前开工' }, exec)
      .then(() => null, (error: any) => error)
    assert.ok(unapproved)
    assert.match(unapproved.message, /尚未获用户批准/)
    await assert.rejects(tool.execute({
      action: 'submit_report', summary: 'x', checks: 'ok', risks: '无',
    }, exec), /尚未由用户批准/)

    await service.approveWorkOrder({ path: projectDir })
    const approvedStatus: any = await tool.execute({ action: 'status' }, exec)
    assert.equal(approvedStatus.stage.approved, true)
    assert.equal(approvedStatus.stage.promptReady, true)
    assert.ok(approvedStatus.stage.workOrderId.startsWith('W-'))
    assert.equal(approvedStatus.stage.promptReason, '')
    assert.equal(approvedStatus.requirements.find((item: any) => item.id === 'R-001').status, 'in_progress', 'approval moves linked planned requirements into development')

    const planned: any = await tool.execute({
      action: 'submit_plan', plan: '复用 gameplay-core 分一波实现，Lead 整合并运行 typecheck/build。',
    }, exec)
    assert.equal(planned.ok, true)
    assert.equal(planned.project.currentStage, 'G3')
    for (const check of spec.find((item) => item.id === 'G3')!.checks) {
      await service.setCheck({ path: projectDir, stageId: 'G3', key: check.key, value: true })
    }
    await assert.rejects(tool.execute({
      action: 'submit_report', summary: '骨架完成', checks: 'typecheck/build 通过', risks: '无',
    }, exec), /team_summary/)
    const reported: any = await tool.execute({
      action: 'submit_report', summary: '骨架完成', checks: 'typecheck/build 通过', risks: '无',
      team_summary: '复用 gameplay-core 完成骨架，Lead 整合并运行检查。',
    }, exec)
    assert.equal(reported.ok, true)
    assert.equal(reported.project.currentStage, 'G3')
    assert.equal(reported.stage.status, 'current')
    assert.equal(reported.stage.promptReady, true)
    assert.equal(reported.stage.readiness.ready, true, 'report + approval + checks are now all present, but the gate still waits for the user')
    assert.match(reported.nextStep, /用户/)
    assert.equal(reported.requirements.find((item: any) => item.id === 'R-001').status, 'review', 'linked requirements become ready for user review after the implementation report')

    const after = (await service.getProject({ path: projectDir })).project
    assert.equal(after.currentStage, 'G3')
    const g3 = after.stages.find((stage) => stage.id === 'G3')!
    assert.equal(g3.report?.teamSummary.includes('gameplay-core'), true)
    assert.equal(g3.plan?.text.includes('gameplay-core'), true)
    const docs = await fs.readFile(path.join(projectDir, 'docs/TEAM.md'), 'utf8')
    assert.ok(docs.includes('gameplay-core'))
  } finally {
    await fs.rm(sandbox, { recursive: true, force: true })
  }
})
test('create_project lets the director start a project in the conversation workspace', async () => {
  const sandbox = await fs.mkdtemp(path.join(os.tmpdir(), 'gw-tool-create-'))
  const workspace = path.join(sandbox, 'workspace')
  const dataDir = path.join(sandbox, 'data')
  await fs.mkdir(workspace, { recursive: true })
  const service = createWorkflowService({ dataDir, resourceRoot: ROOT })
  const ctx = { get: (name: string) => name === 'workingDirectory' ? { get: () => workspace } : undefined }
  const tool: any = createGameWorkflowTool(ctx, service)
  const exec = { agent: { id: 'director' } }
  try {
    await assert.rejects(tool.execute({ action: 'create_project' }, exec), /想做的游戏叫什么/)
    const created: any = await tool.execute({ action: 'create_project', name: 'Cozy Farm 小农场' }, exec)
    assert.equal(created.ok, true)
    assert.equal(created.project.name, 'Cozy Farm 小农场')
    assert.equal(created.project.path, path.join(workspace, 'cozy-farm-小农场'))
    assert.equal(created.project.currentStage, 'G1')
    assert.match(created.message, /AI 游戏导演/)
    const stateFile = path.join(created.project.path, '.dsh-game-workflow/state.json')
    await fs.access(stateFile)
    await fs.access(path.join(created.project.path, 'DSH_RULES.md'))
    const status: any = await tool.execute({ action: 'status' }, exec)
    assert.equal(status.project.path, created.project.path)
    assert.equal(status.stage.id, 'G1')
    await assert.rejects(tool.execute({ action: 'create_project', name: 'Cozy Farm 小农场' }, exec), /已经是一个游戏流程项目|已有文件/)
  } finally {
    await fs.rm(sandbox, { recursive: true, force: true })
  }
})
