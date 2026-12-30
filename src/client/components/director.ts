/** Conversation-first director card: the default stage experience instead of forms. */

import { React, h, useState } from '../runtime'
import { Icon } from './icons'
import { Badge, Btn } from './base'
import { fieldHasValue } from '../helpers'
import type { FieldValue, FieldView, ProjectView, StageView } from '../../shared/contract'

const DRAFT_KEYS: Record<string, string[]> = {
  G1: ['oneLiner', 'pillars', 'nonGoals', 'success', 'openQuestions'],
  G2: ['sliceGoal', 'loop', 'controls', 'acceptance'],
  G3: ['workOrderTitle', 'goal', 'allowedScope', 'teamSplit', 'acceptance'],
  G4: ['workOrderTitle', 'goal', 'allowedScope', 'teamSplit', 'acceptance'],
  G6: ['workOrderTitle', 'goal', 'allowedScope', 'teamSplit', 'acceptance'],
  G7: ['workOrderTitle', 'goal', 'allowedScope', 'acceptance'],
  G5: ['rounds', 'notes'],
}

const STARTERS: Record<string, string> = {
  G1: '我想做一个游戏，但还没想清楚要什么。请像游戏导演一样一步一步带我：先问我想要的感觉，给我看几个类似游戏的截图或预告片帮我找感觉，一次只问一个问题，再替我把想法整理成方向。不要让我填表。',
  G2: '请带我把现在的方向做成一个 5–10 分钟能完整玩通的最小切片。一次只问我一个关键选择，其他由你整理成草案；需要时给我看参考画面。不要让我填表。',
  G3: '请根据我们的方向和当前阶段，替我起草这一单的工作单：这一单做什么、怎么验收、团队怎么分工。先告诉我你的推荐，一次只问一个关键问题，不要让我填表。',
  G4: '请把我刚才的试玩感受带进灰色可玩切片这一轮。先替我整理这一单要做到什么、怎么验收，一次只问一个关键问题，不要让我填表。',
  G5: '我试玩了。我想先说说哪里卡、哪里无聊、哪里想再来一局，请你帮我整理成试玩记录，最后让我自己选锁定、回炉还是先停。不要替我判断好不好玩。',
  G6: '请根据当前进度，替我起草下一批内容或美术工作单。先告诉我这一批做什么、风格和验收标准，一次只问一个关键问题，不要让我填表。',
  G7: '请替我把最后的加固与发布工作整理成工作单：只修哪些阻断、怎么构建和验收。一次只问一个关键问题，不要让我填表。',
}

export function fieldValueText(field: FieldView): string {
  const value = field.value
  if (Array.isArray(value)) {
    return value
      .map((row) => `${String(row?.a ?? '').trim()}${String(row?.b ?? '').trim() ? ` — ${String(row?.b ?? '').trim()}` : ''}`)
      .filter(Boolean).join('；')
  }
  if (field.type === 'choice') {
    return field.options.find((option) => option.value === value)?.label || String(value ?? '')
  }
  return String(value ?? '').trim()
}

export function draftFields(stage: StageView): Array<{ field: FieldView; text: string }> {
  const keys = DRAFT_KEYS[stage.id] || []
  return keys
    .map((key) => stage.fields.find((field) => field.key === key))
    .filter((field): field is FieldView => Boolean(field))
    .filter((field) => fieldHasValue(field, field.value))
    .map((field) => ({ field, text: fieldValueText(field) }))
}

/** Human-readable snapshot of what the director has written; no inputs. */
export function DraftSnapshot({ t, stage }: { t: (key: string) => string; stage: StageView }) {
  const items = draftFields(stage)
  if (items.length === 0) return null
  return h('div', { className: 'gw-director-draft' },
    h('div', { className: 'gw-director-draft-head' },
      h('span', { className: 'gw-eyebrow' }, h(Icon, { name: 'file', size: 13 }), t('director.draftLabel'))),
    h('dl', { className: 'gw-director-draft-list' },
      items.map(({ field, text }) => h('div', { key: field.key, className: 'gw-director-draft-row' },
        h('dt', null, field.label),
        h('dd', null, text)))))
}

function isDrafting(stage: StageView): boolean {
  return (stage.readiness?.missingFields || []).length > 0
}

function headlineFor(t: (key: string, vars?: Record<string, string>) => string, stage: StageView, project: ProjectView): { key: string; vars?: Record<string, string> } {
  const id = stage.id
  const hasRounds = stage.fields.some((field) => field.key === 'rounds' && fieldHasValue(field, field.value))
  if (id === 'G1') return { key: hasRounds || !isDrafting(stage) ? 'director.g1Drafted' : (stage.fields.some((field) => fieldHasValue(field, field.value)) ? 'director.g1Drafting' : 'director.g1Start') }
  if (id === 'G2') return { key: stage.fields.some((field) => field.hasOwnProperty('key') && fieldHasValue(field, field.value)) && !isDrafting(stage) ? 'director.g2Drafted' : 'director.g2Start' }
  if (id === 'G5') return { key: hasRounds ? 'director.g5Ready' : 'director.g5Start' }
  if (stage.workOrder) {
    if (!stage.workOrderId) {
      if (id === 'G6' && project.archivedWorkOrders?.some((entry) => entry.stageId === 'G6')) return { key: 'director.g6Archived' }
      return { key: 'director.workOrderEmpty' }
    }
    if (!stage.approved) return { key: isDrafting(stage) ? 'director.workOrderDrafting' : 'director.workOrderDraft' }
    if (!stage.report?.teamSummary) return { key: 'director.workOrderApproved' }
    return { key: 'director.workOrderReported' }
  }
  return { key: 'director.generic' }
}

function detailFor(t: (key: string, vars?: Record<string, string>) => string, stage: StageView, project: ProjectView): { key: string; vars?: Record<string, string> } {
  if (stage.id === 'G1') return { key: 'director.g1Detail' }
  if (stage.id === 'G2') return { key: 'director.g2Detail' }
  if (stage.id === 'G5') return { key: 'director.g5Detail' }
  if (stage.workOrder) {
    if (!stage.workOrderId) {
      if (stage.id === 'G6' && project.archivedWorkOrders?.some((entry) => entry.stageId === 'G6')) return { key: 'director.g6ArchivedDetail' }
      return { key: 'director.workOrderEmptyDetail' }
    }
    if (!stage.approved) return { key: isDrafting(stage) ? 'director.workOrderDraftingDetail' : 'director.workOrderDraftDetail' }
    if (!stage.report?.teamSummary) return { key: 'director.workOrderApprovedDetail' }
    return { key: 'director.workOrderReportedDetail' }
  }
  return { key: 'director.genericDetail' }
}

export function DirectorCard({
  t, project, stage, pending, canApprove, onGoConversation, onApprove,
}: {
  t: (key: string, vars?: Record<string, string>) => string
  project: ProjectView
  stage: StageView
  pending: string
  canApprove: boolean
  onGoConversation: () => void
  onApprove: () => void
}) {
  const [copied, setCopied] = useState('')
  const isCurrent = stage.status === 'current'
  const roster = project.team?.roster || []
  const starter = STARTERS[stage.id] || STARTERS.G1
  const headline = headlineFor(t, stage, project)
  const detail = detailFor(t, stage, project)
  const canReviewApprove = isCurrent && stage.workOrder && stage.workOrderId && !stage.approved && canApprove && !isDrafting(stage)

  let actionHint = 'director.chatHint'
  if (canReviewApprove) actionHint = 'director.approveHint'
  if (isCurrent && stage.workOrder && stage.approved && stage.report?.teamSummary) actionHint = 'director.testHint'
  if (isCurrent && stage.id === 'G1' && !stage.fields.some((field) => field.key === 'oneLiner' && fieldHasValue(field, field.value))) actionHint = 'director.g1StartHint'

  async function copyStarter() {
    try {
      await navigator.clipboard.writeText(starter)
      setCopied(t('director.copied'))
    } catch {
      setCopied(t('director.copyFailed'))
    }
  }

  if (!isCurrent) {
    return h(DraftSnapshot, { t, stage })
  }

  return h('section', { className: 'gw-director-card', 'aria-label': t('director.title') },
    h('div', { className: 'gw-director-top' },
      h('span', { className: 'gw-director-avatar' }, h(Icon, { name: 'sparkles', size: 23 })),
      h('div', { className: 'gw-director-intro' },
        h('span', { className: 'gw-eyebrow' }, t('director.eyebrow')),
        h('h2', { className: 'gw-director-title' }, t(headline.key, headline.vars)),
        h('p', { className: 'gw-director-detail' }, t(detail.key, detail.vars)))),
    stage.id === 'G1' || stage.id === 'G2'
      ? h('div', { className: 'gw-director-visual' },
        h(Icon, { name: 'image', size: 17 }),
        h('p', null, t('director.visualHint')))
      : null,
    h('div', { className: 'gw-director-actions' },
      canReviewApprove
        ? h(React.Fragment, null,
          h(Btn, {
            kind: 'primary', size: 'lg', icon: 'check', onClick: onApprove, disabled: Boolean(pending),
          }, t('director.approveWorkOrder')),
          h(Btn, { kind: 'secondary', size: 'lg', icon: 'message', onClick: onGoConversation, disabled: Boolean(pending) }, t('director.chatAgain')))
        : h(Btn, {
          kind: 'primary', size: 'lg', icon: 'message', onClick: onGoConversation, disabled: Boolean(pending),
        }, t('director.goChat'))),
    h('p', { className: 'gw-director-hint' }, t(actionHint)),
    roster.length > 0
      ? h('div', { className: 'gw-director-roster' },
        h('span', null, h(Icon, { name: 'users', size: 15 }), t('director.teamKept')),
        h('div', { className: 'gw-director-roster-chips' }, roster.slice(0, 8).map((role) => h('span', { key: role.name, className: 'gw-director-role' }, role.title))),
        roster.length > 8 ? h('span', { className: 'gw-director-more' }, t('director.moreRoles', { count: String(roster.length) })) : null)
      : null,
    h('div', { className: 'gw-director-draft-wrap' }, h(DraftSnapshot, { t, stage })),
    h('details', { className: 'gw-director-start' },
      h('summary', null, h(Icon, { name: 'message', size: 14 }), t('director.startHere')),
      h('p', null, t('director.startSteps')),
      h('blockquote', { className: 'gw-director-starter' }, starter),
      h(Btn, { kind: 'secondary', size: 'sm', icon: copied === t('director.copied') ? 'check' : 'copy', onClick: () => { void copyStarter() } },
        copied || t('director.copyStarter'))))
}

/** Stage rules and non-goals, kept available behind the advanced disclosure. */
export function StageGuide({ t, stage }: { t: (key: string) => string; stage: StageView }) {
  return h('section', { className: 'gw-guide' },
    h('div', { className: 'gw-guide-main' },
      h('h3', null, t('stage.guideTitle')),
      h('p', { className: 'gw-guide-summary' }, stage.summary),
      h('p', { className: 'gw-guide-intro' }, stage.intro),
      stage.artifacts?.length
        ? h('div', { className: 'gw-artifacts' },
          h('span', { className: 'gw-artifacts-label' }, t('stage.artifactLabel')),
          stage.artifacts.map((artifact) => h('code', { key: artifact }, artifact)))
        : null),
    h('div', { className: 'gw-guide-grid' },
      h('div', { className: 'gw-guide-box' },
        h('h4', null, h(Icon, { name: 'check', size: 15 }), t('stage.youGet')),
        h('ul', null, (stage.youGet || []).map((item, index) => h('li', { key: index }, item)))),
      h('div', { className: 'gw-guide-box is-forbidden' },
        h('h4', null, h(Icon, { name: 'alert', size: 15 }), t('stage.forbidden')),
        h('ul', null, (stage.forbidden || []).map((item, index) => h('li', { key: index }, item)))),
      h('div', { className: 'gw-guide-box is-tip' },
        h('h4', null, h(Icon, { name: 'sparkles', size: 15 }), t('stage.tip')),
        h('p', null, stage.tip))))
}
