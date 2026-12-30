/** Beginner direction wizard and the G2 re-draft card. */

import { React, h, useState } from '../runtime'
import { Icon } from './icons'
import { Badge, Btn } from './base'
import { ChoiceCards } from './fields'
import { bpComplexity, bpStyleName, cx, tf } from '../helpers'

export function Wizard({ t, project, boot, onApply }) {
  const B = boot.spec.blueprint
  const [bp, setBp] = useState(() => project.blueprint || B.recommended)
  const [step, setStep] = useState(0)
  const [overwrite, setOverwrite] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const archetype = B.archetypes[bp.archetype] || B.archetypes[B.recommended.archetype]
  const allowedViews = archetype?.allowed?.[bp.dimension] || []
  const style = bpStyleName(B, bp)
  const complexity = bpComplexity(B, bp)

  const changeBp = (updater) => {
    setMessage('')
    setError('')
    setBp((previous) => updater(previous))
  }
  const selectArchetype = (id) => {
    changeBp((previous) => {
      const nextArchetype = B.archetypes[id]
      let dimension = previous.dimension
      if (!nextArchetype.allowed[dimension]) {
        dimension = nextArchetype.allowed['2d'] ? '2d' : Object.keys(nextArchetype.allowed)[0]
      }
      const views = nextArchetype.allowed[dimension] || []
      return {
        ...previous,
        archetype: id,
        dimension,
        perspective: views.includes(previous.perspective) ? previous.perspective : views[0],
      }
    })
  }
  const selectDimension = (id) => {
    if (!archetype.allowed[id]) return
    changeBp((previous) => {
      const views = archetype.allowed[id] || []
      return {
        ...previous,
        dimension: id,
        perspective: views.includes(previous.perspective) ? previous.perspective : views[0],
      }
    })
  }
  const setChoice = (key, value) => changeBp((previous) => ({ ...previous, [key]: value }))
  const useRecommended = () => {
    setMessage('')
    setError('')
    setBp(B.recommended)
    setStep(3)
  }
  const apply = async () => {
    if (busy) return
    setBusy(true)
    setMessage('')
    setError('')
    try {
      const result = await onApply(bp, overwrite, null)
      setMessage(result?.message || result || t('wizard.applied'))
    } catch (applyError) {
      setError(applyError.message || t('toast.generic'))
    } finally {
      setBusy(false)
    }
  }
  const stepLabels = ['wizard.step.0', 'wizard.step.1', 'wizard.step.2', 'wizard.step.3']
  const archetypeOptions = B.lists.archetypes.map((option) => ({
    value: option.id, label: option.label, description: option.description,
    tagline: option.tagline, example: option.example, difficulty: option.difficulty,
  }))
  const dimensionOptions = B.lists.dimensions.map((option) => ({
    value: option.id, label: option.label, description: option.description,
    example: option.example, difficulty: option.difficulty,
    disabled: !archetype.allowed[option.id], note: !archetype.allowed[option.id] ? t('wizard.compatibleOnly') : '',
  }))
  const perspectiveOptions = allowedViews.map((id) => {
    const option = B.perspectives[id]
    return { value: option.id, label: option.label, description: option.description, difficulty: option.difficulty }
  })
  const toOptions = (collection) => collection.map((option) => ({
    value: option.id, label: option.label, description: option.description, difficulty: option.difficulty,
  }))

  let stepBody = null
  if (step === 0) {
    stepBody = h(React.Fragment, null,
      h('h3', { className: 'gw-wizard-step-title' }, t('wizard.step.0')),
      h('p', { className: 'gw-wizard-step-help' }, t('wizard.pickArchetype')),
      archetypeOptions.length > 0 ? h(ChoiceCards, { t, options: archetypeOptions, value: bp.archetype, onChange: selectArchetype }) : null)
  } else if (step === 1) {
    stepBody = h(React.Fragment, null,
      h('h3', { className: 'gw-wizard-step-title' }, t('wizard.dimensionTitle')),
      h('p', { className: 'gw-wizard-step-help' }, t('wizard.dimensionHelp')),
      h(ChoiceCards, { t, options: dimensionOptions, value: bp.dimension, onChange: selectDimension, compact: true }),
      h('h3', { className: 'gw-wizard-step-title gw-wizard-subhead' }, t('wizard.perspectiveTitle')),
      h('p', { className: 'gw-wizard-step-help' }, t('wizard.perspectiveHelp')),
      h(ChoiceCards, { t, options: perspectiveOptions, value: bp.perspective, onChange: (value) => setChoice('perspective', value), compact: true }),
      h('div', { className: 'gw-callout gw-callout-info' }, h(Icon, { name: 'sparkles', size: 16 }), h('p', null, t('wizard.fpsNote'))))
  } else if (step === 2) {
    stepBody = h(React.Fragment, null,
      h('h3', { className: 'gw-wizard-step-title' }, t('wizard.controlsTitle')),
      h('p', { className: 'gw-wizard-step-help' }, t('wizard.controlsHelp')),
      h(ChoiceCards, { t, options: toOptions(B.lists.platforms), value: bp.platform, onChange: (value) => setChoice('platform', value), compact: true }),
      h('h3', { className: 'gw-wizard-step-title gw-wizard-subhead' }, t('wizard.lengthTitle')),
      h('p', { className: 'gw-wizard-step-help' }, t('wizard.lengthHelp')),
      h(ChoiceCards, { t, options: toOptions(B.lists.lengths), value: bp.length, onChange: (value) => setChoice('length', value), compact: true }),
      h('h3', { className: 'gw-wizard-step-title gw-wizard-subhead' }, t('wizard.multiplayerTitle')),
      h('p', { className: 'gw-wizard-step-help' }, t('wizard.multiplayerHelp')),
      h(ChoiceCards, { t, options: toOptions(B.lists.multiplayers), value: bp.multiplayer, onChange: (value) => setChoice('multiplayer', value), compact: true }))
  } else {
    stepBody = h(React.Fragment, null,
      h('h3', { className: 'gw-wizard-step-title' }, t('wizard.summaryTitle')),
      h('div', { className: 'gw-direction-summary' },
        h('div', { className: 'gw-direction-main' }, h(Icon, { name: 'gamepad', size: 24 }), h('div', null, h('strong', null, style), h('span', null, tf(t, 'wizard.chooseSummary', {
          archetype: archetype.label,
          dimension: B.dimensions[bp.dimension]?.label || '',
          perspective: B.perspectives[bp.perspective]?.label || '',
        })))),
        h('div', { className: 'gw-direction-facts' },
          h(Badge, { tone: 'neutral' }, B.platforms[bp.platform]?.label || ''),
          h(Badge, { tone: 'neutral', icon: 'clock' }, B.lengths[bp.length]?.label || ''),
          h(Badge, { tone: 'neutral', icon: 'users' }, B.multiplayers[bp.multiplayer]?.label || ''))),
      h('div', { className: `gw-callout ${complexity.level >= 3 ? 'gw-callout-warn' : complexity.level === 2 ? 'gw-callout-softwarn' : 'gw-callout-success'}` },
        h(Icon, { name: complexity.level >= 2 ? 'alert' : 'check', size: 16 }),
        h('div', null,
          h('strong', null, tf(t, 'wizard.complexity', { label: complexity.label })),
          complexity.reasons.length > 0 ? h('p', null, tf(t, 'wizard.complexityReasons', { reasons: complexity.reasons.join('；') })) : null)),
      h('p', { className: 'gw-field-note' }, t('wizard.draftNote')),
      h('label', { className: 'gw-check-line' },
        h('input', { type: 'checkbox', checked: overwrite, onChange: (event) => setOverwrite(event.target.checked), disabled: busy }),
        h('span', null, t('wizard.overwrite'))),
      message ? h('div', { className: 'gw-callout gw-callout-success', role: 'status' }, h(Icon, { name: 'check', size: 16 }), h('p', null, message)) : null,
      error ? h('div', { className: 'gw-callout gw-callout-error', role: 'alert' }, h(Icon, { name: 'alert', size: 16 }), h('p', null, error)) : null)
  }

  return h('section', { className: 'gw-card gw-wizard', 'aria-label': t('wizard.title') },
    h('div', { className: 'gw-card-head' },
      h('div', { className: 'gw-card-head-main' },
        h('span', { className: 'gw-icon-tile' }, h(Icon, { name: 'sparkles', size: 20 })),
        h('div', null, h('h2', null, t('wizard.title')), h('p', null, t('wizard.subtitle')))),
      h(Btn, { kind: 'ghost', size: 'sm', icon: 'sparkles', onClick: useRecommended, disabled: busy }, t('wizard.recommended'))),
    h('div', { className: 'gw-wizard-steps', role: 'tablist', 'aria-label': t('wizard.title') },
      stepLabels.map((key, index) => h('button', {
        key, type: 'button', role: 'tab', 'aria-selected': step === index,
        className: cx('gw-wizard-step', step === index && 'is-current', step > index && 'is-done'),
        onClick: () => { setStep(index); setMessage(''); setError('') },
      }, h('span', { className: 'gw-wizard-step-num' }, step > index ? h(Icon, { name: 'check', size: 13 }) : String(index + 1)), h('span', null, t(key))))),
    h('div', { className: 'gw-wizard-body' },
      h('div', { className: 'gw-wizard-progress' }, tf(t, 'wizard.stepOf', { current: step + 1 })),
      stepBody),
    h('div', { className: 'gw-wizard-foot' },
      step > 0 ? h(Btn, { kind: 'ghost', icon: 'arrowLeft', onClick: () => { setStep(step - 1); setError('') }, disabled: busy }, t('wizard.prev')) : h('span'),
      step < 3
        ? h(Btn, { kind: 'primary', onClick: () => { setStep(step + 1); setError('') } }, t('wizard.next'), h(Icon, { name: 'arrowRight', size: 17 }))
        : h(Btn, { kind: 'primary', icon: 'sparkles', onClick: apply, disabled: busy }, busy ? t('wizard.applying') : t('wizard.apply'))))
}

export function DirectionCard({ t, project, onFill, onOverwrite, disabled }) {
  const summary = project.blueprintSummary
  if (!summary) {
    return h('section', { className: 'gw-card gw-direction-card' },
      h('div', { className: 'gw-card-head' },
        h('div', { className: 'gw-card-head-main' },
          h('span', { className: 'gw-icon-tile' }, h(Icon, { name: 'sparkles', size: 20 })),
          h('div', null, h('h2', null, t('wizard.g2Title')), h('p', null, t('wizard.noBlueprintG2'))))))
  }
  return h('section', { className: 'gw-card gw-direction-card' },
    h('div', { className: 'gw-card-head' },
      h('div', { className: 'gw-card-head-main' },
        h('span', { className: 'gw-icon-tile' }, h(Icon, { name: 'sparkles', size: 20 })),
        h('div', null,
          h('h2', null, t('wizard.g2Title')),
          h('p', null, tf(t, 'wizard.g2Desc', { summary: summary.styleName }))))),
    h('div', { className: 'gw-direction-facts' },
      h(Badge, { tone: 'neutral', icon: 'gamepad' }, summary.archetypeLabel),
      h(Badge, { tone: 'neutral' }, summary.dimensionLabel),
      h(Badge, { tone: 'neutral', icon: 'target' }, summary.perspectiveLabel),
      h(Badge, { tone: 'neutral' }, summary.platformLabel),
      h(Badge, { tone: 'neutral', icon: 'clock' }, summary.lengthLabel)),
    h('div', { className: 'gw-card-actions' },
      h(Btn, { kind: 'secondary', icon: 'sparkles', onClick: onFill, disabled }, t('wizard.g2Fill')),
      h(Btn, { kind: 'ghost', icon: 'rotate', onClick: onOverwrite, disabled }, t('wizard.g2Overwrite'))))
}
