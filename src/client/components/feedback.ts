/** Agent prompt card and planning-agent report card. */

import { React, h, useState, useEffect } from '../runtime'
import { Icon } from './icons'
import { Badge, Btn } from './base'
import { formatDate, tf } from '../helpers'

export function PromptCard({ t, stage, prompt, onGoConversation }) {
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const text = prompt?.text || ''
  useEffect(() => { setCopied(false); setError('') }, [text, stage.id])
  const design = stage.id === 'G1' || stage.id === 'G2'
  const copy = async () => {
    if (!text) return
    setError('')
    try {
      if (!navigator.clipboard) throw new Error('clipboard unavailable')
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      setError(t('toast.copyFailed'))
    }
  }
  return h('section', { className: 'gw-card gw-prompt-card', 'aria-label': design ? t('prompt.titleDesign') : t('prompt.title') },
    h('div', { className: 'gw-card-head' },
      h('div', { className: 'gw-card-head-main' },
        h('span', { className: 'gw-icon-tile gw-icon-tile-accent' }, h(Icon, { name: 'message', size: 20 })),
        h('div', null, h('h2', null, design ? t('prompt.titleDesign') : t('prompt.title'))))),
    prompt?.available
      ? h(React.Fragment, null,
        h('p', { className: 'gw-card-lead' }, t('prompt.availableHint')),
        h('pre', { className: 'gw-prompt-text', tabIndex: 0, 'aria-label': t('prompt.title') }, text),
        design ? h('p', { className: 'gw-fineprint' }, t('prompt.designHint')) : h('p', { className: 'gw-fineprint' }, t('prompt.teamHint')),
        error ? h('div', { className: 'gw-inline-error', role: 'alert' }, h(Icon, { name: 'alert', size: 16 }), h('span', null, error)) : null,
        copied ? h('div', { className: 'gw-copied-line', role: 'status' }, h(Icon, { name: 'check', size: 15 }), h('span', null, t('prompt.copied'))) : null,
        h('div', { className: 'gw-prompt-actions' },
          h(Btn, { kind: 'primary', icon: copied ? 'check' : 'copy', onClick: copy }, t('prompt.copy')),
          h(Btn, { kind: 'secondary', icon: 'arrowRight', onClick: onGoConversation }, t('prompt.goChat'))))
      : h(React.Fragment, null,
        h('div', { className: 'gw-prompt-locked' },
          h(Icon, { name: 'lock', size: 18 }),
          h('div', null,
            h('p', null, t('prompt.unavailable')),
            prompt?.reason ? h('p', { className: 'gw-prompt-reason' }, prompt.reason) : null)),
        h('div', { className: 'gw-prompt-actions' },
          h(Btn, { kind: 'secondary', icon: 'arrowRight', onClick: onGoConversation }, t('prompt.goChat')))))
}

export function ReportCard({ t, stage }) {
  const report = stage.report
  const plan = stage.plan
  if (!report && !plan) return null
  const design = stage.id === 'G1' || stage.id === 'G2'
  return h('section', { className: 'gw-card gw-report-card', 'aria-label': design ? t('report.titleDesign') : t('report.title') },
    h('div', { className: 'gw-card-head' },
      h('div', { className: 'gw-card-head-main' },
        h('span', { className: 'gw-icon-tile' }, h(Icon, { name: 'flag', size: 20 })),
        h('div', null,
          h('h2', null, design ? t('report.titleDesign') : t('report.title')),
          report ? h('p', null, tf(t, 'report.submitted', { date: formatDate(report.submittedAt) })) : null)),
      report ? h(Badge, { tone: stage.passed ? 'success' : 'warn', icon: stage.passed ? 'check' : 'clock' }, stage.passed ? t('stage.passed') : (design ? t('report.waitDesign') : t('report.wait'))) : null),
    plan ? h('details', { className: 'gw-plan' },
      h('summary', null, t('report.plan')),
      h('pre', { className: 'gw-plan-text' }, plan.text || '')) : null,
    report ? h('div', { className: 'gw-report-sections' },
      h('div', { className: 'gw-report-section' },
        h('h3', null, t('report.summary')),
        h('div', { className: 'gw-prose' }, report.summary || t('report.noRisks'))),
      h('div', { className: 'gw-report-section' },
        h('h3', null, t('report.checks')),
        h('div', { className: 'gw-prose' }, report.checks || '—')),
      stage.orchestration ? h('div', { className: 'gw-report-section' },
        h('h3', null, t('report.team')),
        report.teamSummary
          ? h('div', { className: 'gw-prose' }, report.teamSummary)
          : h('div', { className: 'gw-inline-error' }, h(Icon, { name: 'alert', size: 16 }), h('span', null, t('report.teamMissing')))) : null,
      h('div', { className: 'gw-report-section' },
        h('h3', null, t('report.risks')),
        h('div', { className: 'gw-prose' }, report.risks || t('report.noRisks')))) : null)
}
