/**
 * DSH agent tool for requirement-driven art planning.
 *
 * This is separate from game_workflow so the existing tool's wire schema does
 * not grow. The agent can plan briefs, drive real Meshy/Blender tools and
 * submit real outputs; acceptance and design-option choices stay owner-only.
 */

import path from 'node:path'
import { WorkflowError } from '../workflow/errors'

const ACTIONS = [
  'status', 'plan_asset', 'update_asset', 'start_production', 'record_output', 'request_decision',
]

const DESCRIPTION = [
  'Plan and track requirement-driven game art. This tool only drafts, starts production and records REAL outputs; it cannot accept art, mark a requirement done, or choose a design option for the user.',
  'Call action="status" first: it returns requirements and current art assets/decisions/provider states. Every asset must reference at least one real requirement id.',
  'Use plan_asset with fields_json {title, requirementIds, kind, pipeline, purpose, styleBrief, acceptance, prompt?, note?}. kind: character/environment/prop/icon/ui/vfx/other. pipeline: meshy_image/meshy_3d/blender_refine/manual. purpose is the player-facing job; styleBrief is concrete style constraints; acceptance says how the user can judge the result.',
  'For an important visual or production tradeoff, use request_decision with fields_json {assetId, title?, question, options:[{id,label,summary,tradeoffs,preview?}], recommendedOptionId?} (2–6 options). Stop and wait for the user to choose in the right-side panel; never proceed as if a choice were made.',
  'When starting real work use start_production {assetId,note?}. Use the connected Meshy MCP/Blender tools only when status reports them available; if needs_auth/not_running, tell the user the concrete next step. Never pretend a generation succeeded.',
  'After a REAL file is saved inside .dsh-game-workflow/art/<assetId>/, call record_output with fields_json {assetId,label,file,tool,taskId?,note?}; file is the project-relative raster preview path, tool is meshy/blender/manual/other. Do not invent paths or use tool-call intent as an output. The asset then waits for the user to accept or rework in the right panel; you cannot review it.',
  'If the user asks for changes, use update_asset for the brief/prompt and the user may rework the ticket; accepted assets are locked.',
].join(' ')

function resolveCwd(ctx: any, exec: any) {
  try {
    const wd = ctx.get?.('workingDirectory')
    if (wd && exec?.agent) return wd.get(exec.agent)
  } catch { /* fall through */ }
  return undefined
}

function errorOf(error: any): Error {
  return error instanceof WorkflowError ? new Error(error.message) : (error instanceof Error ? error : new Error(String(error)))
}

function statusValue(view: any) {
  const art = view.art ?? { assets: [], decisions: [], providers: [], openDecisions: 0, reviewAssets: 0 }
  return {
    ok: true,
    message: '美术台账只读：只把真实登记的文件当成产出，验收和方案选择由用户在右侧完成。',
    project: { name: view.name, path: view.path, currentStage: view.currentStage, currentTitle: view.currentTitle },
    requirements: view.requirements ?? [],
    requirementCounts: Object.fromEntries(
      ['backlog', 'planned', 'in_progress', 'review', 'done', 'parked']
        .map((status) => [status, (view.requirements ?? []).filter((item: any) => item.status === status).length]),
    ),
    art: {
      assets: art.assets,
      decisions: art.decisions,
      providers: art.providers,
      openDecisions: art.openDecisions,
      reviewAssets: art.reviewAssets,
      rules: [
        '一个资产必须关联至少一条真实需求；先从 status.requirements 选编号，不要虚构需求。',
        '高级方案（关键角色/场景/风格/成本取舍）先 request_decision，等用户在右侧选择；AI 不能代选或先做后问。',
        'Meshy/Blender 只有真实连接可用时才调用；状态 needs_auth/not_running/not_installed 时向用户说明具体下一步，不能用文字假装产出。',
        'record_output 只登记真实存在、位于 .dsh-game-workflow/art/<资产号>/ 的预览文件；文件未产出就保持制作中。',
        '验收通过与退回修改只能由用户点右侧按钮；AI 不能把 report、任务完成或灵感说成用户验收。',
      ],
    },
  }
}

export function createGameArtTool(ctx: any, service: any) {
  const projectFor = async (args: any, exec: any) => {
    const cwd = resolveCwd(ctx, exec)
    return (await service.getProjectForAgent({
      ...(typeof args?.path === 'string' && args.path.trim() ? { path: args.path } : {}),
      ...(typeof cwd === 'string' ? { cwd } : {}),
    })).project
  }

  return {
    name: 'game_art',
    host: 'independent',
    description: DESCRIPTION,
    parameters: {
      action: {
        type: 'string', required: true, enum: ACTIONS,
        description: 'status: read requirements, art assets/decisions and real provider state. plan_asset/update_asset/start_production/record_output/request_decision: use fields_json as described in the tool description.',
      },
      path: {
        type: 'string',
        description: 'Optional project root directory; defaults to the current session project.',
      },
      fields_json: {
        type: 'string',
        description: 'JSON object for plan_asset/update_asset/start_production/record_output/request_decision. See tool description for exact keys. For record_output, file must be project-relative under .dsh-game-workflow/art/<assetId>/ and must be a real existing PNG/JPG/WebP/GIF file.',
      },
    },
    output: {
      schema: {
        type: 'object', additionalProperties: true,
        properties: {
          ok: { type: 'boolean' }, message: { type: 'string' },
          project: { type: 'object', additionalProperties: true },
          art: { type: 'object', additionalProperties: true },
          asset: { type: 'object', additionalProperties: true },
          decision: { type: 'object', additionalProperties: true },
        },
      },
      render: (_args: any, value: any) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
    },
    presentCall: (args: any) => ({
      card: 'generic',
      title: `Game art · ${typeof args?.action === 'string' ? args.action : 'action'}`,
      kind: args?.action === 'status' ? 'read' : 'other',
    }),
    async execute(args: any, exec: any) {
      try {
        const action = args?.action
        if (!ACTIONS.includes(action)) {
          throw new WorkflowError('INVALID_ACTION', `未知 game_art action：${String(action)}。可用：${ACTIONS.join('、')}`)
        }
        const view = await projectFor(args, exec)
        if (action === 'status') return statusValue(view)
        let payload: any
        try {
          payload = JSON.parse(args?.fields_json ?? '')
        } catch {
          throw new WorkflowError('INVALID_FIELD', `${action} 的 fields_json 必须是合法 JSON 对象`)
        }
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
          throw new WorkflowError('INVALID_FIELD', `${action} 的 fields_json 必须是 JSON 对象`)
        }
        const base = { ...payload, path: view.path }
        let result: any
        if (action === 'plan_asset') result = await service.planArt(base)
        else if (action === 'update_asset') result = await service.updateArt(base)
        else if (action === 'start_production') result = await service.markArtProducing(base)
        else if (action === 'record_output') result = await service.recordArtOutput(base)
        else result = await service.requestArtDecision(base)
        return { ...statusValue(result.project), asset: result.asset, decision: result.decision, message: result.message }
      } catch (error) {
        throw errorOf(error)
      }
    },
  }
}
