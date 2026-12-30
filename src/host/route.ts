/**
 * Owner-only HTTP adapter for the Web panel.
 *
 * This layer only translates HTTP to domain operations. It never contains
 * workflow logic of its own, and it intentionally exposes no agent-only
 * actions (team roster, plans, reports).
 */

import type { IncomingMessage, ServerResponse } from 'node:http'
import path from 'node:path'
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { WorkflowError } from '../workflow/errors'
import type { WorkflowService } from '../workflow/service'
import { parseStyleFrameRow, styleFrameImagePath } from '../workflow/studio'
import type { LiveTeamReader } from './live-team'

export const API_PATH = '/api/game-workflow'
export const PLUGIN_VERSION = '1.1.0'

const MAX_BODY_BYTES = 512 * 1024

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

async function readBoundedBody(req: IncomingMessage): Promise<string | null> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.byteLength
    if (size > MAX_BODY_BYTES) {
      req.resume()
      return null
    }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks, size).toString('utf8')
}

function errorStatus(error: unknown): number {
  if (!(error instanceof WorkflowError)) return 500
  if ([
    'NOT_FOUND', 'NOT_A_PROJECT', 'REQUIREMENT_NOT_FOUND', 'REQUIREMENT_WORK_ORDER_UNKNOWN',
    'ART_NOT_FOUND', 'ART_DECISION_NOT_FOUND', 'FEATURE_NOT_FOUND',
  ].includes(error.code)) return 404
  if ([
    'ALREADY_EXISTS', 'STAGE_LOCKED', 'GATE_BLOCKED', 'DIRECTION_LOCKED', 'CANNOT_REOPEN', 'SESSION_NOT_LIVE',
    'STYLE_LOCKED', 'STACK_LOCKED', 'STUDIO_SLICES_LOCKED', 'STUDIO_SLICE_LOCKED', 'SLICE_NOT_REVIEW',
    'NOT_REVIEW', 'GIT_COMMIT_REQUIRED', 'GIT_WORKTREE_DIRTY', 'VERIFICATION_FAILED',
    'ART_ALREADY_ACCEPTED', 'ART_AWAITING_USER', 'ART_IN_REVIEW', 'ART_DECISION_CLOSED',
    'ART_NOT_IN_REVIEW', 'ART_REQUIREMENT_UNKNOWN', 'ART_REQUIREMENTS_REQUIRED',
    'REQUIREMENT_NOT_IN_REVIEW', 'CHANGES_REQUESTED_PENDING', 'USE_PLAYTEST_DECISION',
    'FEATURE_STATE', 'FEATURE_FEEDBACK_REQUIRED', 'FEATURE_DESIGN_INCOMPLETE', 'FEATURE_DESIGN_LOCKED',
  ].includes(error.code)) return 409
  if (error.code === 'SESSION_PROJECT_MISMATCH') return 403
  return 400
}

function dispatcher(service: WorkflowService, liveTeam?: LiveTeamReader) {
  return async (body: any): Promise<unknown> => {
    switch (body?.action) {
      case 'bootstrap':
        return service.bootstrap()
      case 'create':
        return service.createProject({ path: body.path, name: body.name })
      case 'open':
        return service.openProject({ path: body.path, name: body.name })
      case 'resolveSessionProject':
        return service.resolveSessionProject({ cwd: body.cwd })
      case 'teamActivity': {
        const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : ''
        const projectPath = typeof body.path === 'string' ? body.path.trim() : ''
        if (!sessionId || sessionId.length > 200 || /[\u0000-\u001f]/.test(sessionId)) {
          throw new WorkflowError('INVALID_SESSION', '当前会话标识无效，无法读取子智能体状态')
        }
        if (!projectPath) throw new WorkflowError('INVALID_PATH', '请提供当前游戏项目目录')
        if (!liveTeam) {
          return {
            available: false, reason: 'subagents_unavailable', sessionId, updatedAt: new Date().toISOString(),
            agents: [], total: 0, running: 0, diagnostics: 0,
          }
        }
        const cwd = liveTeam.sessionCwd(sessionId)
        if (!cwd) throw new WorkflowError('SESSION_NOT_LIVE', '当前会话没有运行中的记录，暂时无法读取子智能体')
        const resolved = await service.resolveSessionProject({ cwd })
        if (!resolved?.project || path.resolve(resolved.project.path) !== path.resolve(projectPath)) {
          throw new WorkflowError('SESSION_PROJECT_MISMATCH', '当前会话所属的游戏项目与请求项目不一致')
        }
        const view = await service.getProject({ path: projectPath })
        return liveTeam.read({ sessionId, roster: view.project.team.roster })
      }
      case 'get':
        return service.getProject({ path: body.path })
      case 'saveFields':
        return service.saveFields({ path: body.path, stageId: body.stageId, fields: body.fields })
      case 'setCheck':
        return service.setCheck({ path: body.path, stageId: body.stageId, key: body.key, value: body.value })
      case 'approveWorkOrder':
        return service.approveWorkOrder({ path: body.path })
      case 'passGate':
        return service.passGate({ path: body.path, confirmChecks: body.confirmChecks === true })
      case 'reopenStage':
        return service.reopenStage({ path: body.path, stageId: body.stageId })
      case 'playtestDecision':
        return service.playtestDecision({ path: body.path, decision: body.decision })
      case 'chooseStyle':
        return service.chooseStyle({ path: body.path, index: body.index })
      case 'studioUser':
        if (body.op === 'chooseStyle') return service.chooseStyle({ path: body.path, index: body.index })
        if (body.op === 'chooseStack') return service.chooseStack({ path: body.path, stack: body.stack })
        throw new WorkflowError('UNKNOWN_ACTION', `未知的 Studio 用户操作：${String(body.op)}`)
      case 'sliceDecision':
        return service.sliceDecision({ path: body.path, decision: body.decision, note: body.note })
      case 'featureDecision':
        return service.featureDecision({ path: body.path, id: body.id, decision: body.decision, note: body.note })
      case 'reviewWorkOrder':
        return service.reviewWorkOrder({ path: body.path, decision: body.decision, note: body.note })
      case 'reviewRequirement':
        return service.reviewRequirement({ path: body.path, id: body.id, decision: body.decision, note: body.note })
      case 'decideArt':
        return service.decideArt({ path: body.path, decisionId: body.decisionId, optionId: body.optionId, note: body.note })
      case 'reviewArt':
        return service.reviewArt({ path: body.path, assetId: body.assetId, decision: body.decision, note: body.note })
      case 'studio':
        return service.studioOp({
          path: body.path, op: body.op, stack: body.stack, slices: body.slices,
          message: body.message, note: body.note,
        })
      case 'addRequirement':
        return service.addRequirement({
          path: body.path, title: body.title, detail: body.detail, kind: body.kind, priority: body.priority,
        })
      case 'updateRequirement':
        return service.updateRequirement({
          path: body.path, id: body.id, title: body.title, detail: body.detail, kind: body.kind,
          priority: body.priority, status: body.status, workOrderId: body.workOrderId,
        })
      case 'applyBlueprint':
        return service.applyBlueprint({
          path: body.path, blueprint: body.blueprint, overwrite: body.overwrite, targets: body.targets,
        })
      case 'applyStageDraft':
        return service.applyStageDraft({ path: body.path, overwrite: body.overwrite })
      case 'archiveWorkOrder':
        return service.archiveWorkOrder({ path: body.path })
      default:
        throw new WorkflowError('UNKNOWN_ACTION', `未知操作：${String(body?.action)}`)
    }
  }
}

/** Build the Cordis web route object registered by the Host plugin. */
export function createGameWorkflowRoute(service: WorkflowService, logger?: any, liveTeam?: LiveTeamReader) {
  const dispatch = dispatcher(service, liveTeam)
  return {
    kind: 'exact',
    path: API_PATH,
    auth: 'required',
    handler: async (req: IncomingMessage, res: ServerResponse, peer: any) => {
      if (peer?.principal?.kind !== 'owner') {
        sendJson(res, 403, { ok: false, error: { code: 'FORBIDDEN', message: '只允许本机所有者访问游戏流程接口' } })
        return
      }
      if (req.method === 'GET') {
        let asset = ''
        let projectPath = ''
        let index = -1
        let artFile = ''
        try {
          const url = new URL(req.url ?? API_PATH, 'http://localhost')
          if (url.searchParams.get('asset') === 'style') {
            asset = 'style'
            projectPath = url.searchParams.get('path') ?? ''
            index = Number(url.searchParams.get('index'))
          } else if (url.searchParams.get('asset') === 'art') {
            asset = 'art'
            projectPath = url.searchParams.get('path') ?? ''
            artFile = url.searchParams.get('file') ?? ''
          }
        } catch {
          // Malformed query falls through to the harmless health response.
        }
        if (asset === 'style') {
          try {
            if (!projectPath || !Number.isInteger(index) || index < 0) {
              throw new WorkflowError('INVALID_STYLE_CHOICE', '缺少有效的项目路径或风格帧索引')
            }
            const { project } = await service.getProject({ path: projectPath })
            const g2 = project.stages.find((stage: any) => stage.id === 'G2')
            const styleField = g2?.fields?.find((field: any) => field.key === 'styleFrames')
            const frames = parseStyleFrameRow(styleField?.value)
            const frame = frames[index]
            if (!frame) throw new WorkflowError('STYLE_FRAME_MISSING', '请求的风格帧不存在')
            const image = styleFrameImagePath(project.path, frame.path)
            if (!image || !existsSync(image) || !statSync(image).isFile() || statSync(image).size > 30 * 1024 * 1024) {
              throw new WorkflowError('STYLE_FRAME_MISSING', `风格帧文件不存在或过大：${frame.path}`)
            }
            const ext = path.extname(image).toLowerCase()
            const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : ext === '.gif' ? 'image/gif' : 'image/jpeg'
            const bytes = readFileSync(image)
            res.statusCode = 200
            res.setHeader('content-type', mime)
            res.setHeader('content-length', String(bytes.length))
            res.setHeader('cache-control', 'private, max-age=30')
            res.setHeader('x-content-type-options', 'nosniff')
            res.end(bytes)
          } catch (error) {
            const status = errorStatus(error)
            sendJson(res, status, { ok: false, error: {
              code: error instanceof WorkflowError ? error.code : 'ASSET_READ_FAILED',
              message: error instanceof WorkflowError ? error.message : '无法读取风格帧',
            } })
          }
          return
        }
        if (asset === 'art') {
          try {
            if (!projectPath || !artFile) throw new WorkflowError('ART_PATH_INVALID', '缺少项目路径或美术预览文件')
            const { project } = await service.getProject({ path: projectPath })
            const normalized = artFile.replaceAll('\\', '/')
            if (!normalized.startsWith('.dsh-game-workflow/art/') || normalized.includes('..') || normalized.includes('\0')) {
              throw new WorkflowError('ART_PATH_INVALID', '只能读取游戏工作台的 art 目录内的预览文件')
            }
            const candidate = path.resolve(project.path, normalized)
            const lexicalRoot = path.resolve(project.path, '.dsh-game-workflow', 'art')
            if (!candidate.startsWith(`${lexicalRoot}${path.sep}`)) throw new WorkflowError('ART_PATH_INVALID', '预览路径不在 art 目录内')
            const artRoot = realpathSync(lexicalRoot)
            const real = realpathSync(candidate)
            if (!real.startsWith(`${artRoot}${path.sep}`)) throw new WorkflowError('ART_PATH_INVALID', '预览链接不能跳出 art 目录')
            if (!statSync(real).isFile() || statSync(real).size > 40 * 1024 * 1024) {
              throw new WorkflowError('ART_ASSET_MISSING', '美术预览文件不存在或超过 40MB')
            }
            const ext = path.extname(real).toLowerCase()
            const mime = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' }[ext]
            if (!mime) throw new WorkflowError('ART_PATH_INVALID', '预览仅支持 PNG / JPG / WebP / GIF 栅格图片')
            const bytes = readFileSync(real)
            res.statusCode = 200
            res.setHeader('content-type', mime)
            res.setHeader('content-length', String(bytes.length))
            res.setHeader('cache-control', 'private, max-age=30')
            res.setHeader('x-content-type-options', 'nosniff')
            res.end(bytes)
          } catch (error) {
            const status = errorStatus(error)
            sendJson(res, status, { ok: false, error: {
              code: error instanceof WorkflowError ? error.code : 'ASSET_READ_FAILED',
              message: error instanceof WorkflowError ? error.message : '无法读取美术预览',
            } })
          }
          return
        }
        sendJson(res, 200, { ok: true, value: { name: 'game-workflow', version: PLUGIN_VERSION } })
        return
      }
      if (req.method !== 'POST') {
        res.statusCode = 405
        res.setHeader('allow', 'GET, POST')
        res.end()
        return
      }
      const essence = String(req.headers['content-type'] ?? '').split(';', 1)[0]?.trim().toLowerCase()
      if (essence !== 'application/json') {
        sendJson(res, 415, { ok: false, error: { code: 'UNSUPPORTED_MEDIA_TYPE', message: 'content-type 必须是 application/json' } })
        return
      }
      let text
      try {
        text = await readBoundedBody(req)
      } catch {
        sendJson(res, 400, { ok: false, error: { code: 'BAD_REQUEST', message: '请求体无法读取' } })
        return
      }
      if (text === null) {
        sendJson(res, 413, { ok: false, error: { code: 'PAYLOAD_TOO_LARGE', message: '请求内容过大' } })
        return
      }
      let body
      try {
        body = JSON.parse(text)
      } catch {
        sendJson(res, 400, { ok: false, error: { code: 'BAD_REQUEST', message: '请求体不是合法 JSON' } })
        return
      }
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        sendJson(res, 400, { ok: false, error: { code: 'BAD_REQUEST', message: '请求体必须是 JSON 对象' } })
        return
      }
      try {
        const value = await dispatch(body)
        sendJson(res, 200, { ok: true, value })
      } catch (error) {
        const status = errorStatus(error)
        if (status === 500) logger?.error?.(error)
        sendJson(res, status, {
          ok: false,
          error: {
            code: error instanceof WorkflowError ? error.code : 'INTERNAL_ERROR',
            message: error instanceof WorkflowError
              ? error.message
              : '游戏流程插件内部错误，请查看 DSH 日志或重试。',
          },
        })
      }
    },
  }
}
