/** Beginner game production board: 8-step journey hero, project-specific domains and user-owned feature decisions. */

import { React, h, useState } from '../runtime'
import { request } from '../api'
import { formatDate, tf } from '../helpers'
import { Icon } from './icons'
import type {
  FeaturePacket, FeatureStatus, JourneyStepView, ProductionDomainId, ProductionDomainView,
  ProductionNextAction, ProductionSummary, ProductionView, ProjectView, RequirementItem,
} from '../../shared/contract'

type Translate = (key: string, vars?: Record<string, string>) => string
type Decision = 'approve_design' | 'request_design_change' | 'accept' | 'rework' | 'redesign'
type NoteAction = 'request_design_change' | 'rework' | 'redesign'

const STATUS_ICON: Record<FeatureStatus, string> = {
  designing: 'edit',
  design_review: 'target',
  ready: 'flag',
  building: 'play',
  rework: 'rotate',
  playtest: 'gamepad',
  accepted: 'check',
  parked: 'clock',
}

const STATUS_ORDER: Record<FeatureStatus, number> = {
  playtest: 0,
  design_review: 0,
  rework: 1,
  building: 2,
  ready: 3,
  designing: 4,
  accepted: 5,
  parked: 6,
}

const PRIO_ORDER: Record<string, number> = { P0: 0, P1: 1, P2: 2 }

/** Stable accent tone for an AI-proposed custom domain id (built-in legacy ids keep their own palette). */
function domainTone(id: string): number {
  let hash = 0
  for (let index = 0; index < id.length; index += 1) hash = ((hash * 31) + id.charCodeAt(index)) >>> 0
  return hash % 7
}

const NOTE_LABEL: Record<NoteAction, string> = {
  request_design_change: 'prod.note_for_request_design_change',
  rework: 'prod.note_for_rework',
  redesign: 'prod.note_for_redesign',
}

const NOTE_SUBMIT: Record<NoteAction, string> = {
  request_design_change: 'prod.submit_for_request_design_change',
  rework: 'prod.submit_for_rework',
  redesign: 'prod.submit_for_redesign',
}

function stepStateKey(state: JourneyStepView['state']): string {
  return state === 'done' ? 'prod.journeyDone' : state === 'current' ? 'prod.journeyCurrent' : 'prod.journeyPending'
}

/** Hero: SVG route ring, current milestone brief and the connected 8-step game journey. */
export function ProductionHero({ production, t }: { production: ProductionView; t: Translate }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const journey = production.journey || []
  const total = journey.length
  const done = journey.filter((step) => step.state === 'done').length
  const current = journey.find((step) => step.state === 'current')
    || journey.find((step) => step.state === 'pending')
    || journey[total - 1]
    || null
  const allDone = total > 0 && done >= total
  const curIdx = current ? (current.index || journey.indexOf(current) + 1) : total
  const pct = total > 0 ? Math.max(0, Math.min(100, Math.round(((done + (allDone ? 0 : 0.5)) / total) * 100))) : 0
  const openStep = openId ? journey.find((step) => step.id === openId) || null : null

  const ring = h('div', {
    className: 'gwp-hero-ring gwp-jhero-ring',
    role: 'img',
    'aria-label': tf(t, 'prod.journeyAria', { done: String(done), total: String(total) }),
  },
  h('svg', { className: 'gwp-ring-svg', viewBox: '0 0 120 120', 'aria-hidden': true, focusable: 'false' },
    h('defs', null,
      h('linearGradient', { id: 'gwp-prod-ring-grad', x1: '0%', y1: '0%', x2: '100%', y2: '100%' },
        h('stop', { offset: '0%', stopColor: 'var(--gwp-violet)' }),
        h('stop', { offset: '55%', stopColor: 'var(--gwp-cyan)' }),
        h('stop', { offset: '100%', stopColor: allDone ? 'var(--gwp-mint)' : '#7b6cf2' }))),
    h('circle', { className: 'gwp-ring-track', cx: 60, cy: 60, r: 50 }),
    h('circle', {
      className: 'gwp-ring-fill gwp-jhero-fill', cx: 60, cy: 60, r: 50,
      pathLength: 100, strokeDasharray: `${pct} 100`, transform: 'rotate(-90 60 60)',
    })),
  h('div', { className: 'gwp-ring-center' },
    h('strong', { className: 'gwp-ring-number' }, `${done}/${total}`),
    h('span', { className: 'gwp-ring-label' }, t('prod.journeyRingCenter'))))

  return h('section', {
    className: `gwp-now gwp-jhero${allDone ? ' is-done' : ''}`,
    'aria-label': t('prod.journeyTitle'),
    'data-prod-hero': 'true',
  },
  h('div', { className: 'gwp-hero-main' },
    ring,
    h('div', { className: 'gwp-hero-copy' },
      h('div', { className: 'gwp-hero-kicker' },
        h('span', { className: 'gwp-jhero-pill' }, h(Icon, { name: 'gamepad', size: 11 }), t('prod.journeyTitle')),
        h('span', { className: 'gwp-jhero-stepno' }, tf(t, 'prod.journeyKicker', { index: String(curIdx), total: String(total) }))),
      h('h3', { className: 'gwp-now-title gwp-jhero-title' }, allDone ? t('prod.journeyAllDone') : current ? current.title : t('prod.journeyTitle')),
      h('p', { className: 'gwp-now-summary gwp-jhero-sum' }, allDone ? t('prod.journeyAllDoneSub') : current ? current.purpose : ''),
      h('p', { className: 'gwp-jhero-hint' }, h(Icon, { name: 'target', size: 10 }), t('prod.journeyTapHint')))),
  h('ol', { className: 'gwp-jtrack', 'aria-label': t('prod.journeyTitle') },
    journey.map((step, index) => {
      const label = tf(t, 'prod.journeyStepAria', { index: String(step.index || index + 1), title: step.title, state: t(stepStateKey(step.state)) })
      const active = openId === step.id
      return h('li', { key: step.id, className: `gwp-jstep is-${step.state}${active ? ' is-open' : ''}` },
        h('button', {
          type: 'button',
          className: 'gwp-jstep-btn',
          'aria-label': label,
          'aria-expanded': active,
          title: `${step.title} · ${step.purpose}`,
          onClick: () => setOpenId(active ? null : step.id),
        },
        h('span', { className: 'gwp-jstep-dot' },
          step.state === 'done' ? h(Icon, { name: 'check', size: 11 })
            : step.state === 'current' ? h(Icon, { name: 'sparkles', size: 10 })
              : h('span', { className: 'gwp-jstep-no' }, String(step.index || index + 1))),
        h('span', { className: 'gwp-jstep-label' }, step.short || step.title)))
    })),
  openStep
    ? h('div', { className: 'gwp-jdetail', role: 'region', 'aria-label': openStep.title },
      h('div', { className: 'gwp-jdetail-head' },
        h('span', { className: 'gwp-jdetail-no' }, tf(t, 'prod.journeyStep', { index: String(openStep.index || 1) })),
        h('strong', { className: 'gwp-jdetail-title' }, openStep.title),
        h('span', { className: `gwp-jdetail-state is-${openStep.state}` }, t(stepStateKey(openStep.state))),
        h('button', {
          type: 'button', className: 'gwp-jdetail-close', 'aria-label': t('prod.journeyClose'), title: t('prod.journeyClose'),
          onClick: () => setOpenId(null),
        }, h(Icon, { name: 'x', size: 12 }))),
      h('p', { className: 'gwp-jdetail-purpose' }, openStep.purpose),
      openStep.beginnerTip
        ? h('p', { className: 'gwp-jdetail-tip' },
          h(Icon, { name: 'sparkles', size: 11 }),
          h('span', null, h('em', { className: 'gwp-jdetail-tiplabel' }, t('prod.journeyTip')), openStep.beginnerTip))
        : null,
      openStep.deliverables?.length
        ? h('div', { className: 'gwp-jdetail-deliver' },
          h('span', { className: 'gwp-jdetail-sublabel' }, t('prod.journeyDeliver')),
          h('div', { className: 'gwp-jdetail-chips' }, openStep.deliverables.map((item, index) => h('span', { key: index, className: 'gwp-jdetail-chip' }, item))))
        : null)
    : null)
}

interface NoticeView {
  kind: 'success' | 'error'
  text: string
}

function deriveSummary(features: FeaturePacket[]): ProductionSummary {
  const count = (status: FeatureStatus) => features.filter((feature) => feature.status === status).length
  const total = features.length
  const accepted = count('accepted')
  return {
    total,
    accepted,
    designing: count('designing'),
    designReview: count('design_review'),
    ready: count('ready'),
    building: count('building'),
    rework: count('rework'),
    playtest: count('playtest'),
    parked: count('parked'),
    percent: total > 0 ? Math.round((accepted / total) * 100) : 0,
  }
}

function defaultDomainOf(domains: ProductionDomainView[], features: FeaturePacket[]): ProductionDomainView | null {
  const waiting = (id: string) => features.some((feature) => feature.domain === id && (feature.status === 'design_review' || feature.status === 'playtest'))
  return domains.find((domain) => domain.active > 0 || waiting(domain.id))
    || domains.find((domain) => domain.plan?.applicable)
    || domains[0]
    || null
}

/** Main production board. It never makes an owner decision on its own: every write is a click. */
export function ProductionBoard({
  production, project, currentStageId, onProject, reload, t,
}: {
  production: ProductionView
  project: ProjectView
  currentStageId?: string
  onProject?: (project: ProjectView) => void
  reload?: () => void
  t: Translate
}) {
  const [pickedDomain, setPickedDomain] = useState<ProductionDomainId | null>(null)
  const [scope, setScope] = useState<'domain' | 'all'>('domain')
  const [openFeature, setOpenFeature] = useState<Record<string, boolean>>({})
  const [ask, setAsk] = useState<{ id: string; action: NoteAction } | null>(null)
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<{ id: string; decision: Decision } | null>(null)
  const [error, setError] = useState<{ id: string; text: string } | null>(null)
  const [notice, setNotice] = useState<NoticeView | null>(null)

  const features: FeaturePacket[] = production.features || []
  const domains: ProductionDomainView[] = production.domains || []
  // Up to seven domains share one row; larger sets use two balanced rows.
  // Narrow screens override this with an auto-fit grid.
  const domainColumns = Math.min(7, domains.length <= 7 ? domains.length : Math.ceil(domains.length / 2))
  const summary: ProductionSummary = production.summary || deriveSummary(features)
  const nextAction: ProductionNextAction | undefined = production.nextAction
  const requirements: RequirementItem[] = project.requirements || []
  const reqMap = new Map(requirements.map((item) => [item.id, item]))
  const pending = features
    .filter((feature) => feature.status === 'design_review' || feature.status === 'playtest')
    .sort((a, b) => (STATUS_ORDER[a.status] - STATUS_ORDER[b.status]) || (PRIO_ORDER[a.priority] - PRIO_ORDER[b.priority]) || a.id.localeCompare(b.id))
  const pendingCount = pending.length
  const selected = (pickedDomain ? domains.find((domain) => domain.id === pickedDomain) : null) || defaultDomainOf(domains, features)
  const selectedId = selected?.id
  const scopedAll = scope === 'all' ? features : features.filter((feature) => feature.domain === selectedId)
  const sorted = (items: FeaturePacket[]) => [...items].sort((a, b) =>
    (STATUS_ORDER[a.status] - STATUS_ORDER[b.status]) || (PRIO_ORDER[a.priority] - PRIO_ORDER[b.priority]) || a.id.localeCompare(b.id))
  const activeFeatures = sorted(scopedAll.filter((feature) => feature.status !== 'accepted' && feature.status !== 'parked'))
  const acceptedFeatures = sorted(scopedAll.filter((feature) => feature.status === 'accepted'))
  const parkedFeatures = sorted(scopedAll.filter((feature) => feature.status === 'parked'))
  const domainShort = (id: string) => domains.find((domain) => domain.id === id)?.short || id
  const percent = Math.max(0, Math.min(100, Number(summary.percent) || 0))

  function selectDomain(id: ProductionDomainId) {
    setPickedDomain(id)
    setAsk(null)
    setError(null)
  }

  function toggleFeature(id: string) {
    // Once the user interacts with a feature, keep their domain pinned so a
    // polled/status update cannot silently jump the board to another domain.
    const feature = features.find((item) => item.id === id)
    if (feature) setPickedDomain(feature.domain)
    setOpenFeature((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  function focusFeature(id: string) {
    const feature = features.find((item) => item.id === id)
    if (!feature) return
    setPickedDomain(feature.domain)
    setScope('domain')
    setOpenFeature((prev) => ({ ...prev, [id]: true }))
    setAsk(null)
    setError(null)
  }

  function openAsk(id: string, action: NoteAction) {
    const feature = features.find((item) => item.id === id)
    if (feature) setPickedDomain(feature.domain)
    setAsk({ id, action })
    setError(null)
    setNotice(null)
    setOpenFeature((prev) => ({ ...prev, [id]: true }))
  }

  async function sendDecision(feature: FeaturePacket, decision: Decision, note?: string) {
    const needsNote = decision === 'request_design_change' || decision === 'rework' || decision === 'redesign'
    const trimmed = (note || '').trim()
    if (needsNote) {
      if (trimmed.length === 0) {
        const text = t('prod.noteRequired')
        setError({ id: feature.id, text })
        setNotice({ kind: 'error', text })
        return
      }
      if (trimmed.length < 2) {
        const text = t('prod.noteTooShort')
        setError({ id: feature.id, text })
        setNotice({ kind: 'error', text })
        return
      }
    }
    if (busy) return
    setPickedDomain(feature.domain)
    setBusy({ id: feature.id, decision })
    setError(null)
    setNotice(null)
    try {
      const result = await request<{ project?: ProjectView; message?: string }>({
        action: 'featureDecision',
        path: project.path,
        id: feature.id,
        decision,
        ...(needsNote ? { note: trimmed } : {}),
      })
      if (result?.project) {
        if (onProject) onProject(result.project)
        else if (reload) reload()
      } else if (reload) {
        reload()
      }
      setNotice({ kind: 'success', text: result?.message || t('prod.savedDefault') })
      if (needsNote) {
        setNotes((prev) => {
          const next = { ...prev }
          delete next[`${feature.id}:${decision}`]
          return next
        })
      }
      setAsk((prev) => (prev && prev.id === feature.id ? null : prev))
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      setError({ id: feature.id, text: message })
      setNotice({ kind: 'error', text: tf(t, 'prod.errorPrefix', { message }) })
    } finally {
      setBusy(null)
    }
  }

  function decisionBlock(feature: FeaturePacket) {
    const reviewable = feature.status === 'design_review' || feature.status === 'playtest'
    if (!reviewable) return null
    const myAsk = ask && ask.id === feature.id ? ask : null
    const myError = error && error.id === feature.id ? error : null
    const isBusy = Boolean(busy && busy.id === feature.id)
    const invite = feature.status === 'design_review' ? t('prod.designQuestion') : t('prod.playtestQuestion')

    if (myAsk) {
      const noteKey = `${feature.id}:${myAsk.action}`
      const value = notes[noteKey] || ''
      const submit = () => {
        if (value.trim().length === 0) {
          const text = t('prod.noteRequired')
          setError({ id: feature.id, text })
          setNotice({ kind: 'error', text })
          return
        }
        if (value.trim().length < 2) {
          const text = t('prod.noteTooShort')
          setError({ id: feature.id, text })
          setNotice({ kind: 'error', text })
          return
        }
        void sendDecision(feature, myAsk.action, value)
      }
      return h('div', { className: `gwp-feat-decide is-${feature.status} is-form` },
        h('div', { className: 'gwp-feat-noteform' },
          h('label', { className: 'gwp-feat-notelabel', htmlFor: `gwp-feat-note-${feature.id}` },
            h('span', null, t(NOTE_LABEL[myAsk.action])),
            h('em', { className: 'gwp-feat-required' }, '*')),
          h('textarea', {
            id: `gwp-feat-note-${feature.id}`,
            className: 'gwp-feat-textarea',
            rows: 2,
            value,
            placeholder: t('prod.notePlaceholder'),
            'aria-label': t(NOTE_LABEL[myAsk.action]),
            'aria-invalid': myError ? 'true' : undefined,
            disabled: Boolean(busy),
            onInput: (event: any) => {
              const nextValue = event?.target?.value ?? ''
              setNotes((prev) => ({ ...prev, [noteKey]: nextValue }))
              if (error && error.id === feature.id) setError(null)
            },
          }),
          myError ? h('div', { className: 'gwp-feat-error', role: 'alert' }, myError.text) : null,
          h('div', { className: 'gwp-feat-actions' },
            h('button', {
              type: 'button',
              className: 'gwp-decide-btn is-primary',
              disabled: Boolean(busy),
              'aria-busy': isBusy ? 'true' : undefined,
              onClick: submit,
            }, isBusy
              ? h(React.Fragment, null, h('span', { className: 'gwp-btn-spinner', 'aria-hidden': true }), t('prod.submitBusy'))
              : t(NOTE_SUBMIT[myAsk.action])),
            h('button', {
              type: 'button',
              className: 'gwp-decide-btn is-quiet',
              disabled: Boolean(busy),
              onClick: () => {
                setAsk(null)
                if (error && error.id === feature.id) setError(null)
              },
            }, t('prod.cancel')))))
    }

    const primaryDecision: Decision = feature.status === 'design_review' ? 'approve_design' : 'accept'
    const primaryLabel = feature.status === 'design_review' ? t('prod.approveDesign') : t('prod.accept')
    const primaryBusy = Boolean(busy && busy.id === feature.id && busy.decision === primaryDecision)
    return h('div', { className: `gwp-feat-decide is-${feature.status}` },
      h('div', { className: 'gwp-feat-ask' },
        h(Icon, { name: feature.status === 'design_review' ? 'edit' : 'gamepad', size: 11 }),
        h('span', null, invite)),
      h('div', { className: 'gwp-feat-actions' },
        h('button', {
          type: 'button',
          className: 'gwp-decide-btn is-primary',
          disabled: Boolean(busy),
          'aria-busy': primaryBusy ? 'true' : undefined,
          onClick: () => { void sendDecision(feature, primaryDecision) },
        }, primaryBusy
          ? h(React.Fragment, null, h('span', { className: 'gwp-btn-spinner', 'aria-hidden': true }), t('prod.submitBusy'))
          : primaryLabel),
        feature.status === 'design_review'
          ? h('button', {
            type: 'button', className: 'gwp-decide-btn is-secondary', disabled: Boolean(busy),
            onClick: () => openAsk(feature.id, 'request_design_change'),
          }, h(Icon, { name: 'edit', size: 11 }), t('prod.requestDesignChange'))
          : h(React.Fragment, null,
            h('button', {
              type: 'button', className: 'gwp-decide-btn is-secondary', disabled: Boolean(busy),
              title: t('prod.reworkTitle'),
              onClick: () => openAsk(feature.id, 'rework'),
            }, h(Icon, { name: 'rotate', size: 11 }), t('prod.rework')),
            h('button', {
              type: 'button', className: 'gwp-decide-btn is-quiet', disabled: Boolean(busy),
              title: t('prod.redesignTitle'),
              onClick: () => openAsk(feature.id, 'redesign'),
            }, h(Icon, { name: 'refresh', size: 11 }), t('prod.redesign')))))
  }

  function featureCard(feature: FeaturePacket) {
    const isOpen = Boolean(openFeature[feature.id])
    const rows: Array<{ key: string; label: string; text: string }> = [
      ['rules', 'prod.field.rules'],
      ['content', 'prod.field.content'],
      ['uiFlow', 'prod.field.uiFlow'],
      ['technical', 'prod.field.technical'],
      ['artNeeds', 'prod.field.artNeeds'],
      ['acceptance', 'prod.field.acceptance'],
      ['playtestSteps', 'prod.field.playtestSteps'],
      ['outOfScope', 'prod.field.outOfScope'],
      ['dependencies', 'prod.field.dependencies'],
      ['notes', 'prod.field.notes'],
    ].map(([key, label]) => ({ key, label, text: String((feature as unknown as Record<string, unknown>)[key] ?? '').trim() }))
      .filter((row) => row.text.length > 0)
    const delivery = feature.delivery
    const links: any[] = []
    if (feature.requirementIds?.length) {
      links.push(h('div', { key: 'reqs', className: 'gwp-feat-linkgroup' },
        h('span', { className: 'gwp-feat-linklabel' }, t('prod.field.requirements')),
        h('div', { className: 'gwp-feat-reqs' }, feature.requirementIds.map((id) => {
          const requirement = reqMap.get(id)
          return h('span', { key: id, className: 'gwp-feat-req', title: requirement ? `${id} · ${requirement.title}` : id },
            `${id}${requirement ? ` · ${requirement.title}` : ''}`)
        }))))
    }
    if (feature.workOrderId) {
      links.push(h('div', { key: 'wo', className: 'gwp-feat-linkgroup' },
        h('span', { className: 'gwp-feat-linklabel' }, t('prod.field.workOrder')),
        h('span', { className: 'gwp-feat-wo' }, h(Icon, { name: 'file', size: 10 }), feature.workOrderId)))
    }
    const meta: any[] = []
    if (feature.designApprovedAt) meta.push(h('span', { key: 'approved', className: 'gwp-feat-date' }, tf(t, 'prod.designApprovedAt', { date: formatDate(feature.designApprovedAt) })))
    if (feature.acceptedAt) meta.push(h('span', { key: 'accepted', className: 'gwp-feat-date' }, tf(t, 'prod.acceptedAt', { date: formatDate(feature.acceptedAt) })))

    return h('article', {
      key: feature.id,
      className: `gwp-feat is-${feature.status}${isOpen ? ' is-open' : ''}`,
      'data-feature': feature.id,
    },
    h('div', { className: 'gwp-feat-top' },
      h('span', { className: `gwp-feat-prio is-${feature.priority}`, 'aria-label': tf(t, 'prod.priorityAria', { priority: feature.priority }) }, feature.priority),
      h('span', { className: 'gwp-feat-id' }, feature.id),
      h('span', { className: `gwp-feat-status is-${feature.status}` },
        h(Icon, { name: STATUS_ICON[feature.status] || 'flag', size: 10 }),
        t(`prod.status.${feature.status}`)),
      h('span', { className: `gwp-feat-domain is-d-${feature.domain} is-tone-${domainTone(feature.domain)}` },
        h('i', { 'aria-hidden': 'true' }), domainShort(feature.domain)),
      feature.reworkCount > 0
        ? h('span', { className: 'gwp-feat-rework', title: feature.lastFeedback || '' }, tf(t, 'prod.reworkCount', { count: String(feature.reworkCount) }))
        : null),
    h('button', {
      type: 'button',
      className: 'gwp-feat-titlebtn',
      'aria-expanded': isOpen,
      'aria-label': tf(t, 'prod.expandAria', { id: feature.id, title: feature.title }),
      title: `${t('prod.expandHint')} · ${feature.title}`,
      onClick: () => toggleFeature(feature.id),
    },
    h('span', { className: 'gwp-feat-heading' },
      h('span', { className: 'gwp-feat-title' }, feature.title),
      h('span', { className: 'gwp-feat-result' }, feature.summary || t('prod.noSummary'))),
    h(Icon, { name: 'chevronDown', size: 14, className: 'gwp-feat-chev' })),
    decisionBlock(feature),
    isOpen
      ? h('div', { className: 'gwp-feat-body' },
        feature.experienceGoal
          ? h('div', { className: 'gwp-feat-goal' },
            h('span', { className: 'gwp-feat-goallabel' }, h(Icon, { name: 'sparkles', size: 11 }), t('prod.field.experienceGoal')),
            h('p', null, feature.experienceGoal))
          : null,
        rows.length > 0
          ? h('dl', { className: 'gwp-feat-dl' }, rows.map((row) => h('div', { key: row.key, className: `gwp-feat-row is-${row.key}` },
            h('dt', null, t(row.label)),
            h('dd', null, row.text))))
          : !feature.experienceGoal
            ? h('p', { className: 'gwp-feat-nodesign' }, t('prod.noDesignYet'))
            : null,
        links.length > 0 ? h('div', { className: 'gwp-feat-links' }, links) : null,
        delivery
          ? h('div', { className: 'gwp-feat-delivery' },
            h('div', { className: 'gwp-feat-deliverytop' },
              h('span', { className: 'gwp-feat-deliverytitle' }, h(Icon, { name: 'file', size: 11 }), t('prod.field.delivery')),
              delivery.submittedAt ? h('span', { className: 'gwp-feat-date' }, tf(t, 'prod.deliverySubmitted', { date: formatDate(delivery.submittedAt) })) : null),
            delivery.summary ? h('div', { className: 'gwp-feat-drow' }, h('span', null, t('prod.field.deliverySummary')), h('p', null, delivery.summary)) : null,
            delivery.checks ? h('div', { className: 'gwp-feat-drow' }, h('span', null, t('prod.field.deliveryChecks')), h('p', null, delivery.checks)) : null,
            delivery.files ? h('div', { className: 'gwp-feat-drow' }, h('span', null, t('prod.field.deliveryFiles')), h('p', null, delivery.files)) : null)
          : null,
        feature.lastFeedback
          ? h('div', { className: 'gwp-feat-feedbackbox' },
            h('span', { className: 'gwp-feat-fblabel' }, h(Icon, { name: 'message', size: 11 }), t('prod.feedbackLabel')),
            h('p', null, feature.lastFeedback))
          : null,
        meta.length > 0 ? h('div', { className: 'gwp-feat-meta' }, meta) : null)
      : null)
  }

  function drawer(key: string, label: string, items: FeaturePacket[], tone: 'accepted' | 'parked') {
    if (items.length === 0) return null
    return h('details', { key, className: `gwp-feat-drawer is-${tone}` },
      h('summary', { className: 'gwp-feat-drawersum' },
        h('span', { className: 'gwp-feat-drawerico' }, h(Icon, { name: tone === 'accepted' ? 'check' : 'clock', size: 12 })),
        h('span', { className: 'gwp-feat-drawerlabel' }, label),
        h('span', { className: 'gwp-feat-drawercount' }, String(items.length)),
        h(Icon, { name: 'chevronDown', size: 13, className: 'gwp-feat-drawerchev' })),
      h('div', { className: 'gwp-feat-drawerbody' }, items.map((feature) => featureCard(feature))))
  }

  const phase = currentStageId === 'G6'
    ? h('div', { className: 'gwp-prod-phase is-g6' },
      h('div', { className: 'gwp-prod-phasetop' },
        h('span', { className: 'gwp-prod-phaseico' }, h(Icon, { name: 'target', size: 13 })),
        h('strong', { className: 'gwp-prod-phasetitle' }, t('prod.g6Title')),
        h('span', { className: 'gwp-prod-phasepct' }, tf(t, 'prod.percent', { percent: String(percent) }))),
      h('div', { className: 'gwp-prod-g6bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': percent, 'aria-label': t('prod.g6Title') },
        h('span', { style: { width: `${percent}%` } })),
      h('p', { className: 'gwp-prod-g6sum' }, tf(t, 'prod.g6Summary', {
        accepted: String(summary.accepted), total: String(summary.total),
        designReview: String(summary.designReview), playtest: String(summary.playtest), percent: String(percent),
      })),
      h('p', { className: 'gwp-prod-g6after' }, h(Icon, { name: 'flag', size: 10 }), t('prod.g6After')))
    : currentStageId === 'G5'
      ? h('div', { className: 'gwp-prod-phase is-g5', title: t('prod.g5Locked') },
        h('div', { className: 'gwp-prod-phasetop' },
          h('span', { className: 'gwp-prod-phaseico' }, h(Icon, { name: 'clock', size: 13 })),
          h('strong', { className: 'gwp-prod-phasetitle' }, t('prod.g5Title'))),
        h('p', { className: 'gwp-prod-g5hint' }, t('prod.g5Hint')))
      : null

  return h('div', { className: 'gwp-prod', 'data-prod-board': 'true' },
    h('div', { className: 'gwp-prod-head' },
      h('div', { className: 'gwp-prod-headmain' },
        h('div', { className: 'gwp-prod-kicker' }, h(Icon, { name: 'gamepad', size: 12 }), t('prod.title')),
        h('p', { className: 'gwp-prod-sub' }, t('prod.sub'))),
      h('div', { className: 'gwp-prod-scorerow' },
        h('span', { className: 'gwp-prod-scorepill' }, h(Icon, { name: 'check', size: 10 }), tf(t, 'prod.percent', { percent: String(percent) })),
        h('span', { className: 'gwp-prod-hint', title: t('prod.designHint') }, h(Icon, { name: 'sparkles', size: 10 }), t('prod.designHint')))),

    phase,

    nextAction?.text
      ? h('div', { className: `gwp-prod-next is-${nextAction.kind || 'plan'}` },
        h('span', { className: 'gwp-prod-nextlabel' }, h(Icon, { name: 'arrowRight', size: 11 }), t('prod.nowLabel')),
        h('p', { className: 'gwp-prod-nexttext', 'data-kind': nextAction.kind }, nextAction.text),
        nextAction.featureId && features.some((feature) => feature.id === nextAction.featureId)
          ? h('button', {
            type: 'button', className: 'gwp-prod-jump',
            title: t('prod.nextFeature'),
            'aria-label': tf(t, 'prod.jumpAria', { id: nextAction.featureId }),
            onClick: () => focusFeature(nextAction.featureId as string),
          }, h(Icon, { name: 'target', size: 11 }), t('prod.nextFeature'))
          : null)
      : null,

    pendingCount > 0
      ? h('div', { className: 'gwp-prod-pending', 'aria-label': tf(t, 'prod.pendingTitle', { count: String(pendingCount) }) },
        h('div', { className: 'gwp-prod-pendinglabel' },
          h(Icon, { name: 'target', size: 11 }),
          h('span', null, tf(t, 'prod.pendingTitle', { count: String(pendingCount) })),
          h('span', { className: 'gwp-prod-pendinghint' }, t('prod.pendingHint'))),
        h('div', { className: 'gwp-prod-pendingchips' }, pending.map((feature) => h('button', {
          key: feature.id, type: 'button',
          className: `gwp-prod-pendingchip is-${feature.status}`,
          title: `${feature.title} · ${feature.summary || t('prod.pendingHint')}`,
          onClick: () => focusFeature(feature.id),
        },
        h(Icon, { name: STATUS_ICON[feature.status] || 'target', size: 10 }),
        h('span', { className: 'gwp-prod-pendingid' }, feature.id),
        h('span', { className: 'gwp-prod-pendingtitle' }, feature.title)))))
      : null,

    notice ? h('div', { className: `gwp-notice gwp-prod-notice is-${notice.kind}`, role: notice.kind === 'error' ? 'alert' : 'status' }, notice.text) : null,

    domains.length > 0
      ? h('div', { className: 'gwp-prod-section gwp-prod-domsec' },
        h('div', { className: 'gwp-prod-sechead' },
          h('div', { className: 'gwp-prod-seclabel' },
            h('h4', { className: 'gwp-prod-sectitle' }, h(Icon, { name: 'list', size: 12 }), t('prod.domainsTitle')),
            h('span', { className: 'gwp-prod-seccount' }, tf(t, 'prod.domainsCount', { count: String(domains.length) })))),
        production.domainAnalysis
          ? h('p', { className: 'gwp-prod-basis', title: production.domainAnalysis },
            h('strong', null, t('prod.domainBasis')), ' ', production.domainAnalysis)
          : null,
        h('div', {
          className: 'gwp-prod-domains', role: 'tablist',
          'aria-label': tf(t, 'prod.domainsAria', { count: String(domains.length) }),
          style: { '--gwp-domain-cols': String(domainColumns) },
        },
          domains.map((domain) => {
            const domainPending = pending.filter((feature) => feature.domain === domain.id).length
            const domainPct = domain.total > 0 ? Math.round((domain.accepted / domain.total) * 100) : 0
            const isSelected = selected?.id === domain.id
            return h('button', {
              key: domain.id,
              type: 'button',
              role: 'tab',
              id: `gwp-prod-tab-${domain.id}`,
              'aria-selected': isSelected,
              'aria-controls': 'gwp-prod-domainpanel',
              className: `gwp-domain is-d-${domain.id} is-tone-${domainTone(domain.id)}${isSelected ? ' is-selected' : ''}${domain.plan && !domain.plan.applicable ? ' is-na' : ''}`,
              title: `${domain.title} · ${domain.question}`,
              'aria-label': tf(t, 'prod.domainAria', {
                title: domain.title, total: String(domain.total), accepted: String(domain.accepted), active: String(domain.active),
              }),
              onClick: () => selectDomain(domain.id),
            },
            h('span', { className: 'gwp-domain-top' },
              h('span', { className: 'gwp-domain-ico' }, h(Icon, { name: domain.icon || 'flag', size: 14 })),
              h('span', { className: 'gwp-domain-name' }, domain.short || domain.title),
              domainPending > 0 ? h('span', { className: 'gwp-domain-dot', title: tf(t, 'prod.domainPendingCount', { count: String(domainPending) }) }, String(domainPending)) : null),
            h('span', { className: 'gwp-domain-meta' },
              h('span', { className: 'gwp-domain-ratio' }, `${domain.accepted}/${domain.total}`),
              h('span', { className: 'gwp-domain-active' }, domain.active > 0
                ? tf(t, 'prod.domainActiveCount', { active: String(domain.active) })
                : domain.total > 0 ? tf(t, 'prod.domainAcceptedCount', { accepted: String(domain.accepted) }) : '—')),
            h('span', { className: 'gwp-domain-prog', 'aria-hidden': 'true' }, h('span', { style: { width: `${domainPct}%` } })))
          })),
        selected
          ? h('div', { className: `gwp-domain-panel is-d-${selected.id} is-tone-${domainTone(selected.id)}`, id: 'gwp-prod-domainpanel', role: 'tabpanel', 'aria-labelledby': `gwp-prod-tab-${selected.id}` },
            h('div', { className: 'gwp-domain-phead' },
              h('span', { className: 'gwp-domain-pico' }, h(Icon, { name: selected.icon || 'flag', size: 16 })),
              h('div', { className: 'gwp-domain-ptitlewrap' },
                h('strong', { className: 'gwp-domain-ptitle' }, selected.title),
                h('span', { className: `gwp-domain-app${selected.plan && !selected.plan.applicable ? ' is-na' : ''}` },
                  selected.plan && !selected.plan.applicable ? t('prod.domainNa') : t('prod.domainApplicable'))),
              h('span', { className: 'gwp-domain-pcount' }, tf(t, 'prod.featureUnit', { count: String(selected.total) }))),
            h('p', { className: 'gwp-domain-q' }, selected.question),
            h('div', { className: 'gwp-domain-plan' },
              h('span', { className: 'gwp-domain-planlabel' }, t('prod.domainPlan')),
              h('p', { className: 'gwp-domain-plantext' }, selected.plan?.note || t('prod.domainNoPlan'))),
            h('details', { className: 'gwp-domain-more' },
              h('summary', { className: 'gwp-domain-moresum' },
                h(Icon, { name: 'book', size: 11 }),
                h('span', null, t('prod.domainMore')),
                h(Icon, { name: 'chevronDown', size: 12, className: 'gwp-domain-chev' })),
              h('div', { className: 'gwp-domain-morebody' },
                selected.description ? h('p', { className: 'gwp-domain-desc' }, selected.description) : null,
                h('div', { className: 'gwp-domain-collist' },
                  h('span', { className: 'gwp-domain-coltitle' }, t('prod.domainDeliver')),
                  h('ul', null, (selected.deliverables || []).map((item, index) => h('li', { key: index }, item)))),
                (selected.promptPoints || []).length > 0
                  ? h('div', { className: 'gwp-domain-collist' },
                    h('span', { className: 'gwp-domain-coltitle' }, t('prod.domainPoints')),
                    h('ul', null, (selected.promptPoints || []).map((item, index) => h('li', { key: index }, item))))
                  : null)))
          : null)
      : h('div', { className: 'gwp-prod-empty is-nodomains' }, h(Icon, { name: 'sparkles', size: 13 }), t('prod.noDomains')),

    h('div', { className: 'gwp-prod-section gwp-prod-features' },
      h('div', { className: 'gwp-prod-sechead' },
        h('div', { className: 'gwp-prod-seclabel' },
          h('h4', { className: 'gwp-prod-sectitle' }, h(Icon, { name: 'flag', size: 12 }), t('prod.featuresTitle')),
          h('span', { className: 'gwp-prod-seccount' }, tf(t, 'prod.featureUnit', { count: String(scopedAll.length) }))),
        h('div', { className: 'gwp-prod-scope', role: 'group', 'aria-label': t('prod.scopeAria') },
          h('button', {
            type: 'button', className: `gwp-prod-scopebtn${scope === 'domain' ? ' is-on' : ''}`, 'aria-pressed': scope === 'domain',
            onClick: () => setScope('domain'),
          }, h(Icon, { name: 'target', size: 10 }), t('prod.scopeDomain')),
          h('button', {
            type: 'button', className: `gwp-prod-scopebtn${scope === 'all' ? ' is-on' : ''}`, 'aria-pressed': scope === 'all',
            onClick: () => setScope('all'),
          }, h(Icon, { name: 'list', size: 10 }), t('prod.scopeAll')))),

      scopedAll.length === 0
        ? h('div', { className: 'gwp-prod-empty' },
          h('span', { className: 'gwp-prod-emptyico' }, h(Icon, { name: 'sparkles', size: 16 })),
          h('p', null, features.length === 0 ? t('prod.noFeatures') : t('prod.emptyDomain')),
          features.length > 0 && scope === 'domain'
            ? h('button', { type: 'button', className: 'gwp-prod-emptybtn', onClick: () => setScope('all') }, t('prod.showAll'))
            : null)
        : h(React.Fragment, null,
          activeFeatures.length > 0
            ? h('div', { className: 'gwp-feat-list' }, activeFeatures.map((feature) => featureCard(feature)))
            : null,
          drawer('accepted', tf(t, 'prod.showAccepted', { count: String(acceptedFeatures.length) }), acceptedFeatures, 'accepted'),
          drawer('parked', tf(t, 'prod.showParked', { count: String(parkedFeatures.length) }), parkedFeatures, 'parked'))))
}

/** Styles for the production board. Injected after the other client sheets, scoped to the gwp-prod classes. */
export const PRODUCTION_CSS = `/* ---- Production hero: journey ring + 8-step connected route ---- */
.gwp-prod { display: flex; flex-direction: column; gap: 10px; margin-top: 10px; min-width: 0; }
.gwp-jhero { gap: 9px; padding: 13px 12px 11px; border-radius: 18px; overflow: hidden; }
.gwp-jhero::before { opacity: .22; }
.gwp-jhero .gwp-hero-main { gap: 12px; align-items: center; }
.gwp-jhero .gwp-hero-ring { flex: none; width: 76px; height: 76px; }
.gwp-jhero .gwp-ring-center strong { display: block; font-size: 20px; font-weight: 840; letter-spacing: -.05em; line-height: 1; font-variant-numeric: tabular-nums; color: var(--dsw-alias-label-primary); }
.gwp-jhero .gwp-ring-center .gwp-ring-label { margin-top: 2px; color: var(--dsw-alias-label-secondary); font-size: 8px; font-weight: 640; letter-spacing: .02em; white-space: nowrap; }
.gwp-jhero .gwp-ring-fill { transition: stroke-dasharray .6s cubic-bezier(.2,.8,.2,1); }
.gwp-jhero.is-done .gwp-ring-fill { filter: drop-shadow(0 0 5px color-mix(in srgb, var(--gwp-mint) 48%, transparent)); }
.gwp-jhero .gwp-hero-copy { gap: 3px; }
.gwp-jhero .gwp-hero-kicker { display: flex; align-items: center; flex-wrap: wrap; gap: 3px 6px; min-width: 0; }
.gwp-jhero-pill {
  display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px 2px 6px; border-radius: 99px;
  color: var(--dsw-alias-label-primary); font-size: 9.5px; font-weight: 760; letter-spacing: .02em;
  background: linear-gradient(120deg, color-mix(in srgb, var(--gwp-violet) 22%, var(--dsw-alias-bg-layer-1)), color-mix(in srgb, var(--gwp-cyan) 18%, var(--dsw-alias-bg-layer-1)));
  border: 1px solid color-mix(in srgb, var(--gwp-violet) 32%, var(--dsw-alias-border-l1));
}
.gwp-jhero-pill .gw-icon { color: var(--gwp-violet); }
.gwp-jhero-stepno { color: var(--dsw-alias-label-secondary); font-size: 9px; font-weight: 620; letter-spacing: .01em; white-space: nowrap; }
.gwp-jhero .gwp-now-title.gwp-jhero-title { font-size: 17.5px; line-height: 1.28; font-weight: 800; letter-spacing: -.03em; overflow-wrap: anywhere; }
.gwp-jhero .gwp-now-summary.gwp-jhero-sum { margin: 1px 0 0; font-size: 11.5px; line-height: 1.58; color: color-mix(in srgb, var(--dsw-alias-label-secondary) 92%, var(--dsw-alias-label-primary)); -webkit-line-clamp: 2; }
.gwp-jhero-hint { display: inline-flex; align-items: center; gap: 4px; margin: 2px 0 0; color: color-mix(in srgb, var(--dsw-alias-label-secondary) 84%, transparent); font-size: 9px; line-height: 1.4; }
.gwp-jhero-hint .gw-icon { color: var(--gwp-violet); flex: none; }
.gwp-jtrack { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 0; margin: 4px 0 0; padding: 6px 0 1px; list-style: none; }
.gwp-jstep { position: relative; min-width: 0; display: flex; justify-content: center; }
.gwp-jstep::before { content: ''; position: absolute; top: 12px; left: calc(-50% + 15px); right: calc(50% + 15px); height: 0; border-top: 2px dashed color-mix(in srgb, var(--dsw-alias-border-l2) 88%, transparent); z-index: 0; }
.gwp-jstep:first-child::before { display: none; }
.gwp-jstep.is-done::before, .gwp-jstep.is-current::before { height: 2px; border-top: 0; background: linear-gradient(90deg, color-mix(in srgb, var(--gwp-mint) 76%, var(--gwp-cyan)), var(--gwp-violet)); }
.gwp-jstep-btn { position: relative; z-index: 1; display: flex; flex-direction: column; align-items: center; gap: 4px; width: 100%; min-width: 0; padding: 0 1px 2px; border: 0; border-radius: 8px; background: transparent; color: inherit; font: inherit; cursor: pointer; }
.gwp-jstep-btn:hover .gwp-jstep-dot { transform: translateY(-1px); }
.gwp-jstep-btn:focus-visible { outline: 2px solid color-mix(in srgb, var(--gwp-violet) 62%, transparent); outline-offset: 2px; }
.gwp-jstep-dot {
  display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: 50%;
  border: 1.5px solid color-mix(in srgb, var(--dsw-alias-border-l2) 90%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-bg-base) 84%, transparent); color: var(--dsw-alias-label-secondary);
  font-size: 9px; font-weight: 780; line-height: 1; font-variant-numeric: tabular-nums;
  transition: transform .15s ease, box-shadow .15s ease;
}
.gwp-jstep.is-done .gwp-jstep-dot { border-color: transparent; color: #fff; background: linear-gradient(135deg, var(--gwp-mint), #3cc9a8); box-shadow: 0 4px 10px -6px color-mix(in srgb, var(--gwp-mint) 72%, transparent); }
.gwp-jstep.is-current .gwp-jstep-dot { border-color: transparent; color: #fff; background: linear-gradient(135deg, #5144cf, #8a72f5); box-shadow: 0 0 0 4px color-mix(in srgb, var(--gwp-violet) 22%, transparent), 0 6px 14px -8px rgba(83, 65, 208, .8); animation: gwp-jstep-pulse 2.4s ease-in-out infinite; }
.gwp-jstep.is-pending .gwp-jstep-dot { border-style: dashed; opacity: .9; }
.gwp-jstep.is-open .gwp-jstep-dot { box-shadow: 0 0 0 3px color-mix(in srgb, var(--gwp-cyan) 30%, transparent), 0 0 0 1px var(--gwp-cyan); }
.gwp-jstep-no { font-size: 9px; font-weight: 760; }
.gwp-jstep-label { width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: center; font-size: 9px; font-weight: 620; line-height: 1.35; letter-spacing: -.01em; color: color-mix(in srgb, var(--dsw-alias-label-secondary) 82%, transparent); }
.gwp-jstep.is-done .gwp-jstep-label { color: var(--dsw-alias-label-secondary); }
.gwp-jstep.is-current .gwp-jstep-label { color: var(--dsw-alias-label-primary); font-weight: 760; }
.gwp-jstep.is-open .gwp-jstep-label { color: var(--dsw-alias-label-primary); }
@keyframes gwp-jstep-pulse {
  0%, 100% { box-shadow: 0 0 0 3px color-mix(in srgb, var(--gwp-violet) 18%, transparent), 0 6px 14px -8px rgba(83, 65, 208, .8); }
  50% { box-shadow: 0 0 0 6px color-mix(in srgb, var(--gwp-violet) 8%, transparent), 0 6px 14px -8px rgba(83, 65, 208, .8); }
}
.gwp-jdetail { display: flex; flex-direction: column; gap: 6px; margin-top: 1px; padding: 10px; border: 1px solid color-mix(in srgb, var(--gwp-violet) 24%, var(--dsw-alias-border-l1)); border-radius: 12px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 76%, transparent); }
.gwp-jdetail-head { display: flex; align-items: center; flex-wrap: wrap; gap: 5px 6px; min-width: 0; }
.gwp-jdetail-no { padding: 1px 6px; border-radius: 99px; background: color-mix(in srgb, var(--gwp-violet) 16%, var(--dsw-alias-bg-base)); color: color-mix(in srgb, var(--gwp-violet) 86%, var(--dsw-alias-label-primary)); font-size: 9px; font-weight: 760; white-space: nowrap; }
.gwp-jdetail-title { flex: 1; min-width: 0; font-size: 12.5px; font-weight: 760; line-height: 1.4; overflow-wrap: anywhere; }
.gwp-jdetail-state { padding: 1px 6px; border-radius: 99px; font-size: 8.5px; font-weight: 720; white-space: nowrap; }
.gwp-jdetail-state.is-done { color: color-mix(in srgb, var(--gwp-mint) 82%, var(--dsw-alias-label-primary)); background: color-mix(in srgb, var(--gwp-mint) 16%, transparent); }
.gwp-jdetail-state.is-current { color: color-mix(in srgb, var(--gwp-violet) 86%, var(--dsw-alias-label-primary)); background: color-mix(in srgb, var(--gwp-violet) 16%, transparent); }
.gwp-jdetail-state.is-pending { color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); }
.gwp-jdetail-close { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; padding: 0; border: 0; border-radius: 7px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); cursor: pointer; }
.gwp-jdetail-close:hover { color: var(--dsw-alias-label-primary); }
.gwp-jdetail-purpose { margin: 0; color: var(--dsw-alias-label-primary); font-size: 11.5px; line-height: 1.66; overflow-wrap: anywhere; }
.gwp-jdetail-tip { display: flex; align-items: flex-start; gap: 6px; margin: 0; padding: 7px 8px; border-radius: 9px; border: 1px solid color-mix(in srgb, var(--gwp-gold) 28%, transparent); background: color-mix(in srgb, var(--gwp-gold) 9%, transparent); color: color-mix(in srgb, var(--dsw-alias-label-secondary) 94%, var(--dsw-alias-label-primary)); font-size: 11px; line-height: 1.6; overflow-wrap: anywhere; }
.gwp-jdetail-tip .gw-icon { flex: none; margin-top: 2px; color: var(--gwp-gold); }
.gwp-jdetail-tiplabel { margin-right: 5px; color: color-mix(in srgb, var(--gwp-gold) 86%, var(--dsw-alias-label-primary)); font-style: normal; font-weight: 740; }
.gwp-jdetail-deliver { display: flex; flex-direction: column; gap: 4px; }
.gwp-jdetail-sublabel { color: var(--dsw-alias-label-secondary); font-size: 8.5px; font-weight: 720; letter-spacing: .04em; }
.gwp-jdetail-chips { display: flex; flex-wrap: wrap; gap: 4px; }
.gwp-jdetail-chip { padding: 2px 7px; border-radius: 99px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font-size: 10px; line-height: 1.45; overflow-wrap: anywhere; }

/* ---- Board header & scores ---- */
.gwp-prod-head { display: flex; align-items: flex-start; flex-wrap: wrap; gap: 7px 10px; padding: 11px 12px; border: 1px solid color-mix(in srgb, var(--gwp-violet) 24%, var(--dsw-alias-border-l1)); border-radius: 16px; background: linear-gradient(135deg, color-mix(in srgb, var(--gwp-violet) 14%, var(--dsw-alias-bg-layer-1)), color-mix(in srgb, var(--gwp-cyan) 7%, var(--dsw-alias-bg-layer-1)) 70%, var(--dsw-alias-bg-layer-1)); }
.gwp-prod-headmain { flex: 1; min-width: 140px; display: flex; flex-direction: column; gap: 2px; }
.gwp-prod-kicker { display: inline-flex; align-items: center; gap: 5px; color: var(--dsw-alias-label-primary); font-size: 12.5px; font-weight: 780; letter-spacing: -.01em; }
.gwp-prod-kicker .gw-icon { color: var(--gwp-violet); }
.gwp-prod-sub { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 10.5px; line-height: 1.45; overflow-wrap: anywhere; }
.gwp-prod-scorerow { display: flex; flex-direction: column; align-items: flex-end; gap: 3px; min-width: 0; }
.gwp-prod-scorepill { display: inline-flex; align-items: center; gap: 4px; padding: 3px 8px; border-radius: 99px; background: linear-gradient(120deg, color-mix(in srgb, var(--gwp-mint) 24%, var(--dsw-alias-bg-base)), color-mix(in srgb, var(--gwp-cyan) 16%, var(--dsw-alias-bg-base))); border: 1px solid color-mix(in srgb, var(--gwp-mint) 38%, transparent); color: color-mix(in srgb, var(--gwp-mint) 80%, var(--dsw-alias-label-primary)); font-size: 10px; font-weight: 760; white-space: nowrap; font-variant-numeric: tabular-nums; }
.gwp-prod-scorepill .gw-icon { color: var(--gwp-mint); }
.gwp-prod-hint { display: inline-flex; align-items: center; gap: 3px; max-width: 200px; color: color-mix(in srgb, var(--dsw-alias-label-secondary) 84%, transparent); font-size: 8.5px; line-height: 1.35; text-align: right; overflow-wrap: anywhere; }
.gwp-prod-hint .gw-icon { flex: none; color: var(--gwp-gold); }

/* ---- Phase banners (G5 / G6) ---- */
.gwp-prod-phase { display: flex; flex-direction: column; gap: 5px; padding: 10px 11px; border-radius: 13px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }
.gwp-prod-phase.is-g6 { border-color: color-mix(in srgb, var(--gwp-cyan) 34%, var(--dsw-alias-border-l1)); background: linear-gradient(130deg, color-mix(in srgb, var(--gwp-cyan) 12%, var(--dsw-alias-bg-layer-1)), color-mix(in srgb, var(--gwp-violet) 9%, var(--dsw-alias-bg-layer-1))); }
.gwp-prod-phase.is-g5 { border-color: color-mix(in srgb, var(--gwp-gold) 34%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-gold) 7%, var(--dsw-alias-bg-layer-1)); }
.gwp-prod-phasetop { display: flex; align-items: center; gap: 6px; min-width: 0; }
.gwp-prod-phaseico { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: 8px; background: color-mix(in srgb, var(--gwp-cyan) 18%, var(--dsw-alias-bg-base)); color: color-mix(in srgb, var(--gwp-cyan) 86%, var(--dsw-alias-label-primary)); flex: none; }
.gwp-prod-phase.is-g5 .gwp-prod-phaseico { background: color-mix(in srgb, var(--gwp-gold) 18%, var(--dsw-alias-bg-base)); color: color-mix(in srgb, var(--gwp-gold) 88%, var(--dsw-alias-label-primary)); }
.gwp-prod-phasetitle { flex: 1; min-width: 0; font-size: 12px; font-weight: 780; color: var(--dsw-alias-label-primary); }
.gwp-prod-phasepct { padding: 1px 7px; border-radius: 99px; background: color-mix(in srgb, var(--gwp-cyan) 16%, var(--dsw-alias-bg-base)); color: color-mix(in srgb, var(--gwp-cyan) 86%, var(--dsw-alias-label-primary)); font-size: 9.5px; font-weight: 760; white-space: nowrap; }
.gwp-prod-g6bar { display: block; height: 5px; border-radius: 99px; overflow: hidden; background: color-mix(in srgb, var(--dsw-alias-border-l2) 62%, transparent); }
.gwp-prod-g6bar > span { display: block; height: 100%; border-radius: 99px; background: linear-gradient(90deg, var(--gwp-cyan), var(--gwp-violet)); }
.gwp-prod-g6sum { margin: 0; color: var(--dsw-alias-label-primary); font-size: 11.5px; line-height: 1.55; overflow-wrap: anywhere; }
.gwp-prod-g6after, .gwp-prod-g5hint { display: inline-flex; align-items: center; gap: 4px; margin: 0; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.5; overflow-wrap: anywhere; }
.gwp-prod-g6after .gw-icon { color: var(--gwp-mint); }

/* ---- Next action + pending chips ---- */
.gwp-prod-next { position: relative; display: flex; align-items: center; flex-wrap: wrap; gap: 5px 8px; padding: 10px 11px 10px 13px; border-radius: 13px; border: 1px solid color-mix(in srgb, var(--gwp-violet) 36%, var(--dsw-alias-border-l1)); background: linear-gradient(120deg, color-mix(in srgb, var(--gwp-violet) 16%, var(--dsw-alias-bg-layer-1)), color-mix(in srgb, var(--gwp-cyan) 8%, var(--dsw-alias-bg-layer-1))); overflow: hidden; }
.gwp-prod-next::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: linear-gradient(180deg, var(--gwp-violet), var(--gwp-cyan)); }
.gwp-prod-nextlabel { display: inline-flex; align-items: center; gap: 4px; color: color-mix(in srgb, var(--gwp-violet) 86%, var(--dsw-alias-label-primary)); font-size: 9px; font-weight: 780; letter-spacing: .04em; white-space: nowrap; }
.gwp-prod-nextlabel .gw-icon { color: var(--gwp-violet); }
.gwp-prod-nexttext { flex: 1; min-width: 150px; margin: 0; color: var(--dsw-alias-label-primary); font-size: 12px; font-weight: 620; line-height: 1.55; overflow-wrap: anywhere; }
.gwp-prod-jump { flex: none; display: inline-flex; align-items: center; gap: 3px; padding: 4px 8px; border: 1px solid color-mix(in srgb, var(--gwp-violet) 40%, var(--dsw-alias-border-l1)); border-radius: 8px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 62%, transparent); color: var(--dsw-alias-label-primary); font: inherit; font-size: 10px; font-weight: 680; cursor: pointer; }
.gwp-prod-jump:hover { border-color: var(--gwp-violet); background: color-mix(in srgb, var(--gwp-violet) 12%, var(--dsw-alias-bg-base)); }
.gwp-prod-jump .gw-icon { color: var(--gwp-violet); }
.gwp-prod-pending { display: flex; flex-direction: column; gap: 6px; padding: 9px 10px; border-radius: 13px; border: 1px solid color-mix(in srgb, var(--gwp-gold) 34%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-gold) 7%, var(--dsw-alias-bg-layer-1)); }
.gwp-prod-pendinglabel { display: flex; align-items: center; flex-wrap: wrap; gap: 5px; color: var(--dsw-alias-label-primary); font-size: 11.5px; font-weight: 720; }
.gwp-prod-pendinglabel .gw-icon { color: var(--gwp-gold); }
.gwp-prod-pendinghint { color: var(--dsw-alias-label-secondary); font-size: 9px; font-weight: 520; }
.gwp-prod-pendingchips { display: flex; flex-wrap: wrap; gap: 5px; }
.gwp-prod-pendingchip { display: inline-flex; align-items: center; gap: 4px; max-width: 100%; padding: 4px 8px; border-radius: 9px; border: 1px solid color-mix(in srgb, var(--gwp-gold) 38%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--dsw-alias-bg-base) 74%, transparent); color: var(--dsw-alias-label-primary); font: inherit; font-size: 10.5px; font-weight: 620; cursor: pointer; text-align: left; }
.gwp-prod-pendingchip.is-playtest { border-color: color-mix(in srgb, #42d6a4 42%, var(--dsw-alias-border-l1)); }
.gwp-prod-pendingchip .gw-icon { flex: none; color: var(--gwp-gold); }
.gwp-prod-pendingchip.is-playtest .gw-icon { color: #42d6a4; }
.gwp-prod-pendingchip:hover { background: color-mix(in srgb, var(--dsw-alias-bg-layer-2) 86%, transparent); }
.gwp-prod-pendingid { flex: none; font-size: 9.5px; font-weight: 800; letter-spacing: .01em; color: var(--dsw-alias-label-secondary); }
.gwp-prod-pendingtitle { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* ---- Project-specific domain tiles + selected domain panel ---- */
.gwp-prod-section { display: flex; flex-direction: column; gap: 7px; min-width: 0; }
.gwp-prod-sechead { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 5px 8px; min-width: 0; }
.gwp-prod-seclabel { display: inline-flex; align-items: center; gap: 6px; min-width: 0; }
.gwp-prod-sectitle { display: inline-flex; align-items: center; gap: 5px; margin: 0; color: var(--dsw-alias-label-primary); font-size: 11.5px; font-weight: 760; letter-spacing: .01em; }
.gwp-prod-sectitle .gw-icon { color: var(--gwp-violet); }
.gwp-prod-seccount { padding: 1px 6px; border-radius: 99px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 9px; font-weight: 680; white-space: nowrap; }
.gwp-prod-basis {
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden;
  margin: 0; padding: 6px 9px; border-radius: 9px; border: 1px solid color-mix(in srgb, var(--gwp-violet) 20%, var(--dsw-alias-border-l1));
  background: color-mix(in srgb, var(--gwp-violet) 6%, var(--dsw-alias-bg-layer-1));
  color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1.55; overflow-wrap: anywhere;
}
.gwp-prod-basis strong { color: var(--dsw-alias-label-primary); font-weight: 720; }
/* One row for 1–7 analyzed domains, two balanced rows for 8–10; narrow panels switch to auto-fit. */
.gwp-prod-domains { display: grid; grid-template-columns: repeat(var(--gwp-domain-cols, 1), minmax(0, 1fr)); gap: 6px; }
.gwp-domain {
  --dc: var(--gwp-violet);
  position: relative; display: flex; flex-direction: column; gap: 5px; min-width: 0; padding: 8px 8px 7px;
  border: 1px solid color-mix(in srgb, var(--dc) 24%, var(--dsw-alias-border-l1)); border-radius: 12px;
  background: linear-gradient(155deg, color-mix(in srgb, var(--dc) 12%, var(--dsw-alias-bg-layer-1)), color-mix(in srgb, var(--dsw-alias-bg-layer-1) 94%, transparent) 64%);
  color: var(--dsw-alias-label-primary); font: inherit; text-align: left; cursor: pointer; overflow: hidden;
  transition: border-color .15s ease, box-shadow .15s ease, transform .15s ease;
}
.gwp-domain:hover { border-color: color-mix(in srgb, var(--dc) 56%, var(--dsw-alias-border-l1)); transform: translateY(-1px); }
.gwp-domain:focus-visible { outline: 2px solid color-mix(in srgb, var(--dc) 62%, transparent); outline-offset: 2px; }
.gwp-domain.is-selected { border-color: color-mix(in srgb, var(--dc) 72%, var(--dsw-alias-border-l1)); box-shadow: 0 0 0 1px color-mix(in srgb, var(--dc) 42%, transparent), 0 8px 18px -14px color-mix(in srgb, var(--dc) 72%, transparent); background: linear-gradient(155deg, color-mix(in srgb, var(--dc) 24%, var(--dsw-alias-bg-layer-1)), color-mix(in srgb, var(--dc) 8%, var(--dsw-alias-bg-layer-1)) 72%); }
.gwp-domain.is-na { opacity: .72; }
.gwp-domain.is-na.is-selected { opacity: .9; }
/* Custom domain ids get a stable palette by hash; legacy ids below override with their original colors. */
.gwp-domain.is-tone-0, .gwp-feat-domain.is-tone-0, .gwp-domain-panel.is-tone-0 { --dc: #2fb88a; }
.gwp-domain.is-tone-1, .gwp-feat-domain.is-tone-1, .gwp-domain-panel.is-tone-1 { --dc: #e69a32; }
.gwp-domain.is-tone-2, .gwp-feat-domain.is-tone-2, .gwp-domain-panel.is-tone-2 { --dc: #e88258; }
.gwp-domain.is-tone-3, .gwp-feat-domain.is-tone-3, .gwp-domain-panel.is-tone-3 { --dc: #6c8df5; }
.gwp-domain.is-tone-4, .gwp-feat-domain.is-tone-4, .gwp-domain-panel.is-tone-4 { --dc: #b07cf0; }
.gwp-domain.is-tone-5, .gwp-feat-domain.is-tone-5, .gwp-domain-panel.is-tone-5 { --dc: #e56aa6; }
.gwp-domain.is-tone-6, .gwp-feat-domain.is-tone-6, .gwp-domain-panel.is-tone-6 { --dc: #22b6c9; }
.gwp-domain.is-d-world, .gwp-feat-domain.is-d-world, .gwp-domain-panel.is-d-world { --dc: #2fb88a; }
.gwp-domain.is-d-core, .gwp-feat-domain.is-d-core, .gwp-domain-panel.is-d-core { --dc: #e69a32; }
.gwp-domain.is-d-inventory, .gwp-feat-domain.is-d-inventory, .gwp-domain-panel.is-d-inventory { --dc: #e88258; }
.gwp-domain.is-d-characters, .gwp-feat-domain.is-d-characters, .gwp-domain-panel.is-d-characters { --dc: #6c8df5; }
.gwp-domain.is-d-narrative, .gwp-feat-domain.is-d-narrative, .gwp-domain-panel.is-d-narrative { --dc: #b07cf0; }
.gwp-domain.is-d-experience, .gwp-feat-domain.is-d-experience, .gwp-domain-panel.is-d-experience { --dc: #e56aa6; }
.gwp-domain.is-d-tech, .gwp-feat-domain.is-d-tech, .gwp-domain-panel.is-d-tech { --dc: #22b6c9; }
.gwp-domain-top { display: flex; align-items: center; gap: 5px; min-width: 0; }
.gwp-domain-ico { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: 8px; background: color-mix(in srgb, var(--dc) 20%, var(--dsw-alias-bg-base)); color: color-mix(in srgb, var(--dc) 84%, var(--dsw-alias-label-primary)); }
.gwp-domain-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11.5px; font-weight: 740; color: var(--dsw-alias-label-primary); }
.gwp-domain-dot { flex: none; display: inline-flex; align-items: center; justify-content: center; min-width: 15px; height: 15px; padding: 0 3px; border-radius: 99px; background: var(--gwp-gold); color: #2b1c03; font-size: 8.5px; font-weight: 820; line-height: 1; }
.gwp-domain-meta { display: flex; align-items: baseline; justify-content: space-between; flex-wrap: wrap; gap: 1px 4px; min-width: 0; }
.gwp-domain-ratio { font-size: 11px; font-weight: 800; font-variant-numeric: tabular-nums; color: color-mix(in srgb, var(--dc) 76%, var(--dsw-alias-label-primary)); white-space: nowrap; }
.gwp-domain-active { font-size: 8.5px; line-height: 1.35; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.gwp-domain-prog { display: block; height: 3px; border-radius: 99px; overflow: hidden; background: color-mix(in srgb, var(--dsw-alias-border-l2) 54%, transparent); }
.gwp-domain-prog > span { display: block; height: 100%; border-radius: 99px; background: var(--dc); }
.gwp-domain-panel {
  --dc: var(--gwp-violet);
  display: flex; flex-direction: column; gap: 7px; padding: 11px 11px 9px; border-radius: 14px;
  border: 1px solid color-mix(in srgb, var(--dc) 36%, var(--dsw-alias-border-l1));
  background: linear-gradient(150deg, color-mix(in srgb, var(--dc) 11%, var(--dsw-alias-bg-layer-1)), color-mix(in srgb, var(--dsw-alias-bg-layer-1) 96%, transparent) 70%);
  min-width: 0;
}
.gwp-domain-phead { display: flex; align-items: center; gap: 8px; min-width: 0; }
.gwp-domain-pico { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 30px; height: 30px; border-radius: 10px; background: color-mix(in srgb, var(--dc) 22%, var(--dsw-alias-bg-base)); color: color-mix(in srgb, var(--dc) 88%, var(--dsw-alias-label-primary)); }
.gwp-domain-ptitlewrap { flex: 1; min-width: 0; display: flex; align-items: center; flex-wrap: wrap; gap: 3px 6px; }
.gwp-domain-ptitle { font-size: 13.5px; font-weight: 790; letter-spacing: -.01em; line-height: 1.35; overflow-wrap: anywhere; }
.gwp-domain-app { padding: 1px 6px; border-radius: 99px; background: color-mix(in srgb, var(--dc) 16%, transparent); color: color-mix(in srgb, var(--dc) 82%, var(--dsw-alias-label-primary)); font-size: 8.5px; font-weight: 720; white-space: nowrap; }
.gwp-domain-app.is-na { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); }
.gwp-domain-pcount { flex: none; color: var(--dsw-alias-label-secondary); font-size: 9.5px; font-weight: 620; white-space: nowrap; }
.gwp-domain-q { margin: 0; color: var(--dsw-alias-label-primary); font-size: 11.5px; font-weight: 600; line-height: 1.56; overflow-wrap: anywhere; }
.gwp-domain-plan { display: flex; flex-direction: column; gap: 2px; padding: 7px 8px 7px 9px; border-left: 2px solid color-mix(in srgb, var(--dc) 58%, transparent); border-radius: 0 9px 9px 0; background: color-mix(in srgb, var(--dsw-alias-bg-base) 46%, transparent); }
.gwp-domain-planlabel { color: color-mix(in srgb, var(--dc) 66%, var(--dsw-alias-label-secondary)); font-size: 8.5px; font-weight: 760; letter-spacing: .05em; }
.gwp-domain-plantext { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.56; overflow-wrap: anywhere; }
.gwp-domain-more { border-top: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l2) 78%, transparent); padding-top: 6px; }
.gwp-domain-moresum { display: inline-flex; align-items: center; gap: 4px; color: var(--dsw-alias-label-secondary); font-size: 10px; font-weight: 650; cursor: pointer; list-style: none; }
.gwp-domain-moresum::-webkit-details-marker { display: none; }
.gwp-domain-moresum .gw-icon { color: color-mix(in srgb, var(--dc) 72%, var(--dsw-alias-label-secondary)); }
.gwp-domain-chev { transition: transform .15s ease; }
.gwp-domain-more[open] .gwp-domain-chev { transform: rotate(180deg); }
.gwp-domain-morebody { display: flex; flex-direction: column; gap: 7px; margin-top: 7px; }
.gwp-domain-desc { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.56; overflow-wrap: anywhere; }
.gwp-domain-collist { display: flex; flex-direction: column; gap: 3px; }
.gwp-domain-coltitle { color: var(--dsw-alias-label-primary); font-size: 9px; font-weight: 740; letter-spacing: .03em; }
.gwp-domain-collist ul { margin: 0; padding-left: 14px; display: grid; gap: 2px; }
.gwp-domain-collist li { color: var(--dsw-alias-label-secondary); font-size: 10.5px; line-height: 1.52; overflow-wrap: anywhere; }
.gwp-domain-collist li::marker { color: color-mix(in srgb, var(--dc) 72%, transparent); }

/* ---- Feature scope + feature cards ---- */
.gwp-prod-scope { display: inline-flex; padding: 2px; gap: 2px; border-radius: 9px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); }
.gwp-prod-scopebtn { display: inline-flex; align-items: center; gap: 3px; padding: 3px 6px; border: 0; border-radius: 7px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 9.5px; font-weight: 650; cursor: pointer; white-space: nowrap; }
.gwp-prod-scopebtn.is-on { background: color-mix(in srgb, var(--gwp-violet) 18%, var(--dsw-alias-bg-layer-1)); color: var(--dsw-alias-label-primary); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--gwp-violet) 34%, transparent); }
.gwp-prod-scopebtn:focus-visible { outline: 2px solid color-mix(in srgb, var(--gwp-violet) 62%, transparent); outline-offset: 1px; }
.gwp-feat-list { display: flex; flex-direction: column; gap: 7px; }
.gwp-feat {
  --st: #8fb4ff;
  position: relative; display: flex; flex-direction: column; min-width: 0; padding: 9px 10px 9px 11px;
  border: 1px solid color-mix(in srgb, var(--st) 26%, var(--dsw-alias-border-l1));
  border-left: 3px solid color-mix(in srgb, var(--st) 78%, var(--dsw-alias-border-l1));
  border-radius: 13px; background: linear-gradient(150deg, color-mix(in srgb, var(--st) 6%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-bg-layer-1) 62%);
  overflow-wrap: anywhere; scroll-margin-top: 12px;
}
.gwp-feat.is-design_review, .gwp-feat.is-playtest { background: linear-gradient(150deg, color-mix(in srgb, var(--st) 12%, var(--dsw-alias-bg-layer-1)), var(--dsw-alias-bg-layer-1) 66%); box-shadow: 0 6px 18px -16px color-mix(in srgb, var(--st) 70%, transparent); }
.gwp-feat.is-accepted { opacity: .94; }
.gwp-feat.is-parked { opacity: .86; }
.gwp-feat.is-designing { --st: #8fb4ff; }
.gwp-feat.is-design_review { --st: #f2aa42; }
.gwp-feat.is-ready { --st: #a78bfa; }
.gwp-feat.is-building { --st: #1fb6c7; }
.gwp-feat.is-rework { --st: #f47c90; }
.gwp-feat.is-playtest { --st: #2fc796; }
.gwp-feat.is-accepted { --st: #56cf92; }
.gwp-feat.is-parked { --st: #98a2b3; }
.gwp-feat.is-open { border-color: color-mix(in srgb, var(--st) 48%, var(--dsw-alias-border-l1)); }
.gwp-feat-top { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 5px; min-width: 0; }
.gwp-feat-prio { padding: 1px 5px; border-radius: 5px; font-size: 8.5px; font-weight: 820; letter-spacing: .02em; line-height: 1.5; }
.gwp-feat-prio.is-P0 { background: color-mix(in srgb, var(--gwp-rose) 22%, transparent); color: color-mix(in srgb, var(--gwp-rose) 80%, var(--dsw-alias-label-primary)); }
.gwp-feat-prio.is-P1 { background: color-mix(in srgb, var(--gwp-gold) 22%, transparent); color: color-mix(in srgb, var(--gwp-gold) 80%, var(--dsw-alias-label-primary)); }
.gwp-feat-prio.is-P2 { background: color-mix(in srgb, var(--gwp-sky) 20%, transparent); color: color-mix(in srgb, var(--gwp-sky) 80%, var(--dsw-alias-label-primary)); }
.gwp-feat-id { color: var(--dsw-alias-label-secondary); font-size: 9.5px; font-weight: 760; letter-spacing: .02em; font-variant-numeric: tabular-nums; }
.gwp-feat-status { display: inline-flex; align-items: center; gap: 3px; padding: 1px 6px 1px 5px; border-radius: 99px; background: color-mix(in srgb, var(--st) 16%, transparent); color: color-mix(in srgb, var(--st) 84%, var(--dsw-alias-label-primary)); font-size: 9px; font-weight: 760; line-height: 1.55; white-space: nowrap; }
.gwp-feat-status .gw-icon { color: color-mix(in srgb, var(--st) 88%, var(--dsw-alias-label-primary)); }
.gwp-feat-domain { display: inline-flex; align-items: center; gap: 3px; margin-left: auto; padding: 1px 5px; border-radius: 6px; background: color-mix(in srgb, var(--dc, var(--dsw-alias-border-l2)) 12%, transparent); color: var(--dsw-alias-label-secondary); font-size: 9px; font-weight: 650; white-space: nowrap; }
.gwp-feat-domain i { display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: var(--dc, var(--gwp-violet)); flex: none; }
.gwp-feat-rework { padding: 1px 5px; border-radius: 99px; background: color-mix(in srgb, var(--gwp-rose) 16%, transparent); color: color-mix(in srgb, var(--gwp-rose) 82%, var(--dsw-alias-label-primary)); font-size: 8.5px; font-weight: 720; white-space: nowrap; }
.gwp-feat-titlebtn { display: flex; align-items: flex-start; gap: 7px; width: 100%; margin: 0; padding: 6px 0 1px; border: 0; border-radius: 8px; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.gwp-feat-titlebtn:focus-visible { outline: 2px solid color-mix(in srgb, var(--st) 58%, transparent); outline-offset: 2px; }
.gwp-feat-heading { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.gwp-feat-title { color: var(--dsw-alias-label-primary); font-size: 13px; font-weight: 760; line-height: 1.4; letter-spacing: -.005em; overflow-wrap: anywhere; }
.gwp-feat-result { color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 1.5; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.gwp-feat-chev { flex: none; margin-top: 3px; color: var(--dsw-alias-label-secondary); transition: transform .18s ease; }
.gwp-feat.is-open .gwp-feat-chev { transform: rotate(180deg); }

/* ---- User decision area (design_review / playtest) ---- */
.gwp-feat-decide { display: flex; flex-direction: column; gap: 6px; margin-top: 8px; padding: 8px 9px; border-radius: 11px; border: 1px solid color-mix(in srgb, var(--st) 38%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--st) 8%, var(--dsw-alias-bg-base)); }
.gwp-feat-decide.is-playtest { background: linear-gradient(130deg, color-mix(in srgb, var(--st) 12%, var(--dsw-alias-bg-base)), color-mix(in srgb, var(--st) 5%, var(--dsw-alias-bg-base))); }
.gwp-feat-ask { display: flex; align-items: flex-start; gap: 5px; color: var(--dsw-alias-label-primary); font-size: 11.5px; font-weight: 680; line-height: 1.45; overflow-wrap: anywhere; }
.gwp-feat-ask .gw-icon { flex: none; margin-top: 2px; color: color-mix(in srgb, var(--st) 86%, var(--dsw-alias-label-primary)); }
.gwp-feat-actions { display: flex; align-items: stretch; flex-wrap: wrap; gap: 5px; }
.gwp-decide-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 4px; min-height: 30px; padding: 5px 10px;
  border: 1px solid transparent; border-radius: 9px; font: inherit; font-size: 11px; font-weight: 720; line-height: 1.3;
  text-align: center; cursor: pointer; transition: transform .12s ease, box-shadow .12s ease, background .12s ease;
}
.gwp-decide-btn:active { transform: translateY(1px); }
.gwp-decide-btn:focus-visible { outline: 2px solid color-mix(in srgb, var(--gwp-violet) 58%, transparent); outline-offset: 2px; }
.gwp-decide-btn:disabled { opacity: .55; cursor: default; transform: none; }
.gwp-decide-btn.is-primary { flex: 1 1 auto; color: #fff; background: linear-gradient(135deg, #5a49d8, #8064f2); box-shadow: 0 6px 14px -8px rgba(84, 68, 210, .9), inset 0 1px 0 rgba(255, 255, 255, .22); }
.gwp-decide-btn.is-primary:hover:not(:disabled) { box-shadow: 0 8px 18px -8px rgba(84, 68, 210, .95), inset 0 1px 0 rgba(255, 255, 255, .26); }
.gwp-feat-decide.is-playtest .gwp-decide-btn.is-primary { background: linear-gradient(135deg, #159d77, #27bf95); box-shadow: 0 6px 14px -8px rgba(24, 168, 128, .9), inset 0 1px 0 rgba(255, 255, 255, .22); }
.gwp-decide-btn.is-secondary { flex: 0 1 auto; color: var(--dsw-alias-label-primary); background: color-mix(in srgb, var(--st) 12%, var(--dsw-alias-bg-layer-1)); border-color: color-mix(in srgb, var(--st) 42%, var(--dsw-alias-border-l1)); }
.gwp-decide-btn.is-secondary:hover:not(:disabled) { background: color-mix(in srgb, var(--st) 18%, var(--dsw-alias-bg-layer-1)); }
.gwp-decide-btn.is-quiet { flex: 0 1 auto; color: var(--dsw-alias-label-secondary); background: transparent; border-color: color-mix(in srgb, var(--dsw-alias-border-l2) 72%, transparent); }
.gwp-decide-btn.is-quiet:hover:not(:disabled) { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2); }
.gwp-decide-btn .gw-icon { flex: none; }
.gwp-decide-btn .gwp-btn-spinner { width: 11px; height: 11px; border-width: 1.5px; border-color: rgba(255, 255, 255, .42); border-top-color: #fff; }
.gwp-feat-noteform { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.gwp-feat-notelabel { display: flex; align-items: center; gap: 3px; color: var(--dsw-alias-label-primary); font-size: 11.5px; font-weight: 700; line-height: 1.4; }
.gwp-feat-required { color: color-mix(in srgb, var(--gwp-rose) 86%, var(--dsw-alias-label-primary)); font-style: normal; font-weight: 800; }
.gwp-feat-textarea {
  display: block; width: 100%; min-height: 58px; box-sizing: border-box; padding: 7px 8px; resize: vertical;
  border: 1px solid color-mix(in srgb, var(--st) 40%, var(--dsw-alias-border-l2)); border-radius: 9px;
  background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; line-height: 1.58; overflow-wrap: anywhere;
}
.gwp-feat-textarea::placeholder { color: color-mix(in srgb, var(--dsw-alias-label-secondary) 74%, transparent); }
.gwp-feat-textarea:focus { outline: 2px solid color-mix(in srgb, var(--gwp-violet) 46%, transparent); outline-offset: 1px; border-color: color-mix(in srgb, var(--gwp-violet) 56%, var(--dsw-alias-border-l2)); }
.gwp-feat-textarea:disabled { opacity: .6; }
.gwp-feat-error { padding: 5px 7px; border-radius: 7px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 46%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent); color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 88%, var(--dsw-alias-label-primary)); font-size: 11px; line-height: 1.5; overflow-wrap: anywhere; }

/* ---- Expanded design brief ---- */
.gwp-feat-body { display: flex; flex-direction: column; gap: 8px; margin-top: 8px; padding-top: 9px; border-top: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l2) 80%, transparent); min-width: 0; }
.gwp-feat-goal { padding: 8px 9px; border-radius: 10px; border: 1px solid color-mix(in srgb, var(--gwp-violet) 22%, var(--dsw-alias-border-l1)); background: linear-gradient(135deg, color-mix(in srgb, var(--gwp-violet) 11%, transparent), color-mix(in srgb, var(--gwp-cyan) 6%, transparent)); }
.gwp-feat-goallabel { display: inline-flex; align-items: center; gap: 4px; color: color-mix(in srgb, var(--gwp-violet) 84%, var(--dsw-alias-label-primary)); font-size: 9px; font-weight: 760; letter-spacing: .03em; }
.gwp-feat-goallabel .gw-icon { color: var(--gwp-violet); }
.gwp-feat-goal p { margin: 4px 0 0; color: var(--dsw-alias-label-primary); font-size: 11.5px; line-height: 1.66; overflow-wrap: anywhere; white-space: pre-line; }
.gwp-feat-dl { display: grid; gap: 7px; margin: 0; }
.gwp-feat-row { display: flex; flex-direction: column; gap: 1px; min-width: 0; padding-left: 8px; border-left: 2px solid color-mix(in srgb, var(--dsw-alias-border-l2) 70%, transparent); }
.gwp-feat-row.is-acceptance { border-left-color: color-mix(in srgb, var(--gwp-mint) 62%, transparent); }
.gwp-feat-row.is-playtestSteps { border-left-color: color-mix(in srgb, var(--gwp-cyan) 62%, transparent); }
.gwp-feat-row.is-outOfScope { border-left-color: color-mix(in srgb, var(--gwp-rose) 56%, transparent); }
.gwp-feat-row.is-technical { border-left-color: color-mix(in srgb, var(--gwp-sky) 56%, transparent); }
.gwp-feat-row.is-artNeeds { border-left-color: color-mix(in srgb, var(--gwp-gold) 56%, transparent); }
.gwp-feat-row dt { color: var(--dsw-alias-label-secondary); font-size: 9px; font-weight: 760; letter-spacing: .04em; line-height: 1.45; }
.gwp-feat-row dd { margin: 0; color: var(--dsw-alias-label-primary); font-size: 11.5px; line-height: 1.66; overflow-wrap: anywhere; white-space: pre-line; }
.gwp-feat-nodesign { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 1.6; }
.gwp-feat-links { display: flex; flex-direction: column; gap: 5px; }
.gwp-feat-linkgroup { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.gwp-feat-linklabel { color: var(--dsw-alias-label-secondary); font-size: 9px; font-weight: 740; letter-spacing: .04em; }
.gwp-feat-reqs { display: flex; flex-wrap: wrap; gap: 4px; min-width: 0; }
.gwp-feat-req { max-width: 100%; padding: 2px 7px; border-radius: 7px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); font-size: 10px; line-height: 1.45; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gwp-feat-wo { display: inline-flex; width: fit-content; max-width: 100%; align-items: center; gap: 4px; padding: 2px 7px; border-radius: 7px; border: 1px solid color-mix(in srgb, var(--gwp-sky) 32%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-sky) 9%, var(--dsw-alias-bg-layer-2)); color: var(--dsw-alias-label-primary); font-size: 10px; font-weight: 620; overflow-wrap: anywhere; }
.gwp-feat-wo .gw-icon { flex: none; color: var(--gwp-sky); }
.gwp-feat-delivery { display: flex; flex-direction: column; gap: 5px; padding: 8px 9px; border-radius: 10px; border: 1px solid color-mix(in srgb, var(--gwp-mint) 28%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-mint) 6%, var(--dsw-alias-bg-base)); }
.gwp-feat-deliverytop { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 3px 8px; }
.gwp-feat-deliverytitle { display: inline-flex; align-items: center; gap: 4px; color: color-mix(in srgb, var(--gwp-mint) 82%, var(--dsw-alias-label-primary)); font-size: 9.5px; font-weight: 760; letter-spacing: .02em; }
.gwp-feat-deliverytitle .gw-icon { color: var(--gwp-mint); }
.gwp-feat-drow { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.gwp-feat-drow > span { color: var(--dsw-alias-label-secondary); font-size: 8.5px; font-weight: 720; letter-spacing: .03em; }
.gwp-feat-drow p { margin: 0; color: var(--dsw-alias-label-primary); font-size: 11px; line-height: 1.6; overflow-wrap: anywhere; white-space: pre-line; }
.gwp-feat-feedbackbox { display: flex; flex-direction: column; gap: 2px; padding: 2px 0 2px 8px; border-left: 2px solid color-mix(in srgb, var(--gwp-gold) 62%, transparent); }
.gwp-feat-fblabel { display: inline-flex; align-items: center; gap: 4px; color: color-mix(in srgb, var(--gwp-gold) 82%, var(--dsw-alias-label-primary)); font-size: 9px; font-weight: 760; letter-spacing: .03em; }
.gwp-feat-feedbackbox p { margin: 0; color: var(--dsw-alias-label-primary); font-size: 11.5px; line-height: 1.6; overflow-wrap: anywhere; white-space: pre-line; }
.gwp-feat-meta { display: flex; flex-wrap: wrap; gap: 4px 8px; }
.gwp-feat-date { color: var(--dsw-alias-label-secondary); font-size: 9px; line-height: 1.45; white-space: nowrap; }

/* ---- Accepted / parked drawers ---- */
.gwp-feat-drawer { border: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l2) 84%, transparent); border-radius: 12px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 74%, transparent); overflow: hidden; }
.gwp-feat-drawer.is-accepted { border-color: color-mix(in srgb, var(--gwp-mint) 32%, var(--dsw-alias-border-l1)); }
.gwp-feat-drawersum { display: flex; align-items: center; gap: 6px; padding: 9px 10px; cursor: pointer; list-style: none; color: var(--dsw-alias-label-primary); font-size: 11.5px; font-weight: 680; }
.gwp-feat-drawersum::-webkit-details-marker { display: none; }
.gwp-feat-drawerico { display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; border-radius: 7px; background: color-mix(in srgb, var(--gwp-mint) 16%, var(--dsw-alias-bg-base)); color: color-mix(in srgb, var(--gwp-mint) 84%, var(--dsw-alias-label-primary)); flex: none; }
.gwp-feat-drawer.is-parked .gwp-feat-drawerico { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); }
.gwp-feat-drawerlabel { flex: 1; min-width: 0; }
.gwp-feat-drawercount { padding: 1px 6px; border-radius: 99px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 9px; font-weight: 720; }
.gwp-feat-drawerchev { color: var(--dsw-alias-label-secondary); transition: transform .15s ease; }
.gwp-feat-drawer[open] .gwp-feat-drawerchev { transform: rotate(180deg); }
.gwp-feat-drawerbody { display: flex; flex-direction: column; gap: 7px; padding: 0 8px 8px; }

/* ---- Empty state + legacy callout + secondary rail ---- */
.gwp-prod-empty { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; padding: 11px 12px; border: 1px dashed color-mix(in srgb, var(--gwp-violet) 30%, var(--dsw-alias-border-l1)); border-radius: 13px; background: color-mix(in srgb, var(--gwp-violet) 5%, var(--dsw-alias-bg-layer-1)); color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 1.6; }
.gwp-prod-empty > p { flex: 1; min-width: 150px; margin: 0; overflow-wrap: anywhere; }
.gwp-prod-emptyico { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 30px; height: 30px; border-radius: 10px; background: linear-gradient(135deg, color-mix(in srgb, var(--gwp-violet) 22%, var(--dsw-alias-bg-layer-1)), color-mix(in srgb, var(--gwp-cyan) 18%, var(--dsw-alias-bg-layer-1))); color: var(--gwp-violet); }
.gwp-prod-emptybtn { flex: none; padding: 5px 9px; border-radius: 8px; border: 1px solid color-mix(in srgb, var(--gwp-violet) 40%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-violet) 10%, var(--dsw-alias-bg-base)); color: var(--dsw-alias-label-primary); font: inherit; font-size: 10.5px; font-weight: 680; cursor: pointer; }
.gwp-prod-notice { margin-top: 0; }
.gwp-prod-legacy { display: flex; flex-direction: column; gap: 3px; margin-top: 10px; padding: 10px 11px; border: 1px dashed color-mix(in srgb, var(--gwp-violet) 32%, var(--dsw-alias-border-l1)); border-radius: 13px; background: color-mix(in srgb, var(--gwp-violet) 6%, var(--dsw-alias-bg-layer-1)); }
.gwp-prod-legacy strong { display: inline-flex; align-items: center; gap: 5px; color: var(--dsw-alias-label-primary); font-size: 12px; font-weight: 740; }
.gwp-prod-legacy strong .gw-icon { color: var(--gwp-violet); }
.gwp-prod-legacy p { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.55; overflow-wrap: anywhere; }
.gwp-rail { margin-top: 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 15px; background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 88%, transparent); overflow: hidden; }
.gwp-rail > summary { display: flex; align-items: center; gap: 8px; padding: 10px 11px; cursor: pointer; list-style: none; color: var(--dsw-alias-label-primary); font-size: 12px; font-weight: 700; }
.gwp-rail > summary::-webkit-details-marker { display: none; }
.gwp-rail > summary:focus-visible { outline: 2px solid color-mix(in srgb, var(--gwp-violet) 58%, transparent); outline-offset: -2px; }
.gwp-rail-ico { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; border-radius: 8px; background: linear-gradient(135deg, color-mix(in srgb, var(--gwp-violet) 22%, var(--dsw-alias-bg-layer-1)), color-mix(in srgb, var(--gwp-cyan) 18%, var(--dsw-alias-bg-layer-1))); color: var(--gwp-violet); }
.gwp-rail-title { flex: none; }
.gwp-rail-hint { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-secondary); font-size: 9px; font-weight: 500; }
.gwp-rail-chev { flex: none; color: var(--dsw-alias-label-secondary); transition: transform .16s ease; }
.gwp-rail[open] .gwp-rail-chev { transform: rotate(180deg); }
.gwp-rail-body { display: flex; flex-direction: column; gap: 8px; padding: 0 10px 10px; }
.gwp-rail-body > .gwp-card { margin-top: 0; }
.gwp-rail-tools { display: flex; flex-wrap: wrap; gap: 5px; padding-top: 2px; }
.gwp-rail-tool { display: inline-flex; align-items: center; gap: 4px; padding: 4px 8px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 9.5px; font-weight: 620; line-height: 1.4; }

/* ---- Responsive 320–600px ---- */
@media (max-width: 430px) {
  .gwp-prod { gap: 8px; }
  .gwp-jhero { padding: 11px 10px 9px; gap: 8px; }
  .gwp-jhero .gwp-hero-main { gap: 9px; }
  .gwp-jhero .gwp-hero-ring { width: 68px; height: 68px; }
  .gwp-jhero .gwp-ring-center strong { font-size: 18px; }
  .gwp-jhero .gwp-now-title.gwp-jhero-title { font-size: 16px; }
  .gwp-jhero .gwp-now-summary.gwp-jhero-sum { font-size: 11px; }
  .gwp-jstep-label { font-size: 8px; }
  .gwp-jstep-dot { width: 22px; height: 22px; }
  .gwp-jstep::before { top: 11px; left: calc(-50% + 14px); right: calc(50% + 14px); }
  .gwp-prod-head { padding: 10px; }
  .gwp-prod-hint { max-width: 160px; }
  .gwp-prod-domains { grid-template-columns: repeat(auto-fit, minmax(82px, 1fr)); gap: 5px; }
  .gwp-domain { padding: 7px 7px 6px; gap: 4px; }
  .gwp-domain-ico { width: 22px; height: 22px; border-radius: 7px; }
  .gwp-domain-name { font-size: 10.5px; }
  .gwp-domain-active { font-size: 8px; }
  .gwp-domain-panel { padding: 10px 9px 8px; }
  .gwp-feat { padding: 8px 9px 8px 10px; }
  .gwp-feat-title { font-size: 12.5px; }
  .gwp-decide-btn { flex: 1 1 auto; padding: 6px 8px; font-size: 10.5px; }
  .gwp-decide-btn.is-quiet { flex: 0 1 auto; }
  .gwp-rail-hint { display: none; }
}
@media (max-width: 360px) {
  .gwp-prod-domains { grid-template-columns: repeat(auto-fit, minmax(76px, 1fr)); gap: 4px; }
  .gwp-jstep-label { font-size: 7.5px; }
  .gwp-prod-scorerow { align-items: flex-start; }
  .gwp-prod-hint { max-width: none; text-align: left; }
  .gwp-prod-jump { width: 100%; justify-content: center; }
}
@media (min-width: 520px) {
  .gwp-domain { padding: 8px 7px 7px; }
  .gwp-domain-ico { width: 23px; height: 23px; }
  .gwp-domain-active { font-size: 8px; }
}
.gwp-rail-sum { min-width: 0; }
.gwp-rail-meta { display: flex; align-items: center; flex-wrap: wrap; justify-content: flex-end; gap: 3px; flex: 1; min-width: 0; }
.gwp-rail-chip { display: inline-flex; align-items: center; gap: 3px; padding: 1px 6px; border-radius: 99px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 8.5px; font-weight: 620; line-height: 1.55; white-space: nowrap; }
.gwp-rail-chip .gw-icon { flex: none; }
.gwp-rail-chip.is-live .gw-icon { color: var(--gwp-violet); }
.gwp-rail-chip.is-art .gw-icon { color: var(--gwp-rose); }
.gwp-rail-chip.is-req .gw-icon { color: var(--gwp-cyan); }
.gwp-rail-chip.is-studio .gw-icon { color: var(--gwp-mint); }
@media (max-width: 430px) {
  .gwp-rail > summary { padding: 9px 10px; gap: 6px; }
  .gwp-rail-title { font-size: 11.5px; }
  .gwp-rail-chip { font-size: 8px; padding: 0 5px; }
  .gwp-rail-chip.is-studio { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .gwp-jstep.is-current .gwp-jstep-dot { animation: none; }
  .gwp-jstep-dot, .gwp-jstep-label, .gwp-jstep.is-current .gwp-jstep-label { transition: none; }
  .gwp-feat-chev, .gwp-domain, .gwp-decide-btn { transition: none; }
  .gwp-domain:hover { transform: none; }
  .gwp-jstep-btn:hover .gwp-jstep-dot { transform: none; }
  .gwp-jhero .gwp-ring-fill { transition: none; }
}
`
