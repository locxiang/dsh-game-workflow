/** Project workbench: owns project/session UI state and composes the stage view. */

import { React, h, useState, useEffect, useRef } from '../runtime'
import { request } from '../api'
import { CSS } from '../styles'
import {
  cx, formatDate, localMissingFields, mergeDraft, summaryFromProject, tf, valuesFromStage,
} from '../helpers'
import { Icon } from '../components/icons'
import {
  Btn, ConfirmDialog, CreateDialog, OpenDialog, ProgressBar, RosterDialog, Spinner,
} from '../components/base'
import { Wizard, DirectionCard } from '../components/wizard'
import { TeamCard } from '../components/team'
import { DirectorCard, StageGuide } from '../components/director'
import { PromptCard, ReportCard } from '../components/feedback'
import { StageRail, StageForm, GateCard } from '../components/stage'
import { HomePage } from './HomePage'
import type { BootstrapPayload, FieldValue, ProjectView, SpecPayload, StageId, StageView } from '../../shared/contract'

const LAST_PROJECT_KEY = 'game-workflow:last-project'

type ToastKind = 'success' | 'info' | 'warn' | 'error'
interface ToastState { message: string; kind: ToastKind }
interface DialogState {
  kind: string
  stageId?: StageId
  title?: string
  subtitle?: string
  body?: string[]
  extra?: unknown
  confirmLabel?: string
  tone?: string
  [key: string]: unknown
}

function readLastProject() {
  try { return localStorage.getItem(LAST_PROJECT_KEY) } catch { return null }
}

function rememberProject(projectPath) {
  try { localStorage.setItem(LAST_PROJECT_KEY, projectPath) } catch { /* storage is optional */ }
}

function mergeProjectSummary(projects, project) {
  const summary = summaryFromProject(project)
  return [summary, ...(projects || []).filter((item) => item.path !== project.path)]
}

export function GameWorkflowPage({ t, api = request, pickDirectory, goConversation }) {
  const [boot, setBoot] = useState<BootstrapPayload | null>(null)
  const [booting, setBooting] = useState(true)
  const [bootError, setBootError] = useState('')
  const [project, setProject] = useState<ProjectView | null>(null)
  const [loadingProject, setLoadingProject] = useState(false)
  const [selectedStageId, setSelectedStageId] = useState<StageId | null>(null)
  const [draftFields, setDraftFields] = useState<Record<string, FieldValue>>({})
  const [dirty, setDirty] = useState(false)
  const [pending, setPending] = useState('')
  const pendingRef = useRef('')
  const [toast, setToast] = useState<ToastState | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [dialog, setDialog] = useState<DialogState | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [showOpen, setShowOpen] = useState(false)
  const previousCurrent = useRef<StageId | 'done' | null>(null)

  useEffect(() => { pendingRef.current = pending }, [pending])
  useEffect(() => {
    return () => { if (toastTimer.current) clearTimeout(toastTimer.current) }
  }, [])

  function showToast(message: string, kind: ToastKind = 'success') {
    if (!message) return
    setToast({ message, kind })
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 4800)
  }

  function updateBootWithProject(projectData: ProjectView) {
    setBoot((previous) => previous
      ? { ...previous, projects: mergeProjectSummary(previous.projects, projectData) }
      : previous)
  }

  function syncDraftFromProject(projectData: ProjectView, stageId?: StageId | null) {
    const resolvedId = stageId || (projectData.currentStage === 'done' ? 'G7' : projectData.currentStage)
    const stage = projectData.stages.find((item) => item.id === resolvedId)
      || projectData.stages[projectData.stages.length - 1]
    if (stage) setDraftFields(valuesFromStage(stage))
    setDirty(false)
  }

  function adoptProject(projectData: ProjectView, specData?: SpecPayload) {
    setProject(projectData)
    if (specData) setBoot((previous) => previous ? { ...previous, spec: specData } : previous)
    const initial = projectData.currentStage === 'done' ? 'G7' : projectData.currentStage
    previousCurrent.current = projectData.currentStage
    setSelectedStageId(initial)
    syncDraftFromProject(projectData, initial)
    setDialog(null)
    setShowCreate(false)
    setShowOpen(false)
    setPending('')
    rememberProject(projectData.path)
  }

  async function loadWorkspace() {
    setBooting(true)
    setBootError('')
    try {
      const data = await request({ action: 'bootstrap' })
      setBoot(data)
      setBooting(false)
      const last = readLastProject()
      if (last && data.projects.some((item) => item.path === last)) {
        setLoadingProject(true)
        try {
          const opened = await request({ action: 'open', path: last })
          adoptProject(opened.project, opened.spec)
          updateBootWithProject(opened.project)
        } catch {
          // A stale remembered path must never block the project picker.
        } finally {
          setLoadingProject(false)
        }
      }
    } catch (error) {
      setBootError(error.message || t('toast.generic'))
      setBooting(false)
    }
  }

  useEffect(() => { void loadWorkspace() }, [])

  // Poll only while this panel is visible. The polling call is read-only; it
  // refreshes the view after the planning agent updates the workflow via tool.
  useEffect(() => {
    if (!project) return undefined
    let alive = true
    const tick = async () => {
      if (!alive || pendingRef.current || document.visibilityState === 'hidden') return
      try {
        const result = await request({ action: 'get', path: project.path })
        if (!alive || !result?.project) return
        setProject((previous) => previous && previous.path === result.project.path ? result.project : previous)
      } catch {
        // A transient poll failure is not a user action failure; stay quiet.
      }
    }
    const timer = setInterval(tick, 4000)
    const onVisible = () => { if (document.visibilityState === 'visible') void tick() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [project?.path])

  // A remote or local gate pass moves the selection to the newly opened stage.
  useEffect(() => {
    if (!project) {
      previousCurrent.current = null
      return
    }
    const current = project.currentStage
    if (previousCurrent.current !== current) {
      const wasOnPreviousCurrent = previousCurrent.current === null || selectedStageId === previousCurrent.current
      if (wasOnPreviousCurrent) {
        setSelectedStageId(current === 'done' ? 'G7' : current)
        setDirty(false)
      }
      previousCurrent.current = current
    }
  }, [project?.currentStage, project?.path])

  const stages = project?.stages || []
  const currentStage = project
    ? (stages.find((item) => item.id === (project.currentStage === 'done' ? 'G7' : project.currentStage)) || stages[stages.length - 1])
    : null
  const selectedStage = stages.find((item) => item.id === selectedStageId) || currentStage
  const selectedSignature = selectedStage?.status === 'current'
    ? JSON.stringify(selectedStage.fields.map((field) => [field.key, field.value]))
    : ''
  const isCurrent = selectedStage?.status === 'current'
  const isDesign = selectedStage?.id === 'G1' || selectedStage?.id === 'G2'
  const archivedWorkorders = project?.archivedWorkOrders || []
  const localMissing = isCurrent ? localMissingFields(selectedStage, draftFields) : []
  const nextStage = project?.nextStage ? stages.find((item) => item.id === project.nextStage) : null
  const nextTitle = nextStage ? `${nextStage.id} ${nextStage.title}` : ''

  // Keep the form aligned with the server only while the user has no local edits.
  useEffect(() => {
    if (!isCurrent || dirty) return
    setDraftFields(valuesFromStage(selectedStage))
  }, [selectedStage?.id, selectedSignature, dirty, project?.path, isCurrent])

  async function handleChooseProject(projectPath) {
    if (pending) return
    setLoadingProject(true)
    try {
      const result = await request({ action: 'open', path: projectPath })
      adoptProject(result.project, result.spec)
      updateBootWithProject(result.project)
    } catch (error) {
      showToast(error.message || t('toast.generic'), 'error')
    } finally {
      setLoadingProject(false)
    }
  }

  async function handleCreate(form) {
    const result = await request({ action: 'create', path: form.path, name: form.name })
    adoptProject(result.project, result.spec)
    updateBootWithProject(result.project)
    if (result.warnings?.length) {
      showToast(tf(t, 'toast.openWarning', { warning: result.warnings.join(' ') }), 'warn')
    } else {
      showToast(t('toast.projectReady'), 'success')
    }
    return result
  }

  async function handleOpenExisting(projectPath) {
    const result = await request({ action: 'open', path: projectPath })
    adoptProject(result.project, result.spec)
    updateBootWithProject(result.project)
    if (result.warnings?.length) {
      showToast(tf(t, 'toast.openWarning', { warning: result.warnings.join(' ') }), 'warn')
    } else {
      showToast(t('toast.existingOpened'), 'success')
    }
    return result
  }

  async function goHome() {
    if (pending) return
    setProject(null)
    setSelectedStageId(null)
    setDraftFields({})
    setDirty(false)
    setDialog(null)
    setLoadingProject(false)
    try {
      const data = await request({ action: 'bootstrap' })
      setBoot((previous) => previous ? { ...previous, projects: data.projects, spec: data.spec } : data)
      setBootError('')
    } catch (error) {
      showToast(error.message || t('toast.generic'), 'error')
    }
  }

  async function handleRefresh() {
    if (!project || pending) return
    setPending('refresh')
    try {
      const result = await request({ action: 'get', path: project.path })
      setProject(result.project)
      showToast(t('toast.refreshed'), 'info')
    } catch (error) {
      showToast(error.message || t('toast.generic'), 'error')
    } finally {
      setPending('')
    }
  }

  function handleFieldChange(key, value) {
    if (!selectedStage || !isCurrent || pending === 'save' || pending === 'approve' || pending === 'draft') return
    setDraftFields((previous) => ({ ...mergeDraft(selectedStage, previous), [key]: value }))
    setDirty(true)
  }

  async function handleSaveFields(silent = false) {
    if (!project || !selectedStage || !isCurrent || pendingRef.current) return null
    const stage = selectedStage
    setPending('save')
    try {
      const result = await request({
        action: 'saveFields',
        path: project.path,
        stageId: stage.id,
        fields: mergeDraft(stage, draftFields),
      })
      setProject(result.project)
      syncDraftFromProject(result.project, stage.id)
      if (!silent) showToast(result.changed ? t('common.saved') : t('toast.noChanges'), 'success')
      return result
    } catch (error) {
      showToast(error.message || t('toast.generic'), 'error')
      throw error
    } finally {
      setPending('')
    }
  }

  async function approveCurrent() {
    if (!project || !selectedStage || !isCurrent) return
    const missing = localMissingFields(selectedStage, draftFields)
    if (missing.length > 0) {
      showToast(tf(t, 'form.localMissing', { labels: missing.join('、') }), 'error')
      return
    }
    setPending('approve')
    try {
      const result = await request({ action: 'approveWorkOrder', path: project.path })
      setProject(result.project)
      syncDraftFromProject(result.project, selectedStage.id)
      showToast(result.message, 'success')
    } catch (error) {
      showToast(error.message || t('toast.generic'), 'error')
    } finally {
      setPending('')
    }
  }

  async function handleApproveClick() {
    if (pending || !selectedStage || !isCurrent) return
    if (!selectedStage.workOrder) return
    const missing = localMissingFields(selectedStage, draftFields)
    if (missing.length > 0) {
      showToast(tf(t, 'form.localMissing', { labels: missing.join('、') }), 'error')
      return
    }
    if (dirty) {
      try {
        await handleSaveFields(true)
      } catch {
        return
      }
    }
    await approveCurrent()
  }

  async function handleFillDraft(overwrite) {
    if (!project || !selectedStage || !isCurrent || pending) return
    const stage = selectedStage
    setPending('draft')
    try {
      let base = project
      if (dirty) {
        const saved = await request({
          action: 'saveFields', path: base.path, stageId: stage.id, fields: mergeDraft(stage, draftFields),
        })
        base = saved.project
        setProject(base)
        syncDraftFromProject(base, stage.id)
      }
      const result = await request({
        action: 'applyStageDraft', path: base.path, overwrite: Boolean(overwrite),
      })
      setProject(result.project)
      syncDraftFromProject(result.project, result.project.currentStage)
      showToast(result.message || t('toast.noChanges'), result.filled > 0 ? 'success' : 'info')
    } catch (error) {
      showToast(error.message || t('toast.generic'), 'error')
    } finally {
      setPending('')
    }
  }

  async function applyBlueprintFlow(blueprint: any, overwrite?: boolean, targets?: string[]) {
    let base: ProjectView | null = project
    if (!base) throw new Error(t('toast.generic'))
    if (dirty && selectedStage && isCurrent && isDesign) {
      const saved = await request({
        action: 'saveFields',
        path: base.path,
        stageId: selectedStage.id,
        fields: mergeDraft(selectedStage, draftFields),
      })
      const nextBase: ProjectView = saved.project
      base = nextBase
      setProject(nextBase)
      syncDraftFromProject(nextBase, selectedStage.id)
    }
    const body: { action: string; path: string; blueprint: unknown; overwrite: boolean; targets?: string[] } = {
      action: 'applyBlueprint', path: base.path, blueprint, overwrite: Boolean(overwrite),
    }
    if (targets) body.targets = targets
    const result = await request(body)
    setProject(result.project)
    syncDraftFromProject(result.project, result.project.currentStage)
    updateBootWithProject(result.project)
    showToast(result.message || t('toast.noChanges'), result.filled > 0 ? 'success' : 'info')
    return result
  }

  async function handleG2Fill() {
    if (!project?.blueprint || pending) return
    setPending('blueprint')
    try {
      await applyBlueprintFlow(project.blueprint, false, ['G2'])
    } catch (error) {
      showToast(error.message || t('toast.generic'), 'error')
    } finally {
      setPending('')
    }
  }

  function handleSelectStage(stageId) {
    if (!project || !selectedStage || pending || stageId === selectedStage.id) return
    if (dirty) {
      setDialog({
        kind: 'switch',
        stageId,
        title: t('form.confirmTitleDirty'),
        body: [t('form.confirmDirtyBody')],
        confirmLabel: t('form.confirmDitch'),
        tone: 'danger',
      })
      return
    }
    setSelectedStageId(stageId)
  }

  async function handleToggleCheck(key, value) {
    if (!project || !selectedStage || !isCurrent || pending) return
    setPending('check')
    try {
      const result = await request({
        action: 'setCheck', path: project.path, stageId: selectedStage.id, key, value,
      })
      setProject(result.project)
    } catch (error) {
      showToast(error.message || t('toast.generic'), 'error')
    } finally {
      setPending('')
    }
  }

  function handlePassClick() {
    if (!selectedStage || !project || pending || !selectedStage.readiness?.confirmable) return
    const stageLabel = `${selectedStage.id} ${selectedStage.title}`
    const body = [`${t('gate.passConfirmBody')}${nextTitle ? ` 下一步：${nextTitle}。` : ''}`]
    if (selectedStage.id === 'G7') body.push(t('gate.passConfirmFinal'))
    setDialog({
      kind: 'pass',
      title: tf(t, 'gate.passConfirmTitle', { stage: stageLabel }),
      body,
      confirmLabel: selectedStage.id === 'G5' ? t('gate.passG5')
        : selectedStage.id === 'G7' ? t('gate.passFinal') : t('gate.pass'),
      tone: 'primary',
    })
  }

  function handleReopenClick() {
    if (!project?.reopenTarget || pending) return
    const target = stages.find((item) => item.id === project.reopenTarget)
    if (!target) return
    setDialog({
      kind: 'reopen',
      title: tf(t, 'gate.reopenTitle', { stage: `${target.id} ${target.title}` }),
      body: [t('gate.reopenBody')],
      confirmLabel: t('gate.reopenConfirm'),
      tone: 'danger',
    })
  }

  function handleArchiveClick() {
    if (!project || pending) return
    setDialog({
      kind: 'archive',
      title: t('gate.archiveTitle'),
      body: [t('gate.archiveBody')],
      confirmLabel: t('gate.archiveConfirm'),
      tone: 'primary',
    })
  }

  function handleOverwriteDraftClick() {
    if (!project || !isCurrent || pending) return
    setDialog({
      kind: 'overwriteStageDraft',
      title: t('stageDraft.overwriteTitle'),
      body: [t('stageDraft.overwriteBody')],
      confirmLabel: t('stageDraft.overwriteConfirm'),
      tone: 'danger',
    })
  }

  function handleOverwriteG2Click() {
    if (!project?.blueprint || pending) return
    setDialog({
      kind: 'applyG2',
      title: t('direction.overwriteTitle'),
      body: [t('direction.overwriteBody')],
      confirmLabel: t('direction.overwriteConfirm'),
      tone: 'danger',
    })
  }

  async function handleConfirm(chosen: DialogState | null) {
    if (!chosen || pending || !project) return
    if (chosen.kind === 'switch') {
      setDirty(false)
      setDialog(null)
      if (chosen.stageId) setSelectedStageId(chosen.stageId)
      return
    }
    if (chosen.kind === 'overwriteStageDraft') {
      setDialog(null)
      await handleFillDraft(true)
      return
    }
    if (chosen.kind === 'applyG2') {
      setPending('blueprint')
      try {
        await applyBlueprintFlow(project.blueprint, true, ['G2'])
      } catch (error) {
        showToast(error.message || t('toast.generic'), 'error')
      } finally {
        setPending('')
        setDialog(null)
      }
      return
    }
    const actions: Record<string, { pendingKey: string; api: string; kind: ToastKind; extra?: Record<string, unknown> }> = {
      pass: { pendingKey: 'pass', api: 'passGate', kind: 'success', extra: { confirmChecks: true } },
      reopen: { pendingKey: 'reopen', api: 'reopenStage', kind: 'info', extra: { stageId: project.reopenTarget } },
      archive: { pendingKey: 'archive', api: 'archiveWorkOrder', kind: 'success' },
    }
    const action = actions[chosen.kind]
    if (!action) return
    setPending(action.pendingKey)
    try {
      const result = await request({
        action: action.api, path: project.path, ...(action.extra || {}),
      })
      setProject(result.project)
      updateBootWithProject(result.project)
      setDirty(false)
      if (chosen.kind === 'archive') syncDraftFromProject(result.project, 'G6')
      showToast(result.message || t('toast.generic'), action.kind)
      setDialog(null)
    } catch (error) {
      setDialog(null)
      showToast(error.message || t('toast.generic'), 'error')
    } finally {
      setPending('')
    }
  }

  function handleGoConversation() {
    goConversation?.()
  }

  const createDialog = showCreate
    ? h(CreateDialog, {
      t, pickDirectory, onCreate: handleCreate, onClose: () => { if (!pending) setShowCreate(false) },
    })
    : null
  const openDialog = showOpen
    ? h(OpenDialog, {
      t, pickDirectory, onOpen: handleOpenExisting, onClose: () => { if (!pending) setShowOpen(false) },
    })
    : null
  const rosterDialog = dialog?.kind === 'roster'
    ? h(RosterDialog, { t, project, onClose: () => setDialog(null) })
    : null
  const confirmDialog = dialog && dialog.kind !== 'roster'
    ? h(ConfirmDialog, {
      t, dialog, onCancel: () => { if (!pending) setDialog(null) },
      onConfirm: handleConfirm, busy: Boolean(pending),
    })
    : null
  const toastView = toast
    ? h('div', { className: `gw-toast gw-toast-${toast.kind}`, role: 'status', 'aria-live': 'polite' },
      h(Icon, { name: toast.kind === 'error' || toast.kind === 'warn' ? 'alert' : 'check', size: 17 }),
      h('span', null, toast.message))
    : null

  if (!project) {
    return h(React.Fragment, null,
      h('style', { key: 'gw-style' }, CSS),
      h(HomePage, {
        t,
        spec: boot?.spec || null,
        projects: boot?.projects || [],
        loading: booting || (!boot && !bootError),
        error: bootError,
        onRetry: () => { void loadWorkspace() },
        onNew: () => setShowCreate(true),
        onOpen: () => setShowOpen(true),
        onChoose: handleChooseProject,
        loadingProject,
      }),
      createDialog, openDialog, toastView)
  }

  if (!selectedStage || !currentStage) return null
  const stage = selectedStage
  const titleKey = stage.id === 'G6' ? t('badge.current') : ''
  return h(React.Fragment, null,
    h('style', { key: 'gw-style' }, CSS),
    h('div', { className: 'gw-root gw-project-root' },
      h('header', { className: 'gw-topbar' },
        h('div', { className: 'gw-topbar-left' },
          h('div', { className: 'gw-brand gw-brand-compact' },
            h('span', { className: 'gw-brand-mark' }, h(Icon, { name: 'gamepad', size: 19 })),
            h('span', { className: 'gw-brand-text' }, h('strong', null, t('panel.title')))),
          h('span', { className: 'gw-topbar-divider' }),
          h('button', {
            type: 'button', className: 'gw-back-btn', onClick: goHome, disabled: Boolean(pending),
            title: t('common.backHome'),
          }, h(Icon, { name: 'arrowLeft', size: 16 }), h('span', null, t('common.backHome'))),
          h('span', { className: 'gw-topbar-dot' }, '·'),
          h('span', { className: 'gw-topbar-project', title: project.path }, project.name)),
        h('div', { className: 'gw-topbar-right' },
          project.team?.count > 0
            ? h('button', {
              type: 'button', className: 'gw-team-chip', onClick: () => setDialog({ kind: 'roster' }),
              title: t('top.roster'),
            }, h(Icon, { name: 'users', size: 15 }), h('span', null, tf(t, 'top.teamCount', { count: project.team.count })))
            : null,
          h(Btn, {
            kind: 'ghost', size: 'sm', icon: 'refresh', onClick: handleRefresh,
            disabled: Boolean(pending), title: t('top.refreshHint'),
          }, t('common.refresh')))),
      h('div', { className: 'gw-scroll' },
        h('div', { className: 'gw-wrap gw-project-wrap' },
          h('section', { className: 'gw-project-head' },
            h('div', { className: 'gw-project-head-main' },
              h('div', { className: 'gw-eyebrow' }, h(Icon, { name: 'folder', size: 13 }), t('badge.project'), ' / ', t('badge.local')),
              h('h1', null, project.name),
              h('code', { className: 'gw-project-path' }, project.path)),
            h('div', { className: 'gw-project-progress' },
              h('div', { className: 'gw-progress-top' },
                h('strong', null, tf(t, 'home.progress', { passed: project.passedCount, total: project.totalStages })),
                h('span', null, project.completed ? t('badge.completed') : `${project.currentStage} · ${project.currentTitle}`)),
              h(ProgressBar, { value: project.progress }))),
          project.completed
            ? h('section', { className: 'gw-done-banner', 'aria-label': t('done.title') },
              h('span', { className: 'gw-done-icon' }, h(Icon, { name: 'flag', size: 26 })),
              h('div', { className: 'gw-done-main' },
                h('div', { className: 'gw-eyebrow' }, t('done.eyebrow')),
                h('h2', null, t('done.title')),
                h('p', null, t('done.desc')),
                h('div', { className: 'gw-done-grid' },
                  h('div', null, h('h3', null, t('done.deliver')),
                    h('ul', null, ['done.li1', 'done.li2', 'done.li3'].map((key) => h('li', { key }, t(key))))),
                  h('p', { className: 'gw-fineprint' }, t('done.reopenHint')))))
            : null,
          h(StageRail, { t, project, selectedStageId: stage.id, onSelect: handleSelectStage }),
          h('div', { className: 'gw-layout' },
            h('main', { className: 'gw-main-col' },
              h('section', { className: 'gw-stage-head' },
                h('span', { className: `gw-stage-code-big is-${stage.status}` }, stage.id),
                h('div', { className: 'gw-stage-head-text' },
                  h('div', { className: 'gw-eyebrow' },
                    `${stage.phase} · ${stage.status === 'passed' ? t('stage.passed') : stage.status === 'current' ? t('stage.current') : t('stage.locked')}`),
                  h('h2', null, stage.title),
                  h('p', { className: 'gw-stage-tagline' }, stage.tagline))),
              stage.status !== 'locked' && stage.id !== 'G0'
                ? h(DirectorCard, {
                  t, project, stage, pending,
                  canApprove: !dirty && localMissing.length === 0,
                  onGoConversation: handleGoConversation,
                  onApprove: handleApproveClick,
                })
                : null,
              h('details', {
                className: 'gw-advanced gw-stage-advanced',
                open: stage.status === 'locked' || (stage.id === 'G0' && stage.status === 'current'),
              },
                h('summary', { className: 'gw-advanced-summary' },
                  h(Icon, { name: 'edit', size: 14 }), t('advanced.open')),
                h('p', { className: 'gw-advanced-hint' }, t('advanced.hint')),
                h(StageGuide, { t, stage }),
              stage.id === 'G0' && stage.status === 'passed'
                ? h('section', { className: 'gw-autocomplete-card' },
                  h(Icon, { name: 'check', size: 20 }),
                  h('div', null, h('strong', null, t('stage.autoPassed')), h('p', null, t('stage.autoNote'))))
                : null,
              isCurrent && stage.id === 'G1'
                ? h(Wizard, { t, project, boot, onApply: applyBlueprintFlow })
                : null,
              isCurrent && stage.id === 'G2'
                ? h(DirectionCard, {
                  t, project, disabled: Boolean(pending), onFill: handleG2Fill, onOverwrite: handleOverwriteG2Click,
                })
                : null,
              isCurrent && stage.orchestration
                ? h(TeamCard, { t, project, boot, stage, onOpenRoster: () => setDialog({ kind: 'roster' }) })
                : null,
              stage.status === 'locked'
                ? h('section', { className: 'gw-locked-card' },
                  h('span', { className: 'gw-big-lock' }, h(Icon, { name: 'lock', size: 24 })),
                  h('div', null, h('h3', null, t('stage.lockedNotice')), h('p', null, t('stage.lockedDesc'))),
                  h(Btn, {
                    kind: 'secondary', icon: 'arrowLeft', onClick: () => setSelectedStageId(currentStage.id),
                  }, t('stage.backToCurrent')))
                : stage.status === 'passed' && !stage.workOrder && stage.id !== 'G0'
                  ? h('div', { className: 'gw-passed-note' }, h(Icon, { name: 'check', size: 16 }), t('stage.passedNotice'))
                  : null,
              isCurrent && stage.id !== 'G0' && stage.id !== 'G5'
                ? h(PromptCard, {
                  t, stage, prompt: stage.prompt, onGoConversation: handleGoConversation,
                })
                : null,
              stage.status !== 'locked' && stage.fields.length > 0
                ? h(StageForm, {
                  t,
                  stage,
                  draftFields,
                  dirty,
                  pending,
                  localMissing,
                  archivedWorkorders,
                  onFieldChange: handleFieldChange,
                  onSave: () => { void handleSaveFields(false).catch(() => {}) },
                  onApprove: handleApproveClick,
                  onFillDraft: () => { void handleFillDraft(false) },
                  onOverwriteDraft: handleOverwriteDraftClick,
                })
                : null)),
            h('aside', { className: 'gw-side-col' },
              stage.status !== 'locked' ? h(GateCard, {
                t, project, stage, dirty, localMissing, pending, nextTitle,
                onToggleCheck: (key, value) => { void handleToggleCheck(key, value) },
                onPass: handlePassClick,
                onReopen: handleReopenClick,
                onArchive: handleArchiveClick,
                onBackToCurrent: () => setSelectedStageId(currentStage.id),
              }) : null,
              stage.report || stage.plan ? h(ReportCard, { t, stage }) : null,
              null))),
        h('div', { className: 'gw-page-foot' },
          h(Icon, { name: 'lock', size: 13 }),
          h('span', null, t('gate.passHint'))),
      createDialog, openDialog, rosterDialog, confirmDialog, toastView)))
}
