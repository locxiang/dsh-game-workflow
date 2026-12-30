import { test } from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import { spawnSync } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { createWorkflowService } from '../src/workflow/service'
import {
  applyProductionAgentOp, applyProductionOwnerDecision, buildProductionView, defaultProductionState,
  LEGACY_PRODUCTION_DOMAINS, MAX_PRODUCTION_DOMAINS, normalizeProductionState,
  PRODUCTION_DOMAIN_ICONS, productionDocuments,
} from '../src/workflow/journey'
import { createGameWorkflowTool } from '../src/host/tool'
import { createGameOwnerDecisionTool } from '../src/host/owner'
import { WorkflowError } from '../src/workflow/errors'
import type { ProductionState } from '../src/shared/contract'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const NOW = '2026-12-30T10:00:00.000Z'

const COMPLETE_DESIGN = {
  title: '背包容量与堆叠',
  domain: 'inventory',
  priority: 'P1',
  summary: '所有背包格遵守同一容量、堆叠上限与满仓规则，玩家能看懂并安全整理物品。',
  experienceGoal: '玩家知道每件物品为什么放不下，并可以调整顺序腾出格位。',
  rules: '每物上限 5；满仓拒绝入库并提示；部分入库只接收放得下的数量；数量不能为负。',
  content: '木材、石料、星火符三种物品；每物有图标、名称、堆叠上限和用途说明。',
  uiFlow: '背包含格位、数量、详情；点击物品选中，点击空格移动；满仓时显示原因和可操作建议。',
  technical: 'src/core/inventory 纯规则；src/data/items 数值；src/ui/bag 适配；不跨层读状态。',
  artNeeds: '先用占位色块与名称；正式图标进入美术需求后再替换，不在本包量产。',
  acceptance: '能从满仓、部分入库、整理三类操作得到明确结果，并可从存档恢复。',
  playtestSteps: '打开背包→拿木材填满→继续拾取石料→观察部分入库提示→再拾取→观察拒绝提示→整理后重启验证。',
  outOfScope: '不做交易、仓库扩充、装备强化和自动整理。',
  requirementIds: ['R-001'],
}

const SURVIVAL_DOMAINS = [
  {
    id: 'inventory', title: '背包与物资', short: '背包', icon: 'folder',
    question: '玩家捡到什么、怎么装下，满仓时怎样还能做选择？',
    description: '白天采集与物资整理的容量、堆叠规则和背包界面。',
    deliverables: ['容量与堆叠规则', '背包格位界面', '满仓与部分入库反馈'],
    promptPoints: ['纯规则不依赖界面，界面只读快照'],
  },
  {
    id: 'camp-defense', title: '营地夜防', short: '夜防', icon: 'target',
    question: '入夜后玩家怎样守营地，失败与重开的节奏多长？',
    description: '夜袭波次、营地生命、守夜反馈与快速重开。',
    deliverables: ['夜袭节奏', '营地受损与失败反馈'],
    promptPoints: ['先做一条能守住或失败重开的短局'],
  },
]

function configuredProduction(now = NOW): ProductionState {
  let production = agent(defaultProductionState(now), {
    op: 'set_vision', vision: '一款白天采集、夜里守营地的短局生存游戏。',
    pillars: ['每一夜都要取舍', '失败后能快速重开'], nonGoals: ['联机'],
  }).production
  production = agent(production, {
    op: 'set_domains', analysis: '短局生存建造：需要有物资取舍与守夜压力；不做剧情、角色养成和联机。',
    domains: SURVIVAL_DOMAINS,
  }).production
  return production
}

function expectCode(fn: () => unknown, code: string): void {
  assert.throws(fn, (error: any) => {
    assert.equal(error instanceof WorkflowError, true, `expected WorkflowError, got ${String(error)}`)
    assert.equal(error.code, code, `expected ${code}, got ${error.code}: ${error.message}`)
    return true
  })
}

const agent = (production: ProductionState, input: any, now = NOW) => applyProductionAgentOp(production, input, now)
const owner = (production: ProductionState, input: any, now = NOW) => applyProductionOwnerDecision(production, input, now)

test('feature packets need owner design approval and owner playtest acceptance', () => {
  let production = defaultProductionState(NOW)
  assert.deepEqual(production.domains, {}, 'a new project has no preset production domains')
  assert.equal(LEGACY_PRODUCTION_DOMAINS.length, 7, 'the classic seven definitions are retained only for old-project migration')
  production = configuredProduction()
  assert.deepEqual(Object.keys(production.domains), ['inventory', 'camp-defense'])
  production = agent(production, { op: 'plan_domain', domain: 'inventory', note: '背包限制前半程的核心取舍，必须覆盖满仓与堆叠。' }).production
  production = agent(production, { op: 'plan_domain', domain: 'camp-defense', applicable: false, note: '首版不做夜袭战斗，先验证白天采集与背包取舍。' }).production
  assert.equal(production.domains['camp-defense'].applicable, false)
  assert.equal(production.domains.inventory.applicable, true)

  const created = agent(production, { op: 'upsert_feature', feature: COMPLETE_DESIGN })
  production = created.production
  assert.equal(created.feature!.id, 'F-001')
  assert.equal(created.feature!.status, 'designing')
  assert.equal(created.feature!.designApprovedAt, null)
  expectCode(() => agent(production, { op: 'feature_submit', id: 'F-001', summary: 'x', checks: 'x' }), 'FEATURE_STATE')

  // Incomplete drafts cannot enter owner review.
  const draft = agent(configuredProduction(NOW), { op: 'upsert_feature', title: '只写了标题', domain: 'inventory' }).production
  expectCode(() => agent(draft, { op: 'feature_review', id: 'F-001' }), 'FEATURE_DESIGN_INCOMPLETE')

  let reviewed = agent(production, { op: 'feature_review', id: 'F-001' }).production
  assert.equal(reviewed.features[0].status, 'design_review')
  // Agent-side operations cannot approve a design or accept a delivery.
  expectCode(() => agent(reviewed, { op: 'approve_design', id: 'F-001' }), 'UNKNOWN_PRODUCTION_OP')
  expectCode(() => agent(reviewed, { op: 'accept', id: 'F-001' }), 'UNKNOWN_PRODUCTION_OP')
  // Editing a submitted proposal withdraws it from review rather than mutating what the user approves.
  const withdrawn = agent(reviewed, { op: 'upsert_feature', id: 'F-001', feature: { summary: '把“看懂并安全整理”改得更具体。' } })
  assert.equal(withdrawn.feature!.status, 'designing')
  reviewed = agent(withdrawn.production, { op: 'feature_review', id: 'F-001' }).production

  // Owner requests changes: feedback is mandatory and the feature returns to designing.
  expectCode(() => owner(reviewed, { id: 'F-001', decision: 'request_design_change' }), 'FEATURE_FEEDBACK_REQUIRED')
  const change = owner(reviewed, { id: 'F-001', decision: 'request_design_change', note: '请把满仓提示写清楚。' })
  assert.equal(change.feature.status, 'designing')
  assert.equal(change.feature.reworkCount, 1)
  assert.equal(change.feature.lastFeedback, '请把满仓提示写清楚。')
  reviewed = agent(change.production, { op: 'feature_review', id: 'F-001' }).production

  // Only the owner decision path can approve the design.
  const ready = owner(reviewed, { id: 'F-001', decision: 'approve_design', note: '方向喜欢，按这版做。' })
  assert.equal(ready.feature.status, 'ready')
  assert.ok(ready.feature.designApprovedAt)
  expectCode(() => agent(ready.production, { op: 'feature_start', id: 'F-999' }), 'FEATURE_NOT_FOUND')
  // Approved design is frozen against silent agent edits.
  expectCode(() => agent(ready.production, { op: 'upsert_feature', id: 'F-001', feature: { rules: '偷偷改规则' } }), 'FEATURE_STATE')

  const building = agent(ready.production, { op: 'feature_start', id: 'F-001', workOrderId: 'W-007' })
  assert.equal(building.feature!.status, 'building')
  assert.equal(building.feature!.workOrderId, 'W-007')
  const submitted = agent(building.production, {
    op: 'feature_submit', id: 'F-001', summary: '满仓、部分入库和整理已实现。',
    checks: 'npm test 12 passed; npm run typecheck passed', files: 'src/core/inventory.ts',
  })
  assert.equal(submitted.feature!.status, 'playtest')
  assert.equal(submitted.feature!.delivery!.summary, '满仓、部分入库和整理已实现。')
  // AI cannot mark its own delivery accepted.
  expectCode(() => agent(submitted.production, { op: 'accept', id: 'F-001' }), 'UNKNOWN_PRODUCTION_OP')

  // Rework keeps the approved design and attributes user feedback; note is mandatory.
  expectCode(() => owner(submitted.production, { id: 'F-001', decision: 'rework' }), 'FEATURE_FEEDBACK_REQUIRED')
  const rework = owner(submitted.production, { id: 'F-001', decision: 'rework', note: '满仓后继续拾取没有拒绝提示。' })
  assert.equal(rework.feature.status, 'rework')
  assert.equal(rework.feature.reworkCount, 2)
  assert.ok(rework.feature.designApprovedAt)
  assert.equal(rework.feature.lastFeedback, '满仓后继续拾取没有拒绝提示。')
  // A returned feature can be rebuilt and submitted again.
  const resumed = agent(rework.production, { op: 'feature_start', id: 'F-001' })
  assert.equal(resumed.feature!.status, 'building')
  const resubmitted = agent(resumed.production, { op: 'feature_submit', id: 'F-001', summary: '补上拒绝提示。', checks: 'test passed' })
  assert.equal(resubmitted.feature!.status, 'playtest')

  // Only the owner can accept a delivery.
  const accepted = owner(resubmitted.production, { id: 'F-001', decision: 'accept', note: '我亲手玩过，提示清楚。' })
  assert.equal(accepted.feature.status, 'accepted')
  assert.ok(accepted.feature.acceptedAt)
  assert.equal(accepted.feature.lastFeedback, '我亲手玩过，提示清楚。')
  expectCode(() => owner(accepted.production, { id: 'F-001', decision: 'rework', note: '过时反馈' }), 'FEATURE_STATE')

  // Redesign invalidates the old design approval and clears the old delivery.
  const redesign = owner(resubmitted.production, { id: 'F-001', decision: 'redesign', note: '改成每格独立堆叠，重新设计。' })
  assert.equal(redesign.feature.status, 'designing')
  assert.equal(redesign.feature.designApprovedAt, null)
  assert.equal(redesign.feature.delivery, null)
  assert.equal(redesign.feature.acceptedAt, null)
  assert.equal(redesign.feature.reworkCount, 3)
})

test('production domains are specific to the analyzed game and legacy seven domains migrate unchanged', () => {
  const flight = {
    id: 'flight-control', title: '飞行操控', short: '操控', icon: 'gamepad',
    question: '玩家怎样移动、射击，并立刻感到操作有回应？',
    description: '战机的移动、射击、受击与一局重开。',
    deliverables: ['移动与射击', '受击与重开反馈'], promptPoints: ['先保证手感，不先做养成系统'],
  }
  const waves = {
    id: 'enemy-waves', title: '敌机波次', short: '波次', icon: 'target',
    question: '敌人如何分批出现，让每一波比上一波更有压力？',
    description: '敌机编队、波次节奏、首领与难度递增。',
    deliverables: ['基础敌机与波次表', '首领登场与压力曲线'], promptPoints: ['数据驱动波次，不写死在界面'],
  }
  let fresh = defaultProductionState(NOW)
  expectCode(() => agent(fresh, { op: 'set_domains', analysis: '先套七个域', domains: SURVIVAL_DOMAINS }), 'INVALID_PRODUCTION')
  let arcade = agent(fresh, {
    op: 'set_vision', vision: '一款 2D 竖版打飞机小游戏：移动战机、躲弹幕、打退一波波敌机。',
    pillars: ['三分钟一局', '操作立刻有回应'], nonGoals: ['背包', '剧情', '角色养成'],
  }).production
  const planned = agent(arcade, {
    op: 'set_domains', analysis: '竖版弹幕射击只有飞行操控与敌机波次两类生产内容；不需要背包、剧情、角色、探索或长线养成，首版拆两个域逐一验证。',
    domains: [flight, waves],
  })
  arcade = planned.production
  assert.deepEqual(Object.keys(arcade.domains), ['flight-control', 'enemy-waves'])
  assert.equal(arcade.domains.inventory, undefined)
  assert.equal(arcade.domains.narrative, undefined)
  assert.match(planned.message, /分析出 2 个生产域/)
  expectCode(() => agent(arcade, { op: 'plan_domain', domain: 'inventory', note: '强行加背包' }), 'INVALID_PRODUCTION')
  expectCode(() => agent(arcade, { op: 'upsert_feature', title: '加入背包', domain: 'inventory' }), 'INVALID_PRODUCTION')

  const state: any = {
    schemaVersion: 1, project: { name: '打飞机测试', createdAt: NOW, updatedAt: NOW }, currentStage: 'G2',
    stages: {}, studio: { mode: 'studio' }, production: arcade,
  }
  const view = buildProductionView(state, NOW)
  assert.equal(view.domains.length, 2)
  assert.deepEqual(view.domains.map((item) => item.title), ['飞行操控', '敌机波次'])
  assert.equal(view.domainAnalysis, arcade.domainAnalysis)
  assert.equal(view.journey.find((step) => step.id === 'blueprint')?.state, 'current')
  assert.match(view.nextAction.text, /飞行操控.*敌机波次/)
  assert.doesNotMatch(view.nextAction.text, /背包|剧情/)

  // Validation: the AI must make a real per-game choice, not emit malformed or padded domain lists.
  const replace = (domains: unknown[], analysis = '分析依据') => agent(arcade, { op: 'set_domains', analysis, domains })
  expectCode(() => replace([]), 'INVALID_PRODUCTION')
  expectCode(() => replace(Array.from({ length: MAX_PRODUCTION_DOMAINS + 1 }, (_, index) => ({ ...flight, id: `area-${index + 1}` }))), 'INVALID_PRODUCTION')
  expectCode(() => replace([flight, flight]), 'INVALID_PRODUCTION')
  expectCode(() => replace([{ ...flight, id: 'Bad domain' }]), 'INVALID_PRODUCTION')
  expectCode(() => replace([{ ...flight, icon: 'not-an-icon' }]), 'INVALID_PRODUCTION')
  expectCode(() => replace([{ ...flight, question: '' }]), 'INVALID_PRODUCTION')
  expectCode(() => replace([flight], ''), 'INVALID_PRODUCTION')
  assert.equal(arcade.domains['flight-control'].icon, 'gamepad', 'rejected operations must leave the previous analysis untouched')
  assert.ok((PRODUCTION_DOMAIN_ICONS as readonly string[]).includes(arcade.domains['enemy-waves'].icon))

  const first = agent(arcade, {
    op: 'upsert_feature',
    feature: {
      ...COMPLETE_DESIGN, title: '移动、射击与受击', domain: 'flight-control', requirementIds: [],
      summary: '战机移动、瞄准射击、受击和重开形成一条可玩循环。',
      content: '玩家战机、基础子弹、受击反馈。', uiFlow: '游戏单一场景，血条与重开按钮。',
      technical: '输入与飞行规则独立，渲染只读快照。', acceptance: '移动与射击可操作，受击后能重开。',
      playtestSteps: '开始一局→移动射击→被击→重开。',
      outOfScope: '不做敌机波次与首领。',
    },
  })
  assert.equal(first.feature?.domain, 'flight-control')
  expectCode(() => agent(first.production, { op: 'set_domains', analysis: '删掉被使用的域', domains: [waves] }), 'DOMAIN_IN_USE')
  assert.equal(first.production.domains['flight-control'].title, '飞行操控')
  assert.equal(first.production.features[0].domain, 'flight-control')

  const docs = productionDocuments({ ...state, production: first.production }, NOW)
  const planDoc = docs['docs/GAME_PLAN.md']
  assert.match(planDoc, /2 个生产域/)
  assert.match(planDoc, /飞行操控/)
  assert.match(planDoc, /敌机波次/)
  assert.match(planDoc, /首版拆两个域逐一验证/)
  assert.doesNotMatch(planDoc, /### (?:背包与物资|剧情与对话)/)
  assert.match(docs['docs/design/F-001.md'], /飞行操控/)

  // Existing projects that stored the classic seven keep all their domain data and notes.
  const oldDomains: Record<string, any> = {}
  for (const meta of LEGACY_PRODUCTION_DOMAINS) oldDomains[meta.id] = { note: `旧域 ${meta.title}`, applicable: true, updatedAt: NOW }
  const migrated = normalizeProductionState({
    vision: '旧版生存建造项目', pillars: ['白天采集'], domains: oldDomains,
    features: [{ ...COMPLETE_DESIGN, id: 'F-001', status: 'designing', createdAt: NOW, updatedAt: NOW }],
  }, NOW)
  assert.deepEqual(Object.keys(migrated.domains).sort(), LEGACY_PRODUCTION_DOMAINS.map((item) => item.id).sort())
  for (const meta of LEGACY_PRODUCTION_DOMAINS) {
    const domain = migrated.domains[meta.id]
    assert.equal(domain.title, meta.title)
    assert.equal(domain.short, meta.short)
    assert.equal(domain.icon, meta.icon)
    assert.equal(domain.question, meta.question)
    assert.deepEqual(domain.deliverables, meta.deliverables)
    assert.equal(domain.note, `旧域 ${meta.title}`)
    assert.equal(domain.updatedAt, NOW)
  }
  assert.equal(migrated.features[0].domain, 'inventory')
  assert.equal(migrated.domainAnalysis, '')
})

test('journey view explains the path and generated docs mirror the persisted workflow', () => {
  const production = configuredProduction()
  const result = agent(production, { op: 'upsert_feature', feature: COMPLETE_DESIGN })
  const reviewed = agent(result.production, { op: 'feature_review', id: 'F-001' }).production
  const state: any = {
    schemaVersion: 1, project: { name: '测试游戏', createdAt: NOW, updatedAt: NOW }, currentStage: 'G6',
    stages: {}, production: reviewed,
  }
  const view = buildProductionView(state, NOW)
  assert.equal(view.features.length, 1)
  assert.equal(view.summary.designReview, 1)
  assert.equal(view.journey.length, 8)
  assert.equal(view.journey.find((step) => step.id === 'build')?.state, 'current')
  assert.equal(view.journey.find((step) => step.id === 'polish')?.state, 'pending')
  assert.equal(view.nextAction.kind, 'approve_design')
  assert.equal(view.nextAction.featureId, 'F-001')
  assert.match(view.nextAction.text, /F-001/)
  const docs = productionDocuments(state, NOW)
  assert.ok(Object.keys(docs).includes('docs/GAME_PLAN.md'))
  assert.ok(Object.keys(docs).includes('docs/design/F-001.md'))
  assert.match(docs['docs/design/F-001.md'], /玩家要做什么、为什么好玩/)
  assert.match(docs['docs/design/F-001.md'], /当前状态：等你拍板设计/)
  assert.match(docs['docs/GAME_PLAN.md'], /8 步|功能包/)
  const normalized = normalizeProductionState({ vision: '旧字段保留', features: reviewed.features })
  assert.equal(normalized.vision, '旧字段保留')
  assert.equal(normalized.features.length, 1)
  assert.equal(normalizeProductionState(undefined).features.length, 0)
})

test('game_workflow reuses the studio envelope and owner tool records real user choices', async () => {
  const sandbox = await fs.mkdtemp(path.join(os.tmpdir(), 'gw-journey-'))
  const workspace = path.join(sandbox, 'workspace')
  const dataDir = path.join(sandbox, 'data')
  await fs.mkdir(workspace, { recursive: true })
  const service = createWorkflowService({ dataDir, resourceRoot: ROOT, mode: 'studio', onboarding: 'legacy' })
  let nextChoice = '通过'
  const ctx: any = {
    get: (name: string) => name === 'workingDirectory' ? { get: () => workspace } : undefined,
    userQuestions: {
      ask: async (payload: any) => {
        const question = payload.questions[0]
        const option = question.options.find((item: any) => item.label.includes(nextChoice))
        return { answers: [{ id: question.id, selected: [option.label.replace('（推荐）', '')] }] }
      },
    },
  }
  const tool: any = createGameWorkflowTool(ctx, service)
  const ownerTool: any = createGameOwnerDecisionTool(ctx, service)
  const exec = { agent: { id: 'director' } }
  try {
    const created: any = await tool.execute({ action: 'create_project', name: '旅程测试' }, exec)
    assert.equal(created.project.currentStage, 'G1')
    const projectDir = created.project.path
    const ticket: any = await tool.execute({ action: 'add_requirement', fields_json: JSON.stringify({ title: '背包容量与堆叠', priority: 'P0' }) }, exec)
    assert.equal(ticket.requirement.id, 'R-001')
    const ticketStatus = async () => {
      const project: any = await service.getProject({ path: projectDir })
      return project.project.requirements.find((item: any) => item.id === 'R-001').status
    }
    const vision: any = await tool.execute({ action: 'studio', fields_json: JSON.stringify({ op: 'set_vision', vision: '测试一次完整的功能包验收流程。', pillars: ['每个功能可独立试玩'] }) }, exec)
    assert.match(vision.message, /已更新游戏愿景/)
    assert.ok(vision.production)
    const stepState = (view: any, id: string) => view.production.journey.find((step: any) => step.id === id).state
    assert.equal(stepState(vision, 'concept'), 'done')
    assert.equal(stepState(vision, 'blueprint'), 'current', 'vision alone must not skip the project-specific domain analysis')
    const domains: any = await tool.execute({
      action: 'studio',
      fields_json: JSON.stringify({
        op: 'set_domains',
        analysis: '这个生存建造小游戏首版只需要背包物资与营地夜防两个域，不同时做剧情、角色养成和联机。',
        domains: SURVIVAL_DOMAINS,
      }),
    }, exec)
    assert.deepEqual(domains.production.domains.map((item: any) => item.id), ['inventory', 'camp-defense'])
    assert.equal(domains.production.domainAnalysis, '这个生存建造小游戏首版只需要背包物资与营地夜防两个域，不同时做剧情、角色养成和联机。')
    assert.equal(stepState(domains, 'blueprint'), 'current', 'defined domains still need at least one complete feature packet design')
    const upserted: any = await tool.execute({ action: 'studio', fields_json: JSON.stringify({ op: 'upsert_feature', feature: COMPLETE_DESIGN }) }, exec)
    assert.equal(upserted.featureId, 'F-001')
    assert.equal(upserted.created, true)
    assert.equal(upserted.featureStatus, 'designing')
    assert.equal(await ticketStatus(), 'planned', 'linking a backlog ticket to a feature packet schedules it for that packet')
    assert.equal(upserted.requirements.find((item: any) => item.id === 'R-001').status, 'planned')
    const reviewed: any = await tool.execute({ action: 'studio', fields_json: JSON.stringify({ op: 'feature_review', id: 'F-001' }) }, exec)
    assert.equal(reviewed.featureStatus, 'design_review')
    assert.equal(reviewed.production.features[0].status, 'design_review')
    assert.equal(stepState(reviewed, 'blueprint'), 'done')
    assert.equal(stepState(reviewed, 'prototype'), 'current', 'the first implementation must wait for design approval')
    const status: any = await tool.execute({ action: 'status' }, exec)
    assert.equal(status.production.features[0].status, 'design_review')
    assert.match(status.nextStep, /生产流程下一步/)
    assert.equal(Object.keys(tool.parameters).length, 10, 'new flow must not add top-level parameters')
    for (const file of ['docs/GAME_PLAN.md', 'docs/design/F-001.md', 'docs/REQUIREMENTS.md']) {
      assert.equal((await fs.stat(path.join(projectDir, file))).isFile(), true, `${file} generated`)
    }
    const doc = await fs.readFile(path.join(projectDir, 'docs/design/F-001.md'), 'utf8')
    assert.match(doc, /当前状态：等你拍板设计/)
    assert.match(doc, /满仓|每物上限 5/)

    // Choosing "需要修改" without concrete feedback must not mutate the feature.
    nextChoice = '需要修改'
    const needsFeedback: any = await ownerTool.execute({ action: 'feature_design_review', feature_id: 'F-001' }, exec)
    assert.equal(needsFeedback.decision, 'feedback_needed')
    assert.equal(needsFeedback.selectedDecision, 'request_design_change')
    assert.equal(needsFeedback.feature, undefined)
    assert.equal((await service.getProject({ path: projectDir })).project.production!.features[0].status, 'design_review')

    // Real user card selection (userQuestions mock) approves the design.
    nextChoice = '通过'
    const designChoice: any = await ownerTool.execute({ action: 'feature_design_review', feature_id: 'F-001', summary: '设计工坊已准备好这份设计。' }, exec)
    assert.equal(designChoice.decision, 'design_approved')
    assert.equal(designChoice.feature.status, 'ready')
    assert.ok(designChoice.feature.designApprovedAt)
    assert.equal(await ticketStatus(), 'planned', 'design approval does not mark linked requirements done')
    const readyStatus: any = await tool.execute({ action: 'status' }, exec)
    assert.equal(stepState(readyStatus, 'prototype'), 'done')
    assert.equal(stepState(readyStatus, 'slice'), 'current')
    // A repeated approval request is rejected because state is no longer design_review.
    nextChoice = '通过'
    await assert.rejects(
      ownerTool.execute({ action: 'feature_design_review', feature_id: 'F-001' }, exec),
      (error: any) => error.code === 'FEATURE_STATE' && /当前不在.*等用户拍板设计/.test(error.message),
    )

    // Agent continues implementation and submits a playtest.
    const started: any = await tool.execute({ action: 'studio', fields_json: JSON.stringify({ op: 'feature_start', id: 'F-001', workOrderId: 'W-001' }) }, exec)
    assert.equal(started.featureStatus, 'building')
    assert.equal(await ticketStatus(), 'in_progress')
    const baseHead = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: projectDir, encoding: 'utf8' }).stdout.trim()
    assert.equal(started.production.features[0].buildBaseCommit, baseHead)
    // A playtest hand-off without a real source commit/checks is rejected.
    await assert.rejects(
      tool.execute({ action: 'studio', fields_json: JSON.stringify({ op: 'feature_submit', id: 'F-001', summary: '口头完成', checks: 'npm test passed' }) }, exec),
      (error: any) => /开工后还没有新的实现提交/.test(error.message),
    )
    await fs.writeFile(path.join(projectDir, 'package.json'), JSON.stringify({
      name: 'journey-test', private: true,
      scripts: {
        test: 'node -e "process.exit(0)"',
        typecheck: 'node -e "process.exit(0)"',
        build: 'node -e "process.exit(0)"',
      },
    }, null, 2))
    await fs.mkdir(path.join(projectDir, 'src'), { recursive: true })
    await fs.writeFile(path.join(projectDir, 'src', 'feature.txt'), 'inventory feature\n')
    for (const args of [['add', '-A'], ['commit', '-m', 'F-001 inventory feature', '--no-verify']]) {
      const result = spawnSync('git', args, {
        cwd: projectDir, encoding: 'utf8',
        env: {
          ...process.env,
          GIT_AUTHOR_NAME: 'Game Workflow Test', GIT_AUTHOR_EMAIL: 'test@local',
          GIT_COMMITTER_NAME: 'Game Workflow Test', GIT_COMMITTER_EMAIL: 'test@local',
        },
      })
      assert.equal(result.status, 0, result.stderr || result.stdout)
    }
    const deliveredHead = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: projectDir, encoding: 'utf8' }).stdout.trim()
    assert.notEqual(deliveredHead, baseHead, 'test fixture must create a real new commit')
    const submitted: any = await tool.execute({ action: 'studio', fields_json: JSON.stringify({ op: 'feature_submit', id: 'F-001', summary: '实现了容量与堆叠。', checks: 'npm test passed' }) }, exec)
    assert.equal(submitted.featureStatus, 'playtest')
    assert.equal(await ticketStatus(), 'review', 'delivery waits for the owner without marking linked requirements done')
    assert.match(submitted.production.features[0].delivery.checks, /插件实际复核通过/)
    assert.equal(stepState(submitted, 'slice'), 'current', 'a feature in playtest is not yet accepted')
    nextChoice = '确认发布'
    await assert.rejects(
      ownerTool.execute({ action: 'confirm_release' }, exec),
      /还没由用户验收/,
    )

    // Rework without a reason is not recorded; the user is asked for specifics first.
    nextChoice = '退回返工'
    const reworkFeedback: any = await ownerTool.execute({ action: 'feature_playtest_review', feature_id: 'F-001' }, exec)
    assert.equal(reworkFeedback.decision, 'feedback_needed')
    assert.equal((await service.getProject({ path: projectDir })).project.production!.features[0].status, 'playtest')
    assert.equal(await ticketStatus(), 'review', 'an unanswered rework prompt must not return the linked ticket')

    nextChoice = '退回返工'
    const reworkChoice: any = await ownerTool.execute({ action: 'feature_playtest_review', feature_id: 'F-001', note: '满仓后继续拾取没有提示。' }, exec)
    assert.equal(reworkChoice.decision, 'reworked')
    assert.equal(await ticketStatus(), 'planned', 'owner rework returns linked requirements to the plan rather than completing them')
    assert.ok((await service.getProject({ path: projectDir })).project.requirements.find((item: any) => item.id === 'R-001')?.changesRequestedAt)
    const restarted: any = await tool.execute({ action: 'studio', fields_json: JSON.stringify({ op: 'feature_start', id: 'F-001' }) }, exec)
    assert.equal(restarted.featureStatus, 'building')
    assert.equal(await ticketStatus(), 'in_progress')
    await fs.writeFile(path.join(projectDir, 'src', 'feature.txt'), 'inventory feature with clear full-bag rejection\n')
    for (const args of [['commit', '-am', 'F-001 fix full-bag feedback', '--no-verify']]) {
      const committed = spawnSync('git', args, {
        cwd: projectDir, encoding: 'utf8',
        env: {
          ...process.env,
          GIT_AUTHOR_NAME: 'Game Workflow Test', GIT_AUTHOR_EMAIL: 'test@local',
          GIT_COMMITTER_NAME: 'Game Workflow Test', GIT_COMMITTER_EMAIL: 'test@local',
        },
      })
      assert.equal(committed.status, 0, committed.stderr || committed.stdout)
    }
    const redelivered: any = await tool.execute({ action: 'studio', fields_json: JSON.stringify({ op: 'feature_submit', id: 'F-001', summary: '补上满仓拒绝提示。', checks: 'npm test passed' }) }, exec)
    assert.equal(redelivered.featureStatus, 'playtest')
    assert.equal(await ticketStatus(), 'review')

    // Real user selection of "验收通过" completes the packet and persists the timestamp.
    nextChoice = '验收通过'
    const acceptChoice: any = await ownerTool.execute({ action: 'feature_playtest_review', feature_id: 'F-001' }, exec)
    assert.equal(acceptChoice.decision, 'accepted')
    assert.equal(acceptChoice.feature.status, 'accepted')
    assert.ok(acceptChoice.feature.acceptedAt)
    assert.equal(await ticketStatus(), 'done', 'the owner accepting the feature packet completes its linked requirements')
    const finalProject: any = await service.getProject({ path: projectDir })
    const acceptedFeature = finalProject.project.production.features[0]
    assert.equal(acceptedFeature.status, 'accepted')
    assert.ok(acceptedFeature.acceptedAt)
    assert.equal(stepState(finalProject.project, 'slice'), 'done')
    assert.equal(stepState(finalProject.project, 'build'), 'done')
    assert.equal(stepState(finalProject.project, 'release'), 'current', 'release waits for a real owner confirmation')
    assert.match(await fs.readFile(path.join(projectDir, 'docs/GAME_PLAN.md'), 'utf8'), /已由你验收通过/)
    nextChoice = '先不发布'
    const held: any = await ownerTool.execute({ action: 'confirm_release' }, exec)
    assert.equal(held.decision, 'held')
    assert.equal((await service.getProject({ path: projectDir })).project.completed, false)
    nextChoice = '确认发布'
    const released: any = await ownerTool.execute({ action: 'confirm_release', summary: '所有功能包都已验收。' }, exec)
    assert.equal(released.decision, 'released')
    assert.equal(released.project.completed, true)
    const doneProject: any = await service.getProject({ path: projectDir })
    assert.equal(doneProject.project.stages.some((stage: any) => stage.status === 'current'), false)
    assert.ok(doneProject.project.production.journey.every((step: any) => step.state === 'done'))
    await assert.rejects(ownerTool.execute({ action: 'confirm_release' }, exec), /已经标记为发布候选/)
    const wire = JSON.stringify({ name: tool.name, description: tool.description, parameters: tool.parameters })
    assert.match(tool.description, /set_domains/)
    assert.match(tool.description, /never fixed 7/)
    assert.ok(wire.length <= 4351, `game_workflow wire schema grew to ${wire.length}`)
  } finally {
    await fs.rm(sandbox, { recursive: true, force: true })
  }
})
