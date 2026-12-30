/**
 * Cycle bar: the small-team development loop as a five-beat orbit, not a
 * one-way staircase. Reads only `project.cycle` (built by buildCycleView) and
 * stays quiet when the cycle is absent (legacy projects).
 */

import { React, h } from '../runtime'
import { formatDate, tf } from '../helpers'
import { Icon } from './icons'
import type { CycleBeatView, CycleEvent, CycleView } from '../../shared/contract'

type Translate = (key: string, vars?: Record<string, string>) => string

/** Scoped styles. Appended inside .gwp-root when the cycle is rendered. */
export const CYCLE_CSS = `
.gwp-cyc { position: relative; overflow: hidden; padding: 11px 12px 9px; }
.gwp-cyc::after { content: ''; position: absolute; inset: 0 0 auto; height: 2px; background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--gwp-cyan) 55%, transparent) 30%, color-mix(in srgb, var(--gwp-violet) 60%, transparent) 70%, transparent); opacity: .7; }
.gwp-cyc-head { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 7px; min-width: 0; }
.gwp-cyc-kicker { display: inline-flex; align-items: center; gap: 4px; flex: none; color: var(--dsw-alias-label-primary); font-size: 11px; font-weight: 760; letter-spacing: .03em; line-height: 1.4; }
.gwp-cyc-kicker > svg { flex: none; color: color-mix(in srgb, var(--gwp-cyan) 80%, var(--dsw-alias-label-primary)); }
.gwp-cyc-iter { display: inline-flex; align-items: center; flex: none; padding: 1px 7px; border-radius: 99px; border: 1px solid color-mix(in srgb, var(--gwp-violet) 32%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-violet) 9%, var(--dsw-alias-bg-base)); color: color-mix(in srgb, var(--gwp-violet) 80%, var(--dsw-alias-label-primary)); font-size: 9px; font-weight: 720; line-height: 1.5; white-space: nowrap; }
.gwp-cyc-stage { min-width: 0; margin-left: auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-secondary); font-size: 9.5px; font-weight: 600; line-height: 1.45; max-width: 60%; }

.gwp-cyc-orbit { position: relative; width: 100%; max-width: 360px; margin: 2px auto 0; aspect-ratio: 320 / 236; }
.gwp-cyc-ring { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.gwp-cyc-track { fill: none; stroke: color-mix(in srgb, var(--dsw-alias-border-l2) 82%, transparent); stroke-width: 2; stroke-dasharray: 3 5; }
.gwp-cyc-arc { fill: none; stroke: url(#gwp-cyc-grad); stroke-width: 3.6; transition: stroke-dasharray .5s ease; filter: drop-shadow(0 0 4px color-mix(in srgb, var(--gwp-violet) 42%, transparent)); }
.gwp-cyc-looparc { fill: none; stroke: var(--gwp-gold); stroke-width: 4.2; stroke-linecap: round; filter: drop-shadow(0 0 4px color-mix(in srgb, var(--gwp-gold) 45%, transparent)); }
.gwp-cyc-arrow { fill: color-mix(in srgb, var(--dsw-alias-label-secondary) 46%, transparent); }
.gwp-cyc-arrow.is-done { fill: color-mix(in srgb, var(--gwp-mint) 72%, var(--gwp-cyan)); }
.gwp-cyc-arrow.is-active { fill: var(--gwp-violet); }
.gwp-cyc-center { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); display: flex; flex-direction: column; align-items: center; gap: 1px; width: 116px; text-align: center; pointer-events: none; }
.gwp-cyc-center-kicker { color: var(--dsw-alias-label-secondary); font-size: 8.5px; line-height: 1.45; font-weight: 700; letter-spacing: .03em; }
.gwp-cyc-center-beat { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-primary); font-size: 16px; line-height: 1.22; font-weight: 800; letter-spacing: -.02em; }
.gwp-cyc-center-sub { color: color-mix(in srgb, var(--gwp-violet) 80%, var(--dsw-alias-label-primary)); font-size: 8.5px; line-height: 1.45; font-weight: 660; }
.gwp-cyc-beat { position: absolute; transform: translate(-50%, -15px); display: flex; flex-direction: column; align-items: center; gap: 3px; width: 64px; min-width: 0; padding: 0; margin: 0; list-style: none; }
.gwp-cyc-node { position: relative; z-index: 1; flex: none; display: inline-flex; align-items: center; justify-content: center; width: 30px; height: 30px; border-radius: 50%; border: 1.5px solid color-mix(in srgb, var(--dsw-alias-border-l2) 92%, transparent); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-secondary); font-size: 9.5px; font-weight: 760; line-height: 1; font-variant-numeric: tabular-nums; box-shadow: 0 3px 8px -6px color-mix(in srgb, #000 50%, transparent); }
.gwp-cyc-label { display: block; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-secondary); font-size: 9.5px; line-height: 1.35; font-weight: 620; }
.gwp-cyc-beat.is-done .gwp-cyc-node { border-color: transparent; color: #fff; background: linear-gradient(135deg, var(--gwp-mint), #43d2b2); box-shadow: 0 4px 10px -7px color-mix(in srgb, var(--gwp-mint) 82%, transparent); }
.gwp-cyc-beat.is-done .gwp-cyc-label { color: var(--dsw-alias-label-secondary); }
.gwp-cyc-beat.is-active .gwp-cyc-node { border-color: transparent; color: #fff; background: linear-gradient(135deg, #5144cf, #8a72f5); box-shadow: 0 0 0 4px color-mix(in srgb, var(--gwp-violet) 20%, transparent), 0 6px 14px -8px rgba(83, 65, 208, .85); }
.gwp-cyc-beat.is-active .gwp-cyc-node::before { content: ''; position: absolute; inset: -5px; border-radius: 50%; border: 1.5px solid color-mix(in srgb, var(--gwp-violet) 40%, transparent); animation: gwp-cyc-ring 2.6s ease-out infinite; }
.gwp-cyc-beat.is-active .gwp-cyc-label { color: var(--dsw-alias-label-primary); font-weight: 730; }
.gwp-cyc-beat.is-next .gwp-cyc-node { border-color: color-mix(in srgb, var(--gwp-violet) 34%, var(--dsw-alias-border-l2)); background: color-mix(in srgb, var(--gwp-violet) 7%, var(--dsw-alias-bg-base)); color: var(--dsw-alias-label-primary); }
.gwp-cyc-beat.is-later .gwp-cyc-node { border-style: dashed; opacity: .74; }
.gwp-cyc-beat.is-later .gwp-cyc-label { opacity: .78; }
.gwp-cyc-loopbadge { position: absolute; left: 50%; top: 86%; transform: translateX(-50%); display: inline-flex; align-items: center; gap: 3px; padding: 1px 7px; border-radius: 99px; border: 1px solid color-mix(in srgb, var(--gwp-gold) 46%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-gold) 14%, var(--dsw-alias-bg-base)); color: color-mix(in srgb, var(--gwp-gold) 72%, var(--dsw-alias-label-primary)); font-size: 8.5px; line-height: 1.6; font-weight: 720; white-space: nowrap; box-shadow: 0 4px 10px -6px color-mix(in srgb, var(--gwp-gold) 58%, transparent); }
@keyframes gwp-cyc-ring { 0% { transform: scale(.9); opacity: .75; } 70%, 100% { transform: scale(1.35); opacity: 0; } }

.gwp-cyc-more, .gwp-cyc-loop, .gwp-cyc-journal { margin-top: 5px; padding-top: 6px; border-top: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l1) 82%, transparent); min-width: 0; }
.gwp-cyc-more > summary, .gwp-cyc-loop > summary { display: flex; align-items: center; gap: 4px; cursor: pointer; list-style: none; color: var(--dsw-alias-label-secondary); font-size: 9.5px; line-height: 1.55; font-weight: 620; }
.gwp-cyc-more > summary::-webkit-details-marker, .gwp-cyc-loop > summary::-webkit-details-marker, .gwp-cyc-jsum::-webkit-details-marker { display: none; }
.gwp-cyc-more > summary:hover, .gwp-cyc-loop > summary:hover { color: var(--dsw-alias-label-primary); }
.gwp-cyc-more > summary .gw-icon, .gwp-cyc-loop > summary .gw-icon { flex: none; transition: transform .16s ease; }
.gwp-cyc-more[open] > summary .gw-icon, .gwp-cyc-loop[open] > summary .gw-icon { transform: rotate(90deg); }
.gwp-cyc-more-body { margin-top: 5px; padding: 7px 8px; border-radius: 9px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 68%, transparent); }
.gwp-cyc-more-body strong { display: block; margin-bottom: 2px; color: var(--dsw-alias-label-primary); font-size: 11px; line-height: 1.45; font-weight: 700; }
.gwp-cyc-more-body p { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1.58; overflow-wrap: anywhere; }
.gwp-cyc-more-body p + p { margin-top: 4px; }
.gwp-cyc-loop-hint { margin: 6px 0 0; color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1.58; overflow-wrap: anywhere; }
.gwp-cyc-loop-list { display: flex; flex-direction: column; gap: 4px; margin: 5px 0 0; padding: 0; list-style: none; }
.gwp-cyc-loop-list li { display: flex; align-items: flex-start; gap: 5px; min-width: 0; font-size: 9.5px; line-height: 1.55; overflow-wrap: anywhere; }
.gwp-cyc-loop-list strong { flex: none; min-width: 34px; color: var(--dsw-alias-label-primary); font-size: 9px; font-weight: 700; line-height: 1.65; }
.gwp-cyc-loop-list span { min-width: 0; color: var(--dsw-alias-label-secondary); }

.gwp-cyc-journal { margin-top: 7px; }
.gwp-cyc-jsum { display: flex; align-items: center; gap: 5px; cursor: pointer; list-style: none; padding: 1px 0; color: var(--dsw-alias-label-secondary); font-size: 9.5px; line-height: 1.55; font-weight: 650; }
.gwp-cyc-jsum:hover .gwp-cyc-jtitle { color: var(--gwp-violet); }
.gwp-cyc-jsum > svg:first-child { flex: none; color: color-mix(in srgb, var(--gwp-cyan) 80%, var(--dsw-alias-label-primary)); }
.gwp-cyc-jtitle { color: var(--dsw-alias-label-primary); font-weight: 680; }
.gwp-cyc-jcount { display: inline-flex; align-items: center; padding: 0 5px; border-radius: 99px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); color: var(--dsw-alias-label-secondary); font-size: 8.5px; line-height: 1.6; font-weight: 700; font-variant-numeric: tabular-nums; }
.gwp-cyc-jchev { margin-left: auto; flex: none; color: var(--dsw-alias-label-secondary); transition: transform .16s ease; }
.gwp-cyc-journal[open] .gwp-cyc-jchev { transform: rotate(180deg); }
.gwp-cyc-jbody { margin-top: 3px; padding: 0 2px; }
.gwp-cyc-jmore { display: block; margin: 2px 0 3px; color: var(--dsw-alias-label-secondary); font-size: 8.5px; line-height: 1.5; opacity: .85; }
.gwp-cyc-ev { min-width: 0; }
.gwp-cyc-ev + .gwp-cyc-ev { border-top: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l1) 62%, transparent); }
.gwp-cyc-evsum { display: flex; align-items: center; gap: 6px; min-width: 0; padding: 4px 1px; list-style: none; cursor: pointer; }
.gwp-cyc-evsum::-webkit-details-marker { display: none; }
.gwp-cyc-evsum:hover .gwp-cyc-evtitle { color: var(--gwp-violet); }
.gwp-cyc-evdot { flex: none; width: 6px; height: 6px; border-radius: 50%; background: color-mix(in srgb, var(--gwp-mint) 80%, var(--dsw-alias-label-secondary)); box-shadow: 0 0 0 2px color-mix(in srgb, var(--gwp-mint) 14%, transparent); }
.gwp-cyc-ev.is-warn .gwp-cyc-evdot { background: color-mix(in srgb, var(--gwp-gold) 85%, var(--dsw-alias-label-secondary)); box-shadow: 0 0 0 2px color-mix(in srgb, var(--gwp-gold) 15%, transparent); }
.gwp-cyc-ev.is-ai .gwp-cyc-evdot { background: color-mix(in srgb, var(--gwp-violet) 82%, var(--dsw-alias-label-secondary)); box-shadow: 0 0 0 2px color-mix(in srgb, var(--gwp-violet) 15%, transparent); }
.gwp-cyc-evtitle { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-primary); font-size: 10.5px; font-weight: 600; line-height: 1.5; }
.gwp-cyc-evdate { flex: none; color: var(--dsw-alias-label-secondary); font-size: 8.5px; font-variant-numeric: tabular-nums; line-height: 1.5; white-space: nowrap; opacity: .9; }
.gwp-cyc-evbody { padding: 0 1px 7px 12px; min-width: 0; }
.gwp-cyc-evbody > p { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1.58; overflow-wrap: anywhere; }
.gwp-cyc-evtags { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; margin-top: 4px; min-width: 0; }
.gwp-cyc-evtag { padding: 1px 6px; border-radius: 6px; border: 1px solid color-mix(in srgb, var(--dsw-alias-border-l1) 82%, transparent); background: color-mix(in srgb, var(--dsw-alias-bg-base) 66%, transparent); color: var(--dsw-alias-label-secondary); font-size: 8.5px; line-height: 1.5; }
.gwp-cyc-evtag.is-warn { color: color-mix(in srgb, var(--gwp-gold) 78%, var(--dsw-alias-label-primary)); border-color: color-mix(in srgb, var(--gwp-gold) 34%, var(--dsw-alias-border-l1)); }
.gwp-cyc-evfull { display: block; margin-top: 4px; color: var(--dsw-alias-label-secondary); font-size: 8.5px; line-height: 1.5; opacity: .78; }
.gwp-cyc-empty { margin: 2px 0 0; padding: 5px 8px; border-radius: 8px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 58%, transparent); color: var(--dsw-alias-label-secondary); font-size: 9.5px; line-height: 1.5; }
@media (max-width: 380px) {
  .gwp-cyc { padding: 10px 9px 8px; }
  .gwp-cyc-beat { width: 58px; }
  .gwp-cyc-node { width: 27px; height: 27px; }
  .gwp-cyc-label { font-size: 9px; }
  .gwp-cyc-center-beat { font-size: 14px; }
}
@media (prefers-reduced-motion: reduce) {
  .gwp-cyc-beat.is-active .gwp-cyc-node::before { animation: none; display: none; }
  .gwp-cyc-arc { transition: none; }
  .gwp-cyc-jchev, .gwp-cyc-more > summary .gw-icon, .gwp-cyc-loop > summary .gw-icon { transition: none; }
}
`

const BEAT_ICONS: Record<string, string> = {
  discover: 'target',
  prototype: 'play',
  validate: 'gamepad',
  produce: 'sparkles',
  ship: 'flag',
}
const FALLBACK_ICONS = ['target', 'play', 'gamepad', 'sparkles', 'flag']

function shortMoment(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function eventTone(event: CycleEvent): 'ok' | 'warn' | 'ai' {
  const text = `${event.kind || ''} ${event.title || ''}`
  if (/rework|return|reject|退回|返修/i.test(text)) return 'warn'
  if (/decision|art_|style|choose|拍板|选/i.test(text)) return 'ai'
  return 'ok'
}

function beatAria(t: Translate, status: CycleBeatView['status']): string | undefined {
  if (status === 'done') return t('cycle.beatDone')
  if (status === 'active') return t('cycle.beatActive')
  if (status === 'next') return t('cycle.beatNext')
  return t('cycle.beatLater')
}

function beatTone(status: CycleBeatView['status']): string {
  if (status === 'done') return 'done'
  if (status === 'active') return 'active'
  if (status === 'next') return 'next'
  return 'later'
}

export interface CycleBarProps {
  cycle?: CycleView | null
  t: Translate
}

export function CycleBar({ cycle, t }: CycleBarProps) {
  if (!cycle || !Array.isArray(cycle.beats) || cycle.beats.length === 0) return null
  const beats = cycle.beats
  const active = beats.find((beat) => beat.status === 'active')
    || beats.find((beat) => beat.id === cycle.activeBeat)
    || null
  const events = Array.isArray(cycle.events) ? cycle.events : []
  const shown = events.slice(0, 5)
  const warnCount = events.filter((event) => eventTone(event) === 'warn').length
  const doneCount = beats.filter((beat) => beat.status === 'done').length
  const pct = Math.min(100, Math.round(((doneCount + (active ? 0.5 : 0)) / beats.length) * 100))
  const n = beats.length
  const loopBackBeats = beats.filter((beat) => beat.loopBack && beat.loopBack.trim())

  // Orbit geometry in a 320 x 236 view box: nodes sit on a circle around the center.
  const cx = 160
  const cy = 118
  const radius = 88
  const nodePos = (index: number) => {
    const deg = -90 + (index * 360) / Math.max(n, 1)
    const rad = (deg * Math.PI) / 180
    return { deg, x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) }
  }

  return h('section', { className: 'gwp-card gwp-cyc is-orbit', 'aria-label': t('cycle.title') },
    h('div', { className: 'gwp-cyc-head' },
      h('span', { className: 'gwp-cyc-kicker' }, h(Icon, { name: 'rotate', size: 12 }), t('cycle.title')),
      h('span', { className: 'gwp-cyc-iter' }, tf(t, 'cycle.iteration', { n: String(cycle.iteration ?? 1) })),
      cycle.stageLabel ? h('span', { className: 'gwp-cyc-stage', title: cycle.stageLabel }, cycle.stageLabel) : null),

    h('div', { className: 'gwp-cyc-orbit', role: 'group', 'aria-label': tf(t, 'cycle.orbitAria', { n: String(cycle.iteration ?? 1) }) },
      h('svg', { className: 'gwp-cyc-ring', viewBox: '0 0 320 236', 'aria-hidden': true, focusable: 'false' },
        h('defs', null,
          h('linearGradient', { id: 'gwp-cyc-grad', x1: '0%', y1: '0%', x2: '100%', y2: '100%' },
            h('stop', { offset: '0%', stopColor: 'var(--gwp-mint)' }),
            h('stop', { offset: '55%', stopColor: 'var(--gwp-violet)' }),
            h('stop', { offset: '100%', stopColor: 'var(--gwp-cyan)' }))),
        h('circle', { cx, cy, r: radius, className: 'gwp-cyc-track' }),
        h('circle', {
          cx, cy, r: radius, className: 'gwp-cyc-arc',
          transform: `rotate(-90 ${cx} ${cy})`, pathLength: 100,
          strokeDasharray: `${Math.max(pct, 0)} 100`, strokeLinecap: 'round',
        }),
        warnCount > 0
          ? h('circle', {
            cx, cy, r: radius, className: 'gwp-cyc-looparc',
            transform: `rotate(-90 ${cx} ${cy})`, pathLength: 100,
            strokeDasharray: '9 91', strokeDashoffset: '-45.5',
          })
          : null,
        beats.map((beat, index) => {
          if (index >= n - 1 && n > 1) return null
          const nextDeg = -90 + ((index + 0.5) * 360) / Math.max(n, 1)
          const rad = (nextDeg * Math.PI) / 180
          const x = cx + radius * Math.cos(rad)
          const y = cy + radius * Math.sin(rad)
          return h('path', {
            key: `arrow-${beat.id || index}`,
            d: 'M-3.6 -2.3 L3.6 0 L-3.6 2.3 Z',
            className: `gwp-cyc-arrow is-${beatTone(beat.status)}`,
            transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(nextDeg + 90).toFixed(1)})`,
          })
        })),
      h('div', { className: 'gwp-cyc-center' },
        h('span', { className: 'gwp-cyc-center-kicker' }, tf(t, 'cycle.iteration', { n: String(cycle.iteration ?? 1) })),
        h('strong', { className: 'gwp-cyc-center-beat', title: active ? active.title : undefined },
          active ? (active.short || active.title) : t('cycle.loopDone')),
        h('span', { className: 'gwp-cyc-center-sub' }, active ? t('cycle.beatActive') : t('cycle.beatDone'))),
      warnCount > 0
        ? h('span', {
          className: 'gwp-cyc-loopbadge',
          title: events.filter((event) => eventTone(event) === 'warn').map((event) => event.title).join(' · '),
          role: 'status',
        }, h(Icon, { name: 'rotate', size: 9 }), tf(t, 'cycle.loopBadge', { count: String(warnCount) }))
        : null,
      beats.map((beat, index) => {
        const pos = nodePos(index)
        const tone = beatTone(beat.status)
        const icon = BEAT_ICONS[beat.id] || FALLBACK_ICONS[index % FALLBACK_ICONS.length]
        const label = beat.short || beat.title
        return h('div', {
          key: beat.id || index,
          className: `gwp-cyc-beat is-${tone}`,
          'aria-current': beat.status === 'active' ? 'step' : undefined,
          'aria-label': `${beat.title} — ${beatAria(t, beat.status)}`,
          title: [beat.title, beat.purpose, beat.question, beat.loopBack].filter((text) => Boolean(text && String(text).trim())).join('\n'),
          style: { left: `${((pos.x / 320) * 100).toFixed(2)}%`, top: `${((pos.y / 236) * 100).toFixed(2)}%` },
        },
          h('span', { className: 'gwp-cyc-node', 'aria-hidden': 'true' },
            beat.status === 'done' ? h(Icon, { name: 'check', size: 13 }) : tone === 'active' || tone === 'next' ? h(Icon, { name: icon, size: 13 }) : h('span', null, String(index + 1))),
          h('span', { className: 'gwp-cyc-label' }, label))
      })),

    h('details', { className: 'gwp-cyc-more' },
      h('summary', null, h(Icon, { name: 'chevronRight', size: 11 }), t('cycle.moreTitle')),
      h('div', { className: 'gwp-cyc-more-body' },
        active
          ? h(React.Fragment, null,
            h('strong', null, active.title),
            active.purpose ? h('p', null, active.purpose) : null,
            active.question ? h('p', null, active.question) : null,
            active.loopBack ? h('p', null, t('cycle.loopBackLabel'), active.loopBack) : null)
          : h('p', null, t('cycle.journalEmpty')))),

    h('details', { className: 'gwp-cyc-loop' },
      h('summary', null, h(Icon, { name: 'chevronRight', size: 11 }), t('cycle.loopTitle')),
      h('p', { className: 'gwp-cyc-loop-hint' }, cycle.loopHint || t('cycle.loopHint')),
      loopBackBeats.length > 0
        ? h('ul', { className: 'gwp-cyc-loop-list' },
          loopBackBeats.map((beat) => h('li', { key: beat.id },
            h('strong', null, beat.short || beat.title),
            h('span', null, beat.loopBack))))
        : null),

    events.length === 0
      ? h('p', { className: 'gwp-cyc-empty' }, t('cycle.emptyShort'))
      : h('details', { className: 'gwp-cyc-journal' },
        h('summary', { className: 'gwp-cyc-jsum' },
          h(Icon, { name: 'clock', size: 11 }),
          h('span', { className: 'gwp-cyc-jtitle' }, t('cycle.recordTitle')),
          h('span', { className: 'gwp-cyc-jcount' }, String(events.length)),
          h(Icon, { name: 'chevronDown', size: 11, className: 'gwp-cyc-jchev' })),
        h('div', { className: 'gwp-cyc-jbody' },
          events.length > shown.length ? h('span', { className: 'gwp-cyc-jmore' }, tf(t, 'cycle.showingRecent', { shown: String(shown.length) })) : null,
          shown.map((event) => {
            const tone = eventTone(event)
            const tags = [
              ...(Array.isArray(event.requirementIds) ? event.requirementIds : []),
              ...(event.workOrderId ? [event.workOrderId] : []),
            ]
            const detail = String(event.detail || '').trim()
            const hasBody = Boolean(detail || tags.length > 0)
            return h('details', { key: event.id, className: `gwp-cyc-ev is-${tone}` },
              h('summary', { className: 'gwp-cyc-evsum' },
                h('span', { className: 'gwp-cyc-evdot', 'aria-hidden': 'true' }),
                h('span', { className: 'gwp-cyc-evtitle' }, event.title),
                h('span', { className: 'gwp-cyc-evdate', title: event.at ? formatDate(event.at) : undefined }, event.at ? shortMoment(event.at) : '')),
              hasBody
                ? h('div', { className: 'gwp-cyc-evbody' },
                  detail ? h('p', null, detail) : null,
                  tags.length > 0
                    ? h('div', { className: 'gwp-cyc-evtags' },
                      tags.map((tag) => h('span', { key: tag, className: `gwp-cyc-evtag${tone === 'warn' ? ' is-warn' : ''}` }, tag)))
                    : null,
                  event.at ? h('span', { className: 'gwp-cyc-evfull' }, formatDate(event.at)) : null)
                : null)
          }))))
}