/** Conversation-side requirement pipeline (funnel + compact cards) and execution work orders. */

import { React, h, useState } from '../runtime'
import { request } from '../api'
import { formatDate, tf } from '../helpers'
import { Icon } from './icons'
import { ReviewControls } from './review-controls'
import type {
  ProjectView, RequirementItem, RequirementKind, RequirementPriority, StageView,
} from '../../shared/contract'

type Translate = (key: string, vars?: Record<string, string>) => string

const KIND_OPTIONS: RequirementKind[] = ['feature', 'content', 'fix', 'polish', 'tech']
const PRIORITY_OPTIONS: RequirementPriority[] = ['P0', 'P1', 'P2']
const BOARD_ORDER: Record<string, number> = {
  review: 0, in_progress: 1, planned: 2, backlog: 3, parked: 4, done: 5,
}
const PRIORITY_ORDER: Record<string, number> = { P0: 0, P1: 1, P2: 2 }
const FUNNEL_STAGES = ['backlog', 'planned', 'in_progress', 'review', 'done']
const STATUS_ICON: Record<string, string> = {
  in_progress: 'play', review: 'clock', planned: 'file', backlog: 'list', parked: 'minus', done: 'check',
}

function shortDate(value: string | null | undefined): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return `${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}`
}

function sortedRequirements(items: RequirementItem[]): RequirementItem[] {
  return [...items].sort((a, b) => {
    const status = (BOARD_ORDER[a.status] ?? 9) - (BOARD_ORDER[b.status] ?? 9)
    if (status !== 0) return status
    const priority = (PRIORITY_ORDER[a.priority] ?? 9) - (PRIORITY_ORDER[b.priority] ?? 9)
    if (priority !== 0) return priority
    return String(b.id).localeCompare(String(a.id))
  })
}

function workOrderTitle(stage: StageView): string {
  const field = stage.fields.find((item) => item.key === 'workOrderTitle')
  const value = field ? String(field.value ?? '').trim() : ''
  return value || `${stage.id} ${stage.title}`
}

function workOrdersOf(project: ProjectView, current: StageView | null, t: Translate) {
  const rows: Array<{ key: string; id: string; title: string; stage: string; statusKey: string; current: boolean }> = []
  const activeId = current?.workOrderId ?? null
  if (current && activeId) {
    const statusKey = !current.approved ? 'pending_approval' : !current.report ? 'in_progress' : 'review'
    rows.push({
      key: activeId, id: activeId, title: workOrderTitle(current), stage: current.id,
      statusKey, current: true,
    })
  }
  for (const entry of project.archivedWorkOrders ?? []) {
    if (entry.workOrderId === activeId) continue
    rows.push({
      key: `archive-${entry.workOrderId}`, id: entry.workOrderId, title: entry.title, stage: entry.stageId,
      statusKey: entry.passed ? 'passed' : 'archived', current: false,
    })
  }
  return rows
}

/** Requirements pipeline and work-order stack, rendered inside the conversation's right pane. */
export function RequirementBoard({ project, onProject, t }: {
  project: ProjectView
  onProject?: (project: ProjectView) => void
  t: Translate
}) {
  const requirements = project.requirements ?? []
  const [showForm, setShowForm] = useState(requirements.length === 0)
  const [title, setTitle] = useState('')
  const [detail, setDetail] = useState('')
  const [kind, setKind] = useState<RequirementKind>('feature')
  const [priority, setPriority] = useState<RequirementPriority>('P2')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const current = project.stages.find((stage) => stage.status === 'current') || null
  const workOrders = workOrdersOf(project, current, t)
  const currentOrder = workOrders.find((order) => order.current) || null
  const historyOrders = workOrders.filter((order) => !order.current)

  async function submit() {
    if (busy) return
    if (!title.trim()) {
      setError(t('requirements.titleRequired'))
      setNotice('')
      return
    }
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result: any = await request({
        action: 'addRequirement', path: project.path,
        title: title.trim(), detail: detail.trim(), kind, priority,
      })
      if (result?.project && onProject) onProject(result.project)
      setTitle('')
      setDetail('')
      setKind('feature')
      setPriority('P2')
      setShowForm(false)
      setNotice(tf(t, 'requirements.added', { id: result?.requirement?.id ?? 'R-…' }))
    } catch (err) {
      setError(`${t('requirements.addError')} ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setBusy(false)
    }
  }

  /** User-only requirement acceptance. `accept` marks it done; `rework` sends it back with a note. */
  const reviewRequirement = async (item: RequirementItem, decision: 'accept' | 'rework', note: string): Promise<void> => {
    setNotice('')
    const result: any = await request({
      action: 'reviewRequirement', path: project.path, id: item.id, decision, note,
    })
    if (result?.project) onProject?.(result.project)
    setNotice(result?.message || (decision === 'accept' ? t('review.noticeAccept') : t('review.noticeRework')))
  }

  const renderRequirementRow = (item: RequirementItem) => {
    const isReview = item.status === 'review'
    const reworks = item.reworkCount || (item.changesRequestedAt ? 1 : 0)
    const reviewNote = typeof item.reviewNote === 'string' ? item.reviewNote.trim() : ''
    const accepted = item.status === 'done' && Boolean(item.acceptedAt)
    const statusLabel = t(`requirements.status.${item.status}`)
    const summaryChildren = [
      h('span', { key: 'prio', className: `gwp-priority is-${item.priority}` }, item.priority),
      h('span', { key: 'id', className: 'gwp-req-id' }, item.id),
      h('span', { key: 'title', className: 'gwp-req-title' }, item.title),
      h('span', { key: 'status', className: `gwp-req-status is-${item.status}` },
        h(Icon, { name: STATUS_ICON[item.status] || 'list', size: 9 }), statusLabel),
      accepted || reworks > 0
        ? h('div', { key: 'sub', className: 'gwp-req-subline' },
          accepted
            ? h('span', { className: 'gwp-req-flag is-ok' }, h(Icon, { name: 'check', size: 9 }), tf(t, 'requirements.accepted', { date: shortDate(item.acceptedAt) }))
            : null,
          reworks > 0
            ? h('span', { className: 'gwp-req-flag is-warn' }, h(Icon, { name: 'rotate', size: 9 }), tf(t, 'requirements.reworkCount', { count: String(reworks) }))
            : null,
          reworks > 0 && reviewNote
            ? h('span', { className: 'gwp-req-flagtext', title: reviewNote }, reviewNote)
            : null)
        : null,
    ]
    const tip = [
      item.title,
      item.detail || t('requirements.noDetail'),
      `${t(`requirements.priority.${item.priority}`)} · ${t(`requirements.kind.${item.kind}`)} · ${statusLabel}`,
      reworks > 0 && reviewNote ? `${t('review.noteLabelShort')} ${reviewNote}` : '',
    ].filter((text) => Boolean(text && text.trim())).join('\n')
    const meta = h('div', { className: 'gwp-req-meta' },
      h('span', null, t(`requirements.kind.${item.kind}`)),
      h('span', null, t(`requirements.source.${item.source}`)),
      item.workOrderId ? h('span', { className: 'gwp-req-link' }, tf(t, 'requirements.linked', { id: item.workOrderId })) : null,
      h('span', null, tf(t, 'requirements.createdAt', { date: formatDate(item.createdAt) })))
    if (isReview) {
      return h('div', { key: item.id, className: 'gwp-req-item is-review is-open' },
        h('div', { className: 'gwp-req-summary', title: tip }, ...summaryChildren),
        h('div', { className: 'gwp-req-detail' },
          h('p', { className: 'gwp-req-desc' }, item.detail || t('requirements.noDetail')),
          h(ReviewControls, {
            t,
            heading: t('review.rowHeading'),
            hint: t('review.rowHint'),
            acceptLabel: t('review.accept'),
            reworkLabel: t('review.rework'),
            noteLabel: t('review.rowLabel'),
            noteError: t('review.noteTooShort'),
            onSubmit: (decision, note) => reviewRequirement(item, decision, note),
          }),
          meta))
    }
    return h('details', { key: item.id, className: `gwp-req-item is-${item.status}` },
      h('summary', { className: 'gwp-req-summary', title: tip }, ...summaryChildren),
      h('div', { className: 'gwp-req-detail' },
        h('p', { className: 'gwp-req-desc' }, item.detail || t('requirements.noDetail')),
        reworks > 0 && reviewNote
          ? h('div', { className: 'gwp-req-reviewnote' },
            h('strong', null, t('review.noteLabelShort')),
            h('span', null, reviewNote))
          : null,
        reworks > 0 && !reviewNote
          ? h('p', { className: 'gwp-req-reworkEmpty' }, t('requirements.reworkNoNote'))
          : null,
        meta))
  }

  const sorted = sortedRequirements(requirements)
  const doneItems = sorted.filter((item) => item.status === 'done')
  const pendingItems = sorted.filter((item) => item.status !== 'done')
  const counts: Record<string, number> = {}
  for (const item of requirements) counts[item.status] = (counts[item.status] ?? 0) + 1

  return h('section', { className: 'gwp-card gwp-req-board', 'aria-label': t('requirements.title') },
    h('div', { className: 'gwp-section-head' },
      h('div', { className: 'gwp-section-titlewrap' },
        h('span', { className: 'gwp-icon-tile is-cyan' }, h(Icon, { name: 'list', size: 15 })),
        h('span', { className: 'gwp-section-copy' },
          h('h3', { className: 'gwp-section-title' }, t('requirements.title')),
          h('span', { className: 'gwp-section-sub' }, tf(t, 'requirements.poolCount', { count: String(requirements.length) })))),
      h('button', {
        type: 'button', className: 'gwp-minibtn is-add', 'aria-expanded': showForm,
        onClick: () => { setShowForm((value) => !value); setError('') },
      }, h(Icon, { name: showForm ? 'minus' : 'plus', size: 13 }), showForm ? t('requirements.cancel') : t('requirements.add'))),

    showForm
      ? h('div', { className: 'gwp-req-form' },
        h('label', { className: 'gwp-label' },
          h('span', null, t('requirements.titleLabel')),
          h('input', {
            className: 'gwp-input', type: 'text', value: title, maxLength: 120, disabled: busy,
            placeholder: t('requirements.titlePlaceholder'),
            onInput: (event: any) => setTitle(event.currentTarget.value),
            onKeyDown: (event: any) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void submit() } },
          })),
        h('label', { className: 'gwp-label' },
          h('span', null, t('requirements.detailLabel')),
          h('textarea', {
            className: 'gwp-textarea', value: detail, maxLength: 2000, rows: 3, disabled: busy,
            placeholder: t('requirements.detailPlaceholder'),
            onInput: (event: any) => setDetail(event.currentTarget.value),
          })),
        h('div', { className: 'gwp-form-row' },
          h('label', { className: 'gwp-selectwrap' },
            h('span', { className: 'gwp-field-label' }, t('requirements.priorityLabel')),
            h('select', {
              className: 'gwp-select', value: priority, disabled: busy,
              onChange: (event: any) => setPriority(event.currentTarget.value),
            }, PRIORITY_OPTIONS.map((value) => h('option', { key: value, value }, t(`requirements.priority.${value}`))))),
          h('label', { className: 'gwp-selectwrap' },
            h('span', { className: 'gwp-field-label' }, t('requirements.kindLabel')),
            h('select', {
              className: 'gwp-select', value: kind, disabled: busy,
              onChange: (event: any) => setKind(event.currentTarget.value),
            }, KIND_OPTIONS.map((value) => h('option', { key: value, value }, t(`requirements.kind.${value}`)))))),
        error ? h('div', { className: 'gwp-notice is-error', role: 'alert' }, error) : null,
        h('div', { className: 'gwp-form-actions' },
          h('button', {
            type: 'button', className: 'gwp-actionbtn is-primary', disabled: busy, onClick: () => { void submit() },
          }, busy ? h(React.Fragment, null,
            h('span', { className: 'gwp-btn-spinner', 'aria-hidden': true }), t('requirements.submitting')) : t('requirements.submit')),
          h('button', {
            type: 'button', className: 'gwp-actionbtn is-ghost', disabled: busy,
            onClick: () => { setShowForm(false); setError('') },
          }, t('requirements.cancel'))))
      : null,

    notice ? h('div', { className: 'gwp-notice is-success', role: 'status' }, notice) : null,

    requirements.length > 0
      ? h(React.Fragment, null,
        h('div', { className: 'gwp-funnel', role: 'group', 'aria-label': t('requirements.funnelAria') },
          FUNNEL_STAGES.map((status, index) => {
            const count = counts[status] ?? 0
            return h('span', {
              key: status,
              className: `gwp-funnel-node is-${status}${count === 0 ? ' is-zero' : ''}${status === 'review' && count > 0 ? ' is-hot' : ''}`,
              title: `${t(`requirements.funnel.${status}`)} · ${count}`,
            },
            h('span', { className: 'gwp-funnel-count' }, String(count)),
            h('span', { className: 'gwp-funnel-label' }, t(`requirements.funnel.${status}`)),
            index < FUNNEL_STAGES.length - 1 ? null : null)
          })),
        pendingItems.length > 0
          ? h('div', { className: 'gwp-req-list', 'aria-label': t('requirements.pool') },
            pendingItems.flatMap((item, index) => {
              const rows: any[] = []
              if (item.status === 'backlog' && !pendingItems.slice(0, index).some((prev) => prev.status === 'backlog')) {
                rows.push(h('div', { key: 'head-backlog', className: 'gwp-req-grouphead' },
                  h('span', null, t('requirements.groupBacklog')),
                  h('span', { className: 'gwp-req-groupcount' }, String(counts.backlog ?? 0))))
              }
              if (item.status === 'parked' && !pendingItems.slice(0, index).some((prev) => prev.status === 'parked')) {
                rows.push(h('div', { key: 'head-parked', className: 'gwp-req-grouphead' },
                  h('span', null, t('requirements.groupParked')),
                  h('span', { className: 'gwp-req-groupcount' }, String(counts.parked ?? 0))))
              }
              rows.push(renderRequirementRow(item))
              return rows
            }))
          : h('div', { className: 'gwp-req-empty gwp-req-emptyinline' }, t('requirements.allDone')),
        doneItems.length > 0
          ? h('details', { className: 'gwp-done-drawer' },
            h('summary', null,
              h(Icon, { name: 'check', size: 12 }),
              h('span', null, tf(t, 'requirements.doneFold', { count: String(doneItems.length) })),
              h(Icon, { name: 'chevronDown', size: 12, className: 'gwp-done-chevron' })),
            h('div', { className: 'gwp-done-body' },
              h('div', { className: 'gwp-req-list' }, doneItems.map((item) => renderRequirementRow(item)))))
          : null)
      : !showForm
        ? h('div', { className: 'gwp-req-empty' },
          h('strong', null, t('requirements.emptyTitle')),
          h('p', null, t('requirements.emptyHint')))
        : null,

    h('div', { className: 'gwp-wo-block' },
      h('div', { className: 'gwp-wo-head', title: t('requirements.workOrdersNote') },
        h('span', { className: 'gwp-fold-icon is-gold' }, h(Icon, { name: 'file', size: 12 })),
        h('strong', { className: 'gwp-wo-heading' }, t('requirements.workOrders')),
        h('span', { className: 'gwp-count' }, tf(t, 'requirements.workOrdersCount', { count: String(workOrders.length) }))),
      currentOrder
        ? h('div', { className: 'gwp-wo-currentcard' },
          h('div', { className: 'gwp-wo-ctop' },
            h('span', { className: 'gwp-wo-cid' }, currentOrder.id),
            h('span', { className: 'gwp-wo-cbadge' }, t('requirements.current')),
            h('span', { className: 'gwp-wo-cstage' }, currentOrder.stage)),
          h('div', { className: 'gwp-wo-ctitle', title: currentOrder.title }, currentOrder.title),
          h('div', { className: 'gwp-wo-cmeta' },
            h('span', { className: `gwp-wo-status is-${currentOrder.statusKey}` }, t(`requirements.wo.${currentOrder.statusKey}`)),
            h('span', null, t('requirements.woCurrentHint'))))
        : null,
      historyOrders.length > 0
        ? h('details', { className: 'gwp-wo-history' },
          h('summary', null,
            h(Icon, { name: 'file', size: 11 }),
            h('span', null, tf(t, 'requirements.woHistory', { count: String(historyOrders.length) })),
            h(Icon, { name: 'chevronDown', size: 11, className: 'gwp-wo-chev' })),
          h('div', { className: 'gwp-wo-film' },
            historyOrders.map((order) => h('div', { key: order.key, className: 'gwp-wo-row' },
              h('span', { className: 'gwp-wo-id' }, order.id),
              h('span', { className: 'gwp-wo-title', title: order.title }, order.title),
              h('span', { className: 'gwp-wo-stage' }, order.stage),
              h('span', { className: `gwp-wo-status is-${order.statusKey}` }, t(`requirements.wo.${order.statusKey}`))))))
        : null,
      workOrders.length === 0
        ? h('p', { className: 'gwp-req-empty gwp-wo-empty' }, t('requirements.noWorkOrders'))
        : null,
      error && showForm === false ? h('div', { className: 'gwp-notice is-error', role: 'alert' }, error) : null))
}