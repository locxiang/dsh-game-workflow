/** Primitive controls, modal shell and project path dialogs. */

import { React, h, useState, useEffect, useRef, useCallback } from '../runtime'
import { Icon } from './icons'
import { cx, slugify, tf } from '../helpers'

export function useEscape(handler, enabled = true) {
  useEffect(() => {
    if (!enabled) return undefined
    const onKey = (event) => { if (event.key === 'Escape') handler() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [handler, enabled])
}

export function Spinner({ size = 16 }) {
  return h('span', { className: 'gw-spinner', style: { width: size, height: size }, 'aria-hidden': true })
}

export function Badge({ tone = 'neutral', children, icon }) {
  return h('span', { className: `gw-badge gw-badge-${tone}` },
    icon ? h(Icon, { name: icon, size: 13 }) : null,
    children ? h('span', null, children) : null)
}

export function Btn({ kind = 'secondary', size = 'md', icon, children, onClick, disabled, title, type = 'button', className = '', ...rest }) {
  return h('button', {
    type, className: `gw-btn gw-btn-${kind} gw-btn-${size} ${className}`.trim(),
    onClick, disabled, title, ...rest,
  },
    icon ? h(Icon, { name: icon, size: size === 'sm' ? 15 : 17 }) : null,
    children !== undefined && children !== null ? h('span', null, children) : null)
}

export function IconButton({ icon, label, onClick, disabled, className = '', size = 18 }) {
  return h('button', {
    type: 'button', className: `gw-icon-btn ${className}`.trim(), onClick, disabled,
    title: label, 'aria-label': label,
  }, h(Icon, { name: icon, size }))
}

export function ProgressBar({ value = 0, small = false }) {
  const percent = Math.max(0, Math.min(100, Math.round((Number(value) || 0) * 100)))
  return h('div', {
    className: `gw-progress ${small ? 'is-small' : ''}`.trim(),
    role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': percent,
  }, h('span', { className: 'gw-progress-fill', style: { width: `${percent}%` } }))
}

export function Modal({ t, title, subtitle, onClose, children, footer, wide = false, dismissible = true }) {
  const dialogRef = useRef<any>(null)
  const close = useCallback(() => { if (dismissible) onClose?.() }, [dismissible, onClose])
  useEscape(close, Boolean(dismissible))
  useEffect(() => {
    const previous = document.activeElement
    dialogRef.current?.focus?.()
    return () => { if (previous instanceof HTMLElement) previous.focus() }
  }, [])
  return h('div', {
    className: 'gw-modal-backdrop',
    onMouseDown: (event) => { if (event.target === event.currentTarget) close() },
  }, h('section', {
    className: `gw-modal ${wide ? 'is-wide' : ''}`.trim(),
    role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabIndex: -1, ref: dialogRef,
  },
    h('header', { className: 'gw-modal-head' },
      h('div', null,
        h('h2', null, title),
        subtitle ? h('p', null, subtitle) : null),
      h(IconButton, { icon: 'x', label: t('common.close'), onClick: close, disabled: !dismissible })),
    h('div', { className: 'gw-modal-body' }, children),
    footer ? h('footer', { className: 'gw-modal-foot' }, footer) : null))
}

export function ConfirmDialog({ t, dialog, onCancel, onConfirm, busy }) {
  if (!dialog) return null
  const tone = dialog.tone || 'primary'
  return h(Modal, {
    t, title: dialog.title, subtitle: dialog.subtitle || '', onClose: onCancel, wide: false, dismissible: !busy,
    footer: h(React.Fragment, null,
      h(Btn, { kind: 'ghost', onClick: onCancel, disabled: busy }, t('common.cancel')),
      h(Btn, {
        kind: tone === 'danger' ? 'danger' : 'primary', icon: tone === 'danger' ? 'rotate' : 'check',
        onClick: () => onConfirm(dialog), disabled: busy,
      }, busy ? h(React.Fragment, null, h(Spinner, { size: 15 }), ' ', t('form.approving')) : (dialog.confirmLabel || t('common.saved')))),
  },
    (Array.isArray(dialog.body) ? dialog.body : [dialog.body]).filter(Boolean).map((line, index) => h('p', { key: index, className: 'gw-dialog-line' }, line)),
    dialog.extra ? h('div', { className: 'gw-dialog-extra' }, dialog.extra) : null)
}

export function RosterDialog({ t, project, onClose }) {
  const roles = project?.team?.roster || []
  return h(Modal, {
    t, title: t('team.rosterModalTitle'), subtitle: t('team.rosterModalDesc'), onClose, wide: true,
    footer: h(Btn, { kind: 'primary', icon: 'check', onClick: onClose }, t('common.close')),
  },
    roles.length === 0
      ? h('div', { className: 'gw-empty-inline' }, h(Icon, { name: 'users', size: 26 }), h('p', null, t('team.noRolesModal')))
      : h('div', { className: 'gw-roster-cards' }, roles.map((role) => h('article', { key: role.name, className: 'gw-role-detail' },
        h('div', { className: 'gw-role-detail-head' },
          h('div', { className: 'gw-role-title' }, h('strong', null, role.title), h('code', null, role.name)),
          h(Badge, { tone: 'neutral', icon: 'users' }, role.whenToUse.length > 28 ? `${role.whenToUse.slice(0, 28)}…` : null)),
        h('dl', { className: 'gw-role-dl' },
          h('div', null, h('dt', null, t('team.roleMission')), h('dd', null, role.mission)),
          h('div', null, h('dt', null, t('team.roleOwns')), h('dd', null, role.owns)),
          h('div', null, h('dt', null, t('team.roleWhen')), h('dd', null, role.whenToUse)),
        h('div', null, h('dt', null, t('team.roleContext')), h('dd', null, role.contextBrief)))))),
    h('p', { className: 'gw-fineprint' }, t('team.statusNotLive')))
}

export function CreateDialog({ t, onClose, onCreate, pickDirectory }) {
  const [name, setName] = useState('')
  const [pathValue, setPathValue] = useState('')
  const [parentDir, setParentDir] = useState('')
  const [autoPath, setAutoPath] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (parentDir && autoPath) {
      setPathValue(`${parentDir.replace(/\/+$/, '')}/${slugify(name || 'my-game')}`)
    }
  }, [name, parentDir, autoPath])

  const pickParent = async () => {
    if (!pickDirectory) {
      setError(t('create.pickUnavailable'))
      return
    }
    setError('')
    try {
      const picked = await pickDirectory()
      if (picked) {
        setParentDir(picked)
        setAutoPath(true)
        setPathValue(`${picked.replace(/\/+$/, '')}/${slugify(name || 'my-game')}`)
      }
    } catch {
      setError(t('create.pickUnavailable'))
    }
  }

  const submit = async (event) => {
    event.preventDefault()
    if (busy) return
    if (!name.trim()) { setError(t('create.errName')); return }
    if (!pathValue.trim()) { setError(t('create.errPath')); return }
    setError('')
    setBusy(true)
    try {
      await onCreate({ name: name.trim(), path: pathValue.trim() })
    } catch (submitError) {
      setError(submitError.message || t('toast.generic'))
      setBusy(false)
    }
  }

  return h(Modal, {
    t, title: t('create.title'), subtitle: t('create.subtitle'), onClose, dismissible: !busy,
    footer: h(React.Fragment, null,
      h(Btn, { kind: 'ghost', onClick: onClose, disabled: busy }, t('common.cancel')),
      h('button', { type: 'submit', form: 'gw-create-form', className: 'gw-btn gw-btn-primary gw-btn-md', disabled: busy },
        busy ? h(Spinner, { size: 15 }) : h(Icon, { name: 'sparkles', size: 17 }),
        h('span', null, busy ? t('create.busy') : t('create.submit')))),
  },
    h('form', { id: 'gw-create-form', className: 'gw-form-stack', onSubmit: submit },
      h('label', { className: 'gw-field' },
        h('span', { className: 'gw-field-label' }, t('create.name'), h('em', null, t('common.required'))),
        h('input', {
          className: 'gw-input', value: name, autoFocus: true, onChange: (event) => setName(event.target.value),
          placeholder: t('create.namePlaceholder'), maxLength: 80,
        })),
      h('label', { className: 'gw-field' },
        h('span', { className: 'gw-field-label' }, t('create.path'), h('em', null, t('common.required'))),
        h('div', { className: 'gw-input-with-button' },
          h('input', {
            className: 'gw-input', value: pathValue, placeholder: t('create.pathPlaceholder'),
            onChange: (event) => { setPathValue(event.target.value); setAutoPath(false) },
          }),
          h(Btn, { kind: 'secondary', icon: 'folder', onClick: pickParent, disabled: busy }, t('create.pickParent')))),
      h('p', { className: 'gw-field-note' }, t('create.autoPath')),
      error ? h('div', { className: 'gw-inline-error', role: 'alert' }, h(Icon, { name: 'alert', size: 16 }), h('span', null, error)) : null,
      h('p', { className: 'gw-fineprint' }, t('create.note'))))
}

export function OpenDialog({ t, onClose, onOpen, pickDirectory }) {
  const [pathValue, setPathValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const pickFolder = async () => {
    if (!pickDirectory) return
    try {
      const picked = await pickDirectory()
      if (picked) setPathValue(picked)
    } catch {
      // Manual path entry remains available.
    }
  }

  const submit = async (event) => {
    event.preventDefault()
    if (busy) return
    if (!pathValue.trim()) { setError(t('open.errPath')); return }
    setError('')
    setBusy(true)
    try {
      await onOpen(pathValue.trim())
    } catch (submitError) {
      setError(submitError.message || t('toast.generic'))
      setBusy(false)
    }
  }

  return h(Modal, {
    t, title: t('open.title'), subtitle: t('open.subtitle'), onClose, dismissible: !busy,
    footer: h(React.Fragment, null,
      h(Btn, { kind: 'ghost', onClick: onClose, disabled: busy }, t('common.cancel')),
      h('button', { type: 'submit', form: 'gw-open-form', className: 'gw-btn gw-btn-primary gw-btn-md', disabled: busy },
        busy ? h(Spinner, { size: 15 }) : h(Icon, { name: 'folder', size: 17 }),
        h('span', null, busy ? t('open.busy') : t('open.submit')))),
  },
    h('form', { id: 'gw-open-form', className: 'gw-form-stack', onSubmit: submit },
      h('label', { className: 'gw-field' },
        h('span', { className: 'gw-field-label' }, t('open.path'), h('em', null, t('common.required'))),
        h('div', { className: 'gw-input-with-button' },
          h('input', {
            className: 'gw-input', value: pathValue, autoFocus: true, placeholder: t('open.pathPlaceholder'),
            onChange: (event) => setPathValue(event.target.value),
          }),
          h(Btn, { kind: 'secondary', icon: 'folder', onClick: pickFolder, disabled: busy }, t('open.pick')))),
      error ? h('div', { className: 'gw-inline-error', role: 'alert' }, h(Icon, { name: 'alert', size: 16 }), h('span', null, error)) : null,
      h('p', { className: 'gw-fineprint' }, t('open.note'))))
}
