/**
 * Visual reference search for the AI game director.
 *
 * It reads publicly available Steam store metadata (cover, screenshots,
 * trailer preview and store/trailer link) so the Lead can show a beginner what
 * "cozy farming", "fast roguelite" or another feeling actually looks like.
 * References are for inspiration only: every card keeps its source link and the
 * assistant is instructed not to copy assets or imitate a specific game.
 */

import { WorkflowError } from '../workflow/errors'

export interface ReferenceSearchOptions {
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

export interface GameReference {
  appId: number
  title: string
  shortDescription: string
  genres: string[]
  storeUrl: string
  headerImage: string
  screenshots: Array<{ alt: string; thumbnail: string; full: string }>
  trailer: {
    title: string
    thumbnail: string
    pageUrl: string
    streamUrl: string
  } | null
  cardMarkdown: string
}

interface SearchItem {
  type?: string
  id?: number
  name?: string
  tiny_image?: string
}

const SEARCH_URL = 'https://store.steampowered.com/api/storesearch/'
const DETAILS_URL = 'https://store.steampowered.com/api/appdetails'
const TTL_MS = 5 * 60 * 1000

// Steam's store search matches catalogue text, not a semantic sentence. These
// concrete keywords help a natural-language feeling like “温馨慢节奏农场”
// still find useful references when the exact phrase has no store hits.
const KEYWORD_HINTS = [
  '农场', '种田', '钓鱼', '生存', '建造', '经营', '模拟', '解谜', '动作', '射击', '肉鸽', '塔防', '平台跳跃',
  '冒险', '恐怖', '合作', '多人', '双人', '做饭', '烹饪', '料理', '装修', '城市', '交通', '策略', '卡牌', '回合制',
  '音乐', '节奏', '沙盒', '像素', '可爱', '治愈', '放松', '休闲', '猫咪', '太空', '魔法', '侦探',
  'farming', 'fishing', 'survival', 'building', 'management', 'puzzle', 'shooter', 'roguelike', 'tower defense',
  'platformer', 'co-op', 'cooking', 'city builder', 'strategy', 'card', 'rhythm', 'sandbox', 'cozy',
]
const ENGLISH_STOP = new Set(['a', 'an', 'the', 'with', 'and', 'or', 'for', 'of', 'in', 'on', 'to', 'game', 'games', 'about', 'like', 'that', 'this', 'feel', 'feeling', 'cozy', 'slow', 'fast', 'short', 'funny', 'relaxing', 'casual', 'cute', 'hardcore'])

const TOOL_DESCRIPTION = [
  'Find real, visually useful reference games for the user, using public Steam store media: cover, screenshots, trailer preview and a store/trailer link. Search by a plain-language feeling, theme and gameplay phrase (for example “cozy slow farming with seasons”, “funny short co-op cooking”, “fast top-down survival”), not just a genre name.',
  'Use this whenever a beginner cannot say 2D/3D or a game type in words, or when choosing a visual mood/feel. Show only the 1–3 most relevant references with one screenshot each in your reply, ask which feeling is closest, then use the answer to guide the next question and the direction draft. Include the clickable trailer/store link for videos; do not dump every result.',
  'These are references, not a design spec and not assets to copy. Do not claim a reference is a perfect match; say why it fits and what might differ. If the network fails or results are empty, say so honestly and ask the user for another description or their own example.',
].join(' ')

function stripHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ').trim()
}

function httpsUrl(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return ''
  return value.replace(/^http:\/\//i, 'https://')
}

function looksLikeNonGame(item: SearchItem): boolean {
  return /(soundtrack|原声|ost\b|demo\b|试玩|dlc\b|season pass|通行证|bundle\b|捆绑包|合集|pack\b)/i.test(item.name ?? '')
}

function pickMovie(data: any): any {
  const movies = Array.isArray(data?.movies) ? data.movies : []
  return movies.find((movie: any) => movie?.highlight === true) || movies[0] || null
}

function normalizeDetails(item: SearchItem, json: any): GameReference | null {
  const wrapper = json && typeof json === 'object' ? json[String(item.id)] : null
  if (!wrapper?.success || !wrapper?.data || wrapper.data.type !== 'game') return null
  const data = wrapper.data
  const title = String(data.name || item.name || '').trim()
  if (!title) return null
  const appId = Number(data.steam_appid ?? item.id)
  if (!Number.isFinite(appId)) return null
  const storeUrl = `https://store.steampowered.com/app/${appId}/?l=schinese`
  const images = Array.isArray(data.screenshots) ? data.screenshots : []
  const screenshots = images
    .map((shot: any) => ({
      alt: `${title} 官方游戏画面`,
      thumbnail: httpsUrl(shot?.path_thumbnail),
      full: httpsUrl(shot?.path_full),
    }))
    .filter((shot: { thumbnail: string; full: string }) => shot.thumbnail)
    .slice(0, 4)
  const headerImage = httpsUrl(data.header_image) || httpsUrl(item.tiny_image) || screenshots[0]?.thumbnail || ''
  const movie = pickMovie(data)
  const trailer = movie ? {
    title: String(movie.name || `${title} 预告片`),
    thumbnail: httpsUrl(movie.thumbnail),
    pageUrl: storeUrl,
    streamUrl: httpsUrl(movie.hls_h264 || movie.dash_h264),
  } : null
  const shortDescription = stripHtml(data.short_description).slice(0, 360)
  const genres = Array.isArray(data.genres) ? data.genres.map((genre: any) => String(genre?.description ?? '')).filter(Boolean).slice(0, 4) : []
  const screenshotsMarkdown = screenshots.slice(0, 1)
    .map((shot) => `![${shot.alt}](${shot.thumbnail})`).join('\n')
  const cardMarkdown = [
    `**《${title}》** — ${shortDescription}`,
    screenshotsMarkdown,
    `[看简介、更多截图与预告片](${storeUrl})`,
  ].filter(Boolean).join('\n\n')
  return { appId, title, shortDescription, genres, storeUrl, headerImage, screenshots, trailer, cardMarkdown }
}

export interface ReferenceSearchResult {
  references: GameReference[]
  usageHint: string
  source: string
}

function fallbackTerms(query: string, primary: string): string[] {
  const terms: string[] = []
  const push = (value: string) => {
    const term = value.replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ').trim()
    if (term.length < 2 || term.toLowerCase() === primary.toLowerCase()) return
    if (!terms.some((existing) => existing.toLowerCase() === term.toLowerCase())) terms.push(term)
  }
  for (const hint of KEYWORD_HINTS) {
    // “慢节奏/快节奏” describe pacing, whereas “节奏” alone is a music-game
    // keyword. Do not launch a misleading music-game fallback in that case.
    if (hint === '节奏' && (query.includes('慢节奏') || query.includes('快节奏'))) continue
    if (query.toLowerCase().includes(hint.toLowerCase())) push(hint)
  }
  const words = query.split(/[\s,，、;；/|]+/).filter(Boolean)
  for (const word of words) {
    if (word.length <= 24 && !ENGLISH_STOP.has(word.toLowerCase())) push(word)
  }
  return terms.slice(0, 4)
}

function searchItemsFrom(raw: any): SearchItem[] {
  return (Array.isArray(raw?.items) ? raw.items : [] as SearchItem[])
    .filter((item: SearchItem) => item?.type === 'app' && Number.isFinite(Number(item.id)) && item.name && !looksLikeNonGame(item))
}

/** Build the read-only visual reference tool. No project state is modified. */
export function createGameReferenceTool(options: ReferenceSearchOptions = {}) {
  const fetchImpl = options.fetchImpl || fetch
  const timeoutMs = options.timeoutMs ?? 10_000
  const cache = new Map<string, { at: number; value: ReferenceSearchResult }>()

  async function fetchJson(url: string): Promise<any> {
    let response: Response
    try {
      response = await fetchImpl(url, {
        method: 'GET',
        headers: { accept: 'application/json', 'accept-language': 'zh-CN,zh;q=0.9' },
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch (error: any) {
      throw new WorkflowError('REFERENCE_NETWORK', `参考游戏图片服务暂时连不上（${String(error?.name || 'network error')}）。请如实告诉用户暂时看不到参考图，不要编造参考图或链接；可以请用户用自己的话描述感觉，或给一个喜欢的游戏名字。`)
    }
    if (!response.ok) {
      throw new WorkflowError('REFERENCE_NETWORK', `参考游戏图片服务返回 HTTP ${response.status}。请如实告诉用户暂时没有参考图，不要编造图片或链接。`)
    }
    try {
      return await response.json()
    } catch {
      throw new WorkflowError('REFERENCE_NETWORK', '参考游戏图片服务返回了无法解析的内容；请不要编造参考。')
    }
  }

  async function search(query: string, limit: number): Promise<ReferenceSearchResult> {
    const cacheKey = `${query.toLowerCase()}::${limit}`
    const cached = cache.get(cacheKey)
    if (cached && Date.now() - cached.at < TTL_MS) return cached.value
    const searchTerm = async (term: string): Promise<SearchItem[]> => {
      const searchUrl = `${SEARCH_URL}?term=${encodeURIComponent(term)}&l=schinese&cc=CN`
      return searchItemsFrom(await fetchJson(searchUrl))
    }
    const seen = new Set<number>()
    const candidates: SearchItem[] = []
    const add = (items: SearchItem[]) => {
      for (const item of items) {
        const id = Number(item.id)
        if (seen.has(id)) continue
        seen.add(id)
        candidates.push(item)
      }
    }
    add(await searchTerm(query))
    if (candidates.length < limit + 2) {
      const attempts = fallbackTerms(query, query)
      const results = await Promise.allSettled(attempts.map((term) => searchTerm(term)))
      for (const result of results) if (result.status === 'fulfilled') add(result.value)
    }
    candidates.splice(Math.min(8, Math.max(limit + 3, 6)))
    const details = await Promise.all(candidates.map(async (item: SearchItem) => {
      try {
        const json = await fetchJson(`${DETAILS_URL}?appids=${Number(item.id)}&l=schinese&cc=CN`)
        return normalizeDetails(item, json)
      } catch {
        // One unavailable store page must not discard the remaining references.
        return null
      }
    }))
    const references = details.filter((item: GameReference | null): item is GameReference => Boolean(item)).slice(0, limit)
    if (references.length === 0) {
      throw new WorkflowError('REFERENCE_EMPTY', `没有找到与“${query}”足够相关的 Steam 游戏参考。请换一个更具体的感觉/玩法描述，或问用户能不能说一个喜欢的游戏名字；不要编造参考图。`)
    }
    const value: ReferenceSearchResult = {
      references,
      usageHint: '先从这些结果中挑 1–3 个最贴近用户感觉的。回复里每个游戏只展示一张截图（用 cardMarkdown 或 screenshots[].thumbnail 的 Markdown），配一句为什么可能合适，并附上商店/预告片链接；让用户选“最像哪一种感觉”。不要一次展示全部截图，也不要声称这些是唯一答案。',
      source: 'Steam Store 公共商店元数据；仅供风格参考，截图/预告片版权归原作者与发行方。',
    }
    cache.set(cacheKey, { at: Date.now(), value })
    if (cache.size > 24) {
      const oldest = cache.keys().next().value
      if (oldest) cache.delete(oldest)
    }
    return value
  }

  return {
    name: 'game_reference_search',
    host: 'independent',
    description: TOOL_DESCRIPTION,
    parameters: {
      query: {
        type: 'string',
        required: true,
        description: 'Plain-language feeling + theme + gameplay phrase to look up, e.g. “cozy farm with fishing and seasons”, “funny short co-op cooking game”, “relaxing building with trains”. Prefer the user’s own words translated into a concrete search phrase.',
      },
      limit: {
        type: 'integer',
        description: 'How many references to return, 2–4. Default 3; use 2–3 so the user is not overwhelmed.',
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: true,
        properties: {
          references: { type: 'array', items: { type: 'object', additionalProperties: true } },
          usageHint: { type: 'string' },
          source: { type: 'string' },
        },
      },
      render: (_args: any, value: any) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
    },
    presentCall: (args: any) => ({
      card: 'generic',
      title: `参考游戏与画面 · ${typeof args?.query === 'string' ? args.query.slice(0, 40) : '参考'}`,
      kind: 'read',
    }),
    async execute(args: any) {
      const query = typeof args?.query === 'string' ? args.query.trim() : ''
      if (query.length < 2) throw new WorkflowError('INVALID_QUERY', '请用两三个词以上描述想找的游戏感觉、主题或玩法')
      if (query.length > 80) throw new WorkflowError('INVALID_QUERY', '搜索描述请控制在 80 字以内，聚焦一个感觉/玩法')
      const rawLimit = Number(args?.limit ?? 3)
      const limit = Number.isFinite(rawLimit) ? Math.min(4, Math.max(2, Math.round(rawLimit))) : 3
      const value = await search(query, limit)
      return { ...value, ok: true, message: `找到 ${value.references.length} 个可用的同类游戏参考。先挑最适合的 2–3 个展示给用户，不要全部倾倒。` }
    },
  }
}