/** Typed fetch adapter for the owner-only Host API. */

import type { BootstrapPayload, ProjectResponse } from '../shared/contract'

const API_PATH = '/api/game-workflow'

interface ApiEnvelope<T> {
  ok?: boolean
  value?: T
  error?: { code?: string; message?: string }
}

export type ApiRequest = (body: Record<string, unknown>) => Promise<any>

export async function request<T = any>(body: Record<string, unknown>): Promise<T> {
  let response: Response
  try {
    response = await fetch(API_PATH, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch {
    throw new Error('无法连接本地工作台服务。请确认 DSH 仍在运行，然后重试。')
  }
  let payload: ApiEnvelope<T> | null = null
  try {
    payload = await response.json() as ApiEnvelope<T>
  } catch {
    throw new Error('本地工作台返回了无法解析的内容，请刷新重试。')
  }
  if (!response.ok || !payload || payload.ok !== true) {
    throw new Error(payload?.error?.message || `操作失败（HTTP ${response.status}）`)
  }
  return payload.value as T
}

/** Typed shortcuts for the endpoints the page composes. */
export const api = {
  bootstrap: () => request<BootstrapPayload>({ action: 'bootstrap' }),
  open: (projectPath: string) => request<ProjectResponse>({ action: 'open', path: projectPath }),
  create: (payload: { path: string; name: string }) => request<ProjectResponse>({ action: 'create', ...payload }),
}