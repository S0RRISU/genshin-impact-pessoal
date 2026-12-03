import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { akashaDataState, akashaFetchStatusLabel, akashaProfileUrl, AKASHA_CACHE_TTL_MS, findCharacterRankings, isAkashaCacheFresh, parseAkashaResponse, queryAkasha, visibleAkashaSnapshot } from '../src/services/akashaService.ts'
import { emptyWorkspace, parseWorkspace, saveAkashaCache, saveAkashaCacheForActiveUid } from '../src/data/accountWorkspace.ts'

const UID = '900000001'
const OTHER_UID = '800000001'
const NOW = Date.parse('2026-12-02T12:00:00.000Z')
const payload = { data: [
  { characterId: 10000060, calculations: { fit: { ranking: 41, outOf: 2500, leaderboardName: 'Yelan · 100% ER' }, hp: { ranking: 2, outOf: 100, topPercent: 2.5, category: 'HP' } } },
  { avatarId: '10000126', calculations: { damage: { ranking: '8', outOf: '80', variant: 'Geo' } } },
] }
const ok = (body = payload) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json; charset=utf-8' } })
const at = (ms = NOW) => new Date(ms).toISOString()

test('JSON válido mapeia rankings por ID e não deriva Top %', () => {
  const result = parseAkashaResponse(payload, UID, at())
  assert.equal(result.status, 'available')
  assert.deepEqual(result.rankings.map((item) => item.characterId), [10000060, 10000060, 10000126])
  assert.deepEqual(findCharacterRankings({ uid: UID, lastAttemptAt: at(), fetchStatus: 'success', snapshot: result }, '10000060').map((item) => item.topPercent), [undefined, 2.5])
  assert.equal(result.rankings[0].topPercent, undefined)
})

test('JSON válido sem rankings distingue ausência confirmada de schema inválido', () => {
  const empty = parseAkashaResponse({ data: [{ characterId: 10000126 }] }, UID, at())
  assert.equal(empty.status, 'unranked')
  assert.equal(akashaDataState({ uid: UID, lastAttemptAt: at(), fetchStatus: 'success', snapshot: empty }, NOW), 'empty_confirmed')
  assert.equal(parseAkashaResponse({ data: [] }, UID, at()).status, 'unranked')
  assert.throws(() => parseAkashaResponse({ data: [{ name: 'Yelan', calculations: {} }] }, UID, 'now'), /characterId numérico/)
})

test('HTTP 403 com HTML fica blocked_403 e não substitui snapshot válido', async () => {
  const previous = await queryAkasha(UID, { force: true, now: NOW, fetcher: async () => ok() })
  const blocked = await queryAkasha(UID, { cached: previous, force: true, now: NOW + 10, fetcher: async () => new Response('<html>blocked</html>', { status: 403, headers: { 'content-type': 'text/html' } }) })
  assert.equal(blocked.fetchStatus, 'blocked_403')
  assert.equal(blocked.httpStatus, 403)
  assert.strictEqual(blocked.snapshot, previous.snapshot)
  assert.equal(akashaDataState(blocked, NOW + 10), 'stale_with_error')
})

test('HTTP 429 mantém status e cache anterior', async () => {
  const previous = await queryAkasha(UID, { force: true, now: NOW, fetcher: async () => ok() })
  const limited = await queryAkasha(UID, { cached: previous, force: true, now: NOW + 1, fetcher: async () => new Response('', { status: 429 }) })
  assert.equal(limited.fetchStatus, 'rate_limited_429')
  assert.equal(limited.httpStatus, 429)
  assert.strictEqual(limited.snapshot, previous.snapshot)
})

test('HTTP 5xx é separado de erro HTTP comum', async () => {
  const unavailable = await queryAkasha(UID, { force: true, now: NOW, fetcher: async () => new Response('', { status: 503 }) })
  const other = await queryAkasha(OTHER_UID, { force: true, now: NOW, fetcher: async () => new Response('', { status: 404 }) })
  assert.equal(unavailable.fetchStatus, 'service_unavailable_5xx')
  assert.equal(unavailable.httpStatus, 503)
  assert.equal(other.fetchStatus, 'http_error')
  assert.equal(other.httpStatus, 404)
})

test('HTTP 408 é timeout com status preservado', async () => {
  const result = await queryAkasha(UID, { force: true, fetcher: async () => new Response('', { status: 408 }) })
  assert.equal(result.fetchStatus, 'timeout')
  assert.equal(result.httpStatus, 408)
})

test('timeout de transporte é distinto de falha de rede', async () => {
  const timeout = await queryAkasha(UID, { force: true, timeoutMs: 1, fetcher: (_url, options) => new Promise((_resolve, reject) => options.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))) })
  const network = await queryAkasha(OTHER_UID, { force: true, fetcher: async () => { throw new TypeError('network') } })
  assert.equal(timeout.fetchStatus, 'timeout')
  assert.equal(network.fetchStatus, 'network_error')
})

test('Content-Type não JSON, JSON malformado e payload incompatível viram invalid_payload', async () => {
  const html = await queryAkasha(UID, { force: true, fetcher: async () => new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } }) })
  const invalidJson = await queryAkasha(OTHER_UID, { force: true, fetcher: async () => new Response('{broken', { status: 200, headers: { 'content-type': 'application/json' } }) })
  const badShape = await queryAkasha('700000001', { force: true, fetcher: async () => ok({ unexpected: true }) })
  assert.equal(html.fetchStatus, 'invalid_payload')
  assert.match(html.message, /Content-Type JSON/)
  assert.equal(invalidJson.fetchStatus, 'invalid_payload')
  assert.equal(badShape.fetchStatus, 'invalid_payload')
})

test('falhas preservam timestamp e snapshot da última resposta válida', async () => {
  const previous = await queryAkasha(UID, { force: true, now: NOW, fetcher: async () => ok() })
  const failed = await queryAkasha(UID, { cached: previous, force: true, now: NOW + 60_000, fetcher: async () => new Response('', { status: 403 }) })
  assert.equal(failed.lastAttemptAt, at(NOW + 60_000))
  assert.strictEqual(failed.snapshot, previous.snapshot)
  assert.equal(failed.snapshot.fetchedAt, at(NOW))
  assert.equal(visibleAkashaSnapshot(failed, NOW + 60_000).stale, true)
})

test('TTL de seis horas limita tentativas, e force faz nova consulta manual', async () => {
  const cached = await queryAkasha(UID, { force: true, now: NOW, fetcher: async () => ok() })
  assert.equal(isAkashaCacheFresh(cached, NOW + AKASHA_CACHE_TTL_MS - 1), true)
  let calls = 0
  const reuse = await queryAkasha(UID, { cached, now: NOW + 1000, fetcher: async () => { calls += 1; return ok() } })
  assert.strictEqual(reuse, cached)
  assert.equal(calls, 0)
  const refreshed = await queryAkasha(UID, { cached, force: true, now: NOW + 1000, fetcher: async () => { calls += 1; return ok() } })
  assert.equal(calls, 1)
  assert.equal(refreshed.snapshot.fetchedAt, at(NOW + 1000))
})

test('falha armazenada também respeita TTL e GET não envia credenciais', async () => {
  const calls = []
  const fetcher = async (url, options) => { calls.push({ url, options }); return new Response('', { status: 403 }) }
  const failure = await queryAkasha(UID, { force: true, now: NOW, fetcher })
  const reused = await queryAkasha(UID, { cached: failure, now: NOW + 1000, fetcher })
  assert.strictEqual(reused, failure)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].options.method, 'GET')
  assert.deepEqual(calls[0].options.headers, { accept: 'application/json' })
  assert.equal(calls[0].options.credentials, undefined)
})

test('resposta obsoleta cancelada não produz erro nem cache gravável', async () => {
  const controller = new AbortController()
  let release
  const pending = queryAkasha(UID, { force: true, signal: controller.signal, fetcher: async () => { await new Promise((resolve) => { release = resolve }); return ok() } })
  controller.abort()
  release()
  assert.equal(await pending, undefined)
})

test('resposta atrasada de UID anterior não altera workspace depois da troca de conta', () => {
  const workspace = emptyWorkspace()
  workspace.activeUid = OTHER_UID
  const snapshot = parseAkashaResponse(payload, UID, at())
  const response = { uid: UID, lastAttemptAt: at(), fetchStatus: 'success', snapshot }
  assert.strictEqual(saveAkashaCacheForActiveUid(workspace, workspace.activeUid, UID, response), workspace)
  assert.equal(workspace.dataByUid[UID], undefined)
})

test('chamadas simultâneas para o mesmo UID fazem um GET compartilhado', async () => {
  let calls = 0
  let release
  const fetcher = async () => { calls += 1; await new Promise((resolve) => { release = resolve }); return ok() }
  const first = queryAkasha(UID, { force: true, fetcher })
  const second = queryAkasha(UID, { force: true, fetcher })
  assert.strictEqual(first, second)
  release()
  assert.equal((await first).fetchStatus, 'success')
  assert.equal(calls, 1)
})

test('UIDs diferentes mantêm requisições e snapshots isolados', async () => {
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

test('estado de dados diferencia fresh, stale, stale_with_error e none', async () => {
  const fresh = await queryAkasha(UID, { force: true, now: NOW, fetcher: async () => ok() })
  assert.equal(akashaDataState(fresh, NOW + 1000), 'fresh')
  assert.equal(akashaDataState(fresh, NOW + AKASHA_CACHE_TTL_MS), 'stale')
  const failed = await queryAkasha(UID, { cached: fresh, force: true, now: NOW + 2000, fetcher: async () => { throw new Error('offline') } })
  assert.equal(akashaDataState(failed, NOW + 3000), 'stale_with_error')
  assert.equal(akashaDataState(undefined, NOW), 'none')
})

test('cache legado é normalizado sem descartar snapshot e cache continua isolado por UID', () => {
  const workspace = emptyWorkspace()
  workspace.accounts.push({ id: 'main', uid: UID, nickname: 'main', createdAt: '2026-01-01T00:00:00Z' })
  workspace.activeUid = UID
  const snapshot = parseAkashaResponse(payload, UID, at())
  const legacy = { uid: UID, lastAttemptAt: at(), status: 'temporarily_unavailable', httpStatus: 403, snapshot }
  workspace.dataByUid[UID] = { akasha: legacy }
  const parsed = parseWorkspace(JSON.stringify(workspace))
  assert.equal(parsed.dataByUid[UID].akasha.fetchStatus, 'blocked_403')
  assert.deepEqual(parsed.dataByUid[UID].akasha.snapshot, snapshot)
  const saved = saveAkashaCache(parsed, UID, parsed.dataByUid[UID].akasha)
  assert.throws(() => saveAkashaCache(saved, OTHER_UID, parsed.dataByUid[UID].akasha), /outro UID/)
})

test('workspace salva Akasha sem alterar outras fontes e histórico', () => {
  const workspace = emptyWorkspace()
  workspace.accounts.push({ id: 'main', uid: UID, nickname: 'main', createdAt: '2026-01-01T00:00:00Z' })
  workspace.activeUid = UID
  workspace.dataByUid[UID] = {
    enka: { uid: UID, characters: [{ id: 'keep' }] },
    hoyolab: { data: { keep: true }, provenance: { source: 'hoyolab', sourceLabel: 'HoYoLAB', importedAt: 'now', uid: UID } },
    wishes: { uid: UID, records: [{ id: 'wish-1' }], provenance: { source: 'paimon-moe', sourceLabel: 'Paimon', importedAt: 'now', uid: UID } },
  }
  const snapshot = parseAkashaResponse(payload, UID, at())
  const cache = { uid: UID, fetchStatus: 'success', lastAttemptAt: at(), snapshot }
  const saved = saveAkashaCache(workspace, UID, cache)
  assert.equal(saved.dataByUid[UID].enka.characters[0].id, 'keep')
  assert.equal(saved.dataByUid[UID].hoyolab.data.keep, true)
  assert.equal(saved.dataByUid[UID].wishes.records.length, 1)
  assert.deepEqual(saved.history, workspace.history)
  assert.equal(parseWorkspace(JSON.stringify(saved)).dataByUid[UID].akasha.snapshot.rankings.length, 3)
})

test('link público exige UID válido e os rótulos não misturam os eixos', () => {
  assert.equal(akashaProfileUrl(UID), `https://akasha.cv/profile/${UID}`)
  assert.equal(akashaProfileUrl(undefined), undefined)
  assert.equal(akashaProfileUrl('not-a-uid'), undefined)
  assert.equal(akashaFetchStatusLabel('blocked_403', 403), 'Acesso recusado pelo serviço (HTTP 403)')
  assert.equal(akashaFetchStatusLabel('rate_limited_429', 429), 'Limite de requisições (HTTP 429)')
})

test('Atualizar Tudo continua independente do Akasha; consulta, cancelamento e perfil ficam na página Rankings', () => {
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
  const updateAll = app.slice(app.indexOf('async function updateAll()'), app.indexOf('async function updateEnkaForUid'))
  assert.doesNotMatch(updateAll, /Akasha|queryAkasha|updateAkasha/)
  assert.match(app, /function updateAkasha\(\)[\s\S]*queryAkasha\(targetUid[\s\S]*signal: controller.signal/)
  assert.match(app, /saveAkashaCacheForActiveUid\(current, current.activeUid, targetUid, result\)/)
  assert.match(app, /akashaProfileUrl\(activeUid\)/)
  assert.match(app, /dataState === 'empty_confirmed'/)
  assert.match(app, /Dados anteriores disponíveis/)
  assert.match(app, /Não foi possível conectar ao Akasha/)
  assert.match(app, /A consulta encontrou uma falha de rede\. Nenhum ranking válido está disponível para este UID\./)
  assert.match(app, /Última tentativa: \{formatAkashaTime\(cache\.lastAttemptAt\)\} · \{akashaAttemptSummary\(cache\)\}/)
  assert.match(app, /className="akasha-actions"[\s\S]*Atualizar Akasha[\s\S]*Abrir perfil no Akasha\.cv/)
  assert.doesNotMatch(app, /akasha-query-meta[^\n]*akasha-profile-link/)
})
