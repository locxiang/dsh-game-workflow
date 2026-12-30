/** Stage navigation, editable gate form and the user-only gate card. */

import { React, h } from '../runtime'
import { Icon } from './icons'
import { Badge, Btn } from './base'
import { FieldEditor } from './fields'
import { cx, formatDate, mergeDraft, tf } from '../helpers'

export function StageRail({ t, project, selectedStageId, onSelect }) {
  const labels = { passed: t('stage.passed'), current: t('stage.current'), locked: t('stage.locked') }
  return h('nav', { className: 'gw-rail', 'aria-label': t('panel.title') },
    project.stages.map((stage) => h('button', {
      key: stage.id,
      type: 'button',
      className: cx('gw-rail-item', `is-${stage.status}`, selectedStageId === stage.id && 'is-selected'),
      onClick: () => onSelect(stage.id),
      'aria-pressed': selectedStageId === stage.id,
      title: `${stage.id} ${stage.title} · ${labels[stage.status]}`,
    },
      h('span', { className: 'gw-rail-top' },
        h('span', { className: 'gw-rail-code' }, stage.id),
        stage.status === 'passed' ? h(Icon, { name: 'check', size: 14 }) : stage.status === 'locked' ? h(Icon, { name: 'lock', size: 13 }) : h('span', { className: 'gw-rail-dot' })),
      h('span', { className: 'gw-rail-title' }, stage.title))))
}

export function StageForm({
  t, stage, draftFields, dirty, pending, localMissing, archivedWorkorders,
  onFieldChange, onSave, onApprove, onFillDraft, onOverwriteDraft,
}) {
  const readOnly = stage.status !== 'current'
  const formBusy = pending === 'save' || pending === 'approve' || pending === 'draft'
  const values = mergeDraft(stage, draftFields)
  const titleKey = stage.id === 'G1' ? 'form.titleBrief'
    : stage.id === 'G2' ? 'form.titleSlice'
      : stage.id === 'G5' ? 'form.titleReview'
        : stage.workOrder ? 'form.titleWork' : 'form.titleDefault'
  const descKey = readOnly ? 'form.descPassed'
    : stage.id === 'G1' ? 'form.descBrief'
      : stage.id === 'G2' ? 'form.descSlice'
        : stage.id === 'G5' ? 'form.descReview'
          : stage.workOrder ? 'form.descWork' : 'form.descBrief'
  const archived = (archivedWorkorders || []).filter((entry) => entry.stageId === 'G6')

  if (readOnly && stage.workOrder && !stage.workOrderId) {
    if (archived.length === 0) return null
    return h('section', { className: 'gw-card gw-archived-card' },
      h('div', { className: 'gw-card-head' },
        h('div', { className: 'gw-card-head-main' },
          h('span', { className: 'gw-icon-tile' }, h(Icon, { name: 'folder', size: 20 })),
          h('div', null, h('h2', null, '已归档的 G6 工作单'), h('p', null, `共 ${archived.length} 批，保存在 docs/work-orders/`)))),
      h('div', { className: 'gw-archived-list' }, archived.map((entry) => h('div', { key: entry.workOrderId, className: 'gw-archived-row' },
        h('code', null, entry.workOrderId), h('span', null, entry.title || '未填写标题'), h('em', null, formatDate(entry.archivedAt))))))
  }

  const workorderMissing = localMissing || []
  const canSaveDraft = dirty && !formBusy
  let approveLabel = t('form.approve')
  let approveDisabled = formBusy
  if (dirty) {
    approveLabel = stage.approved ? t('form.reapprove') : t('form.approveDirty')
    approveDisabled = approveDisabled || workorderMissing.length > 0
  } else if (stage.approved) {
    approveLabel = t('form.approved')
    approveDisabled = true
  } else {
    approveDisabled = approveDisabled || workorderMissing.length > 0
  }
  const footerHint = workorderMissing.length > 0
    ? tf(t, 'form.localMissing', { labels: workorderMissing.join('、') })
    : dirty ? t('form.dirtyHint') : (stage.approved ? t('form.savedHint') : t('form.dirtyHint'))

  return h('section', { className: cx('gw-card gw-form-card', readOnly && 'is-readonly') },
    h('div', { className: 'gw-card-head' },
      h('div', { className: 'gw-card-head-main' },
        h('span', { className: 'gw-icon-tile' }, h(Icon, { name: 'edit', size: 20 })),
        h('div', null,
          h('div', { className: 'gw-form-title-line' },
            h('h2', null, t(titleKey)),
            !readOnly && dirty ? h(Badge, { tone: 'warn' }, t('form.unsaved')) : null,
            !readOnly && stage.workOrder && stage.approved ? h(Badge, { tone: 'success', icon: 'check' }, t('stage.passed') === '已通过' ? t('form.approved') : '') : null),
          h('p', null, t(descKey)))),
      !readOnly && stage.workOrder ? h('div', { className: 'gw-form-head-actions' },
        h(Btn, { kind: 'ghost', size: 'sm', icon: 'sparkles', onClick: onFillDraft, disabled: formBusy }, t('form.draftBtn')),
        h(Btn, { kind: 'ghost', size: 'sm', icon: 'rotate', onClick: onOverwriteDraft, disabled: formBusy }, t('form.overwriteBtn'))) : null),
    !readOnly && stage.id === 'G6' && archived.length > 0
      ? h('div', { className: 'gw-archived-line' }, h(Icon, { name: 'folder', size: 15 }),
        h('span', null, tf(t, 'gate.archivedCount', { count: archived.length })),
        archived.map((entry) => h('code', { key: entry.workOrderId }, entry.workOrderId))) : null,
    !readOnly && stage.workOrder && stage.workOrderId && stage.approved && !dirty && !archived.includes(undefined)
      ? h('div', { className: 'gw-approved-line' }, h(Icon, { name: 'check', size: 15 }), t('form.approved'))
      : null,
    h('div', { className: 'gw-form-fields' }, stage.fields.map((field) => h(FieldEditor, {
      key: field.key,
      t,
      field,
      value: values[field.key],
      onChange: (value) => onFieldChange(field.key, value),
      readOnly: readOnly || formBusy,
    }))),
    !readOnly
      ? h('div', { className: 'gw-form-foot' },
        h('div', { className: 'gw-form-foot-main' },
          !formBusy && footerHint ? h('p', { className: cx('gw-form-foot-hint', workorderMissing.length > 0 && 'is-warn') }, footerHint) : null,
          (stage.workOrder || stage.id === 'G1' || stage.id === 'G2') && !archived.includes(undefined) && formBusy
            ? null : null),
        h('div', { className: 'gw-form-foot-actions' },
          stage.workOrder
            ? h(React.Fragment, null,
              h(Btn, { kind: 'secondary', onClick: onSave, disabled: !canSaveDraft }, formBusy && pending === 'save' ? t('form.approving') : t('form.saveDraft')),
              h(Btn, { kind: 'primary', icon: 'check', onClick: onApprove, disabled: approveDisabled }, formBusy && pending === 'approve' ? t('form.approving') : approveLabel))
            : h(Btn, {
              kind: 'primary', icon: 'check', onClick: onSave, disabled: !dirty || formBusy,
            }, formBusy && pending === 'save' ? t('form.approving') : (stage.id === 'G5' ? t('form.saveReview') : t('form.saveChanges')))))
      : null)
}

export function GateCard({
  t, project, stage, dirty, localMissing, pending, nextTitle,
  onToggleCheck, onPass, onReopen, onArchive, onBackToCurrent,
}) {
  const isCurrent = stage.status === 'current'
  const pendingChecks = stage.readiness?.missingChecks || []
  const blockers = [...(stage.readiness?.blockingReasons || [])].filter((reason) => !reason.startsWith('还有过关检查未确认'))
  if (isCurrent && dirty) blockers.push(t('gate.dirtyBlocker'))
  const canPass = isCurrent && !dirty && stage.readiness?.confirmable && (localMissing || []).length === 0
  const checkDisabled = !isCurrent || Boolean(pending)
  const showArchive = isCurrent && stage.id === 'G6' && stage.workOrderId && stage.approved && stage.report?.teamSummary
  const reopened = project.reopenTarget ? project.stages.find((item) => item.id === project.reopenTarget) : null

  let badge = null
  if (stage.status === 'passed') badge = h(Badge, { tone: 'success', icon: 'check' }, t('gate.statusPassed'))
  else if (stage.status === 'locked') badge = h(Badge, { tone: 'neutral', icon: 'lock' }, t('gate.statusLocked'))
  else if (canPass) badge = h(Badge, { tone: 'success', icon: 'check' }, t('gate.statusReady'))
  else badge = h(Badge, { tone: 'warn', icon: 'clock' }, tf(t, 'gate.statusBlocked', { count: Math.max(1, blockers.length) }))

  const passLabel = stage.id === 'G5' ? t('gate.passG5')
    : stage.id === 'G7' ? t('gate.passFinal')
      : nextTitle ? tf(t, 'gate.passNext', { stage: nextTitle }) : t('gate.pass')

  return h('section', { className: 'gw-card gw-gate-card', 'aria-label': t('gate.title') },
    h('div', { className: 'gw-card-head' },
      h('div', { className: 'gw-card-head-main' },
        h('span', { className: 'gw-icon-tile' }, h(Icon, { name: 'flag', size: 20 })),
        h('div', null, h('h2', null, t('gate.title')))),
      badge),
    stage.status === 'locked'
      ? h('div', { className: 'gw-gate-locked' },
        h('span', { className: 'gw-big-lock' }, h(Icon, { name: 'lock', size: 24 })),
        h('p', null, t('stage.lockedDesc')),
        isCurrent ? null : h(Btn, { kind: 'secondary', icon: 'arrowLeft', onClick: onBackToCurrent }, t('gate.lockedBtn')))
      : h(React.Fragment, null,
        stage.status === 'passed' && stage.passedAt
          ? h('div', { className: 'gw-callout gw-callout-success' }, h(Icon, { name: 'check', size: 16 }), h('p', null, `${t('stage.passed')} · ${formatDate(stage.passedAt)}`))
          : null,
        isCurrent
          ? (canPass
            ? h('div', { className: 'gw-callout gw-callout-success' }, h(Icon, { name: 'check', size: 16 }), h('p', null, pendingChecks.length > 0 ? t('gate.readyOneClick') : t('gate.readyMessage')))
            : h('div', { className: 'gw-blockers' },
              h('span', { className: 'gw-blockers-title' }, t('gate.blocking')),
              h('ul', null, blockers.map((reason, index) => h('li', { key: index }, h(Icon, { name: 'alert', size: 14 }), h('span', null, reason))))))
          : null,
        h('details', { className: 'gw-checks-advanced' },
          h('summary', null, h(Icon, { name: 'edit', size: 13 }), t('gate.manualChecksTitle')),
          h('p', { className: 'gw-fineprint' }, t('gate.manualChecksHint')),
          h('div', { className: 'gw-check-list' }, stage.checks.map((check) => h('button', {
            key: check.key, type: 'button', role: 'checkbox', 'aria-checked': Boolean(check.value),
            className: cx('gw-check-item', check.value && 'is-checked', stage.status === 'passed' && 'is-static'),
            disabled: checkDisabled, onClick: () => onToggleCheck?.(check.key, !check.value),
          },
            h('span', { className: 'gw-check-box' }, check.value ? h(Icon, { name: 'check', size: 14 }) : null),
            h('span', { className: 'gw-check-text' }, check.label))))),
        isCurrent
          ? h('div', { className: 'gw-gate-actions' },
            h(Btn, {
              kind: 'primary', icon: 'flag', onClick: onPass, disabled: !canPass || Boolean(pending),
              title: !canPass ? (blockers[0] || '') : '',
            }, passLabel),
            h('p', { className: 'gw-fineprint gw-center-note' }, t('gate.passHint')),
            showArchive ? h('div', { className: 'gw-gate-secondary' },
              h(Btn, {
                kind: 'secondary', icon: 'folder', onClick: onArchive,
                disabled: Boolean(pending) || dirty || (localMissing || []).length > 0,
                title: dirty ? t('gate.dirtyBlocker') : '',
              }, t('gate.archive'))) : null,
            reopened ? h('div', { className: 'gw-gate-secondary' },
              h(Btn, {
                kind: 'ghost', icon: 'rotate', onClick: onReopen, disabled: Boolean(pending),
              }, tf(t, 'gate.reopen', { stage: `${reopened.id} ${reopened.title}` }))) : null)
          : null)
  )
}
