import { test } from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Readable } from 'node:stream'
import { BLUEPRINT } from '../src/workflow/blueprint'
import { createWorkflowService } from '../src/workflow/service'
import { createGameWorkflowRoute } from '../src/host/route'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

async function setup() {
  const sandbox = await fs.mkdtemp(path.join(os.tmpdir(), 'gw-req-'))
  const dataDir = path.join(sandbox, 'data')
  const projectDir = path.join(sandbox, 'game')
  const service = createWorkflowService({ dataDir, resourceRoot: ROOT })
  return { sandbox, dataDir, projectDir, service }
}

test('requirement backlog accepts user and director tickets, rejects agent completion and persists generated docs', async () => {
  const { sandbox, dataDir, projectDir, service } = await setup()
  try {
    // Old states without backlog fields remain readable.
    await service.createProject({ path: projectDir, name: '需求池验证' })
    const stateFile = path.join(projectDir, '.dsh-game-workflow/state.json')
    const old = JSON.parse(await fs.readFile(stateFile, 'utf8'))
    delete old.requirements
    delete old.nextRequirementSeq
    await fs.writeFile(stateFile, JSON.stringify(old, null, 2))
    const initial = (await service.getProject({ path: projectDir })).project
    assert.deepEqual(initial.requirements, [], 'older projects open with an empty backlog')

    await assert.rejects(service.addRequirement({ path: projectDir, title: '   ' }), /标题必填/)
    await assert.rejects(service.addRequirement({ path: projectDir, title: '坏类型', kind: 'unknown' }, ), /需求类型/)
    await assert.rejects(service.addRequirement({ path: projectDir, title: '坏优先级', priority: 'PX' }), /优先级/)

    const own = await service.addRequirement({
      path: projectDir, title: '加入背包和物品栏', detail: '能看见捡到的物品并选择使用。', kind: 'feature', priority: 'P1',
    })
    assert.equal(own.requirement.id, 'R-001')
    assert.equal(own.requirement.status, 'backlog')
    assert.equal(own.requirement.source, 'user')
    assert.equal(own.requirement.workOrderId, null)

    const captured = await service.addRequirement({
      path: projectDir, title: '修复手机端卡顿', detail: '切场景时掉帧明显。', kind: 'fix', priority: 'P0', source: 'agent',
    })
    assert.equal(captured.requirement.id, 'R-002')
    assert.equal(captured.requirement.source, 'agent')
    assert.equal(captured.requirement.originStage, 'G1')

    // The agent may plan/review but never complete a requirement on its own.
    await assert.rejects(service.updateRequirement({
      path: projectDir, id: 'R-001', status: 'done', source: 'agent',
    }), /已完成/)
    assert.equal((await service.getProject({ path: projectDir })).project.requirements.find((item: any) => item.id === 'R-001')!.status, 'backlog')

    const updated = await service.updateRequirement({
      path: projectDir, id: 'R-001', status: 'parked', priority: 'P2', detail: '先记着，等核心循环稳定再做。',
    })
    assert.equal(updated.requirement.status, 'parked')
    assert.equal(updated.requirement.priority, 'P2')
    assert.equal(updated.requirement.detail, '先记着，等核心循环稳定再做。')
    assert.equal((await service.getProject({ path: projectDir })).project.requirements.length, 2)

    // The backlog is persisted in state and readable after a service reload.
    const reopened = createWorkflowService({ dataDir, resourceRoot: ROOT })
    const view = (await reopened.getProject({ path: projectDir })).project
    assert.equal(view.requirements[0].id, 'R-001')
    assert.equal(view.requirements[1].id, 'R-002')
    const doc = await fs.readFile(path.join(projectDir, 'docs/REQUIREMENTS.md'), 'utf8')
    assert.ok(doc.includes('R-001 · 加入背包和物品栏'))
    assert.ok(doc.includes('R-002 · 修复手机端卡顿'))
    assert.ok(doc.includes('暂缓'))
    assert.match(doc, /已暂缓|暂缓/)
  } finally {
    await fs.rm(sandbox, { recursive: true, force: true })
  }
})

test('linked requirements move planned -> in review -> done only with approval/report/user gate, and return to planned on rework', async () => {
  const { sandbox, projectDir, service } = await setup()
  try {
    const created = await service.createProject({ path: projectDir, name: '循环验证' })
    const spec = created.spec.stages
    await service.applyBlueprint({ path: projectDir, blueprint: BLUEPRINT.recommended, overwrite: true, targets: ['G1', 'G2'] })
    await service.passGate({ path: projectDir, confirmChecks: true })
    await service.passGate({ path: projectDir, confirmChecks: true })

    // G3 work order: link the requirement before approval.
    await service.applyStageDraft({ path: projectDir })
    const g3 = (await service.getProject({ path: projectDir })).project.stages.find((stage: any) => stage.id === 'G3')!
    assert.ok(g3.workOrderId)
    let added = await service.addRequirement({ path: projectDir, title: '进入游戏能开始一局', priority: 'P0' })
    const id = added.requirement.id!
    await service.updateRequirement({ path: projectDir, id, status: 'planned', workOrderId: g3.workOrderId })
    await service.approveWorkOrder({ path: projectDir })
    assert.equal((await service.getProject({ path: projectDir })).project.requirements.find((item: any) => item.id === id)!.status, 'in_progress')
    await service.submitReport({ path: projectDir, summary: '骨架可启动', checks: 'typecheck 通过', risks: '无', team_summary: '复用角色实现并整合。' })
    assert.equal((await service.getProject({ path: projectDir })).project.requirements.find((item: any) => item.id === id)!.status, 'review')
    assert.equal((await service.getProject({ path: projectDir })).project.currentStage, 'G3')

    // Editing an already reported work order voids the report and moves review back to planned.
    await service.saveFieldsFromAgent({ path: projectDir, stageId: 'G3', fields: { goal: '修改后的目标' } })
    assert.equal((await service.getProject({ path: projectDir })).project.requirements.find((item: any) => item.id === id)!.status, 'planned')
    await service.approveWorkOrder({ path: projectDir })
    // No checks are needed for submitReport; leave gate sign-off to the user.
    await service.submitReport({ path: projectDir, summary: '骨架可启动', checks: 'typecheck 通过', risks: '无', team_summary: '复用角色实现并整合。' })
    await service.passGate({ path: projectDir, confirmChecks: true })
    assert.equal((await service.getProject({ path: projectDir })).project.currentStage, 'G4')
    assert.equal((await service.getProject({ path: projectDir })).project.requirements.find((item: any) => item.id === id)!.status, 'done')

    // G4 work order with another linked ticket, then pass to G5.
    await service.applyStageDraft({ path: projectDir })
    const g4 = (await service.getProject({ path: projectDir })).project.stages.find((stage: any) => stage.id === 'G4')!
    added = await service.addRequirement({ path: projectDir, title: '第一夜能完整结束', priority: 'P1' })
    const id2 = added.requirement.id!
    await service.updateRequirement({ path: projectDir, id: id2, status: 'planned', workOrderId: g4.workOrderId })
    await service.approveWorkOrder({ path: projectDir })
    await service.submitReport({ path: projectDir, summary: '循环可玩', checks: 'typecheck 通过', risks: '无', team_summary: '复用角色实现并整合。' })
    await service.passGate({ path: projectDir, confirmChecks: true })
    let after = (await service.getProject({ path: projectDir })).project
    assert.equal(after.currentStage, 'G5')
    assert.equal(after.requirements.find((item: any) => item.id === id2)!.status, 'done')

    // G5 says rework: G4 reopens and the linked requirement returns to planned.
    const rounds = [
      { a: '第 1 轮：通关了，但夜晚信息不清楚。', b: '补上夜晚提示。' },
      { a: '第 2 轮：再次通关，还需要再改一轮。', b: '下一轮只改预警。' },
    ]
    await service.saveFieldsFromAgent({ path: projectDir, stageId: 'G5', fields: { rounds } })
    const decided = await service.playtestDecision({ path: projectDir, decision: 'rework' })
    assert.equal(decided.project.currentStage, 'G4')
    after = (await service.getProject({ path: projectDir })).project
    assert.equal(after.requirements.find((item: any) => item.id === id2)!.status, 'planned')
    assert.equal(after.requirements.find((item: any) => item.id === id)!.status, 'done', 'completed earlier milestone requirement stays done')
    assert.ok(spec.length > 0)
  } finally {
    await fs.rm(sandbox, { recursive: true, force: true })
  }
})

test('owner-only requirement API adds directly, tolerates partial updates and generates REQUIREMENTS.md', async () => {
  const { sandbox, projectDir, service } = await setup()
  try {
    await service.createProject({ path: projectDir, name: '需求接口验证' })
    const route: any = createGameWorkflowRoute(service)
    async function call(body: any, principal: any = { kind: 'owner' }) {
      const req: any = Readable.from([Buffer.from(JSON.stringify(body))])
      req.method = 'POST'; req.headers = { 'content-type': 'application/json' }
      let status = 0, text = ''
      const res: any = { set statusCode(value: number) { status = value }, get statusCode() { return status }, setHeader() {}, end(value: any) { text = String(value || '') } }
      await route.handler(req, res, { principal })
      return { status, payload: JSON.parse(text) }
    }
    const denied = await call({ action: 'addRequirement', path: projectDir, title: '不该写进去' }, { kind: 'anonymous' })
    assert.equal(denied.status, 403)
    const added = await call({
      action: 'addRequirement', path: projectDir, title: '加入背包', detail: '8 格物品栏。', kind: 'feature', priority: 'P1',
    })
    assert.equal(added.status, 200)
    assert.equal(added.payload.value.requirement.id, 'R-001')
    assert.equal(added.payload.value.requirement.source, 'user')
    // A partial update (what the right-sidebar/API needs) must not clear the title or detail.
    const updated = await call({ action: 'updateRequirement', path: projectDir, id: 'R-001', priority: 'P0', status: 'planned' })
    assert.equal(updated.status, 200, JSON.stringify(updated))
    assert.equal(updated.payload.value.requirement.title, '加入背包')
    assert.equal(updated.payload.value.requirement.detail, '8 格物品栏。')
    assert.equal(updated.payload.value.requirement.priority, 'P0')
    assert.equal(updated.payload.value.requirement.status, 'planned')
    assert.equal((await call({ action: 'addRequirement', path: projectDir, title: '' })).status, 400)
    const doc = await fs.readFile(path.join(projectDir, 'docs/REQUIREMENTS.md'), 'utf8')
    assert.ok(doc.includes('R-001 · 加入背包'))
    assert.ok(doc.includes('已排入工单'))
  } finally {
    await fs.rm(sandbox, { recursive: true, force: true })
  }
})
