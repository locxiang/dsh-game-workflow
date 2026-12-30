/**
 * Client plugin entry. Registers the locale dictionary, the optional full
 * workbench page, and the default conversation-side experience: a live
 * right-sidebar progress page plus a small header control that opens it.
 */

import { DICT } from './i18n'
import { request } from './api'
import { GameWorkflowPage } from './pages/ProjectPage'
import { ProgressHeader, ProgressTab } from './components/progress'

const NS = 'gameWorkflow'
const PROGRESS_ID = 'dsh-game-workflow/progress'
const PROGRESS_KIND = 'game-workflow-progress'
const PROGRESS_HEADER_ID = 'game-workflow-progress'

interface ClientContext {
  effect(callback: () => () => void, label?: string): void
  locale: {
    bind(ns: string): (key: string) => string
    register(ns: string, dictionaries: Record<string, Record<string, string>>): () => void
  }
  slots: {
    inject(slot: string, callback: () => () => void): () => void
    register(options: Record<string, unknown>, component: unknown): () => void
  }
  layout: { selectPanel(panelId: string | null): void }
  sidebarRight: {
    openTab(kind: string, options?: Record<string, unknown>): void
    openTabIn(sessionId: string, kind: string, options?: Record<string, unknown>): string | undefined
  }
  sidebarRightTabs: {
    register(definition: Record<string, unknown>): () => void
  }
  get?(name: string): unknown
}

export const inject = ['slots', 'layout', 'locale', 'sidebarRight', 'sidebarRightTabs']

export function apply(ctx: ClientContext): void {
  const translate = ctx.locale.bind(NS)
  ctx.effect(
    () => ctx.locale.register(NS, { zh: DICT, en: DICT }),
    'game-workflow: dictionaries',
  )

  const pickDirectory = async (): Promise<string | null> => {
    try {
      const workspace = ctx.get?.('uiWorkspace') as { pickDirectory?: () => Promise<string | null> } | undefined
      if (workspace && typeof workspace.pickDirectory === 'function') return await workspace.pickDirectory()
    } catch {
      // The manual path input remains available.
    }
    return null
  }

  // The full workbench remains available as an explicit expert fallback from
  // the right-sidebar page. It is intentionally not registered in the left rail.
  ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main',
    key: 'game-workflow',
    locale: NS,
    inject: () => ({
      api: request,
      pickDirectory,
      goConversation: () => { ctx.layout.selectPanel(null) },
    }),
  }, GameWorkflowPage))

  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: PROGRESS_ID,
    kind: PROGRESS_KIND,
    title: () => translate('progress.tabTitle'),
    guide: [{
      id: 'progress',
      order: 90,
      title: () => translate('progress.tabTitle'),
      description: () => translate('progress.guideDesc'),
    }],
  }), 'game-workflow: right sidebar progress type')

  const openProgress = (sessionId: string): string | undefined => {
    try {
      // Foreground opens reveal/reuse the page and expand the docked column.
      return ctx.sidebarRight.openTabIn(sessionId, PROGRESS_KIND, { openMode: 'foreground' })
    } catch {
      return undefined
    }
  }

  ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab',
    key: PROGRESS_ID,
    locale: NS,
    inject: () => ({ openPanel: () => { ctx.layout.selectPanel('game-workflow') } }),
  }, ProgressTab))

  ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
    name: 'conversation.session.header.utilities',
    id: PROGRESS_HEADER_ID,
    order: 20,
    locale: NS,
    inject: () => ({ openProgress }),
  }, ProgressHeader))
}
