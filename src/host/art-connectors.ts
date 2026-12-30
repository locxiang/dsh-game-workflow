/**
 * Read-only probes for the optional art tools.
 *
 * This module never configures an MCP server and never starts OAuth. Meshy is
 * connected/re-authorized by the user in DSH Connectors; Blender is enabled
 * and bridged by the user. We only report what the running Host actually sees
 * so the art card can show an honest next step.
 */

import type { ArtProviderView } from '../shared/contract'

function meshyStatus(ctx: any): ArtProviderView {
  try {
    const manager = typeof ctx?.get === 'function' ? ctx.get('mcpManager') : undefined
    if (!manager || typeof manager.list !== 'function') {
      return {
        id: 'meshy', label: 'Meshy MCP', state: 'unknown',
        detail: '当前 DSH 没有提供 MCP 管理服务，插件无法探测 Meshy。',
        nextStep: '在 DSH Connectors 中添加 Meshy MCP；如果 Connectors 不可用，请先检查 DSH 安装。',
      }
    }
    // Users may name their Connectors entry "meshy" or "meshy-ai"/"Meshy";
    // the server key is arbitrary. Match the common names, never credentials.
    const servers: any[] = manager.list()
    const server = servers.find((entry: any) => String(entry?.name ?? '').toLowerCase() === 'meshy')
      ?? servers.find((entry: any) => /meshy/i.test(String(entry?.name ?? '')))
    if (!server) {
      return {
        id: 'meshy', label: 'Meshy MCP', state: 'not_configured',
        detail: '还没有在 DSH 中配置名为 meshy 的 MCP 服务。插件不会自动注册或替你登录。',
        nextStep: '在 DSH Connectors 点击 Add MCP server，地址 https://mcp.meshy.ai/mcp，传输选 streamable-http，然后由你本人在浏览器完成登录授权。',
      }
    }
    const state = server.status?.state
    if (state === 'connected') {
      const count = Number(server.status?.toolCount)
      return {
        id: 'meshy', label: 'Meshy MCP', state: 'ready',
        detail: `已连接${Number.isFinite(count) && count > 0 ? `，DSH 记录 ${count} 个工具` : ''}；实际生成前仍由 AI 检查当前工具目录与额度。`,
        nextStep: 'AI 可按需求制作概念图或 3D 模型，并检查真实任务结果；不能只凭“已连接”宣称已产出。',
      }
    }
    if (state === 'waiting-authorization' || state === 'waiting-credentials') {
      return {
        id: 'meshy', label: 'Meshy MCP', state: 'needs_auth',
        detail: 'Meshy 已配置，但还等你在浏览器完成 OAuth 授权或凭据绑定。',
        nextStep: '打开 DSH Connectors（或插件页）找到 Meshy，由你本人点 Connect 并登录 Meshy；插件不读取或保存你的密码。',
      }
    }
    if (state === 'connecting' || state === 'reconnecting') {
      return {
        id: 'meshy', label: 'Meshy MCP', state: 'connecting',
        detail: 'DSH 正在连接或重新连接 Meshy MCP。',
        nextStep: '稍等片刻；如果长时间停在这里，到 Connectors 查看授权和错误信息。',
      }
    }
    if (state === 'failed') {
      return {
        id: 'meshy', label: 'Meshy MCP', state: 'unavailable',
        detail: 'DSH 报告 Meshy 连接失败。',
        nextStep: '到 Connectors 查看具体错误，重新授权或重试；暂时不能把 Meshy 当可用工具。',
      }
    }
    if (state === 'disabled' || state === 'closed') {
      return {
        id: 'meshy', label: 'Meshy MCP', state: 'not_configured',
        detail: 'Meshy MCP 已配置但当前未启用/已关闭。',
        nextStep: '在 Connectors 启用该 MCP，并由你本人授权连接。',
      }
    }
    return {
      id: 'meshy', label: 'Meshy MCP', state: state === 'connected' ? 'ready' : 'unknown',
      detail: `DSH 返回的 Meshy 连接状态：${String(state ?? '未知')}。`,
      nextStep: '到 DSH Connectors 查看 Meshy 状态；只有 connected 才标记为可用。',
    }
  } catch {
    return {
      id: 'meshy', label: 'Meshy MCP', state: 'unknown',
      detail: '读取 Meshy 连接状态时失败；插件不会把它标成已连接。',
      nextStep: '到 DSH Connectors 查看 Meshy 是否已连接；连接本身不消耗生成额度。',
    }
  }
}

interface BlenderCache {
  state: ArtProviderView['state']
  detail: string
  checkedAt: number
}

function blenderToolsInstalled(ctx: any): boolean {
  try {
    const tools = ctx?.tools
    if (!tools || typeof tools.getAll !== 'function') return false
    const defs = tools.getAll()
    return Array.isArray(defs) && defs.some((def: any) => (
      typeof def?.name === 'string' && /^(?:blender_|mcp__blender)/i.test(def.name)
    ))
  } catch {
    return false
  }
}

export interface ArtProviderProbe {
  read(): ArtProviderView[]
  refresh(): Promise<void>
}

export function createArtProviderProbe(ctx: any): ArtProviderProbe {
  let blender: BlenderCache = {
    state: 'unknown', detail: '尚未检测 Blender 桥接服务。', checkedAt: 0,
  }

  async function refreshBlender(): Promise<void> {
    // Prefer DSH's real MCP manager: a user may connect Blender through the
    // Blender MCP server (`mcp__blender__*` tools) instead of the native
    // dsh-blender plugin. Do not mislabel that as "not installed".
    try {
      const manager = typeof ctx?.get === 'function' ? ctx.get('mcpManager') : undefined
      if (manager && typeof manager.list === 'function') {
        const servers: any[] = manager.list()
        const server = servers.find((entry: any) => String(entry?.name ?? '').toLowerCase() === 'blender')
          ?? servers.find((entry: any) => /blender/i.test(String(entry?.name ?? '')))
        if (server) {
          const status = server.status
          const label = String(server.name)
          if (status?.state === 'connected') {
            blender = {
              state: 'ready', detail: `DSH 已连接 Blender MCP（${label}${Number(status.toolCount) > 0 ? `，${Number(status.toolCount)} 个工具` : ''}）；实际建模/渲染前仍由 AI 检查当前工具目录与场景。`,
              checkedAt: Date.now(),
            }
          } else if (status?.state === 'connecting' || status?.state === 'reconnecting') {
            blender = { state: 'connecting', detail: `DSH 正在连接 Blender MCP（${label}）。`, checkedAt: Date.now() }
          } else if (status?.state === 'failed' || status?.state === 'closed') {
            blender = { state: 'not_running', detail: `Blender MCP（${label}）当前未连接；需要你打开 Blender 并启动桥接。`, checkedAt: Date.now() }
          } else if (status?.state === 'waiting-authorization' || status?.state === 'waiting-credentials') {
            blender = { state: 'needs_auth', detail: `Blender MCP（${label}）还在等待连接凭据/授权。`, checkedAt: Date.now() }
          } else {
            blender = { state: 'not_configured', detail: `Blender MCP（${label}）已配置但当前未启用。`, checkedAt: Date.now() }
          }
          return
        }
      }
    } catch { /* fall through to direct bridge probe */ }
    if (!blenderToolsInstalled(ctx)) {
      blender = {
        state: 'not_installed',
        detail: '当前 DSH 会话没有注册 blender_* 或 mcp__blender* 工具；Blender 插件可能未启用，或 Blender MCP 未配置。',
        checkedAt: Date.now(),
      }
      return
    }
    try {
      const response = await fetch('http://127.0.0.1:9877/doctor', { signal: AbortSignal.timeout(1800) })
      let data: any = null
      try { data = await response.json() } catch { data = null }
      const kind = data?.addon?.kind ?? data?.doctor?.kind
      if (response.ok && data?.ok === true && kind === 'ok') {
        blender = { state: 'ready', detail: 'Blender 桥接服务可达，插件与 Blender addon 握手成功（doctor 正常）。', checkedAt: Date.now() }
      } else if (response.ok) {
        blender = {
          state: 'unavailable',
          detail: `Blender 桥接服务在运行，但 Blender addon 尚未连接（状态：${String(kind ?? '未知')}）。`,
          checkedAt: Date.now(),
        }
      } else {
        blender = { state: 'not_running', detail: `Blender 桥接返回 HTTP ${response.status}；还没有可用的 Blender 会话。`, checkedAt: Date.now() }
      }
    } catch {
      blender = {
        state: 'not_running',
        detail: '无法连接本机 Blender 桥接 127.0.0.1:9877：Blender 可能未打开，或桥接插件未启动。',
        checkedAt: Date.now(),
      }
    }
  }

  function readBlender(): ArtProviderView {
    const nextStep: Record<ArtProviderView['state'], string> = {
      ready: '可让 AI 通过 blender_* 工具在真实 Blender 中查看、修改、渲染并复核；复杂导出仍需重新导入引擎验证。',
      not_installed: '在 DSH 插件页启用 dsh-blender-plugin；在 Blender 首选项中安装它提供的 addon（不要同时启用旧桥），打开 Blender 并在 N 面板连接。',
      not_running: '打开 Blender 并启动 dsh-blender addon/桥接服务；仍失败时到插件页查看 Blender 启动日志。',
      unavailable: '桥接服务已启动，但 Blender addon 未握手；在 Blender 的 N 面板点 Connect 并检查版本兼容性。',
      needs_auth: 'Blender 使用本机桥接，不需要 OAuth；按插件页提示启动 addon。',
      not_configured: '在 DSH 插件页启用 Blender 集成，再启动本机 Blender 桥接。',
      connecting: '正在等待 Blender 桥接响应，稍后重试。',
      unknown: '在 DSH 插件页启用 dsh-blender-plugin 并打开 Blender；插件会自动重新探测。',
    }
    return {
      id: 'blender', label: 'Blender MCP', state: blender.state, detail: blender.detail, nextStep: nextStep[blender.state],
    }
  }

  return {
    read() { return [meshyStatus(ctx), readBlender()] },
    async refresh() { await refreshBlender() },
  }
}
