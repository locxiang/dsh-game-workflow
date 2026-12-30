/** Reusable roster card for planning-agent teams. */

import { h, useState } from '../runtime'
import { Icon } from './icons'
import { Btn } from './base'
import { tf } from '../helpers'

export function TeamCard({ t, project, boot, stage, onOpenRoster }) {
  const [showAll, setShowAll] = useState(false)
  const roster = project.team?.roster || []
  const visible = showAll ? roster : roster.slice(0, 4)
  return h('section', { className: 'gw-card gw-team-card', 'aria-label': t('team.title') },
    h('div', { className: 'gw-card-head' },
      h('div', { className: 'gw-card-head-main' },
        h('span', { className: 'gw-icon-tile' }, h(Icon, { name: 'users', size: 20 })),
        h('div', null, h('h2', null, t('team.title')), h('p', null, t('team.subtitle')))),
      roster.length > 0 ? h(Btn, { kind: 'ghost', size: 'sm', icon: 'users', onClick: onOpenRoster }, t('team.openRoster')) : null),
    h('ol', { className: 'gw-team-flow' }, (boot.spec.teamGuide || []).map((item, index) => h('li', { key: index },
      h('span', { className: 'gw-flow-num' }, String(index + 1)),
      h('div', null, h('strong', null, item.step), h('p', null, item.detail))))),
    h('div', { className: 'gw-roster-block' },
      h('div', { className: 'gw-roster-head' },
        h('div', null, h('strong', null, t('team.rosterTitle')), h('span', null, roster.length > 0 ? tf(t, 'team.rosterCount', { count: roster.length }) : '')),
        roster.length > 4 ? h(Btn, {
          kind: 'ghost', size: 'sm', icon: showAll ? 'chevronDown' : 'chevronRight', onClick: () => setShowAll(!showAll),
        }, showAll ? t('team.less') : tf(t, 'team.more', { count: roster.length })) : null),
      roster.length === 0
        ? h('div', { className: 'gw-empty-inline gw-empty-roster' },
          h(Icon, { name: 'users', size: 26 }),
          h('p', null, t('team.rosterEmpty')),
          h('p', { className: 'gw-fineprint' }, t('team.rosterEmptyHint')))
        : h('div', { className: 'gw-roster-list' }, visible.map((role) => h('div', { key: role.name, className: 'gw-roster-row' },
          h('code', { className: 'gw-role-name' }, role.name),
          h('div', { className: 'gw-roster-row-body' },
            h('strong', null, role.title),
            h('p', null, role.mission),
            showAll ? h('p', { className: 'gw-roster-meta' }, `${t('team.roleOwns')}：${role.owns}`) : null)))),
      h('p', { className: 'gw-fineprint' }, t('team.note')),
      h('p', { className: 'gw-fineprint' }, t('team.teamMode')))
  )
}
