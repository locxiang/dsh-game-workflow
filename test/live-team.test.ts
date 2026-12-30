import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'

import { createLiveTeamReader } from '../src/host/live-team'
import { createGameWorkflowRoute } from '../src/host/route'
import type { TeamRole } from '../src/shared/contract'

const roster: TeamRole[] = [
  { name: 'gameplay-engineer', title: '核心状态与规则工程师', mission: '实现玩法规则和数据。', owns: 'src/core, src/data', whenToUse: '核心规则。', contextBrief: '规则边界。' },
  { name: 'client-engineer', title: '客户端工程师', mission: '实现界面和渲染。', owns: 'src/view', whenToUse: '客户端。', contextBrief: '界面边界。' },
  { name: 'build-engineer', title: '构建工程师', mission: '维护工程与构建。', owns: 'build', whenToUse: '构建。', contextBrief: '构建边界。' },
  { name: 'art-engineer', title: '美术工程师', mission: '制作美术。', owns: 'assets', whenToUse: '美术。', contextBrief: '美术边界。' },
]

function fakeRuntime() {
  const calls = { listDescendants: 0 }
  const root = { id: 'root', status: 'running', session: { header: { cwd: '/workspace' } } }
  const agents = new Map<string, any>([
    ['root', root],
    ['child-core', { id: 'child-core', status: 'running' }],
    ['child-ui', { id: 'child-ui', status: 'idle' }],
    ['child-build', { id: 'child-build', status: 'running' }],
  ])
  const sessions = new Map<string, any>([
    ['root', root.session],
    ['child-ui', { header: { cwd: '/workspace/game' } }],
  ])
  const tasks = [
    { id: 'task-14', subject: '实现背包容量上限与堆叠规则', status: 'in_progress', ownerId: 'child-core', ownerName: 'gameplay-engineer', ready: true },
    { id: 'task-13', subject: '完成上一轮界面接入', status: 'completed', ownerId: 'child-core', ownerName: 'gameplay-engineer', ready: true },
    { id: 'task-12', subject: '接入容量提示与背包界面', status: 'completed', ownerId: 'child-ui', ownerName: 'client-engineer', ready: true },
    { id: 'task-15', subject: '接入容量提示（下一轮）', status: 'pending', ownerId: 'child-ui', ownerName: 'client-engineer', ready: true },
    { id: 'task-99', subject: '别人的任务', status: 'in_progress', ownerId: 'someone-else', ready: true },
  ]
  const entries = [
    { kind: 'child', id: 'child-core', activity: 'running', mode: 'continuable', label: '实现核心占位状态机', name: 'gameplay-engineer', parentId: 'root', depth: 1, path: 'gameplay-engineer', hasChildren: false },
    { kind: 'child', id: 'child-ui', activity: 'running', mode: 'continuable', label: '实现占位界面', name: 'client-engineer', parentId: 'root', depth: 1, path: 'client-engineer', hasChildren: true },
    { kind: 'child', id: 'child-build', activity: 'running', mode: 'continuable', label: '搭建工程脚手架', name: 'build-engineer', parentId: 'root', depth: 1, path: 'build-engineer', hasChildren: false },
    { kind: 'child', id: 'child-art', activity: 'inactive', mode: 'continuable', label: '制作第一张风格帧', name: 'art-engineer', parentId: 'root', depth: 1, path: 'build-engineer/art-engineer', hasChildren: false },
    { kind: 'child', id: 'external-1', activity: 'inactive', mode: 'external', label: '外部审阅占位界面', name: 'reviewer', parentId: 'root', depth: 1, path: 'reviewer', hasChildren: false },
    { kind: 'diagnostic', id: 'bad-branch', parentId: 'root', depth: 1, path: 'broken', reason: 'corrupt' },
  ]
  const runtime = {
    agents: { get: (id: string) => agents.get(id) },
    sessions: { get: (id: string) => sessions.get(id) },
    subagents: {
      listDescendants: async (sessionId: string, signal: AbortSignal) => {
        calls.listDescendants += 1
        assert.equal(sessionId, 'root')
        assert.equal(signal.aborted, false)
        return entries
      },
    },
    agentTeams: { isEnabled: () => true, listTasks: () => tasks },
  }
  const ctx = { get: (name: string) => (runtime as any)[name] }
  return { ctx, runtime, calls }
}

test('live team reader reports actual DSH subagent instances, roster duties and active team tasks', async () => {
  const { ctx } = fakeRuntime()
  const reader = createLiveTeamReader(ctx)
  assert.equal(reader.sessionCwd('root'), '/workspace')
  const snapshot = await reader.read({ sessionId: 'root', roster })
  assert.equal(snapshot.available, true)
  assert.equal(snapshot.total, 5)
  assert.equal(snapshot.running, 2)
  assert.equal(snapshot.diagnostics, 1, 'an unreadable branch is surfaced, not invented as an agent')

  const core = snapshot.agents.find((item) => item.name === 'gameplay-engineer')!
  assert.equal(core.roleTitle, '核心状态与规则工程师')
  assert.equal(core.mission, '实现玩法规则和数据。')
  assert.equal(core.owns, 'src/core, src/data')
  assert.equal(core.status, 'running')
  assert.equal(core.assignedTask, '实现核心占位状态机')
  assert.equal(core.currentTask, '实现背包容量上限与堆叠规则', 'running agent prefers the in-progress team task')
  assert.equal(core.latestTask, '实现背包容量上限与堆叠规则', 'newest numeric task id wins, not lexical order')

  const ui = snapshot.agents.find((item) => item.name === 'client-engineer')!
  assert.equal(ui.status, 'idle')
  assert.equal(ui.currentTask, null, 'an online but idle agent is not reported as executing')
  assert.equal(ui.latestTask, '接入容量提示与背包界面', 'pending work does not replace the latest task actually worked on')

  const build = snapshot.agents.find((item) => item.name === 'build-engineer')!
  assert.equal(build.status, 'running')
  assert.equal(build.currentTask, '搭建工程脚手架', 'without a team task the real DSH creation label is the current assignment')

  const art = snapshot.agents.find((item) => item.name === 'build-engineer/art-engineer')!
  assert.equal(art.path, 'build-engineer/art-engineer')
  assert.equal(art.roleName, 'art-engineer', 'nested paths match the leaf role name')
  assert.equal(art.status, 'inactive')
  assert.equal(art.currentTask, null)
  assert.equal(art.latestTask, '制作第一张风格帧')

  const external = snapshot.agents.find((item) => item.name === 'reviewer')!
  assert.equal(external.status, 'external')
  assert.equal(external.currentTask, null, 'DSH exposes no live turn state for external children')
})

test('live team reader degrades honestly when the session or DSH subagent service is unavailable', async () => {
  const { ctx, runtime, calls } = fakeRuntime()
  const reader = createLiveTeamReader({ get: (name: string) => name === 'agents' ? runtime.agents : undefined })
  const withoutService = await reader.read({ sessionId: 'root', roster })
  assert.equal(withoutService.available, false)
  assert.equal(withoutService.reason, 'subagents_unavailable')
  assert.deepEqual(withoutService.agents, [])
  assert.equal(calls.listDescendants, 0)

  const noSession = await createLiveTeamReader(ctx).read({ sessionId: 'missing', roster })
  assert.equal(noSession.available, false)
  assert.equal(noSession.reason, 'session_unavailable')

  const broken = { ...runtime, subagents: { listDescendants: async () => { throw new Error('catalog unreadable') } } }
  const failed = await createLiveTeamReader({ get: (name: string) => (broken as any)[name] }).read({ sessionId: 'root', roster })
  assert.equal(failed.available, false)
  assert.equal(failed.reason, 'read_failed')
})

async function callRoute(route: any, body: any, principal: any = { kind: 'owner' }) {
  const req: any = Readable.from([Buffer.from(JSON.stringify(body))])
  req.method = 'POST'
  req.headers = { 'content-type': 'application/json' }
  let status = 0
  let text = ''
  const res: any = {
    set statusCode(value: number) { status = value },
    get statusCode() { return status },
    setHeader() {},
    end(value: any) { text = String(value || '') },
  }
  await route.handler(req, res, { principal })
  return { status, payload: JSON.parse(text) }
}

test('team activity route is owner-only, verifies the Session project and returns real agent data', async () => {
  const readerCalls: Array<{ sessionId: string; roster: TeamRole[] }> = []
  const projectPath = '/workspace/game'
  const liveTeam = {
    sessionCwd: (sessionId: string) => sessionId === 'root' ? '/workspace' : undefined,
    read: async (input: any) => {
      readerCalls.push(input)
      return { available: true, reason: null, sessionId: input.sessionId, updatedAt: '2026-12-28T00:00:00.000Z', agents: [], total: 0, running: 0, diagnostics: 0 }
    },
  }
  const service: any = {
    resolveSessionProject: async ({ cwd }: any) => ({ project: cwd === '/workspace' ? { path: projectPath } : null }),
    getProject: async () => ({ project: { team: { roster } } }),
  }
  const route = createGameWorkflowRoute(service, undefined, liveTeam)

  const denied = await callRoute(route, { action: 'teamActivity', sessionId: 'root', path: projectPath }, { kind: 'anonymous' })
  assert.equal(denied.status, 403)

  const mismatch = await callRoute(route, { action: 'teamActivity', sessionId: 'root', path: '/workspace/other-game' })
  assert.equal(mismatch.status, 403)
  assert.equal(mismatch.payload.error.code, 'SESSION_PROJECT_MISMATCH')
  assert.equal(readerCalls.length, 0)

  const missing = await callRoute(route, { action: 'teamActivity', sessionId: 'root', path: projectPath }, { kind: 'owner' })
  assert.equal(missing.status, 200)
  assert.equal(readerCalls.length, 1)
  assert.equal(readerCalls[0].sessionId, 'root')
  assert.deepEqual(readerCalls[0].roster.map((role) => role.name), ['gameplay-engineer', 'client-engineer', 'build-engineer', 'art-engineer'])

  const notLive = await callRoute(route, { action: 'teamActivity', sessionId: 'missing', path: projectPath })
  assert.equal(notLive.status, 409)
  assert.equal(notLive.payload.error.code, 'SESSION_NOT_LIVE')

  const bad = await callRoute(route, { action: 'teamActivity', sessionId: '', path: projectPath })
  assert.equal(bad.status, 400)
})
