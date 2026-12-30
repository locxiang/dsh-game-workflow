/**
 * DSH agent tool for the Game Workflow plugin.
 *
 * This is the planner/lead agent's interface. It can read the workflow, refine
 * G1/G2 drafts, register the reusable team roster, record a plan and submit a
 * report. It cannot approve a work order, tick user checks, pass or reopen a
 * gate — those stay in the panel and in the Host service's user-only methods.
 */

import path from 'node:path'
import { WorkflowError } from '../workflow/errors'
import { PRODUCTION_AGENT_OPS } from '../workflow/journey'
import { nextDiscoveryQuestion } from '../workflow/studio'

const ACTIONS = [
  'status', 'create_project', 'update_fields', 'upsert_team_roles', 'submit_plan', 'submit_report',
  'add_requirement', 'update_requirement', 'studio',
]

const TOOL_DESCRIPTION = [
  'Game Workflow AI director: talk first, draft for the user; never force forms on beginners.',
  'Call status first. No project: after user agrees call create_project {name,path?}; defaults to workspace.',
  'Draft via update_fields/fields_json (G1-G7; G5 notes only, never decision).',
  'Lead G3/G4/G6/G7: reuse specialist roles (upsert_team_roles for new), submit_plan, then submit_report with team_summary after checks.',
  'Studio: action="studio" fields_json {op:"discover"|"propose_stack"|"scaffold"|"plan_slices"|"checkpoint"|"note",...}. Kickoff asks one at a time about similar games, 2D/2.5D/3D, style, platform and tech preference; record via discover. propose_stack 2–3 candidates with components/tradeoffs; user picks via choose_stack before scaffold; never preselect an engine. Production: op set_vision|set_domains|plan_domain|upsert_feature|feature_review|feature_start|feature_submit|feature_park|feature_restore. After set_vision analyze: set_domains {analysis,domains:[{id,title,short,icon,question,description,note}]} only game-specific areas (1-10; arcade 2-4; omit absent), never fixed 7. upsert_feature.domain required. Flow draft→design_review→approved→build→playtest→accepted; only owner approves/accepts delivery.',
  'Requirements: status/board/docs/REQUIREMENTS.md. add_requirement fields_json {title,detail?,kind?,priority?}; update_requirement {id,...,status?,workOrderId?}. Before work orders, schedule relevant P0/P1/user asks; rest backlog/parked; never widen scope or set done (submit_report→review; gate/archive→done).',
  'Cannot approve/pass/archive/reopen/decide G5; use game_owner_decision, act only on returned selection, never claim approval. Never edit generated docs; use tools.',
].join(' ')

function resolveCwd(ctx, exec) {
  try {
    const wd = ctx.get?.('workingDirectory')
    if (wd && exec?.agent) return wd.get(exec.agent)
  } catch {
    // Optional context: the caller can still pass path explicitly.
  }
  return undefined
}

function workflowError(error) {
  if (error instanceof WorkflowError) return new Error(error.message)
  return error instanceof Error ? error : new Error(String(error))
}

function statusValue(view) {
  const stage = view.stages.find((item) => item.id === view.currentStage)
  const teamRoster = view.team?.roster ?? []
  const studio = view.studio ?? null
  return {
    ok: true,
    message: stage
      ? `当前阶段：${stage.id} ${stage.title}（${stage.status === 'current' ? '进行中' : '当前'}）`
      : '所有阶段都已完成。',
    project: {
      name: view.name,
      path: view.path,
      currentStage: view.currentStage,
      currentTitle: view.currentTitle,
      completed: view.completed,
      updatedAt: view.updatedAt,
      passedCount: view.passedCount,
      totalStages: view.totalStages,
    },
    stage: stage ? {
      id: stage.id,
      title: stage.title,
      tagline: stage.tagline,
      status: stage.status,
      workOrder: stage.workOrder,
      orchestration: stage.orchestration,
      artifacts: stage.artifacts,
      workOrderId: stage.workOrderId,
      workOrderStatus: stage.workOrderStatus,
      approved: stage.approved,
      fields: stage.fields.map((field) => ({
        key: field.key,
        label: field.label,
        type: field.type,
        required: field.required,
        value: field.value,
        ...(field.options ? { options: field.options.map((option) => ({ value: option.value, label: option.label })) } : {}),
        ...(field.itemLabels ? { itemLabels: field.itemLabels } : {}),
        ...(field.minItems !== undefined ? { minItems: field.minItems, maxItems: field.maxItems } : {}),
      })),
      checks: stage.checks,
      readiness: {
        ready: stage.readiness.ready,
        confirmable: stage.readiness.confirmable,
        blockingReasons: stage.readiness.blockingReasons,
      },
      report: stage.report,
      plan: stage.plan,
      promptReady: stage.prompt.available,
      promptReason: stage.prompt.reason,
      archivedBatches: view.archivedWorkOrders.filter((entry) => entry.stageId === 'G6'),
    } : null,
    teamRoster,
    teamRosterCount: teamRoster.length,
    teamRules: [
      '团队编制是项目级、跨工作单复用的：同一个角色继续承接相关任务，保留它已有的上下文，不要把子智能体当一次性工具。',
      '角色可以有几十个；实际并发按当前环境限制分波执行。同一文件同一时间只写一个角色。',
      '相关任务优先复用已有角色；只有出现新专长时才新增或更新角色，并通过 upsert_team_roles 登记。',
      'G3/G4/G6/G7 每单开工前先用 status 读取编制，完成后 submit_report 必须填写 team_summary（复用了哪些角色、是否新增、如何整合）。',
    ],
    requirements: view.requirements ?? [],
    production: view.production ?? null,
    requirementCounts: Object.fromEntries(
      ['backlog', 'planned', 'in_progress', 'review', 'done', 'parked']
        .map((status) => [status, (view.requirements ?? []).filter((item) => item.status === status).length]),
    ),
    requirementRules: [
      '需求池是长期的，不是当前工作单的附属清单。用户可直接在会话右侧新增需求；你也可以把用户说出的新想法、bug 或后续事项用 add_requirement 收进需求池。',
      '起草 G3/G4/G6/G7 工作单前先看 status.requirements：把与本轮最相关、用户明确想先做或阻塞体验的条目纳入本轮工作单的范围/验收；尚未排期或属于后续的条目留在 backlog/parked，不要默默丢弃或偷扩已批准工单。',
      '当你把一个需求排入当前工作单时，用 update_requirement 的 fields_json 传入 id、workOrderId（当前 W 编号）以及 planned/in_progress；关联条目会在你 submit_report 后自动变为“待用户验收”，在用户过门或归档后自动变为“已完成”。',
      'AI 不能把需求直接标为 done；发现新问题用 add_requirement 登记，不要口头记住。',
    ],
    studio: studio ? {
      stack: studio.stack,
      discovery: studio.discovery,
      scaffoldedAt: studio.scaffoldedAt,
      styleChoice: studio.styleChoice,
      slices: studio.slices,
      activeSliceId: studio.activeSliceId,
      slicesLockedAt: studio.slicesLockedAt,
      git: studio.git,
    } : null,
    nextStep: studio?.discovery && (!studio.discovery.completedAt || !studio.stack) && view.currentStage === 'G1'
      ? studioNextStep(view, stage)
      : view.production?.nextAction?.text
      ? `生产流程下一步：${view.production.nextAction.text}。先用 status 查看生产域与功能包状态；设计定稿和试玩验收只能由用户本人点击或选择，AI 只能写草案、提交评审/试玩或按用户反馈返工。`
      : studio && ['G1', 'G2', 'G3', 'G4'].includes(view.currentStage)
      ? studioNextStep(view, stage)
      : view.currentStage === 'G1' || view.currentStage === 'G2'
      ? '用对话一次只问一个关键选择，主动给推荐和同类游戏的图片/视频参考；用户回答后用 update_fields 代写草案。方向或切片准备好后，用 game_owner_decision 的 pass_gate 请用户在对话里拍板。'
      : ['G3', 'G4', 'G6', 'G7'].includes(view.currentStage)
        ? '若工作单还没由用户批准，先用 update_fields 代写当前工作单，再用 game_owner_decision 的 approve_work_order 请用户批准。批准后读 docs/TEAM.md，复用/更新常驻角色，用 submit_plan 登记规划并带队执行；完成后 submit_report，再用 game_owner_decision 的 pass_gate 请用户验收拍板。'
        : view.currentStage === 'G5'
          ? '先用对话和 update_fields 整理用户真实试玩记录与备注，不要替用户下结论；最后用 game_owner_decision 的 playtest_decision 让用户亲自选择锁定、回炉或停止。'
          : view.currentStage === 'done'
            ? '项目已完成，不要再开始新的实现或创作。'
            : '等待用户完成当前阶段。',
  }
}

function studioNextStep(view, stage) {
  if (view.currentStage === 'G1') {
    const studio = view.studio
    if (studio?.discovery) {
      if (!studio.discovery.completedAt) {
        const next = nextDiscoveryQuestion(studio.discovery)
        return `开局访谈一次只问一个关键问题，不要先定引擎或贴整张问卷。下一问：${next?.question ?? '参考体验、2D/2.5D/3D、画面风格、平台、技术偏好'}。用户回答后用 action="studio" fields_json={"op":"discover","key":"...","value":"..."} 记录（多项就传 answers）；不确定也是有效回答。问齐前不 scaffold、不把某引擎叫默认。`
      }
      if (!studio.discovery.proposal) {
        return '开局回答已齐。结合用户偏好（可用 game_reference_search 找相似游戏的真实画面），用 action="studio" fields_json={"op":"propose_stack","recommended":"...","rationale":"为什么适合这款游戏","candidates":[{"stack":"vanilla|vue3|phaser|pixi|three","reason":"...","tradeoff":"...","components":["可复用框架/组件"]}]} 写入 2–3 个候选；不要预设 Phaser。然后调用 game_owner_decision action="choose_stack" 请用户本人选；用户偏好未支持引擎时诚实说明插件边界。'
      }
      if (!studio.stack) {
        return '技术候选已给出，但还没有用户本人确认。调用 game_owner_decision action="choose_stack" 把各候选的适用理由、可复用组件、取舍和证据交给用户选；绝不能因用户没回答就采用推荐项或 scaffold。'
      }
    }
    return 'Studio G1 只做核心循环玩法：用 update_fields 写核心规则草案，问到够实现一条完整循环即可；不要先写庞大系统。准备好后用 game_owner_decision 的 pass_gate 请用户试玩拍板。'
  }
  if (view.currentStage === 'G2') {
    const studio = view.studio
    if (!studio?.styleChoice) {
      return 'G2 先让用户选风格：你生成 2–3 张风格统一的真实参考图并写到 G2.styleFrames，再调用 game_owner_decision 的 choose_style 请用户看图选；绝不能替用户决定。'
    }
    if (!studio.stack || !studio.scaffoldedAt) {
      return '风格已选。用 action="studio" fields_json={"op":"scaffold"} 按用户已确认的技术栈生成脚手架并提交基线的 Git；若这已是旧项目没有访谈，才传 stack。再用真实 npm install、typecheck、test 验证最小可运行。'
    }
    if (!studio.slices?.length) {
      return '脚手架好了。用 action="studio" fields_json={"op":"plan_slices","slices":[...]} 写 3–8 个小切片（每片有一个可玩/可测增量、模块边界与验收）；再用 pass_gate 请用户批准 G2，批准后自动启动 S-001。'
    }
    return 'Stack、风格与切片已齐。请用 game_owner_decision 的 pass_gate 请用户确认 G2；用户明确确认前不要开始实现。'
  }
  if (!stage?.approved) {
    const slice = view.studio?.slices.find((item) => item.id === view.studio?.activeSliceId)
    return `当前是切片 ${slice?.id ?? ''}「${slice?.title ?? ''}」的自动工作单。先用 update_fields 补清本片草案再用 approve_work_order 请用户批准；不要自行开始实现。`
  }
  const slice = view.studio?.slices.find((item) => item.id === view.studio?.activeSliceId)
  if (slice?.status === 'review') {
    return view.currentStage === 'G4'
      ? `切片 ${slice.id} 已提交报告，等用户通过或回炉（slice_decision）；用户验收通过后插件自动生成下一片，最后一片通过后才请用户确认 G4 过关。你不能替用户 accept/rework。`
      : `切片 ${slice.id} 已提交报告，等用户通过或回炉（slice_decision）；用户通过后你再请用户确认 G3 过关。你不能替用户 accept/rework。`
  }
  return `只实现当前切片 ${slice?.id ?? ''}「${slice?.title ?? ''}」。先读 docs 与本片工作单；改完运行真实测试和构建，用 action="studio" fields_json={"op":"checkpoint","message":"..."} 独立提交，再 submit_report。只有检查通过且 Git 干净才能提交。`
}

function statusSummary(view) {
  const stage = view.stages.find((item) => item.id === view.currentStage)
  return {
    ok: true,
    message: stage?.id ? `已更新 ${stage.id} ${stage.title}。` : '已更新。',
    project: { name: view.name, path: view.path, currentStage: view.currentStage, currentTitle: view.currentTitle },
    stage: stage ? {
      id: stage.id,
      status: stage.status,
      readiness: stage.readiness,
      workOrderId: stage.workOrderId,
      approved: stage.approved,
      promptReady: stage.prompt.available,
    } : null,
    teamRosterCount: view.team?.count ?? 0,
    requirements: view.requirements ?? [],
    requirementCounts: Object.fromEntries(
      ['backlog', 'planned', 'in_progress', 'review', 'done', 'parked']
        .map((status) => [status, (view.requirements ?? []).filter((item) => item.status === status).length]),
    ),
    nextStep: '阶段门仍由用户在插件里确认；不要自行通过。',
  }
}

/**
 * Build the Cordis tool definition. `ctx` is only used to resolve the current
 * session's working directory for projects found by walking upward.
 */
export function createGameWorkflowTool(ctx, service) {
  const projectFor = async (args, exec) => {
    const result = await service.getProjectForAgent({
      ...(typeof args.path === 'string' && args.path.trim() ? { path: args.path } : {}),
      ...(typeof resolveCwd(ctx, exec) === 'string' ? { cwd: resolveCwd(ctx, exec) } : {}),
    })
    return result.project
  }

  return {
    name: 'game_workflow',
    host: 'independent',
    description: TOOL_DESCRIPTION,
    parameters: {
      action: {
        type: 'string',
        required: true,
        enum: ACTIONS,
        description: 'status: read state and requirements. update_fields: G1-G7 draft fields. add_requirement/update_requirement: requirement backlog. upsert_team_roles: reusable roles via roles_json. submit_plan: lead plan. submit_report: report and team_summary. studio: Studio ops via fields_json {op:scaffold|plan_slices|checkpoint|note,...}.',
      },
      path: {
        type: 'string',
        description: 'Optional project root directory. Default: walk up from the current session working directory to find .dsh-game-workflow/state.json; if there is exactly one registered project it is used as a fallback.',
      },
      name: {
        type: 'string',
        description: 'For action=create_project: a short user-facing game/project name. Required when path is omitted; the plugin chooses a safe new folder under the current workspace.',
      },
      fields_json: {
        type: 'string',
        description: 'JSON string for update_fields, add_requirement or update_requirement. update_fields: only fields to change (rows: [{"a":"...","b":"..."}]). add_requirement: {title (required, <=120), detail?, kind?, priority?}. update_requirement: {id, title?, detail?, kind?, priority?, status?, workOrderId?}. AI status never done.',
      },
      roles_json: {
        type: 'string',
        description: 'For action=upsert_team_roles: JSON array of role objects. Each has unique name (lowercase letters/digits/hyphens), title, mission, owns, whenToUse, contextBrief. Existing roles with the same name are updated, new names are appended; omit unchanged roles.',
      },
      plan: {
        type: 'string',
        description: 'For action=submit_plan: concise lead plan (task breakdown, role assignments, write boundaries, integration/check order). Do not include huge file contents.',
      },
      summary: {
        type: 'string',
        description: 'For action=submit_report: what was completed this round, in plain language. For work-order stages describe the implemented result, not plans.',
      },
      checks: {
        type: 'string',
        description: 'For action=submit_report: automatic check commands and their actual results (typecheck, production build). Write “not configured” honestly when absent.',
      },
      risks: {
        type: 'string',
        description: 'For action=submit_report: unresolved risks or blockers; write “无” when none.',
      },
      team_summary: {
        type: 'string',
        description: 'For action=submit_report, required on G3/G4/G6/G7: which reusable roles were used, which (if any) were newly added, what each delivered, and how the lead integrated and checked the work.',
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: true,
        properties: {
          ok: { type: 'boolean' },
          message: { type: 'string' },
          project: { type: 'object', additionalProperties: true },
          stage: { type: 'object', additionalProperties: true },
          teamRoster: { type: 'array', items: { type: 'object', additionalProperties: true } },
          teamRosterCount: { type: 'integer' },
          requirements: { type: 'array', items: { type: 'object', additionalProperties: true } },
          requirementCounts: { type: 'object', additionalProperties: true },
          requirement: { type: 'object', additionalProperties: true },
        },
      },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
    },
    presentCall: (args) => ({
      card: 'generic',
      title: `Game workflow · ${typeof args?.action === 'string' ? args.action : 'action'}`,
      kind: args?.action === 'status' ? 'read' : 'other',
    }),
    async execute(args, exec) {
      try {
        const action = args?.action
        if (!ACTIONS.includes(action)) {
          throw new WorkflowError('INVALID_ACTION', `未知 action：${String(action)}。可用：${ACTIONS.join('、')}`)
        }
        if (action === 'status') {
          return statusValue(await projectFor(args, exec))
        }
        if (action === 'create_project') {
          const name = typeof args?.name === 'string' ? args.name.trim() : ''
          if (!name) throw new WorkflowError('INVALID_NAME', '请先问用户想做的游戏叫什么，再用 create_project 的 name 创建项目')
          let target = typeof args?.path === 'string' && args.path.trim() ? args.path.trim() : ''
          if (!target) {
            const cwd = resolveCwd(ctx, exec)
            if (typeof cwd !== 'string' || !cwd) {
              throw new WorkflowError('INVALID_PATH', '当前会话没有可用工作区路径，请让用户指定一个新项目文件夹的绝对路径')
            }
            const folder = name.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'my-game'
            target = path.join(cwd, folder)
          }
          const created = await service.createProject({ path: target, name })
          return {
            ...statusValue(created.project),
            message: `已创建游戏工作台「${created.project.name}」，位置：${created.project.path}。现在像 AI 游戏导演一样先聊清开局：一次只问一个关键偏好（参考游戏/体验、2D/2.5D/3D、画面风格、平台、技术偏好），不要把技术路线定为某个默认引擎，也不要先写框架代码。用户回答后用 studio op="discover" 记录；问齐后再给 2–3 个技术候选，由用户本人选。`,
          }
        }
        if (action === 'update_fields') {
          const view = await projectFor(args, exec)
          const stageId = view.currentStage
          if (stageId === 'done' || stageId === 'G0') {
            throw new WorkflowError('AGENT_SCOPE', '当前阶段没有可由 DSH 代写的草案。')
          }
          let fields
          try {
            fields = JSON.parse(args?.fields_json ?? '')
          } catch {
            throw new WorkflowError('INVALID_FIELD', 'fields_json 必须是合法 JSON 对象，例如 {"oneLiner":"..."}')
          }
          const result = await service.saveFieldsFromAgent({ path: view.path, stageId, fields })
          return {
            ...statusSummary(result.project),
            message: result.changed ? `已把 AI 导演整理的内容写入 ${stageId} 草案，并重新生成对应文档。` : '草案没有变化。',
            changed: result.changed,
          }
        }
        if (action === 'upsert_team_roles') {
          const view = await projectFor(args, exec)
          const result = await service.upsertTeamRoles({ path: view.path, roles_json: args?.roles_json })
          return {
            ok: true,
            message: result.message,
            project: { name: result.project.name, path: result.project.path, currentStage: result.project.currentStage },
            added: result.added,
            updated: result.updated,
            teamRosterCount: result.count,
            teamRoster: result.project.team.roster,
          }
        }
        if (action === 'submit_plan') {
          const view = await projectFor(args, exec)
          const result = await service.submitPlan({ path: view.path, text: args?.plan })
          return {
            ...statusSummary(result.project),
            message: result.message,
          }
        }
        if (action === 'submit_report') {
          const view = await projectFor(args, exec)
          const result = await service.submitReport({
            path: view.path,
            summary: args?.summary,
            checks: args?.checks,
            risks: args?.risks,
            teamSummary: args?.team_summary,
          })
          const after = result.project
          return {
            ...statusSummary(after),
            message: result.message,
          }
        }
        if (action === 'studio') {
          const view = await projectFor(args, exec)
          let payload
          try {
            payload = JSON.parse(args?.fields_json ?? '')
          } catch {
            throw new WorkflowError('INVALID_FIELD', 'studio 的 fields_json 必须是 JSON 对象，例如 {"op":"checkpoint","message":"实现背包容量"}')
          }
          if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
            throw new WorkflowError('INVALID_FIELD', 'studio 的 fields_json 必须是 JSON 对象')
          }
          if ((PRODUCTION_AGENT_OPS as readonly string[]).includes(payload.op)) {
            const result = await service.productionOp({ ...payload, path: view.path })
            return {
              ...statusSummary(result.project),
              production: result.project.production ?? null,
              featureId: result.featureId,
              featureStatus: result.featureStatus,
              created: result.created,
              message: result.message,
            }
          }
          const result = await service.studioOp({ ...payload, path: view.path })
          return { ...statusSummary(result.project), studio: result.project.studio, head: result.head, message: result.message }
        }
        if (action === 'add_requirement') {
          const view = await projectFor(args, exec)
          let payload
          try {
            payload = JSON.parse(args?.fields_json ?? '')
          } catch {
            throw new WorkflowError('INVALID_FIELD', 'add_requirement 的 fields_json 必须是合法 JSON 对象，例如 {"title":"加入背包","priority":"P1"}')
          }
          if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
            throw new WorkflowError('INVALID_FIELD', 'add_requirement 的 fields_json 必须是 JSON 对象')
          }
          const result = await service.addRequirement({
            ...payload, path: view.path, source: 'agent',
          })
          return {
            ...statusValue(result.project),
            requirement: result.requirement,
            message: `${result.message} 这是用户或你在对话里提出的需求，已进入需求池；不要把它算作当前已批准工作单的范围。`,
          }
        }
        if (action === 'update_requirement') {
          const view = await projectFor(args, exec)
          let payload
          try {
            payload = JSON.parse(args?.fields_json ?? '')
          } catch {
            throw new WorkflowError('INVALID_FIELD', 'update_requirement 的 fields_json 必须是合法 JSON 对象，例如 {"id":"R-001","status":"planned","workOrderId":"W-001"}')
          }
          if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
            throw new WorkflowError('INVALID_FIELD', 'update_requirement 的 fields_json 必须是 JSON 对象')
          }
          const result = await service.updateRequirement({
            ...payload, path: view.path, source: 'agent',
          })
          return {
            ...statusValue(result.project),
            requirement: result.requirement,
            changed: result.changed,
            message: result.message,
          }
        }
        throw new WorkflowError('INVALID_ACTION', `未知 action：${String(action)}`)
      } catch (error) {
        throw workflowError(error)
      }
    },
  }
}
