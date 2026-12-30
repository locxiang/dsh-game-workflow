import { test } from 'node:test'
import assert from 'node:assert/strict'

import { createGameReferenceTool } from '../src/host/reference'
import { WorkflowError } from '../src/workflow/errors'

const SEARCH_ITEM = { type: 'app', id: 413150, name: 'Stardew Valley', tiny_image: 'http://cdn.example/tiny.jpg' }
const DETAIL = {
  '413150': {
    success: true,
    data: {
      type: 'game',
      name: 'Stardew Valley',
      steam_appid: 413150,
      short_description: '<p>温馨的农场生活 &amp; 小镇故事。</p>',
      header_image: 'http://cdn.example/header.jpg',
      genres: [{ description: '休闲' }, { description: '模拟' }],
      screenshots: [
        { path_thumbnail: 'http://cdn.example/one.jpg', path_full: 'http://cdn.example/one-full.jpg' },
        { path_thumbnail: 'http://cdn.example/two.jpg', path_full: 'http://cdn.example/two-full.jpg' },
        { path_thumbnail: 'http://cdn.example/three.jpg', path_full: 'http://cdn.example/three-full.jpg' },
      ],
      movies: [
        { name: 'Stardew Valley Trailer', highlight: true, thumbnail: 'http://cdn.example/movie.jpg', hls_h264: 'http://cdn.example/movie.m3u8', dash_h264: 'http://cdn.example/movie.mpd' },
      ],
    },
  },
}

test('visual reference search returns official screenshots, trailer link and a ready Markdown card', async () => {
  const calls: string[] = []
  const fetchImpl: any = async (input: string) => {
    const url = String(input)
    calls.push(url)
    if (url.includes('/storesearch/')) {
      const term = new URL(url).searchParams.get('term')
      const items = term === 'cozy farming' ? [
        SEARCH_ITEM,
        { type: 'app', id: 440820, name: 'Stardew Valley Soundtrack', tiny_image: 'http://cdn.example/ost.jpg' },
        { type: 'dlc', id: 77, name: 'Not a game' },
      ] : []
      return { ok: true, status: 200, json: async () => ({ items }) }
    }
    if (url.includes('/appdetails')) return { ok: true, status: 200, json: async () => DETAIL }
    return { ok: false, status: 404, json: async () => ({}) }
  }
  const tool: any = createGameReferenceTool({ fetchImpl, timeoutMs: 1000 })
  assert.equal(tool.name, 'game_reference_search')
  assert.equal(tool.parameters.query.required, true)
  const result: any = await tool.execute({ query: 'cozy farming', limit: 2 })
  assert.equal(result.ok, true)
  assert.equal(result.references.length, 1, 'soundtracks, DLC and missing detail pages are filtered out')
  const game = result.references[0]
  assert.equal(game.appId, 413150)
  assert.equal(game.title, 'Stardew Valley')
  assert.equal(game.shortDescription, '温馨的农场生活 & 小镇故事。')
  assert.equal(game.headerImage, 'https://cdn.example/header.jpg', 'official http links are upgraded to https')
  assert.equal(game.screenshots.length, 3, 'normalized screenshots keep up to four images; the card shows one')
  assert.equal(game.storeUrl, 'https://store.steampowered.com/app/413150/?l=schinese')
  assert.equal(game.trailer.pageUrl, game.storeUrl)
  assert.equal(game.trailer.title, 'Stardew Valley Trailer')
  assert.equal(game.trailer.streamUrl, 'https://cdn.example/movie.m3u8')
  assert.match(game.cardMarkdown, /!\[Stardew Valley 官方游戏画面\]\(https:\/\/cdn\.example\/one\.jpg\)/)
  assert.equal((game.cardMarkdown.match(/!\[/g) || []).length, 1, 'one cover image per card avoids overwhelming a beginner')
  assert.match(game.cardMarkdown, /\[看简介、更多截图与预告片\]\(https:\/\/store\.steampowered\.com\/app\/413150\/\?l=schinese\)/)
  assert.match(result.usageHint, /1–3/)
  assert.match(result.message, /先挑/)
  assert.ok(calls.some((url) => url.includes('term=cozy%20farming')))
  assert.ok(calls.some((url) => url.includes('appids=413150')))
})

test('natural-language Chinese feeling falls back to concrete Steam keywords instead of failing', async () => {
  const terms: string[] = []
  const fetchImpl: any = async (input: string) => {
    const url = String(input)
    if (url.includes('/storesearch/')) {
      const term = new URL(url).searchParams.get('term')!
      terms.push(term)
      return { ok: true, status: 200, json: async () => ({ items: term === '农场' ? [SEARCH_ITEM] : [] }) }
    }
    return { ok: true, status: 200, json: async () => DETAIL }
  }
  const tool: any = createGameReferenceTool({ fetchImpl, timeoutMs: 1000 })
  const result: any = await tool.execute({ query: '温馨慢节奏农场', limit: 2 })
  assert.equal(result.references[0].title, 'Stardew Valley')
  assert.deepEqual(terms, ['温馨慢节奏农场', '农场'])
  assert.equal(result.references[0].trailer.pageUrl.includes('/app/413150/'), true)
})

test('network or empty-reference failures are honest and never fabricate media', async () => {
  const offline: any = createGameReferenceTool({ fetchImpl: async () => { throw new Error('offline') }, timeoutMs: 1000 })
  await assert.rejects(offline.execute({ query: 'cozy farming' }), (error: any) => {
    assert.equal(error instanceof WorkflowError, true)
    assert.equal(error.code, 'REFERENCE_NETWORK')
    assert.match(error.message, /不要编造|不要.*编造/)
    return true
  })
  const emptyFetch: any = async () => ({ ok: true, status: 200, json: async () => ({ items: [] }) })
  const empty: any = createGameReferenceTool({ fetchImpl: emptyFetch, timeoutMs: 1000 })
  await assert.rejects(empty.execute({ query: '完全不存在的独特感觉' }), (error: any) => {
    assert.equal(error.code, 'REFERENCE_EMPTY')
    assert.match(error.message, /不要编造/)
    return true
  })
  await assert.rejects(empty.execute({ query: 'a' }), (error: any) => error.code === 'INVALID_QUERY')
  await assert.rejects(empty.execute({ query: 'x'.repeat(81) }), (error: any) => error.code === 'INVALID_QUERY')
})
