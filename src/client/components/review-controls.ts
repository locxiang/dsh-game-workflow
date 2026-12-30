/**
 * Shared user-only review controls: "accept" or "rework with a reason".
 *
 * Used by the requirement list, the whole-work-order panel in the hero card and
 * the art workshop asset cards. The buttons only record the user's own
 * decision; nothing is auto-accepted. Rework needs a note (at least
 * MIN_REWORK_NOTE characters) so the AI has something actionable to work with.
 * Validation and server errors are shown inline; on success the caller updates
 * the project and shows the server's user-readable next step.
 */

import { React, h, useState } from '../runtime'
import { tf } from '../helpers'
import { Icon } from './icons'

export const MIN_REWORK_NOTE = 6

type Translate = (key: string, vars?: Record<string, string>) => string

export interface ReviewControlsProps {
  t: Translate
  acceptLabel: string
  reworkLabel?: string
  /** Shown above the buttons when the controls are a standalone panel. */
  heading?: string
  /** Short explanation above the buttons (panel only). */
  hint?: string
  /** Short label for the rework textarea (defaults to review.noteLabel). */
  noteLabel?: string
  /** Validation message for a missing/short rework note. */
  noteError?: string
  onSubmit: (decision: 'accept' | 'rework', note: string) => Promise<void> | void
}

/** Scoped styles. Injected once by ProgressContent (always, reviews exist for classic + studio). */
export const REVIEW_CSS = `
.gwp-review { min-width: 0; }
.gwp-review.is-panel { margin-top: 10px; padding: 9px 10px 10px; border-radius: 12px; border: 1px solid color-mix(in srgb, var(--gwp-violet) 26%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-violet) 6%, var(--dsw-alias-bg-base)); }
.gwp-review.is-inline { margin-top: 9px; }
.gwp-rev-head { display: flex; align-items: center; gap: 5px; margin: 0; color: var(--dsw-alias-label-primary); font-size: 11px; font-weight: 760; line-height: 1.4; letter-spacing: .01em; }
.gwp-rev-head > svg { flex: none; color: color-mix(in srgb, var(--gwp-violet) 82%, var(--dsw-alias-label-primary)); }
.gwp-rev-hint { margin: 4px 0 0; color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1.55; overflow-wrap: anywhere; }
.gwp-rev-row { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 8px; min-width: 0; }
.gwp-root .gwp-rev-row .gwp-actionbtn { flex: 1 1 108px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; min-width: 0; min-height: 34px; padding: 7px 10px; font-size: 11.5px; font-weight: 650; line-height: 1.35; text-align: center; white-space: normal; }
.gwp-rev-hint + .gwp-rev-row, .gwp-rev-head + .gwp-rev-row { margin-top: 7px; }
.gwp-rev-row .gwp-actionbtn > svg { flex: none; }
.gwp-root .gwp-rev-rework.is-open { border-color: color-mix(in srgb, var(--gwp-gold) 45%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-gold) 9%, var(--dsw-alias-bg-base)); }
.gwp-rev-form { margin-top: 9px; padding-top: 9px; border-top: 1px dashed color-mix(in srgb, var(--dsw-alias-border-l1) 82%, transparent); min-width: 0; }
.gwp-rev-form .gwp-label { margin-bottom: 0; }
.gwp-rev-note { min-height: 62px; }
.gwp-rev-meter { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-top: 4px; color: var(--dsw-alias-label-secondary); font-size: 9.5px; line-height: 1.5; }
.gwp-rev-meter > span:last-child { margin-left: auto; }
.gwp-rev-meter .gwp-rev-busy { display: inline-flex; align-items: center; gap: 5px; color: color-mix(in srgb, var(--gwp-gold) 76%, var(--dsw-alias-label-primary)); font-weight: 650; }
.gwp-rev-form-actions { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 8px; min-width: 0; }
.gwp-root .gwp-rev-form-actions .gwp-actionbtn { flex: 1 1 100px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; min-width: 0; min-height: 32px; padding: 6px 10px; font-size: 11px; font-weight: 650; line-height: 1.35; white-space: normal; }
.gwp-review .gwp-rev-error { margin: 8px 0 0; padding: 7px 9px; font-size: 10.5px; line-height: 1.55; overflow-wrap: anywhere; }
.gwp-review .gwp-rev-error > svg { flex: none; }
.gwp-rev-error { display: flex; align-items: flex-start; gap: 5px; }
.gwp-req-reviewnote { display: flex; align-items: flex-start; gap: 5px; margin: 7px 0 0; padding: 7px 9px; border-radius: 9px; border: 1px solid color-mix(in srgb, var(--gwp-gold) 34%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-gold) 7%, var(--dsw-alias-bg-base)); font-size: 10.5px; line-height: 1.58; overflow-wrap: anywhere; }
.gwp-req-reviewnote > strong { flex: none; color: color-mix(in srgb, var(--gwp-gold) 70%, var(--dsw-alias-label-primary)); font-size: 9.5px; font-weight: 760; line-height: 1.7; white-space: nowrap; }
.gwp-req-reviewnote > span { min-width: 0; color: var(--dsw-alias-label-primary); }
.gwp-req-subline { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 7px; grid-column: 1 / -1; min-width: 0; margin-top: -1px; color: var(--dsw-alias-label-secondary); font-size: 9.5px; line-height: 1.45; }
.gwp-req-flag { display: inline-flex; align-items: center; gap: 3px; flex: none; padding: 1px 6px; border-radius: 99px; font-size: 9px; font-weight: 700; line-height: 1.45; white-space: nowrap; }
.gwp-req-flag.is-warn { color: color-mix(in srgb, var(--gwp-gold) 74%, var(--dsw-alias-label-primary)); background: color-mix(in srgb, var(--gwp-gold) 10%, transparent); }
.gwp-req-flag.is-ok { color: color-mix(in srgb, var(--gwp-mint) 76%, var(--dsw-alias-label-primary)); background: color-mix(in srgb, var(--gwp-mint) 9%, transparent); }
.gwp-req-flagtext { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; opacity: .92; }
.gwp-req-reworkEmpty { margin: 8px 0 0; color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1.55; overflow-wrap: anywhere; }
.gwp-req-accepted { color: color-mix(in srgb, var(--gwp-mint) 72%, var(--dsw-alias-label-primary)); }
.gwp-req-item.is-review.is-open { border-color: color-mix(in srgb, var(--gwp-violet) 38%, var(--dsw-alias-border-l1)); background: linear-gradient(155deg, color-mix(in srgb, var(--gwp-violet) 9%, var(--dsw-alias-bg-base)), color-mix(in srgb, var(--dsw-alias-bg-base) 92%, transparent)); box-shadow: 0 12px 24px -24px rgba(66, 52, 180, .55); }
.gwp-req-item.is-review.is-open > .gwp-req-summary { cursor: default; }
.gwp-req-item.is-review.is-open > .gwp-req-summary:hover { background: transparent; }
.gwp-req-item.is-review.is-open .gwp-req-status.is-review { color: color-mix(in srgb, var(--gwp-violet) 82%, var(--dsw-alias-label-primary)); border-color: color-mix(in srgb, var(--gwp-violet) 38%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-violet) 10%, var(--dsw-alias-bg-base)); }
.gwp-loop.is-slim { padding: 8px 10px; margin-bottom: 10px; border-style: dashed; background: color-mix(in srgb, var(--dsw-alias-bg-base) 55%, transparent); }
.gwp-loop.is-slim .gwp-loop-title { margin-bottom: 6px; font-size: 10px; letter-spacing: .02em; }
.gwp-loop.is-slim .gwp-loop-flow { margin: 0; }
.gwp-wo-review { margin-top: 10px; padding: 9px 10px 10px; border-radius: 12px; border: 1px solid color-mix(in srgb, var(--gwp-violet) 28%, var(--dsw-alias-border-l1)); background: linear-gradient(155deg, color-mix(in srgb, var(--gwp-violet) 8%, var(--dsw-alias-bg-base)), color-mix(in srgb, var(--dsw-alias-bg-base) 92%, transparent)); min-width: 0; }
.gwp-wo-reviewtop { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 6px; min-width: 0; }
.gwp-wo-reviewlabel { display: inline-flex; align-items: center; gap: 4px; min-width: 0; color: var(--dsw-alias-label-primary); font-size: 11px; font-weight: 760; line-height: 1.4; overflow-wrap: anywhere; }
.gwp-wo-reviewlabel > svg { flex: none; color: color-mix(in srgb, var(--gwp-violet) 82%, var(--dsw-alias-label-primary)); }
.gwp-wo-reviewid { flex: none; margin-left: auto; padding: 1px 5px; border-radius: 5px; background: color-mix(in srgb, var(--dsw-alias-label-primary) 7%, transparent); color: var(--dsw-alias-label-secondary); font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace; font-size: 9px; font-weight: 650; line-height: 1.5; white-space: nowrap; }
.gwp-wo-refs { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; margin-top: 6px; min-width: 0; }
.gwp-wo-ref { display: inline-flex; align-items: center; gap: 3px; max-width: 100%; min-width: 0; padding: 1.5px 6px; border-radius: 7px; border: 1px solid color-mix(in srgb, var(--gwp-cyan) 24%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-cyan) 6%, transparent); color: var(--dsw-alias-label-primary); font-size: 9px; font-weight: 600; line-height: 1.45; }
.gwp-wo-ref > svg { flex: none; }
.gwp-wo-ref > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gwp-wo-ref.is-done { border-color: color-mix(in srgb, var(--gwp-mint) 28%, var(--dsw-alias-border-l1)); background: color-mix(in srgb, var(--gwp-mint) 7%, transparent); }
.gwp-wo-ref.is-more { color: var(--dsw-alias-label-secondary); font-weight: 700; }
.gwp-wo-review .gwp-rev-hint { margin-top: 6px; }
.gwp-wo-review .gwp-review.is-inline { margin-top: 0; }
@media (max-width: 380px) {
  .gwp-root .gwp-rev-row .gwp-actionbtn { flex-basis: 92px; padding: 6px 8px; font-size: 11px; }
  .gwp-review.is-panel { padding: 8px; }
}
@media (prefers-reduced-motion: reduce) {
  .gwp-review .gwp-btn-spinner { animation: none; }
}
`

export function ReviewControls({
  t, acceptLabel, reworkLabel, heading, hint, noteLabel, noteError, onSubmit,
}: ReviewControlsProps) {
  const [busy, setBusy] = useState<'' | 'accept' | 'rework'>('')
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  const submit = async (decision: 'accept' | 'rework'): Promise<void> => {
    if (busy) return
    let text = ''
    if (decision === 'rework') {
      text = note.trim()
      if (text.length < MIN_REWORK_NOTE) {
        setError(noteError || t('review.noteTooShort'))
        return
      }
    }
    setBusy(decision)
    setError('')
    try {
      await onSubmit(decision, text)
      setOpen(false)
      setNote('')
    } catch (err) {
      setError(`${t('review.actionError')}${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setBusy('')
    }
  }

  const reworkText = reworkLabel || t('review.rework')

  return h('div', { className: `gwp-review${heading ? ' is-panel' : ' is-inline'}` },
    heading ? h('p', { className: 'gwp-rev-head' }, h(Icon, { name: 'check', size: 12 }), heading) : null,
    hint ? h('p', { className: 'gwp-rev-hint' }, hint) : null,
    h('div', { className: 'gwp-rev-row' },
      h('button', {
        type: 'button',
        className: 'gwp-actionbtn is-primary gwp-rev-accept',
        disabled: Boolean(busy),
        'aria-busy': busy === 'accept' ? 'true' : undefined,
        onClick: () => { setError(''); void submit('accept') },
      }, busy === 'accept'
        ? [h('span', { key: 'sp', className: 'gwp-btn-spinner', 'aria-hidden': 'true' }), t('review.acceptBusy')]
        : acceptLabel),
      h('button', {
        type: 'button',
        className: `gwp-actionbtn is-secondary gwp-rev-rework${open ? ' is-open' : ''}`,
        disabled: Boolean(busy),
        'aria-expanded': open,
        'aria-busy': busy === 'rework' ? 'true' : undefined,
        onClick: () => {
          if (busy) return
          setError('')
          setOpen((value) => !value)
        },
      },
        h(Icon, { name: open ? 'minus' : 'edit', size: 12 }),
        busy === 'rework'
          ? [h('span', { key: 'sp', className: 'gwp-btn-spinner', 'aria-hidden': 'true' }), t('review.reworkBusy')]
          : reworkText)),
    open ? h('div', { className: 'gwp-rev-form' },
      h('label', { className: 'gwp-label' },
        h('span', null, noteLabel || t('review.noteLabel')),
        h('textarea', {
          className: 'gwp-textarea gwp-rev-note',
          rows: 3,
          maxLength: 1000,
          value: note,
          disabled: Boolean(busy),
          placeholder: t('review.notePlaceholder'),
          onInput: (event: any) => setNote(String(event?.currentTarget?.value ?? '')),
        })),
      h('div', { className: 'gwp-rev-meter' },
        busy === 'rework'
          ? h('span', { className: 'gwp-rev-busy' }, h('span', { className: 'gwp-btn-spinner', 'aria-hidden': 'true' }), t('review.reworkBusy'))
          : null,
        h('span', null, tf(t, 'review.noteCount', { count: String(note.trim().length), min: String(MIN_REWORK_NOTE) }))),
      h('div', { className: 'gwp-rev-form-actions' },
        h('button', {
          type: 'button',
          className: 'gwp-actionbtn is-primary gwp-rev-confirm',
          disabled: Boolean(busy),
          onClick: () => { setError(''); void submit('rework') },
        },
          busy === 'rework'
            ? [h('span', { key: 'sp', className: 'gwp-btn-spinner', 'aria-hidden': 'true' }), t('review.reworkBusy')]
            : t('review.confirmRework')),
        h('button', {
          type: 'button',
          className: 'gwp-actionbtn is-ghost gwp-rev-cancel',
          disabled: Boolean(busy),
          onClick: () => {
            if (busy) return
            setOpen(false)
            setError('')
          },
        }, t('review.cancel')))) : null,
    error
      ? h('div', { className: 'gwp-notice is-error gwp-rev-error', role: 'alert' }, h(Icon, { name: 'alert', size: 12 }), h('span', null, error))
      : null)
}
