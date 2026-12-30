/**
 * Game Workflow bundle: Host plugin entry.
 *
 * Wires the domain service to its two adapters: the owner-only Web route and
 * the DSH planning-agent tool. The entry stays thin on purpose.
 */

import { createWorkflowService, type WorkflowServiceOptions } from '../workflow/service'
import { createGameWorkflowRoute } from './route'
import { createGameWorkflowTool } from './tool'
import { createGameOwnerDecisionTool } from './owner'
import { createGameReferenceTool } from './reference'
import { createLiveTeamReader } from './live-team'
import { createArtProviderProbe } from './art-connectors'
import { createGameArtTool } from './art-tool'

export const name = 'game-workflow'
export const inject = ['webServer', 'tools', 'userQuestions']

/**
 * Host plugin apply. Optional config: `dataDir` for the registry location
 * (defaults to DSH_HOME/game-workflow).
 */
export function apply(ctx: any, config: WorkflowServiceOptions = {}) {
  const providers = createArtProviderProbe(ctx)
  void providers.refresh()
  const service = createWorkflowService({
    dataDir: config?.dataDir,
    resourceRoot: config?.resourceRoot,
    now: config?.now,
    // New projects use the game-studio flow. Existing projects without
    // state.studio keep the classic seven-gate behaviour untouched.
    mode: config?.mode ?? 'studio',
    artProviders: config?.artProviders ?? providers.read,
  })
  const route = createGameWorkflowRoute(service, ctx.logger, createLiveTeamReader(ctx))
  ctx.effect(() => ctx.webServer.register(route), 'game-workflow: owner-only panel API')
  ctx.effect(() => ctx.tools.register(createGameWorkflowTool(ctx, service)), 'game-workflow: planning agent tool')
  ctx.effect(() => ctx.tools.register(createGameOwnerDecisionTool(ctx, service)), 'game-workflow: in-chat owner decision tool')
  ctx.effect(() => ctx.tools.register(createGameReferenceTool()), 'game-workflow: visual reference search')
  ctx.effect(() => ctx.tools.register(createGameArtTool(ctx, service)), 'game-workflow: requirement-driven art tool')
  ctx.effect(() => {
    const timer = setInterval(() => { void providers.refresh() }, 5000)
    timer.unref?.()
    return () => clearInterval(timer)
  }, 'game-workflow: read-only art provider status probe')
}
