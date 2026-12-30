/** Mission Control hero: SVG progress ring, one-line brief, connected 7-stage route. */

import { React, h } from '../runtime'
import { tf } from '../helpers'
import { Icon } from './icons'
import type { StageView } from '../../shared/contract'

type Translate = (key: string, vars?: Record<string, string>) => string

export interface MissionHeroProps {
  stages: StageView[]
  current: StageView | null
  currentIndex: number
  isDone: boolean
  studio: boolean
  stageTitle: (stage: StageView) => string
  stageTagline: (stage: StageView) => string
  stageShort: (stage: StageView) => string
  t: Translate
}

export function MissionHero({
  stages, current, currentIndex, isDone, studio, stageTitle, stageTagline, stageShort, t,
}: MissionHeroProps) {
  const total = stages.length || 1
  const passedCount = stages.filter((stage) => stage.status === 'passed').length
  const pct = isDone ? 100 : Math.max(0, Math.min(100, Math.round(((passedCount + (current ? 0.5 : 0)) / total) * 100)))
  const number = isDone ? `${total}/${total}` : current ? `${currentIndex + 1}/${total}` : `0/${total}`
  const title = isDone ? t('progress.doneTitle') : current ? stageTitle(current) : t('progress.now')
  const summary = isDone
    ? t('progress.doneDetail')
    : current
      ? ((studio ? stageTagline(current) : current.summary) || stageTagline(current) || '')
      : ''
  // Long copy lives in the folded stage note; never repeat the lead line there.
  const moreTagline = current && stageTagline(current) !== summary ? stageTagline(current) : ''
  const moreSummary = current && current.summary && current.summary !== summary && current.summary !== moreTagline ? current.summary : ''

  return h('section', {
    className: `gwp-now${isDone ? ' is-done' : ''}`,
    'aria-label': t('progress.now'),
    'data-index': current ? String(currentIndex + 1).padStart(2, '0') : undefined,
  },
  h('div', { className: 'gwp-hero-main' },
    h('div', {
      className: 'gwp-hero-ring',
      role: 'img',
      'aria-label': isDone
        ? tf(t, 'progress.ringDoneAria', { total: String(total) })
        : tf(t, 'progress.ringAria', { current: String(Math.max(currentIndex + 1, 0)), total: String(total) }),
    },
      h('svg', { className: 'gwp-ring-svg', viewBox: '0 0 120 120', 'aria-hidden': true, focusable: 'false' },
        h('defs', null,
          h('linearGradient', { id: 'gwp-ring-grad', x1: '0%', y1: '0%', x2: '100%', y2: '100%' },
            h('stop', { offset: '0%', stopColor: 'var(--gwp-violet)' }),
            h('stop', { offset: '55%', stopColor: 'var(--gwp-cyan)' }),
            h('stop', { offset: '100%', stopColor: isDone ? 'var(--gwp-mint)' : '#7b6cf2' }))),
        h('circle', { className: 'gwp-ring-track', cx: 60, cy: 60, r: 50 }),
        h('circle', {
          className: 'gwp-ring-fill', cx: 60, cy: 60, r: 50,
          transform: 'rotate(-90 60 60)', pathLength: 100,
          strokeDasharray: `${pct} 100`, strokeLinecap: 'round',
        })),
      h('span', { className: 'gwp-ring-center' },
        h('b', null, number),
        h('span', null, isDone ? t('progress.ringDone') : t('progress.ringNow')))),
    h('div', { className: 'gwp-hero-copy' },
      h('div', { className: 'gwp-hero-meta' },
        h('span', { className: `gwp-step${isDone ? ' is-done' : ''}` },
          isDone ? h(Icon, { name: 'check', size: 9 }) : null,
          tf(t, 'progress.stepOf', { current: String(isDone ? total : Math.max(currentIndex + 1, 0)), total: String(total) })),
        current
          ? h('span', { className: 'gwp-phase', title: `${current.phase} · ${stageTitle(current)}` }, `${current.phase} · ${stageTitle(current)}`)
          : null,
        isDone
          ? h('span', { className: 'gwp-hero-donechip' }, h(Icon, { name: 'check', size: 9 }), t('progress.allPassed'))
          : null),
      h('h3', { className: 'gwp-now-title' }, title),
      summary ? h('p', { className: 'gwp-now-summary' }, summary) : null,
      current && (moreTagline || moreSummary)
        ? h('details', { className: 'gwp-hero-more' },
          h('summary', null, h(Icon, { name: 'chevronRight', size: 10, className: 'gwp-chevron' }), t('progress.stageNote')),
          moreTagline ? h('p', null, moreTagline) : null,
          moreSummary ? h('p', null, moreSummary) : null)
        : null)),

  h('ol', { className: 'gwp-track' },
    stages.map((stage, index) => {
      const passed = stage.status === 'passed'
      const active = !isDone && index === currentIndex
      return h('li', {
        key: stage.id,
        className: `gwp-track-item${passed ? ' is-passed' : ''}${active ? ' is-current' : ''}${!passed && !active ? ' is-future' : ''}`,
        'aria-current': active ? 'step' : undefined,
        title: `${stage.id} ${stageTitle(stage)} — ${stageTagline(stage)}`,
      },
      h('span', { className: 'gwp-track-dot', 'aria-hidden': 'true' },
        passed ? h(Icon, { name: 'check', size: 12 }) : active ? h('span', { className: 'gwp-track-pulse' }) : h(Icon, { name: 'lock', size: 9 })),
      h('span', { className: 'gwp-track-label' }, stageShort(stage)))
    })),

  h('details', { className: 'gwp-route' },
    h('summary', null, h(Icon, { name: 'chevronRight', size: 11, className: 'gwp-chevron' }), t('progress.roadmap')),
    h('div', { className: 'gwp-route-list' },
      stages.map((stage, index) => {
        const passed = stage.status === 'passed'
        const active = !isDone && index === currentIndex
        return h('div', {
          key: stage.id,
          className: `gwp-route-row${passed ? ' is-passed' : ''}${active ? ' is-current' : ''}`,
        },
        h('span', { className: 'gwp-route-mark' }, passed ? h(Icon, { name: 'check', size: 10 }) : String(index + 1)),
        h('span', { className: 'gwp-route-copy' },
          h('span', { className: 'gwp-route-name' }, `${stage.id} ${stageTitle(stage)}`),
          active ? h('span', { className: 'gwp-route-current' }, t('progress.now')) : null,
          h('span', { className: 'gwp-route-desc' }, stageTagline(stage))))
      }))))
}