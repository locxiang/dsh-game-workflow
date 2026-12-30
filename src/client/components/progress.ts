/** Session-attached right-sidebar progress and its reopen button in the Session header. */

import { React, h, useEffect, useState } from '../runtime'
import { request } from '../api'
import { formatDate, tf } from '../helpers'
import { Icon } from './icons'
import { PROGRESS_CSS } from '../progressStyles'
import { draftFields } from './director'
import { RequirementBoard } from './requirements'
import { LIVE_CSS, LiveTeamBoard, useSessionLiveTeam } from './live-team'
import { ArtBoard, ART_CSS } from './art-board'
import { CycleBar, CYCLE_CSS } from './cycle-bar'
import { ReviewControls, REVIEW_CSS } from './review-controls'
import { MissionHero } from './mission'
import { ProductionBoard, ProductionHero, PRODUCTION_CSS } from './production-board'
import { MISSION_CSS } from '../missionStyles'
import { fieldHasValue } from '../helpers'
import { STUDIO_CSS, StudioBoard, activeStudioSlice, isStudioProject, studioReviewSlice, studioStageShort, studioStageTagline, studioStageTitle } from './studio-board'
import type { LiveTeamSnapshot, ProjectView, RequirementItem, StageView } from '../../shared/contract'

type Translate = (key: string, vars?: Record<string, string>) => string

const POLL_MS = 3500

function useSessionProject(cwd: string | undefined, enabled = true) {
  const [project, setProject] = useState<ProjectView | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [nonce, setNonce] = useState(0)
  useEffect(() => {
    let cancelled = false
    if (!enabled || !cwd) {
      setProject(null)
      setLoading(false)
      setError('')
      return
    }
    async function read(showLoading: boolean) {
      if (showLoading) setLoading(true)
      try {
        const result = await request<{ project: ProjectView | null }>({ action: 'resolveSessionProject', cwd })
        if (cancelled) return
        setProject(result?.project ?? null)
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
  }, [cwd, enabled, nonce])

  return {
    project, loading, error, reload: () => setNonce((value) => value + 1),
    applyProject: (next: ProjectView) => setProject(next),
  }
}

function readAutoOpened(sessionId: string): boolean {
  try { return sessionStorage.getItem(`game-workflow:progress-auto:${sessionId}`) === '1' } catch { return false }
}

function markAutoOpened(sessionId: string): void {
  try { sessionStorage.setItem(`game-workflow:progress-auto:${sessionId}`, '1') } catch { /* storage is optional */ }
}

/**
 * Header utility: appears only in a 游戏开发模式 Session. On the first frame that
 * resolves a project it opens (and expands) the dedicated right-sidebar page;
 * afterwards it stays as a one-click way back if the user collapses the panel.
 */
export function ProgressHeader({ sessionId, useSession, useSessions, openProgress, t }: {
  sessionId: string
  useSession: (selector: (snapshot: any) => any) => any
  useSessions: (selector: (snapshot: any) => any) => any
  openProgress: (sessionId: string) => unknown
  t: Translate
}) {
  const cwd = useSession((snapshot) => snapshot.cwd)
  const preset = useSessions((state) => state.byId[sessionId]?.projectionValues?.agentPreset)
  const { project } = useSessionProject(cwd, preset === 'game-dev')

  useEffect(() => {
    if (preset !== 'game-dev' || !project || readAutoOpened(sessionId)) return
    const opened = openProgress(sessionId)
    if (opened) markAutoOpened(sessionId)
  }, [preset, project, sessionId, openProgress])

  if (preset !== 'game-dev' || !project) return null
  return h(React.Fragment, null,
    h('style', null, PROGRESS_CSS),
    h('button', {
      type: 'button',
      className: 'gwp-header-btn',
      title: t('progress.headerHint'),
      'aria-label': t('progress.headerHint'),
      onClick: () => { openProgress(sessionId) },
    }, h(Icon, { name: 'gamepad', size: 15 }), h('span', null, t('progress.headerButton'))))
}

interface PendingView {
  tone: 'user' | 'ai' | 'done'
  titleKey: string
  detailKey: string
}

function hasAnyValue(stage: StageView): boolean {
  return stage.fields.some((field) => fieldHasValue(field, field.value))
}

function pendingFor(project: ProjectView, stage: StageView | null, studio = false): PendingView {
  if (!stage) return { tone: 'done', titleKey: 'progress.doneTitle', detailKey: 'progress.doneDetail' }
  const missing = stage.readiness?.missingFields || []
  if (stage.id === 'G1' || stage.id === 'G2') {
    if (!hasAnyValue(stage)) return { tone: 'user', titleKey: 'progress.waitReply', detailKey: 'progress.replyDetail' }
    if (missing.length > 0) return { tone: 'ai', titleKey: 'progress.waitDraft', detailKey: 'progress.draftDetail' }
    return { tone: 'user', titleKey: 'progress.waitConfirm', detailKey: 'progress.confirmDetail' }
  }
  if (stage.id === 'G5') {
    const decision = stage.fields.find((field) => field.key === 'decision')?.value
    if (decision === 'stop') return { tone: 'user', titleKey: 'progress.stoppedTitle', detailKey: 'progress.stoppedDetail' }
    const hasRounds = stage.fields.some((field) => field.key === 'rounds' && fieldHasValue(field, field.value))
    return hasRounds
      ? { tone: 'user', titleKey: 'progress.waitDecision', detailKey: 'progress.decisionDetail' }
      : { tone: 'user', titleKey: 'progress.waitG5', detailKey: 'progress.g5Detail' }
  }
  // Studio slices: the pending card follows the slice's real state (review → accept/rework,
  // next work order → approve, implementation → wait, all accepted → confirm the gate).
  if (studio && (stage.id === 'G3' || stage.id === 'G4')) {
    if (studioReviewSlice(project)) {
      return { tone: 'user', titleKey: 'studio.pendingReview.title', detailKey: 'studio.pendingReview.detail' }
    }
    if (stage.workOrder) {
      if (missing.length > 0 || !stage.workOrderId) return { tone: 'ai', titleKey: 'progress.waitDraft', detailKey: 'progress.draftDetail' }
      if (!stage.approved) return { tone: 'user', titleKey: 'progress.waitApprove', detailKey: 'progress.approveDetail' }
      if (!stage.report) return { tone: 'ai', titleKey: 'progress.waitDeliver', detailKey: 'progress.deliverDetail' }
    }
    const slice = activeStudioSlice(project)
    if (slice && slice.status !== 'accepted' && slice.status !== 'review') {
      return { tone: 'ai', titleKey: 'studio.waitSliceTitle', detailKey: 'studio.waitSliceDetail' }
    }
    if (stage.readiness?.confirmable) return { tone: 'user', titleKey: 'progress.waitConfirm', detailKey: 'progress.confirmDetail' }
    return { tone: 'ai', titleKey: 'studio.waitGateTitle', detailKey: 'studio.waitGateDetail' }
  }
  if (stage.workOrder) {
    if (missing.length > 0) {
      return hasAnyValue(stage)
        ? { tone: 'ai', titleKey: 'progress.waitDraft', detailKey: 'progress.draftDetail' }
        : { tone: 'user', titleKey: 'progress.waitReply', detailKey: 'progress.replyDetail' }
    }
    if (!stage.workOrderId) {
      if (stage.id === 'G6' && project.archivedWorkOrders?.some((entry) => entry.stageId === 'G6')) {
        return { tone: 'user', titleKey: 'progress.waitConfirm', detailKey: 'progress.doneAfterArchive' }
      }
      return { tone: 'ai', titleKey: 'progress.waitDraft', detailKey: 'progress.draftDetail' }
    }
    if (!stage.approved) return { tone: 'user', titleKey: 'progress.waitApprove', detailKey: 'progress.approveDetail' }
    if (!stage.report) return { tone: 'ai', titleKey: 'progress.waitDeliver', detailKey: 'progress.deliverDetail' }
    if (stage.readiness?.confirmable) return { tone: 'user', titleKey: 'progress.waitConfirm', detailKey: 'progress.confirmDetail' }
    return { tone: 'user', titleKey: 'progress.waitPlaytest', detailKey: 'progress.playtestDetail' }
  }
  return { tone: 'ai', titleKey: 'progress.waitNothing', detailKey: 'progress.chatTip' }
}

function EmptyProgress({ t, error, retry }: { t: Translate; error?: string; retry?: () => void }) {
  if (error) {
    return h('div', { className: 'gwp-root' },
      h('style', null, PROGRESS_CSS),
      h('div', { className: 'gwp-error', role: 'alert' }, t('progress.error')),
      retry ? h('div', { style: { padding: '0 16px' } }, h('button', { type: 'button', className: 'gwp-linkbtn', onClick: retry }, h(Icon, { name: 'refresh', size: 14 }), t('progress.retry'))) : null)
  }
  return h('div', { className: 'gwp-root' },
    h('style', null, PROGRESS_CSS),
    h('div', { className: 'gwp-empty' },
      h('span', { className: 'gwp-empty-icon' }, h(Icon, { name: 'gamepad', size: 23 })),
      h('h3', null, t('progress.noProject')),
      h('p', null, t('progress.noProjectHint')),
      h('p', null, t('progress.noProjectManual'))))
}

interface ProgressAction {
  key: string
  label: string
  body: Record<string, unknown>
  noteKey: string
  followUpKey: string
  kind: 'primary' | 'secondary' | 'ghost'
}

/**
 * Lightweight owner actions reachable without leaving the conversation. Eligibility
 * only mirrors the server's readiness flags; the owner-only Host still validates
 * every action and the agent's planning tool has no route to these endpoints.
 */
function progressActions(t: Translate, project: ProjectView, stage: StageView): ProgressAction[] {
  const actions: ProgressAction[] = []
  const missing = stage.readiness?.missingFields || []

  if (stage.id === 'G5') {
    const decisionField = stage.fields.find((field) => field.key === 'decision')
    const missingOther = missing.filter((label) => label !== decisionField?.label)
    const decision = decisionField?.value
    if (missingOther.length === 0 && decision !== 'stop') {
      return [
        {
          key: 'g5-lock', kind: 'primary', label: t('progress.actionLock'),
          body: { action: 'playtestDecision', decision: 'lock' },
          noteKey: 'progress.actionNotePlaytest', followUpKey: 'progress.followUpPass',
        },
        {
          key: 'g5-rework', kind: 'secondary', label: t('progress.actionRework'),
          body: { action: 'playtestDecision', decision: 'rework' },
          noteKey: 'progress.actionNotePlaytest', followUpKey: 'progress.followUpRework',
        },
        {
          key: 'g5-stop', kind: 'ghost', label: t('progress.actionStop'),
          body: { action: 'playtestDecision', decision: 'stop' },
          noteKey: 'progress.actionNotePlaytest', followUpKey: 'progress.followUpStop',
        },
      ]
    }
    return actions
  }

  if (stage.workOrder && !stage.approved && missing.length === 0) {
    actions.push({
      key: 'approve', kind: 'primary', label: t('progress.actionApprove'),
      body: { action: 'approveWorkOrder' },
      noteKey: 'progress.actionNoteApprove', followUpKey: 'progress.followUpApprove',
    })
  }

  if (stage.readiness?.confirmable) {
    const next = project.nextStage ? project.stages.find((item) => item.id === project.nextStage) : undefined
    actions.push({
      key: 'pass', kind: 'primary',
      label: next
        ? tf(t, 'progress.actionPassNext', { stage: stage.id, next: next.id })
        : tf(t, 'progress.actionPassDone', { stage: stage.id }),
      body: { action: 'passGate', confirmChecks: true },
      noteKey: 'progress.actionNotePass', followUpKey: 'progress.followUpPass',
    })
  }

  return actions
}

/** Requirement chips linked to the active work order (shown in the whole-order review panel). */
function workOrderRefs(project: ProjectView, workOrderId: string | null | undefined, t: Translate, max = 5) {
  if (!workOrderId) return null
  const linked: RequirementItem[] = (project.requirements || []).filter((item) => item.workOrderId === workOrderId)
  if (linked.length === 0) return null
  const shown = linked.slice(0, max)
  const rest = linked.slice(max)
  return h('div', { className: 'gwp-wo-refs', 'aria-label': t('review.woRefsLabel') },
    shown.map((item) => h('span', {
      key: item.id, className: `gwp-wo-ref is-${item.status}`, title: `${item.id} · ${item.title}`,
    }, h(Icon, { name: 'target', size: 9 }), h('span', null, `${item.id} · ${item.title}`))),
    rest.length > 0 ? h('span', { className: 'gwp-wo-ref is-more', title: rest.map((item) => item.id).join('、') }, `+${rest.length}`) : null)
}

/** Pure content for the right-sidebar page, reusable for isolated visual checks. */
export function ProgressContent({
  project, error = '', reload, openPanel, onProject, t,
  liveTeam, liveTeamLoading = false, liveTeamError = '',
}: {
  project: ProjectView
  error?: string
  reload?: () => void
  openPanel: () => void
  onProject?: (project: ProjectView) => void
  liveTeam?: LiveTeamSnapshot | null
  liveTeamLoading?: boolean
  liveTeamError?: string
  t: Translate
}) {
  const [busyAction, setBusyAction] = useState('')
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const studio = isStudioProject(project)
  const stages = project.stages.filter((stage) => stage.id !== 'G0')
  const current = stages.find((stage) => stage.status === 'current') || null
  const currentIndex = current ? stages.findIndex((stage) => stage.id === current.id) : -1
  const stageTitle = (stage: StageView) => studio ? studioStageTitle(t, stage.id, stage.title) : stage.title
  const stageTagline = (stage: StageView) => studio ? studioStageTagline(t, stage.id, stage.tagline) : stage.tagline
  const stageShort = (stage: StageView) => studio ? studioStageShort(t, stage.id, t(`progress.short.${stage.id}`)) : t(`progress.short.${stage.id}`)
  const cycle = project.cycle || null
  const art = project.art
  // Production board is present only when the backend assembled the 8-step journey;
  // legacy projects keep the exact old progress content plus a short prompt.
  const production = project.production && Array.isArray(project.production.journey) && project.production.journey.length > 0 ? project.production : null
  const isStudioSliceStage = Boolean(studio && current && (current.id === 'G3' || current.id === 'G4'))
  const studioReviewPending = Boolean(studio && current && (current.id === 'G3' || current.id === 'G4') && studioReviewSlice(project))
  // Whole-work-order acceptance: the current stage has an approved work order with
  // a submitted report, and it is not G5 (playtest decisions) nor a Studio slice
  // (those use per-slice acceptance in the Studio board, never a second "accept
  // everything" button). G6 archive needs the team summary, same as archiveWorkOrder.
  const workOrderReviewable = Boolean(
    current && current.workOrderId && current.approved && current.report
    && current.id !== 'G5' && !isStudioSliceStage
    && (current.id !== 'G6' || Boolean(current.report.teamSummary)),
  )
  const pending = workOrderReviewable && current
    ? {
      tone: 'user' as const,
      titleKey: current.id === 'G6' ? 'review.woPending.g6Title' : 'review.woPending.title',
      detailKey: current.id === 'G6' ? 'review.woPending.g6Detail' : 'review.woPending.detail',
    }
    : pendingFor(project, current, studio)
  const draft = current ? draftFields(current) : []
  const roster = project.team?.roster || []
  const report = current?.report
  const isDone = !current && project.completed
  // When the whole-order review panel is showing, its "accept everything" button
  // already runs the gate pass (G6's panel archives instead, so the gate pass
  // stays available there). Drop the duplicate gate button to avoid two controls
  // for the same server action.
  const actions = (current ? progressActions(t, project, current) : [])
    .filter((action) => !(workOrderReviewable && action.key === 'pass' && current?.id !== 'G6'))

  async function perform(action: ProgressAction) {
    if (busyAction) return
    setBusyAction(action.key)
    setNotice(null)
    try {
      const result: any = await request({ ...action.body, path: project.path })
      if (result?.project && onProject) onProject(result.project)
      else reload?.()
      const detail = result?.message || t('progress.actionRecorded')
      setNotice({ kind: 'success', text: `${detail} ${t(action.followUpKey)}` })
    } catch (err) {
      setNotice({ kind: 'error', text: `${t('progress.actionError')} ${err instanceof Error ? err.message : String(err)}` })
    } finally {
      setBusyAction('')
    }
  }

  /** User-owned whole-work-order acceptance from the hero card. G6 accept archives the batch. */
  async function reviewWorkOrder(decision: 'accept' | 'rework', note: string): Promise<void> {
    if (!current) return
    setNotice(null)
    const result: any = await request({ action: 'reviewWorkOrder', path: project.path, decision, note })
    if (result?.project) onProject?.(result.project)
    else reload?.()
    const fallback = decision === 'accept'
      ? (current.id === 'G6' ? t('review.woArchiveDone') : t('review.woAcceptDone'))
      : t('review.woReworkDone')
    setNotice({ kind: 'success', text: result?.message || fallback })
  }

  // With the production board the journey/next-action replaces the old pending card
  // unless there is a real workflow action or user review to expose (pass gate, G5,
  // work-order acceptance, Studio slice review).
  const showActionCard = !production || actions.length > 0 || workOrderReviewable || studioReviewPending || Boolean(current && current.id === 'G5')

  return h('div', { className: 'gwp-root' },
    h('style', null, `${PROGRESS_CSS}${studio ? `\n${STUDIO_CSS}` : ''}\n${REVIEW_CSS}${cycle ? `\n${CYCLE_CSS}` : ''}${art ? `\n${ART_CSS}` : ''}\n${LIVE_CSS}\n${MISSION_CSS}${production ? `\n${PRODUCTION_CSS}` : ''}`),
    h('header', { className: 'gwp-head' },
      h('div', { className: 'gwp-head-main' },
        h('div', { className: 'gwp-head-tags' },
          h('div', { className: 'gwp-eyebrow' }, h(Icon, { name: 'sparkles', size: 13 }), t('progress.eyebrow')),
          studio ? h('span', { className: 'gwp-stu-badge is-mode' }, h(Icon, { name: 'gamepad', size: 11 }), t('studio.modeBadge')) : null),
        h('h2', { className: 'gwp-title' }, project.name)),
      h('span', { className: 'gwp-sync' }, t('progress.autoSync')),
      h('button', { type: 'button', className: 'gwp-iconbtn', title: t('progress.retry'), 'aria-label': t('progress.retry'), onClick: reload },
        h(Icon, { name: 'refresh', size: 15 }))),

    error ? h('div', { className: 'gwp-error', role: 'alert' }, t('progress.errorNetwork')) : null,

    production
      ? h(ProductionHero, { production, t })
      : h(MissionHero, {
        stages, current, currentIndex, isDone, studio,
        stageTitle, stageTagline, stageShort, t,
      }),

    !production
      ? h('div', { className: 'gwp-prod-legacy', role: 'status' },
        h('strong', null, h(Icon, { name: 'sparkles', size: 12 }), t('prod.legacyTitle')),
        h('p', null, t('prod.legacyBody')),
        h('p', null, t('prod.legacyHint')))
      : null,

    (!production || showActionCard)
      ? h('section', {
        className: `gwp-card gwp-act${pending.tone === 'user' ? ' is-waiting' : pending.tone === 'ai' ? ' is-ai' : ''}${pending.tone === 'done' ? ' is-act-done' : ''}`,
        'aria-label': t(pending.titleKey),
      },

      h('div', { className: 'gwp-act-head' },
        h('span', { className: 'gwp-act-ico', 'aria-hidden': 'true' },
          h(Icon, { name: pending.tone === 'user' ? 'target' : pending.tone === 'ai' ? 'clock' : 'check', size: 14 })),
        h('span', { className: 'gwp-act-kicker' }, pending.tone === 'done' ? t('progress.waitNothing') : t('progress.youDo'))),
      h('h3', { className: 'gwp-card-title' }, t(pending.titleKey)),
      actions.length > 0
        ? h('details', { className: 'gwp-act-fold' },
          h('summary', null, t('progress.actFoldDetail')),
          h('p', { className: 'gwp-card-text' }, t(pending.detailKey)))
        : h('p', { className: 'gwp-card-text' }, t(pending.detailKey)),
      actions.length > 0
        ? h(React.Fragment, null,
          h('div', { className: 'gwp-action-row' }, actions.map((action) => h('button', {
            key: action.key, type: 'button',
            className: `gwp-actionbtn is-${action.kind}`,
            disabled: Boolean(busyAction),
            onClick: () => { void perform(action) },
          }, busyAction === action.key
            ? h(React.Fragment, null, h('span', { className: 'gwp-btn-spinner', 'aria-hidden': true }), t('progress.actionBusy'))
            : action.label))),
          h('details', { className: 'gwp-act-fold is-note' },
            h('summary', null, t('progress.actFoldNote')),
            h('p', { className: 'gwp-action-note' }, t(actions[0].noteKey))))
        : pending.tone === 'user' && !studioReviewPending && !workOrderReviewable ? h('p', { className: 'gwp-tip' }, t('progress.chatTip')) : null,
      workOrderReviewable && current
        ? h('div', { className: 'gwp-wo-review' },
          h('div', { className: 'gwp-wo-reviewtop' },
            h('span', { className: 'gwp-wo-reviewlabel' },
              h(Icon, { name: 'target', size: 11 }),
              current.id === 'G6' ? t('review.woArchiveHeading') : t('review.woHeading')),
            current.workOrderId ? h('span', { className: 'gwp-wo-reviewid' }, current.workOrderId) : null),
          workOrderRefs(project, current.workOrderId, t),
          h(ReviewControls, {
            t,
            hint: current.id === 'G6' ? t('review.woArchiveHint') : t('review.woHint'),
            acceptLabel: current.id === 'G6' ? t('review.woAcceptArchive') : t('review.woAccept'),
            reworkLabel: t('review.woRework'),
            noteLabel: t('review.woNoteLabel'),
            noteError: t('review.woNoteTooShort'),
            onSubmit: (decision, note) => reviewWorkOrder(decision, note),
          }))
        : null,
      notice ? h('div', { className: `gwp-notice is-${notice.kind}`, role: notice.kind === 'error' ? 'alert' : 'status' }, notice.text) : null)
      : null,

    production ? h(ProductionBoard, {
      production, project, currentStageId: current?.id, onProject, reload, t,
    }) : null,

    cycle ? h(CycleBar, { cycle, t }) : null,

    studio ? h(StudioBoard, { project, onProject, reload, t }) : null,

    production
      ? h('details', { className: 'gwp-rail' },
        h('summary', { className: 'gwp-rail-sum', title: t('prod.railHint') },
          h('span', { className: 'gwp-rail-ico' }, h(Icon, { name: 'folder', size: 13 })),
          h('span', { className: 'gwp-rail-title' }, t('prod.railTitle')),
          h('span', { className: 'gwp-rail-meta' },
            liveTeam && liveTeam.available
              ? h('span', { className: 'gwp-rail-chip is-live' },
                h(Icon, { name: 'users', size: 9 }),
                tf(t, 'prod.railLiveCount', { running: String(liveTeam.running ?? 0), total: String(liveTeam.total ?? (liveTeam.agents?.length || 0)) }))
              : null,
            h('span', { className: 'gwp-rail-chip is-art' }, h(Icon, { name: 'image', size: 9 }), tf(t, 'prod.railArtCount', { count: String(project.art?.assets?.length || 0) })),
            h('span', { className: 'gwp-rail-chip is-req' }, h(Icon, { name: 'list', size: 9 }), tf(t, 'prod.railReqCount', { count: String((project.requirements || []).length) })),
            studio && (project.studio?.slices?.length || 0) > 0
              ? h('span', { className: 'gwp-rail-chip is-studio' }, h(Icon, { name: 'gamepad', size: 9 }), tf(t, 'prod.railStudioCount', {
                total: String(project.studio?.slices?.length || 0),
                accepted: String((project.studio?.slices || []).filter((slice) => slice.status === 'accepted').length),
              }))
              : null),
          h(Icon, { name: 'chevronDown', size: 14, className: 'gwp-rail-chev' })),
        h('div', { className: 'gwp-rail-body' },
          liveTeam !== undefined || liveTeamLoading || liveTeamError
            ? h(LiveTeamBoard, {
              snapshot: liveTeam ?? null,
              loading: liveTeamLoading,
              error: liveTeamError,
              t,
            })
            : null,
          h(ArtBoard, { project, onProject, reload, t }),
          h(RequirementBoard, { project, onProject, t })))
      : h(React.Fragment, null,
        liveTeam !== undefined || liveTeamLoading || liveTeamError
          ? h(LiveTeamBoard, {
            snapshot: liveTeam ?? null,
            loading: liveTeamLoading,
            error: liveTeamError,
            t,
          })
          : null,
        h(ArtBoard, { project, onProject, reload, t }),
        h(RequirementBoard, { project, onProject, t })),

    h('div', { className: 'gwp-folds' },
    current && current.youGet?.length
      ? h('details', { className: 'gwp-card gwp-fold-card', 'aria-label': t('progress.youGet') },
        h('summary', { className: 'gwp-fold-summary' },
          h('span', { className: 'gwp-fold-icon is-gold' }, h(Icon, { name: 'flag', size: 13 })),
          h('span', { className: 'gwp-fold-title' }, t('progress.youGet')),
          h('span', { className: 'gwp-fold-badge' }, String(current.youGet.length)),
          h(Icon, { name: 'chevronDown', size: 14, className: 'gwp-fold-chevron' })),
        h('div', { className: 'gwp-fold-body' },
          h('ul', { className: 'gwp-user-list' }, current.youGet.map((item, index) => h('li', { key: index }, item)))))
      : null,

    current
      ? h('details', { className: 'gwp-card gwp-fold-card', 'aria-label': t('progress.draft') },
        h('summary', { className: 'gwp-fold-summary' },
          h('span', { className: 'gwp-fold-icon is-sky' }, h(Icon, { name: 'file', size: 13 })),
          h('span', { className: 'gwp-fold-title' }, t('progress.draft')),
          draft.length > 0 ? h('span', { className: 'gwp-fold-badge' }, String(draft.length)) : null,
          h(Icon, { name: 'chevronDown', size: 14, className: 'gwp-fold-chevron' })),
        h('div', { className: 'gwp-fold-body' },
          draft.length > 0
            ? h(React.Fragment, null,
              h('p', { className: 'gwp-muted' }, t('progress.draftReadonly')),
              h('dl', { className: 'gwp-draft-list', style: { marginTop: '9px' } },
                draft.map(({ field, text }) => h('div', { key: field.key, className: 'gwp-draft-row' },
                  h('dt', null, field.label), h('dd', null, text)))))
            : h('p', { className: 'gwp-muted' }, t('progress.noDraft'))))
      : null,

    roster.length > 0
      ? h('details', { className: 'gwp-card gwp-fold-card', 'aria-label': t('progress.team') },
        h('summary', { className: 'gwp-fold-summary' },
          h('span', { className: 'gwp-fold-icon is-mint' }, h(Icon, { name: 'users', size: 13 })),
          h('span', { className: 'gwp-fold-title' }, t('progress.team')),
          h('span', { className: 'gwp-fold-badge' }, String(roster.length)),
          h(Icon, { name: 'chevronDown', size: 14, className: 'gwp-fold-chevron' })),
        h('div', { className: 'gwp-fold-body' },
          h('p', { className: 'gwp-muted' }, t('progress.rosterNote')),
          h('div', { className: 'gwp-roster' },
            roster.slice(0, 8).map((role) => h('span', { key: role.name, className: 'gwp-chip', title: role.mission }, role.title)),
            roster.length > 8 ? h('span', { className: 'gwp-chip' }, tf(t, 'progress.moreRoles', { count: String(roster.length - 8) })) : null)))
      : null,

    current && report
      ? h('details', { className: 'gwp-card gwp-fold-card', 'aria-label': t('progress.report') },
        h('summary', { className: 'gwp-fold-summary' },
          h('span', { className: 'gwp-fold-icon is-rose' }, h(Icon, { name: 'message', size: 13 })),
          h('span', { className: 'gwp-fold-title' }, `${t('progress.report')}${report.submittedAt ? ` · ${formatDate(report.submittedAt)}` : ''}`),
          h(Icon, { name: 'chevronDown', size: 14, className: 'gwp-fold-chevron' })),
        h('div', { className: 'gwp-fold-body' },
          h('p', { className: 'gwp-report-text' }, report.summary || '—'),
          report.risks ? h(React.Fragment, null,
            h('h4', { className: 'gwp-subhead' }, t('progress.risks')),
            h('p', { className: 'gwp-report-text' }, report.risks)) : null))
      : null,

    ),

    h('footer', { className: 'gwp-footer' },
      h('details', null,
        h('summary', null, t('progress.advanced')),
        h('div', { className: 'gwp-advanced' },
          h('p', { className: 'gwp-muted' }, t('progress.advancedHint')),
          h('button', { type: 'button', className: 'gwp-linkbtn', onClick: openPanel },
            h(Icon, { name: 'book', size: 14 }), t('progress.openAdvanced'))))))
}

/** Read-only development progress for the Session's game project. Always updates itself. */
export function ProgressTab({ sessionId, useSession, openPanel, t }: {
  sessionId: string
  useSession: (selector: (snapshot: any) => any) => any
  openPanel: () => void
  t: Translate
}) {
  const cwd = useSession((snapshot) => snapshot.cwd)
  const { project, loading, error, reload, applyProject } = useSessionProject(cwd)
  const liveTeam = useSessionLiveTeam(sessionId, project?.path, Boolean(project))
  if (!project) {
    if (loading) {
      return h('div', { className: 'gwp-root' },
        h('style', null, PROGRESS_CSS),
        h('div', { className: 'gwp-loading', role: 'status' }, h('span', { className: 'gwp-spinner' }), t('progress.loading')))
    }
    return h(EmptyProgress, { t, error: error || undefined, retry: reload })
  }
  return h(ProgressContent, {
    project, error, reload, openPanel, onProject: applyProject, t,
    liveTeam: liveTeam.snapshot, liveTeamLoading: liveTeam.loading, liveTeamError: liveTeam.error,
  })
}
