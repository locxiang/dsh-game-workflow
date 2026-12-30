/** Landing page: project picker, workflow overview and role explainer. */

import { React, h } from '../runtime'
import { Icon } from '../components/icons'
import { Btn, ProgressBar, Spinner } from '../components/base'
import { formatDate, tf } from '../helpers'

export function HomePage({ t, spec, projects, loading, error, onRetry, onNew, onOpen, onChoose, loadingProject }) {
  const stages = spec?.stages || []
  return h('div', { className: 'gw-root gw-home-root' },
    h('header', { className: 'gw-topbar gw-home-topbar' },
      h('div', { className: 'gw-brand' },
        h('span', { className: 'gw-brand-mark' }, h(Icon, { name: 'gamepad', size: 21 })),
        h('span', { className: 'gw-brand-text' }, h('strong', null, t('panel.title')), h('small', null, t('home.eyebrow')))),
      h('span', { className: 'gw-top-note' }, t('badge.local'))),
    h('div', { className: 'gw-scroll' },
      h('div', { className: 'gw-wrap gw-home' },
        error
          ? h('section', { className: 'gw-card gw-error-card', role: 'alert' },
            h(Icon, { name: 'alert', size: 24 }),
            h('div', null, h('h2', null, t('boot.errorTitle')), h('p', null, error)),
            h(Btn, { kind: 'primary', icon: 'refresh', onClick: onRetry }, t('common.retry')))
          : null,
        loading
          ? h('div', { className: 'gw-loading-block' }, h(Spinner, { size: 22 }), h('p', null, t('common.loading')))
          : h(React.Fragment, null,
            h('section', { className: 'gw-hero' },
              h('div', { className: 'gw-hero-copy' },
                h('div', { className: 'gw-eyebrow' }, h('span', { className: 'gw-eyebrow-dot' }), t('home.eyebrow')),
                h('h1', { className: 'gw-hero-title' }, h('span', null, t('home.titleLead')), h('span', { className: 'gw-hero-title-accent' }, t('home.titleAccent'))),
                h('p', { className: 'gw-hero-desc' }, t('home.subtitle')),
                h('div', { className: 'gw-hero-actions' },
                  h(Btn, { kind: 'primary', size: 'lg', icon: 'plus', onClick: onNew }, t('home.new')),
                  h(Btn, { kind: 'secondary', size: 'lg', icon: 'folder', onClick: onOpen, disabled: loadingProject }, t('home.open')))),
              h('aside', { className: 'gw-route-board', 'aria-label': t('home.visualTitle') },
                h('div', { className: 'gw-route-board-head' },
                  h('div', null, h('h2', null, t('home.visualTitle')), h('p', null, t('home.visualDesc'))),
                  h('span', { className: 'gw-route-deco' }, h(Icon, { name: 'flag', size: 22 }))),
                h('div', { className: 'gw-route-list' }, stages.map((stage) => h('div', { key: stage.id, className: 'gw-route-row' },
                  h('span', { className: `gw-route-code ${stage.id === 'G0' || stage.id === 'G7' ? 'is-end' : ''}`.trim() }, stage.id),
                  h('div', { className: 'gw-route-row-text' }, h('strong', null, stage.title), h('span', null, stage.tagline))))))),
            h('section', { className: 'gw-home-section' },
              h('div', { className: 'gw-section-head' },
                h('div', null, h('h2', null, t('home.recent')), h('p', null, t('home.recentDesc'))),
                h('span', { className: 'gw-section-count' }, `${projects.length}`)),
              projects.length === 0
                ? h('div', { className: 'gw-empty-panel' },
                  h('span', { className: 'gw-empty-icon' }, h(Icon, { name: 'folder', size: 28 })),
                  h('div', null, h('h3', null, t('home.emptyTitle')), h('p', null, t('home.emptyDesc'))),
                  h(Btn, { kind: 'primary', icon: 'plus', onClick: onNew }, t('home.new')))
                : h('div', { className: 'gw-project-grid' }, projects.map((project) => h('button', {
                  key: project.path, type: 'button', className: 'gw-proj-card', disabled: loadingProject,
                  onClick: () => onChoose(project.path),
                },
                  h('div', { className: 'gw-proj-card-top' },
                    h('span', { className: 'gw-proj-icon' }, h(Icon, { name: 'gamepad', size: 20 })),
                    h('span', { className: 'gw-proj-name' }, project.name),
                    h('span', { className: 'gw-proj-stage' }, project.completed ? t('badge.completed') : `${project.currentStage} · ${project.currentTitle}`)),
                  h('code', { className: 'gw-proj-path' }, project.path),
                  h('div', { className: 'gw-proj-progress' },
                    h(ProgressBar, { value: project.passedCount / project.totalStages, small: true }),
                    h('span', null, tf(t, 'home.progress', { passed: project.passedCount, total: project.totalStages }))),
                  h('div', { className: 'gw-proj-foot' },
                    h('span', null, tf(t, 'home.updated', { date: formatDate(project.updatedAt) })),
                      h('span', { className: 'gw-proj-open' }, h(Icon, { name: 'arrowRight', size: 16 }))))))),
            h('section', { className: 'gw-home-section' },
              h('div', { className: 'gw-section-head' }, h('div', null, h('h2', null, t('home.rolesTitle')))),
              h('div', { className: 'gw-role-grid' },
                h('article', { className: 'gw-role-card' },
                  h('span', { className: 'gw-role-card-icon' }, h(Icon, { name: 'target', size: 21 })),
                  h('h3', null, t('home.roleYouTitle')), h('p', null, t('home.roleYouDesc'))),
                h('article', { className: 'gw-role-card gw-role-card-lead' },
                  h('span', { className: 'gw-role-card-icon' }, h(Icon, { name: 'sparkles', size: 21 })),
                  h('h3', null, t('home.roleLeadTitle')), h('p', null, t('home.roleLeadDesc'))),
                h('article', { className: 'gw-role-card' },
                  h('span', { className: 'gw-role-card-icon' }, h(Icon, { name: 'users', size: 21 })),
                  h('h3', null, t('home.roleSubTitle')), h('p', null, t('home.roleSubDesc'))))),
            h('section', { className: 'gw-home-section' },
              h('div', { className: 'gw-section-head' }, h('div', null, h('h2', null, t('home.stepsTitle')))),
              h('ol', { className: 'gw-home-steps' }, [1, 2, 3, 4, 5].map((number) => h('li', { key: number },
                h('span', { className: 'gw-home-step-num' }, String(number)),
                h('p', null, t(`home.step${number}`))))),
              h('div', { className: 'gw-home-tip' },
                h(Icon, { name: 'book', size: 18 }),
                h('div', null, h('strong', null, t('home.tipTitle')), h('p', null, t('home.tipDesc')))))),
        loadingProject ? h('div', { className: 'gw-home-busy', role: 'status' }, h(Spinner, { size: 16 }), h('span', null, t('common.loading'))) : null)))
}
