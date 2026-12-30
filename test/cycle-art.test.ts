import { test } from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Readable } from 'node:stream'

import { BLUEPRINT } from '../src/workflow/blueprint'
import { createWorkflowService } from '../src/workflow/service'
import { WorkflowError } from '../src/workflow/errors'
import { createGameWorkflowRoute } from '../src/host/route'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=', 'base64')

async function expectCode(promise: Promise<unknown>, code: string): Promise<void> {
  await assert.rejects(promise, (error: any) => {
    assert.equal(error instanceof WorkflowError, true, `expected WorkflowError, got ${String(error)}`)
    assert.equal(error.code, code, `expected ${code}, got ${error.code}: ${error.message}`)
    return true
  })
}

async function setup(options: Record<string, unknown> = {}) {
  const sandbox = await fs.mkdtemp(path.join(os.tmpdir(), 'gw-cycle-'))
  const dataDir = path.join(sandbox, 'data')
  const projectDir = path.join(sandbox, 'game')
  const service = createWorkflowService({ dataDir, resourceRoot: ROOT, ...options })
  return { sandbox, dataDir, projectDir, service }
}

async function finishG2(service: ReturnType<typeof createWorkflowService>, projectDir: string) {
  await service.createProject({ path: projectDir, name: '循环验收' })
  await service.applyBlueprint({ path: projectDir, blueprint: BLUEPRINT.recommended, overwrite: true, targets: ['G1', 'G2'] })
  await service.passGate({ path: projectDir, confirmChecks: true })
  await service.passGate({ path: projectDir, confirmChecks: true })
  await service.applyStageDraft({ path: projectDir })
  return (await service.getProject({ path: projectDir })).project.stages.find((stage: any) => stage.id === 'G3')!.workOrderId as string
}

test('user acceptance is per ticket or whole work order; rework needs a measurable reason and blocks stale acceptance', async () => {
  const { sandbox, projectDir, service } = await setup()
  try {
    const workOrderId = await finishG2(service, projectDir)
    const r1 = (await service.addRequirement({ path: projectDir, title: '进入游戏能开始一局', priority: 'P0' })).requirement.id
    const r2 = (await service.addRequirement({ path: projectDir, title: '第一夜能看到明确预警', priority: 'P1' })).requirement.id
    for (const id of [r1, r2]) await service.updateRequirement({ path: projectDir, id, status: 'planned', workOrderId })
    await service.approveWorkOrder({ path: projectDir })
    await service.submitReport({
      path: projectDir, summary: 'S-001 可启动', checks: 'typecheck 通过', risks: '待试玩', teamSummary: '复用角色实现并整合。',
    })
    let view = (await service.getProject({ path: projectDir })).project
    assert.equal(view.requirements.find((item: any) => item.id === r1)!.status, 'review')
    assert.equal(view.requirements.find((item: any) => item.id === r2)!.status, 'review')

    // A ticket can pass while another is rejected: rejecting one never flips the whole batch to done.
    const accepted = await service.reviewRequirement({ path: projectDir, id: r1, decision: 'accept', note: '开局与重开都正常。' })
    assert.equal(accepted.requirement.status, 'done')
    assert.ok(accepted.requirement.acceptedAt)
    await expectCode(service.reviewRequirement({ path: projectDir, id: r2, decision: 'rework', note: '看不清' }), 'INVALID_NOTE')
    const rejected: any = await service.reviewRequirement({
      path: projectDir, id: r2, decision: 'rework', note: '预警被 HUD 挡住；移到右上角后，等 3 秒内能看见再通过。',
    })
    assert.equal(rejected.requirement.status, 'planned')
    assert.equal(rejected.requirement.reworkCount, 1)
    assert.ok(rejected.requirement.changesRequestedAt)
    assert.match(rejected.requirement.reviewNote, /右上角/)

    // Neither stale whole-work-order acceptance nor a direct gate pass may skip the returned ticket.
    await expectCode(service.reviewWorkOrder({ path: projectDir, decision: 'accept', note: '' }), 'CHANGES_REQUESTED_PENDING')
    await expectCode(service.passGate({ path: projectDir, confirmChecks: true }), 'GATE_BLOCKED')

    await expectCode(service.reviewWorkOrder({ path: projectDir, decision: 'rework', note: '再改' }), 'INVALID_NOTE')
    const returned: any = await service.reviewWorkOrder({
      path: projectDir, decision: 'rework', note: '先别重做开局；只修预警位置，右上角稳定可见再提交试玩。',
    })
    assert.equal(returned.decision, 'rework')
    view = (await service.getProject({ path: projectDir })).project
    assert.equal(view.requirements.find((item: any) => item.id === r1)!.status, 'done', 'an accepted ticket stays accepted')
    assert.equal(view.requirements.find((item: any) => item.id === r2)!.status, 'planned')
    const stage: any = view.stages.find((item: any) => item.id === 'G3')!
    assert.equal(stage.report, null, 'a returned work order clears the stale report and checkmarks')
    assert.ok(view.cycle.events.some((event: any) => event.kind === 'requirement_accepted'))
    assert.ok(view.cycle.events.some((event: any) => event.kind === 'requirement_rework'))
    assert.ok(view.cycle.events.some((event: any) => event.kind === 'work_order_rework'))
    assert.ok(view.cycle.iteration >= 2, 'a rework round advances the visible loop count')
  } finally {
    await fs.rm(sandbox, { recursive: true, force: true })
  }
})

test('art assets follow real requirements, real files, user design choices and owner-only visual acceptance', async () => {
  const provider = {
    id: 'meshy', label: 'Meshy MCP', state: 'needs_auth' as const,
    detail: '等待授权', nextStep: '由你在 Connectors 登录 Meshy',
  }
  const { sandbox, dataDir, projectDir, service } = await setup({
    mode: 'studio', artProviders: () => [provider, { id: 'blender', label: 'Blender MCP', state: 'not_running', detail: '未打开', nextStep: '打开 Blender' }],
  })
  try {
    await service.createProject({ path: projectDir, name: '守夜美术' })
    const req = (await service.addRequirement({ path: projectDir, title: '主角在夜里要一眼看清', priority: 'P0' })).requirement.id
    const brief = {
      title: '守夜人概念图', requirementIds: [req], kind: 'character', pipeline: 'meshy_image',
      purpose: '让玩家一眼认出主角与营火的位置。', styleBrief: '低饱和月夜、剪影、暖色营火作焦点。',
      acceptance: '缩成 128px 缩略图仍能分清主角与营火。',
    }
    await expectCode(service.planArt({ path: projectDir, ...brief, requirementIds: [] }), 'ART_REQUIREMENTS_REQUIRED')
    await expectCode(service.planArt({ path: projectDir, ...brief, requirementIds: ['R-999'] }), 'ART_REQUIREMENT_UNKNOWN')
    const planned = await service.planArt({ path: projectDir, ...brief })
    assert.equal(planned.asset.id, 'A-001')
    assert.equal(planned.asset.status, 'planned')
    assert.deepEqual(planned.asset.requirementIds, [req])
    assert.equal(planned.project.art!.providers.find((item: any) => item.id === 'meshy')!.state, 'needs_auth', 'the real probe result is exposed, not assumed connected')

    await service.markArtProducing({ path: projectDir, assetId: 'A-001' })
    const outPath = `.dsh-game-workflow/art/A-001/hero-preview.png`
    // A brief or an intended tool call is not an output: no file means it stays in production.
    await expectCode(service.recordArtOutput({ path: projectDir, assetId: 'A-001', label: '主视觉', file: outPath, tool: 'meshy' }), 'ART_OUTPUT_NOT_FOUND')
    assert.equal((await service.getProject({ path: projectDir })).project.art!.assets[0].status, 'producing')
    await expectCode(service.recordArtOutput({ path: projectDir, assetId: 'A-001', label: '主视觉', file: '.dsh-game-workflow/art/A-001/../A-002/x.png', tool: 'meshy' }), 'ART_PATH_INVALID')
    await fs.mkdir(path.join(projectDir, '.dsh-game-workflow/art/A-001'), { recursive: true })
    await fs.writeFile(path.join(projectDir, outPath), PNG)
    const submitted = await service.recordArtOutput({ path: projectDir, assetId: 'A-001', label: '主视觉', file: outPath, tool: 'meshy', taskId: 'task-real-1' })
    assert.equal(submitted.asset.status, 'review')
    assert.equal(submitted.asset.outputs.length, 1)
    assert.equal(submitted.asset.outputs[0].taskId, 'task-real-1')

    await expectCode(service.reviewArt({ path: projectDir, assetId: 'A-001', decision: 'rework', note: '太暗' }), 'INVALID_NOTE')
    const rework = await service.reviewArt({
      path: projectDir, assetId: 'A-001', decision: 'rework', note: '主角和背景粘在一起；把主角轮廓提亮后，缩到 128px 仍能分清。',
    })
    assert.equal(rework.asset.status, 'rework')
    assert.equal(rework.asset.acceptedAt, null)
    await expectCode(service.reviewArt({ path: projectDir, assetId: 'A-001', decision: 'accept', note: '还没重做就通过' }), 'ART_NOT_IN_REVIEW')
    await service.markArtProducing({ path: projectDir, assetId: 'A-001' })
    const revisedPath = `.dsh-game-workflow/art/A-001/hero-preview-v2.png`
    await fs.writeFile(path.join(projectDir, revisedPath), PNG)
    await service.recordArtOutput({ path: projectDir, assetId: 'A-001', label: '修订版', file: revisedPath, tool: 'manual' })
    const accepted = await service.reviewArt({ path: projectDir, assetId: 'A-001', decision: 'accept', note: '主角和营火位置清楚。' })
    assert.equal(accepted.asset.status, 'accepted')
    assert.ok(accepted.asset.acceptedAt)
    await expectCode(service.recordArtOutput({ path: projectDir, assetId: 'A-001', label: '再改一版', file: outPath, tool: 'meshy' }), 'ART_ALREADY_ACCEPTED')
    await expectCode(service.reviewArt({ path: projectDir, assetId: 'A-001', decision: 'rework', note: '已经验收后不应还能退回修改' }), 'ART_NOT_IN_REVIEW')

    // A major art choice waits for the user; the agent cannot record a finished output first.
    const second = await service.planArt({ path: projectDir, ...brief, title: '夜袭预警图标', kind: 'icon', requirementIds: [req] })
    assert.equal(second.asset.id, 'A-002')
    await expectCode(service.requestArtDecision({
      path: projectDir, assetId: 'A-002', question: '选哪种预警？', options: [{ id: 'A', label: '只有轮廓', summary: '清楚', tradeoffs: '表现弱' }],
    }), 'ART_INVALID')
    const decision = await service.requestArtDecision({
      path: projectDir, assetId: 'A-002', question: '预警用哪套视觉，既看得清又不抢营火焦点？',
      options: [
        { id: 'A', label: '冷白轮廓', summary: '不与暖色营火抢焦点。', tradeoffs: '夜雾里略不显眼。' },
        { id: 'B', label: '橙红火焰', summary: '最醒目。', tradeoffs: '会和营火混淆。' },
      ],
      recommendedOptionId: 'A',
    })
    assert.equal(decision.decision.id, 'D-001')
    assert.equal(decision.asset.status, 'needs_decision')
    await expectCode(service.recordArtOutput({ path: projectDir, assetId: 'A-002', label: '先做了再问', file: outPath, tool: 'manual' }), 'ART_AWAITING_USER')
    assert.equal((await service.getProject({ path: projectDir })).project.art!.openDecisions, 1)
    await expectCode(service.decideArt({ path: projectDir, decisionId: 'D-001', optionId: 'Z' }), 'ART_OPTION_UNKNOWN')
    const chosen = await service.decideArt({ path: projectDir, decisionId: 'D-001', optionId: 'B', note: '就要最醒目的。' })
    assert.equal(chosen.decision.status, 'decided')
    assert.equal(chosen.decision.chosenOptionId, 'B')
    assert.equal(chosen.asset.status, 'ready')
    await expectCode(service.decideArt({ path: projectDir, decisionId: 'D-001', optionId: 'A' }), 'ART_DECISION_CLOSED')
    assert.ok(chosen.project.cycle.events.some((event: any) => event.kind === 'art_decision' && event.requirementIds.includes(req)))

    // Persisted across a fresh service instance; provider state is not faked.
    const reloaded = createWorkflowService({ dataDir, resourceRoot: ROOT, mode: 'studio' })
    const art = (await reloaded.getProject({ path: projectDir })).project.art!
    assert.equal(art.assets.length, 2)
    assert.equal(art.assets.find((item: any) => item.id === 'A-001')!.status, 'accepted')
    assert.equal(art.assets.find((item: any) => item.id === 'A-002')!.status, 'ready')
    assert.equal(art.providers.every((item: any) => item.state === 'unknown'), true, 'no probe information means unknown, never connected')
    const artDoc = await fs.readFile(path.join(projectDir, 'docs', 'ART_PIPELINE.md'), 'utf8')
    assert.match(artDoc, /A-001 · 守夜人概念图/)
    assert.match(artDoc, /D-001 · 夜袭预警图标/)
    assert.match(artDoc, /预警用哪套视觉/)
    assert.match(artDoc, /用户选择：B/)
    assert.match(artDoc, /只读探测，不代用户授权或启动/)
  } finally {
    await fs.rm(sandbox, { recursive: true, force: true })
  }
})

test('art preview route is owner-only, raster-only and confined to the project art folder', async () => {
  const { sandbox, projectDir, service } = await setup({ mode: 'studio' })
  try {
    await service.createProject({ path: projectDir, name: '预览安全检查' })
    const req = (await service.addRequirement({ path: projectDir, title: '需要一张真实预览', priority: 'P1' })).requirement.id
    await service.planArt({
      path: projectDir, title: '预览图', requirementIds: [req], kind: 'prop', pipeline: 'manual',
      purpose: '验证真实文件才能待验收。', styleBrief: '清爽图标。', acceptance: '能打开预览。',
    })
    await fs.mkdir(path.join(projectDir, '.dsh-game-workflow/art/A-001'), { recursive: true })
    await fs.writeFile(path.join(projectDir, '.dsh-game-workflow/art/A-001/preview.png'), PNG)
    await fs.writeFile(path.join(projectDir, '.dsh-game-workflow/art/A-001/not-image.txt'), 'private text')
    const route: any = createGameWorkflowRoute(service)
    async function get(query: string, principal: any = { kind: 'owner' }) {
      const reqStream: any = Readable.from([])
      reqStream.method = 'GET'; reqStream.url = `/api/game-workflow?${query}`; reqStream.headers = {}
      let status = 0; const headers: Record<string, any> = {}; let body: Buffer = Buffer.alloc(0)
      const res: any = {
        set statusCode(value: number) { status = value }, get statusCode() { return status },
        setHeader(key: string, value: any) { headers[key] = value },
        end(value: any) { body = Buffer.isBuffer(value) ? value : Buffer.from(String(value || '')) },
      }
      await route.handler(reqStream, res, { principal })
      return { status, headers, body, text: body.toString('utf8') }
    }
    const encoded = encodeURIComponent(projectDir)
    const file = encodeURIComponent('.dsh-game-workflow/art/A-001/preview.png')
    const ok = await get(`asset=art&path=${encoded}&file=${file}`)
    assert.equal(ok.status, 200)
    assert.equal(ok.headers['content-type'], 'image/png')
    assert.deepEqual(ok.body, PNG)
    const denied = await get(`asset=art&path=${encoded}&file=${file}`, { kind: 'anonymous' })
    assert.equal(denied.status, 403)
    assert.equal((await get(`asset=art&path=${encoded}&file=${encodeURIComponent('.dsh-game-workflow/art/A-001/not-image.txt')}`)).status, 400)
    assert.equal((await get(`asset=art&path=${encoded}&file=${encodeURIComponent('.dsh-game-workflow/art/A-001/../../state.json')}`)).status, 400)
    assert.equal((await get(`asset=art&path=${encoded}&file=${encodeURIComponent('DSH_RULES.md')}`)).status, 400)
  } finally {
    await fs.rm(sandbox, { recursive: true, force: true })
  }
})

test('art provider probe reads real Meshy/Blender connection state without authorizing or launching anything', async () => {
  const { createArtProviderProbe } = await import('../src/host/art-connectors')
  let servers: any[] = [
    { name: 'meshy-ai', status: { state: 'connected', toolCount: 12 } },
    { name: 'blender-mcp', status: { state: 'connected', toolCount: 8 } },
  ]
  let fetched = 0
  const originalFetch = globalThis.fetch
  globalThis.fetch = (async () => { fetched += 1; throw new Error('must not fetch when MCP reports connected') }) as any
  try {
    const probe = createArtProviderProbe({
      get: (name: string) => name === 'mcpManager' ? { list: () => servers } : undefined,
      tools: { getAll: () => [] },
    })
    await probe.refresh()
    let providers = probe.read()
    assert.equal(providers.find((item: any) => item.id === 'meshy')!.state, 'ready')
    assert.match(providers.find((item: any) => item.id === 'meshy')!.detail, /12 个工具/)
    assert.equal(providers.find((item: any) => item.id === 'blender')!.state, 'ready', 'namespaced Blender MCP is detected')
    assert.equal(fetched, 0, 'the probe never contacts the external provider itself')

    servers = [{ name: 'meshy', status: { state: 'waiting-authorization' } }, { name: 'blender', status: { state: 'failed', reason: 'gave-up' } }]
    await probe.refresh()
    providers = probe.read()
    assert.equal(providers.find((item: any) => item.id === 'meshy')!.state, 'needs_auth')
    assert.equal(providers.find((item: any) => item.id === 'blender')!.state, 'not_running')
    assert.equal(fetched, 0, 'a waiting or failed connection is reported honestly, not retried by launching anything')

    servers = []
    await probe.refresh()
    assert.equal(probe.read().find((item: any) => item.id === 'meshy')!.state, 'not_configured')
    assert.equal(probe.read().find((item: any) => item.id === 'blender')!.state, 'not_installed')
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('game_art is a separate three-parameter tool for planning and real-output registration, never owner acceptance', async () => {
  const { createGameArtTool } = await import('../src/host/art-tool')
  const { sandbox, projectDir, service } = await setup()
  try {
    await service.createProject({ path: projectDir, name: '美术工具' })
    const tool = createGameArtTool({ get: () => undefined }, service)
    assert.equal(tool.name, 'game_art')
    assert.deepEqual(Object.keys(tool.parameters), ['action', 'path', 'fields_json'])
    const status = await tool.execute({ action: 'status', path: projectDir }, { agent: null })
    assert.equal(status.ok, true)
    assert.equal(status.art.assets.length, 0)
    assert.equal(status.requirements.length, 0)
    const ids = (await service.addRequirement({ path: projectDir, title: '主角一眼可辨', priority: 'P0' })).requirement.id
    const planned = await tool.execute({
      action: 'plan_asset', path: projectDir,
      fields_json: JSON.stringify({ title: '主角概念图', requirementIds: [ids], kind: 'character', pipeline: 'meshy_image', purpose: '识别主角', styleBrief: '深色剪影', acceptance: '缩略图清楚' }),
    }, { agent: null })
    const planResult: any = planned
    assert.equal(planResult.asset.id, 'A-001')
    assert.deepEqual(planResult.art.assets.map((item: any) => item.id), ['A-001'])
    await assert.rejects(
      tool.execute({ action: 'review_asset', path: projectDir, fields_json: '{}' }, { agent: null }),
      /未知 game_art action/,
      'approval is not exposed to the AI tool',
    )
  } finally {
    await fs.rm(sandbox, { recursive: true, force: true })
  }
})
