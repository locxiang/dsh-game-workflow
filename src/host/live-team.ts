/**
 * Read-only bridge from the plugin's owner-only route to DSH's real subagent
 * tree. Registered roles are only a team plan; this reader reports the agent
 * instances that DSH actually created for the current Session.
 */

import type {
  LiveTeamAgentStatus, LiveTeamAgentView, LiveTeamSnapshot, TeamRole,
} from '../shared/contract'

export interface LiveTeamReader {
  sessionCwd(sessionId: string): string | undefined
  read(input: { sessionId: string; roster: TeamRole[] }): Promise<LiveTeamSnapshot>
}

const clean = (value: unknown): string => typeof value === 'string' ? value.trim() : ''

function serviceOf(ctx: any, name: string): any {
  try {
    if (typeof ctx?.get === 'function') return ctx.get(name)
    return ctx?.[name]
  } catch {
    return undefined
  }
}

function unavailable(sessionId: string, reason: LiveTeamSnapshot['reason']): LiveTeamSnapshot {
  return {
    available: false, reason, sessionId, updatedAt: new Date().toISOString(),
    agents: [], total: 0, running: 0, diagnostics: 0,
  }
}

function shortId(id: string): string {
  return id.length > 12 ? `${id.slice(0, 8)}…` : id
}

function newestFirst(tasks: readonly any[]): any[] {
  return [...tasks].sort((a, b) => String(b?.id ?? '').localeCompare(String(a?.id ?? ''), undefined, { numeric: true }))
}

/** Build a reader over the live DSH services; depends on optional runtime services, never writes. */
export function createLiveTeamReader(ctx: any): LiveTeamReader {
  const agents = serviceOf(ctx, 'agents')
  const sessions = serviceOf(ctx, 'sessions')
  const subagents = serviceOf(ctx, 'subagents')
  const agentTeams = serviceOf(ctx, 'agentTeams')

  function rootAgent(sessionId: string): any | undefined {
    try {
      return agents?.get?.(sessionId)
    } catch {
      return undefined
    }
  }

  function sessionCwd(sessionId: string): string | undefined {
    const agent = rootAgent(sessionId)
    const cwd = agent?.session?.header?.cwd ?? (() => {
      try {
        return sessions?.get?.(sessionId)?.header?.cwd
      } catch {
        return undefined
      }
    })()
    return typeof cwd === 'string' && cwd.trim() ? cwd : undefined
  }

  async function read({ sessionId, roster }: { sessionId: string; roster: TeamRole[] }): Promise<LiveTeamSnapshot> {
    const root = rootAgent(sessionId)
    if (!root) return unavailable(sessionId, 'session_unavailable')
    if (!subagents || typeof subagents.listDescendants !== 'function') {
      return unavailable(sessionId, 'subagents_unavailable')
    }

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 4000)
    let entries: any[]
    try {
      entries = await subagents.listDescendants(sessionId, controller.signal)
    } catch {
      return unavailable(sessionId, 'read_failed')
    } finally {
      clearTimeout(timer)
    }

    let tasks: any[] = []
    try {
      if (agentTeams?.isEnabled?.(root) === true && typeof agentTeams.listTasks === 'function') {
        tasks = agentTeams.listTasks(root) ?? []
      }
    } catch {
      // Task-board data is optional; the agent tree and DSH labels remain useful.
      tasks = []
    }

    let diagnostics = 0
    const visible: LiveTeamAgentView[] = []
    for (const entry of Array.isArray(entries) ? entries : []) {
      if (entry?.kind !== 'child') {
        diagnostics += 1
        continue
      }
      const id = clean(entry.id)
      if (!id) {
        diagnostics += 1
        continue
      }
      const mode = ['continuable', 'one-shot', 'external'].includes(entry.mode) ? entry.mode : 'unknown'
      const path = clean(entry.path) || null
      const leafName = path ? path.split('/').filter(Boolean).pop() ?? null : clean(entry.name) || null
      const label = clean(entry.label)
      const name = path || leafName || label || shortId(id)
      const role = roster.find((candidate) => candidate.name === leafName) ?? null

      const liveAgent = mode === 'external' ? undefined : rootAgent(id)
      let status: LiveTeamAgentStatus
      if (mode === 'external') {
        status = 'external'
      } else if (liveAgent) {
        status = liveAgent.status === 'running' ? 'running' : 'idle'
      } else {
        let liveSession: any
        try {
          liveSession = sessions?.get?.(id)
        } catch {
          liveSession = undefined
        }
        status = liveSession ? 'idle' : 'inactive'
      }

      const owned = newestFirst(tasks.filter((task) => {
        if (!task || task.status === 'deleted' || task.ownerId === undefined || task.ownerId === null) return false
        return String(task.ownerId) === id
      }))
      const active = owned.filter((task) => task.status === 'in_progress')
      const activeSubject = active.map((task) => clean(task.subject)).filter(Boolean).join('；')
      // Pending work has not happened yet; "latest task" only covers work
      // started/completed, while an unstarted assignment still appears in the
      // team board itself.
      const latestSubject = owned
        .filter((task) => task.status === 'in_progress' || task.status === 'completed')
        .map((task) => clean(task.subject)).find(Boolean)
      const currentTask = status === 'running' ? activeSubject || label || null : null
      const latestTask = latestSubject || label || null

      visible.push({
        id,
        name,
        path,
        parentId: clean(entry.parentId) || null,
        depth: Number.isInteger(entry.depth) ? entry.depth : 1,
        mode,
        label,
        status,
        roleName: role?.name ?? null,
        roleTitle: role?.title ?? null,
        mission: role?.mission ?? null,
        owns: role?.owns ?? null,
        assignedTask: label,
        currentTask,
        latestTask,
      })
    }

    return {
      available: true,
      reason: null,
      sessionId,
      updatedAt: new Date().toISOString(),
      agents: visible,
      total: visible.length,
      running: visible.filter((agent) => agent.status === 'running').length,
      diagnostics,
    }
  }

  return { sessionCwd, read }
}
