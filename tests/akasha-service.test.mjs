import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { AKASHA_CACHE_TTL_MS, findCharacterRankings, isAkashaCacheFresh, parseAkashaResponse, queryAkasha, visibleAkashaSnapshot } from '../src/services/akashaService.ts'
import { emptyWorkspace, parseWorkspace, saveAkashaCache } from '../src/data/accountWorkspace.ts'

const UID = '900000001'
const OTHER_UID = '800000001'
const payload = { data: [
  { characterId: 10000060, calculations: { fit: { ranking: 41, outOf: 2500, leaderboardName: 'Yelan · 100% ER' }, hp: { ranking: 2, outOf: 100, topPercent: 2.5, category: 'HP' } } },
  { avatarId: '10000126', calculations: { damage: { ranking: '8', outOf: '80', variant: 'Geo' } } },
] }
const ok = (body = payload) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })

test('valida schema e mapeia múltiplas tabelas por ID numérico sem derivar Top %', () => {
  const result = parseAkashaResponse(payload, UID, '2026-12-02T12:00:00.000Z')
  assert.equal(result.status, 'available')
  assert.deepEqual(result.rankings.map((item) => item.characterId), [10000060, 10000060, 10000126])
  assert.deepEqual(findCharacterRankings({ uid: UID, lastAttemptAt: result.fetchedAt, status: 'available', snapshot: result }, '10000060').map((item) => item.topPercent), [undefined, 2.5])
  assert.equal(result.rankings[0].ranking / result.rankings[0].outOf, 41 / 2500)
  assert.equal(result.rankings[0].topPercent, undefined, 'posição não é apresentada como percentil derivado')
})

test('consulta válida sem cálculos é unranked, mas schema incompatível é erro', () => {
  assert.equal(parseAkashaResponse({ data: [{ characterId: 10000126 }] }, UID, '2026-12-02T12:00:00Z').status, 'unranked')
  assert.equal(parseAkashaResponse({ data: [] }, UID, '2026-12-02T12:00:00Z').status, 'unranked')
  assert.throws(() => parseAkashaResponse({ data: [{ name: 'Yelan', calculations: {} }] }, UID, 'now'), /characterId numérico/)
  assert.throws(() => parseAkashaResponse({ data: [{ characterId: 10000126, calculations: { fit: { ranking: 0, outOf: 10 } } }] }, UID, 'now'), /posição de ranking inválida/)
})

for (const status of [403, 429, 500, 503]) {
  test(`HTTP ${status} classificado como temporariamente indisponível`, async () => {
    const result = await queryAkasha(UID, { force: true, now: Date.parse('2026-12-02T12:00:00Z'), fetcher: async () => new Response('blocked', { status }) })
    assert.equal(result.status, 'temporarily_unavailable')
    assert.equal(result.httpStatus, status)
    assert.equal(result.snapshot, undefined)
  })
}

test('timeout é temporário; erro de rede e JSON inválido são error', async () => {
  const timeout = await queryAkasha(UID, { force: true, timeoutMs: 1, fetcher: (_url, options) => new Promise((_resolve, reject) => options.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))) })
  assert.equal(timeout.status, 'temporarily_unavailable')
  const network = await queryAkasha(UID, { force: true, fetcher: async () => { throw new TypeError('network') } })
  assert.equal(network.status, 'error')
  const invalidJson = await queryAkasha(UID, { force: true, fetcher: async () => new Response('<html>', { status: 200 }) })
  assert.equal(invalidJson.status, 'error')
  assert.match(invalidJson.message, /JSON inválido/)
})

test('cache por UID obedece TTL e atualização manual força GET', async () => {
  const now = Date.parse('2026-12-02T12:00:00Z')
  const cached = await queryAkasha(UID, { force: true, now, fetcher: async () => ok() })
  assert.equal(isAkashaCacheFresh(cached, now + AKASHA_CACHE_TTL_MS - 1), true)
  let calls = 0
  const reused = await queryAkasha(UID, { cached, now: now + 1000, fetcher: async () => { calls += 1; return ok() } })
  assert.strictEqual(reused, cached)
  assert.equal(calls, 0)
  const forced = await queryAkasha(UID, { cached, force: true, now: now + 1000, fetcher: async () => { calls += 1; return ok() } })
  assert.equal(calls, 1)
  assert.equal(forced.snapshot.fetchedAt, new Date(now + 1000).toISOString())
})

test('cache de falha também respeita TTL e GET não envia credenciais', async () => {
  const now = Date.parse('2026-12-02T12:00:00Z')
  let calls = 0
  const requestOptions = []
  const fetcher = async (_url, options) => { calls += 1; requestOptions.push(options); return new Response('', { status: 403 }) }
  const failure = await queryAkasha(UID, { force: true, now, fetcher })
  const cached = await queryAkasha(UID, { cached: failure, now: now + 1000, fetcher })
  assert.strictEqual(cached, failure)
  assert.equal(calls, 1)
  assert.equal(requestOptions[0].method, 'GET')
  assert.deepEqual(requestOptions[0].headers, { accept: 'application/json' })
})

test('falhas preservam último snapshot válido e interface marca dado como stale', async () => {
  const previous = await queryAkasha(UID, { force: true, fetcher: async () => ok() })
  const failed = await queryAkasha(UID, { cached: previous, force: true, fetcher: async () => new Response('', { status: 403 }) })
  assert.equal(failed.status, 'temporarily_unavailable')
  assert.strictEqual(failed.snapshot, previous.snapshot)
  assert.equal(visibleAkashaSnapshot(failed).stale, true)
  assert.equal(failed.snapshot.rankings.length, 3)
  const networkFailure = await queryAkasha(UID, { cached: previous, force: true, fetcher: async () => { throw new Error('offline') } })
  assert.equal(networkFailure.status, 'error')
  assert.strictEqual(networkFailure.snapshot, previous.snapshot)
  assert.equal(visibleAkashaSnapshot(networkFailure).stale, true)
})

test('chamadas simultâneas do mesmo UID compartilham um único GET', async () => {
  let calls = 0
  let release
  const fetcher = async () => { calls += 1; await new Promise((resolve) => { release = resolve }); return ok() }
  const first = queryAkasha(UID, { force: true, fetcher })
  const second = queryAkasha(UID, { force: true, fetcher })
  assert.strictEqual(first, second)
  assert.equal(calls, 1)
  release()
  assert.deepEqual((await first).status, 'available')
})

test('UIDs diferentes recebem cache e requisição independentes', async () => {
  const called = []
  const fetcher = async (url) => { called.push(String(url)); return ok({ data: [{ characterId: called.length === 1 ? 10000060 : 10000126, calculations: {} }] }) }
  const [one, two] = await Promise.all([
    queryAkasha(UID, { force: true, fetcher }), queryAkasha(OTHER_UID, { force: true, fetcher }),
  ])
  assert.equal(called.length, 2)
  assert.equal(one.uid, UID)
  assert.equal(two.uid, OTHER_UID)
  assert.equal(one.snapshot.uid, UID)
  assert.equal(two.snapshot.uid, OTHER_UID)
})

test('workspace persiste cache Akasha no UID certo sem tocar outras fontes/histórico', () => {
  const workspace = emptyWorkspace()
  workspace.accounts.push({ id: 'main', uid: UID, nickname: 'main', createdAt: '2026-01-01T00:00:00Z' })
  workspace.activeUid = UID
  workspace.dataByUid[UID] = {
    enka: { uid: UID, characters: [{ id: 'keep' }] },
    hoyolab: { data: { keep: true }, provenance: { source: 'hoyolab', sourceLabel: 'HoYoLAB', importedAt: 'now', uid: UID } },
    wishes: { uid: UID, records: [{ id: 'wish-1' }], provenance: { source: 'paimon-moe', sourceLabel: 'Paimon', importedAt: 'now', uid: UID } },
  }
  const cache = { uid: UID, status: 'available', lastAttemptAt: '2026-12-02T12:00:00Z', snapshot: parseAkashaResponse(payload, UID, '2026-12-02T12:00:00Z') }
  const saved = saveAkashaCache(workspace, UID, cache)
  assert.equal(saved.dataByUid[UID].enka.characters[0].id, 'keep')
  assert.equal(saved.dataByUid[UID].hoyolab.data.keep, true)
  assert.equal(saved.dataByUid[UID].wishes.records.length, 1)
  assert.deepEqual(saved.history, workspace.history)
  assert.equal(parseWorkspace(JSON.stringify(saved)).dataByUid[UID].akasha.snapshot.rankings.length, 3)
  assert.throws(() => saveAkashaCache(workspace, OTHER_UID, cache), /outro UID/)
  const crossUid = structuredClone(saved)
  crossUid.dataByUid[OTHER_UID] = { akasha: cache }
  const sanitized = parseWorkspace(JSON.stringify(crossUid))
  assert.equal(sanitized.dataByUid[OTHER_UID].akasha, undefined)
  assert.equal(sanitized.dataByUid[UID].enka.characters[0].id, 'keep', 'cache Akasha inválido não invalida fontes de conta')
})

test('Atualizar Tudo não chama Akasha e tela Ranking o consulta somente por ação separada', () => {
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
  const updateAll = app.slice(app.indexOf('async function updateAll()'), app.indexOf('async function updateEnkaForUid'))
  assert.doesNotMatch(updateAll, /Akasha|queryAkasha|updateAkasha/)
  assert.match(app, /function updateAkasha\(\)[\s\S]*queryAkasha\(targetUid/)
  assert.match(app, /if \(section === 'Rankings'\) return <AkashaRankingsPage/)
  assert.match(app, /<AkashaCharacterSummary cache=/)
})

