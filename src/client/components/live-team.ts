/** Actual subagents created by this Session, with roster duties and current work. */

import { React, h, useEffect, useState } from '../runtime'
import { request } from '../api'
import { tf } from '../helpers'
import { Icon } from './icons'
import type { LiveTeamAgentView, LiveTeamSnapshot } from '../../shared/contract'

type Translate = (key: string, vars?: Record<string, string>) => string

const POLL_MS = 3500
const KNOWN_STATUSES = ['running', 'idle', 'inactive', 'external']

/** Scoped styles: avatar matrix + single inspector, compact states. */
export const LIVE_CSS = `
.gwp-live-team { padding: 12px; }
.gwp-live-team > .gwp-section-head { margin-bottom: 8px; gap: 8px; align-items: center; }
.gwp-live-team > .gwp-section-head .gwp-icon-tile { width: 28px; height: 28px; border-radius: 9px; flex: none; }
.gwp-live-team .gwp-section-copy { gap: 1px; }
.gwp-live-team .gwp-section-title { font-size: 13.5px; line-height: 1.3; }
.gwp-live-team .gwp-section-sub { font-size: 9.5px; line-height: 1.45; display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; }
.gwp-agent-count { flex: none; display: inline-flex; align-items: center; padding: 2px 7px; border-radius: 99px; border: 1px solid color-mix(in srgb, var(--gwp-violet) 26%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-violet) 8%, var(--dsw-alias-bg-base)); color: color-mix(in srgb, var(--gwp-violet) 78%, var(--dsw-alias-label-primary)); font-size: 8.5px; line-height: 1.55; font-weight: 680; white-space: nowrap; font-variant-numeric: tabular-nums; }

.gwp-agent-matrix { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; margin: 0; padding: 0; }
.gwp-agent-tile {
  position: relative; display: flex; flex-direction: column; align-items: center; gap: 3px; min-width: 0;
  margin: 0; padding: 8px 3px 7px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 86%, transparent);
  border-radius: 12px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 76%, var(--dsw-alias-bg-layer-2));
  color: inherit; font: inherit; text-align: center; cursor: pointer; appearance: none;
  transition: border-color .15s ease, background .15s ease, box-shadow .15s ease, transform .15s ease;
}
.gwp-agent-tile:hover { border-color: color-mix(in srgb, var(--gwp-violet) 42%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-violet) 6%, var(--dsw-alias-bg-base)); }
.gwp-agent-tile:active { transform: scale(.985); }
.gwp-agent-tile:focus-visible { outline: 2px solid var(--gwp-violet); outline-offset: 2px; }
.gwp-agent-tile.is-selected { border-color: color-mix(in srgb, var(--gwp-violet) 64%, var(--dsw-alias-border-l1)); background: linear-gradient(160deg, color-mix(in srgb, var(--gwp-violet) 13%, var(--dsw-alias-bg-base)), color-mix(in srgb, var(--gwp-cyan) 6%, var(--dsw-alias-bg-base))); box-shadow: 0 7px 16px -12px color-mix(in srgb, var(--gwp-violet) 80%, transparent); }
.gwp-agent-tile.is-running .gwp-agent-avatar { box-shadow: 0 0 0 3px color-mix(in srgb, var(--gwp-mint) 24%, transparent), 0 6px 12px -8px color-mix(in srgb, var(--gwp-violet) 70%, transparent); }
.gwp-agent-tile.is-idle .gwp-agent-avatar { box-shadow: 0 5px 10px -8px color-mix(in srgb, var(--gwp-gold) 62%, transparent); }
.gwp-agent-tile.is-external .gwp-agent-avatar { filter: saturate(.68); }

.gwp-agent-avatar {
  position: relative; flex: none; display: inline-flex; align-items: center; justify-content: center;
  width: 38px; height: 38px; border-radius: 50%; color: #fff; font-size: 11px; font-weight: 800; letter-spacing: .01em; line-height: 1;
  text-shadow: 0 1px 2px rgba(0, 0, 0, .24);
}
.gwp-agent-avatar.is-tone-0 { background: linear-gradient(135deg, #5a48d6, #8b74f6); }
.gwp-agent-avatar.is-tone-1 { background: linear-gradient(135deg, #0e8fa8, #38c1d6); }
.gwp-agent-avatar.is-tone-2 { background: linear-gradient(135deg, #c0791b, #efb051); }
.gwp-agent-avatar.is-tone-3 { background: linear-gradient(135deg, #b84b78, #ef7e9c); }
.gwp-agent-orbit {
  position: absolute; right: -1px; bottom: -1px; width: 11px; height: 11px; border-radius: 50%;
  border: 2px solid var(--dsw-alias-bg-base); background: var(--dsw-alias-label-secondary);
}
.gwp-agent-orbit.is-running { background: var(--gwp-mint); box-shadow: 0 0 0 2px color-mix(in srgb, var(--gwp-mint) 22%, transparent); }
.gwp-agent-orbit.is-running::after { content: ''; position: absolute; inset: -4px; border-radius: 50%; border: 1.5px solid color-mix(in srgb, var(--gwp-mint) 56%, transparent); animation: gwp-agent-running 2s ease-out infinite; }
.gwp-agent-orbit.is-idle { background: var(--gwp-gold); }
.gwp-agent-orbit.is-inactive { background: color-mix(in srgb, var(--dsw-alias-label-secondary) 70%, transparent); }
.gwp-agent-orbit.is-external { background: var(--gwp-sky); }
@keyframes gwp-agent-running { 0% { transform: scale(.75); opacity: .8; } 75%, 100% { transform: scale(1.4); opacity: 0; } }

.gwp-agent-tile-role { display: block; width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-primary); font-size: 9.5px; line-height: 1.4; font-weight: 680; }
.gwp-agent-tile-name { display: block; width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-secondary); font-size: 8px; line-height: 1.4; font-weight: 560; opacity: .88; }

.gwp-agent-inspector { margin-top: 8px; padding: 10px; border: 1px solid color-mix(in srgb, var(--gwp-violet) 26%, var(--dsw-alias-border-l1)); border-radius: 12px; background: linear-gradient(150deg, color-mix(in srgb, var(--gwp-violet) 7%, var(--dsw-alias-bg-base)), color-mix(in srgb, var(--gwp-cyan) 4%, var(--dsw-alias-bg-base))); min-width: 0; }
.gwp-agent-insp-head { display: flex; align-items: center; gap: 8px; min-width: 0; }
.gwp-agent-insp-head .gwp-agent-avatar { width: 32px; height: 32px; font-size: 10px; }
.gwp-agent-insp-id { display: flex; flex-direction: column; gap: 1px; min-width: 0; flex: 1; }
.gwp-agent-insp-name { font-size: 12px; line-height: 1.35; font-weight: 760; color: var(--dsw-alias-label-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gwp-agent-insp-role { font-size: 9.5px; line-height: 1.4; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gwp-agent-insp-status { flex: none; display: inline-flex; align-items: center; gap: 3px; padding: 1px 6px; border-radius: 99px; border: 1px solid transparent; font-size: 8.5px; line-height: 1.55; font-weight: 700; white-space: nowrap; }
.gwp-agent-insp-status.is-running { color: color-mix(in srgb, var(--gwp-mint) 74%, var(--dsw-alias-label-primary)); background: color-mix(in srgb, var(--gwp-mint) 12%, transparent); border-color: color-mix(in srgb, var(--gwp-mint) 30%, transparent); }
.gwp-agent-insp-status.is-idle { color: color-mix(in srgb, var(--gwp-gold) 76%, var(--dsw-alias-label-primary)); background: color-mix(in srgb, var(--gwp-gold) 12%, transparent); border-color: color-mix(in srgb, var(--gwp-gold) 30%, transparent); }
.gwp-agent-insp-status.is-inactive { color: var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--dsw-alias-label-secondary) 8%, transparent); border-color: color-mix(in srgb, var(--dsw-alias-border-l1) 80%, transparent); }
.gwp-agent-insp-status.is-external { color: color-mix(in srgb, var(--gwp-sky) 82%, var(--dsw-alias-label-primary)); background: color-mix(in srgb, var(--gwp-sky) 10%, transparent); border-color: color-mix(in srgb, var(--gwp-sky) 30%, transparent); }
.gwp-agent-insp-close { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; margin-left: 2px; padding: 0; border: 0; border-radius: 7px; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; }
.gwp-agent-insp-close:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); color: var(--dsw-alias-label-primary); }
.gwp-agent-insp-close:focus-visible { outline: 2px solid var(--gwp-violet); outline-offset: 1px; }
.gwp-agent-facts { display: grid; gap: 5px; margin-top: 8px; }
.gwp-agent-facts p { display: grid; grid-template-columns: 44px minmax(0, 1fr); column-gap: 6px; margin: 0; min-width: 0; font-size: 11.5px; line-height: 1.56; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }
.gwp-agent-facts p.is-unregistered { color: var(--dsw-alias-label-secondary); }
.gwp-agent-meta-label { color: var(--dsw-alias-label-secondary); font-size: 8.5px; line-height: 1.9; font-weight: 680; letter-spacing: .02em; white-space: nowrap; }
.gwp-agent-insp-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; margin-top: 8px; padding-top: 7px; border-top: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l1) 82%, transparent); }
.gwp-agent-insp-meta > span { display: inline-flex; align-items: center; max-width: 100%; padding: 1px 6px; border-radius: 6px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 84%, transparent); background: color-mix(in srgb, var(--dsw-alias-bg-base) 64%, transparent); color: var(--dsw-alias-label-secondary); font-size: 8.5px; line-height: 1.55; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gwp-agent-insp-meta > span.gwp-agent-session { font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace; }
.gwp-agent-insp-meta > span.gwp-agent-external { color: color-mix(in srgb, var(--gwp-sky) 82%, var(--dsw-alias-label-primary)); border-color: color-mix(in srgb, var(--gwp-sky) 30%, transparent); white-space: normal; }

.gwp-agent-loading, .gwp-agent-error, .gwp-agent-unavailable, .gwp-agent-empty, .gwp-agent-stale { margin: 0; padding: 8px 9px; border-radius: 10px; font-size: 10.5px; line-height: 1.58; }
.gwp-agent-loading { display: flex; align-items: center; gap: 5px; color: var(--dsw-alias-label-secondary); background: color-mix(in srgb, var(--dsw-alias-bg-base) 62%, transparent); }
.gwp-agent-error { border: 1px solid color-mix(in srgb, var(--gwp-rose) 36%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-rose) 7%, var(--dsw-alias-bg-base)); color: var(--dsw-alias-label-primary); }
.gwp-agent-error strong, .gwp-agent-unavailable strong, .gwp-agent-empty strong { display: block; font-size: 11px; line-height: 1.45; font-weight: 700; }
.gwp-agent-error p, .gwp-agent-unavailable p, .gwp-agent-empty p { margin: 2px 0 0; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.55; }
.gwp-agent-unavailable { border: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l2) 86%, transparent); background: color-mix(in srgb, var(--dsw-alias-bg-base) 64%, transparent); }
.gwp-agent-empty { border: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l2) 86%, transparent); background: color-mix(in srgb, var(--dsw-alias-bg-base) 64%, transparent); }
.gwp-agent-stale { margin-top: 6px; padding: 5px 8px; border: 1px solid color-mix(in srgb, var(--gwp-gold) 34%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-gold) 8%, var(--dsw-alias-bg-base)); color: color-mix(in srgb, var(--gwp-gold) 76%, var(--dsw-alias-label-primary)); font-size: 9.5px; }
.gwp-agent-retry { font-weight: 600; }
.gwp-agent-warning { margin: 6px 0 0; color: var(--dsw-alias-label-secondary); font-size: 9px; line-height: 1.5; }
.gwp-agent-help { margin-top: 7px; padding-top: 6px; border-top: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l1) 80%, transparent); }
.gwp-agent-help > summary { display: inline-flex; align-items: center; gap: 4px; cursor: pointer; list-style: none; color: var(--dsw-alias-label-secondary); font-size: 9.5px; line-height: 1.55; font-weight: 620; }
.gwp-agent-help > summary::-webkit-details-marker { display: none; }
.gwp-agent-help > summary::before { content: '?'; display: inline-flex; align-items: center; justify-content: center; width: 13px; height: 13px; border-radius: 50%; border: 1px solid currentColor; font-size: 8px; font-weight: 700; line-height: 1; opacity: .8; }
.gwp-agent-help > summary:hover { color: var(--dsw-alias-label-primary); }
.gwp-agent-help > p { margin: 5px 0 0; color: var(--dsw-alias-label-secondary); font-size: 9.5px; line-height: 1.6; overflow-wrap: anywhere; }

@media (max-width: 350px) {
  .gwp-agent-matrix { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .gwp-agent-avatar { width: 34px; height: 34px; font-size: 10px; }
  .gwp-agent-tile { padding: 7px 2px 6px; }
  .gwp-agent-facts p { grid-template-columns: 40px minmax(0, 1fr); font-size: 10px; }
}
@media (prefers-reduced-motion: reduce) {
  .gwp-agent-orbit.is-running::after { animation: none; display: none; }
  .gwp-agent-tile { transition: none; }
  .gwp-agent-tile:active { transform: none; }
}
`

export function useSessionLiveTeam(sessionId: string | undefined, projectPath: string | undefined, enabled = true) {
  const [snapshot, setSnapshot] = useState<LiveTeamSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    let cancelled = false
    if (!enabled || !sessionId || !projectPath) {
      setSnapshot(null)
      setLoading(false)
      setError('')
      return
    }
    async function read(showLoading: boolean) {
      if (showLoading) setLoading(true)
      try {
        const result = await request<LiveTeamSnapshot>({ action: 'teamActivity', sessionId, path: projectPath })
        if (cancelled) return
        setSnapshot(result)
        setError('')
      } catch (err) {
        if (cancelled) return
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void read(true)
    const timer = setInterval(() => { void read(false) }, POLL_MS)
    return () => { cancelled = true; clearInterval(timer) }
  }, [sessionId, projectPath, enabled])
  return { snapshot, loading, error }
}

function agentTone(name: string): number {
  let sum = 0
  for (let index = 0; index < name.length; index += 1) sum = (sum + name.charCodeAt(index)) % 4
  return sum
}

function agentInitials(agent: LiveTeamAgentView): string {
  const leaf = (agent.path || agent.name).split('/').filter(Boolean).pop() || 'AI'
  const parts = leaf.split(/[-_\s]+/).filter(Boolean)
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  return leaf.replace(/[^a-z0-9\u4e00-\u9fa5]/gi, '').slice(0, 2).toUpperCase() || 'AI'
}

function agentShortName(agent: LiveTeamAgentView): string {
  return (agent.path || agent.name).split('/').filter(Boolean).pop() || agent.name
}

function agentStatus(agent: LiveTeamAgentView): string {
  return KNOWN_STATUSES.includes(agent.status) ? agent.status : 'inactive'
}

export function LiveTeamBoard({ snapshot, loading = false, error = '', t }: {
  snapshot: LiveTeamSnapshot | null
  loading?: boolean
  error?: string
  t: Translate
}) {
  const [selectedId, setSelectedId] = useState('')
  const agents = snapshot?.available ? snapshot.agents : []
  const reasonKey = snapshot?.reason ? `liveTeam.reason.${snapshot.reason}` : 'liveTeam.reason.read_failed'
  const inspected = agents.find((agent) => agent.id === selectedId) || null

  return h('section', { className: 'gwp-card gwp-live-team', 'aria-label': t('liveTeam.title') },
    h('div', { className: 'gwp-section-head' },
      h('div', { className: 'gwp-section-titlewrap' },
        h('span', { className: 'gwp-icon-tile is-violet' }, h(Icon, { name: 'users', size: 15 })),
        h('span', { className: 'gwp-section-copy' },
          h('h3', { className: 'gwp-section-title' }, t('liveTeam.title')),
          h('span', { className: 'gwp-section-sub', title: t('liveTeam.subtitle') }, t('liveTeam.subtitle')))),
      snapshot?.available
        ? h('span', { className: 'gwp-agent-count' }, tf(t, 'liveTeam.count', { total: String(snapshot.total), running: String(snapshot.running) }))
        : null),

    !snapshot && loading
      ? h('p', { className: 'gwp-agent-loading', role: 'status' }, h(Icon, { name: 'rotate', size: 11 }), t('liveTeam.loading'))
      : null,

    !snapshot && error
      ? h('div', { className: 'gwp-agent-error', role: 'alert' },
        h('strong', null, t('liveTeam.errorTitle')),
        h('p', null, t('liveTeam.errorDetail')),
        h('p', { className: 'gwp-agent-retry' }, t('liveTeam.retrying')))
      : null,

    snapshot && !snapshot.available
      ? h('div', { className: 'gwp-agent-unavailable', role: 'status' },
        h('strong', null, t(reasonKey)),
        h('p', null, t('liveTeam.unavailableDetail')))
      : null,

    snapshot?.available && error
      ? h('p', { className: 'gwp-agent-stale', role: 'status' }, t('liveTeam.stale'))
      : null,

    snapshot?.available && agents.length === 0
      ? h('div', { className: 'gwp-agent-empty' },
        h('strong', null, t('liveTeam.emptyTitle')),
        h('p', null, t('liveTeam.emptyDetail')))
      : null,

    agents.length > 0
      ? h('div', { className: 'gwp-agent-matrix', role: 'radiogroup', 'aria-label': t('liveTeam.title') },
        agents.map((agent) => {
          const status = agentStatus(agent)
          const statusLabel = t(`liveTeam.status.${status}`)
          const isRunning = status === 'running'
          const task = isRunning ? agent.currentTask : agent.latestTask
          const taskLabel = isRunning ? t('liveTeam.nowLabel') : t('liveTeam.latestLabel')
          const detail = task || (isRunning ? t('liveTeam.noCurrent') : t('liveTeam.noTask'))
          const role = agent.roleTitle || t('liveTeam.unregisteredRole')
          const mission = agent.mission || t('liveTeam.unregisteredDetail')
          const selected = selectedId === agent.id
          const tooltip = [
            `${agent.name} · ${role}`,
            `${statusLabel} — ${t(`liveTeam.statusHint.${status}`)}`,
            `${t('liveTeam.duty')} ${mission}`,
            ...(agent.owns ? [`${t('liveTeam.owns')} ${agent.owns}`] : []),
            `${taskLabel} ${detail}`,
            ...(!isRunning && agent.currentTask ? [`${t('liveTeam.nowLabel')} ${agent.currentTask}`] : []),
            `Session ${agent.id}`,
          ].join('\n')
          return h('button', {
            key: agent.id,
            type: 'button',
            role: 'radio',
            'aria-checked': selected,
            'aria-label': tooltip,
            title: tooltip,
            className: `gwp-agent-tile is-${status}${selected ? ' is-selected' : ''}`,
            onClick: () => setSelectedId(selected ? '' : agent.id),
          },
          h('span', { className: `gwp-agent-avatar is-tone-${agentTone(agent.name)}`, 'aria-hidden': 'true' },
            agentInitials(agent),
            h('span', { className: `gwp-agent-orbit is-${status}` })),
          h('span', { className: 'gwp-agent-tile-role' }, role),
          h('span', { className: 'gwp-agent-tile-name' }, agentShortName(agent)))
        }))
      : null,

    inspected
      ? (() => {
        const status = agentStatus(inspected)
        const statusLabel = t(`liveTeam.status.${status}`)
        const isRunning = status === 'running'
        const task = isRunning ? inspected.currentTask : inspected.latestTask
        const taskLabel = isRunning ? t('liveTeam.nowLabel') : t('liveTeam.latestLabel')
        const detail = task || (isRunning ? t('liveTeam.noCurrent') : t('liveTeam.noTask'))
        const role = inspected.roleTitle || t('liveTeam.unregisteredRole')
        return h('div', { className: 'gwp-agent-inspector gwp-agent-more', role: 'region', 'aria-label': inspected.name },
          h('div', { className: 'gwp-agent-insp-head' },
            h('span', { className: `gwp-agent-avatar is-tone-${agentTone(inspected.name)}`, 'aria-hidden': 'true' },
              agentInitials(inspected),
              h('span', { className: `gwp-agent-orbit is-${status}` })),
            h('span', { className: 'gwp-agent-insp-id' },
              h('strong', { className: 'gwp-agent-insp-name', title: inspected.name }, inspected.name),
              h('span', { className: 'gwp-agent-insp-role' }, role)),
            h('span', { className: `gwp-agent-insp-status is-${status}`, title: t(`liveTeam.statusHint.${status}`) }, statusLabel),
            h('button', {
              type: 'button', className: 'gwp-agent-insp-close', 'aria-label': t('liveTeam.inspectorClose'),
              onClick: () => setSelectedId(''),
            }, h(Icon, { name: 'x', size: 11 }))),
          h('div', { className: 'gwp-agent-facts' },
            inspected.mission
              ? h('p', null, h('span', { className: 'gwp-agent-meta-label' }, t('liveTeam.duty')), h('span', null, inspected.mission))
              : h('p', { className: 'is-unregistered' }, h('span', { className: 'gwp-agent-meta-label' }, t('liveTeam.duty')), h('span', null, t('liveTeam.unregisteredDetail'))),
            inspected.owns
              ? h('p', null, h('span', { className: 'gwp-agent-meta-label' }, t('liveTeam.owns')), h('span', null, inspected.owns))
              : null,
            h('p', null, h('span', { className: 'gwp-agent-meta-label' }, taskLabel), h('span', null, detail)),
            isRunning && inspected.assignedTask && inspected.assignedTask !== inspected.currentTask
              ? h('p', null, h('span', { className: 'gwp-agent-meta-label' }, t('liveTeam.assignedLabel')), h('span', null, inspected.assignedTask))
              : null,
            !isRunning && inspected.currentTask
              ? h('p', null, h('span', { className: 'gwp-agent-meta-label' }, t('liveTeam.nowLabel')), h('span', null, inspected.currentTask))
              : null),
          h('div', { className: 'gwp-agent-insp-meta' },
            h('span', { className: 'gwp-agent-mode' }, t(`liveTeam.mode.${inspected.mode}`)),
            h('span', { className: 'gwp-agent-session' }, `Session ${inspected.id}`),
            status === 'external' ? h('span', { className: 'gwp-agent-external' }, t('liveTeam.externalHint')) : null))
      })()
      : null,

    snapshot?.available && snapshot.diagnostics > 0
      ? h('p', { className: 'gwp-agent-warning' }, tf(t, 'liveTeam.diagnostics', { count: String(snapshot.diagnostics) }))
      : null,

    snapshot?.available
      ? h('details', { className: 'gwp-agent-help' },
        h('summary', null, t('liveTeam.legendTitle')),
        h('p', null, t('liveTeam.legend')))
      : null)
}