import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import {
  createHoyolabSyncHandler,
  generateChineseDs,
  generateOverseasDs,
  genshinRecordRequestSpec,
  hoyolabErrorCode,
  requestHeaders,
} from '../netlify/functions/sync-hoyolab.mts'

const allowedOrigin = 'http://localhost:5173'

test('genshin.py 1.7.32: overseas dynamic-secret format and digest are exact', () => {
  assert.equal(generateOverseasDs(1700000000, 'ABCdef'), '1700000000,ABCdef,6b5bd550d1d713628dafc52add751be2')
  assert.match(generateOverseasDs(1700000000, 'ABCdef'), /^\d{10},[A-Za-z]{6},[a-f0-9]{32}$/)
})

test('genshin.py 1.7.32: Chinese DS signs Python-style JSON and sorted query fields', () => {
  const body = { role_id: 123456789, server: 'os_usa' }
  const query = { server: 'os_usa', role_id: 123456789, avatar_list_type: 0 }
  assert.equal(generateChineseDs(1700000000, 150000, body, query), '1700000000,150000,719b824e1545783fb3b3dfbea09331c1')
})

test('Genshin record routes match the installed genshin.py contracts', () => {
  const overseasBase = 'https://sg-public-api.hoyolab.com/event/game_record/genshin/api'
  assert.deepEqual(genshinRecordRequestSpec('600000001', 'index'), {
    url: `${overseasBase}/index`, method: 'GET', payload: { role_id: 600000001, server: 'os_usa', avatar_list_type: 0 }, chinese: false,
  })
  assert.deepEqual(genshinRecordRequestSpec('600000001', 'character/list'), {
    url: `${overseasBase}/character/list`, method: 'POST', payload: { role_id: 600000001, server: 'os_usa' }, chinese: false,
  })
  assert.deepEqual(genshinRecordRequestSpec('600000001', 'character/detail', { characterIds: [10000002] }), {
    url: `${overseasBase}/character/detail`, method: 'POST', payload: { role_id: 600000001, server: 'os_usa', character_ids: [10000002] }, chinese: false,
  })
  assert.deepEqual(genshinRecordRequestSpec('600000001', 'spiralAbyss', { scheduleType: 2 }), {
    url: `${overseasBase}/spiralAbyss`, method: 'GET', payload: { role_id: 600000001, server: 'os_usa', schedule_type: 2 }, chinese: false,
  })
  assert.equal(genshinRecordRequestSpec('123456789', 'activities').url, 'https://api-takumi-record.mihoyo.com/game_record/app/genshin/api/activities')
  assert.throws(() => genshinRecordRequestSpec('456789012', 'index'), /unsupported_uid_region/)
})

test('record request headers send the library DS and languages without adding Origin/Referer', () => {
  const cookies = { ltuid_v2: 'SYNTHETIC_UID', ltoken_v2: 'SYNTHETIC_TOKEN' }
  const headers = requestHeaders('600000001', 'index', { role_id: 600000001, server: 'os_usa', avatar_list_type: 0 }, 'GET', cookies, 1700000000)
  assert.equal(headers.get('x-rpc-app_version'), '1.5.0')
  assert.equal(headers.get('x-rpc-client_type'), '5')
  assert.equal(headers.get('x-rpc-language'), 'pt-pt')
  assert.equal(headers.get('x-rpc-lang'), 'pt-pt')
  const ds = headers.get('ds')
  const [, random, digest] = ds.split(',')
  assert.match(ds, /^1700000000,[A-Za-z]{6},[a-f0-9]{32}$/)
  assert.equal(ds, generateOverseasDs(1700000000, random))
  assert.equal(digest.length, 32)
  assert.equal(headers.has('origin'), false)
  assert.equal(headers.has('referer'), false)
  assert.match(headers.get('cookie'), /ltuid_v2=SYNTHETIC_UID; ltoken_v2=SYNTHETIC_TOKEN/)
})

test('retcodes map to the requested safe public error identifiers', () => {
  assert.equal(hoyolabErrorCode(-100), 'ERR_HOYO_AUTH')
  assert.equal(hoyolabErrorCode(10102), 'ERR_HOYO_PRIVATE')
  assert.equal(hoyolabErrorCode(1034), 'ERR_HOYO_ANTIBOT')
  assert.equal(hoyolabErrorCode(-110), 'ERR_HOYO_RATE_LIMIT')
  assert.equal(hoyolabErrorCode(-10001), 'ERR_HOYO_DS')
})

test('CORS preflight is restricted to explicit project origins', async () => {
  const handler = createHoyolabSyncHandler({ env: {} })
  const accepted = await handler(new Request('http://127.0.0.1:8888/.netlify/functions/sync-hoyolab', { method: 'OPTIONS', headers: { Origin: allowedOrigin } }))
  assert.equal(accepted.status, 204)
  assert.equal(accepted.headers.get('access-control-allow-origin'), allowedOrigin)
  assert.equal(accepted.headers.get('access-control-allow-methods'), 'POST, OPTIONS')
  assert.equal(accepted.headers.has('access-control-allow-credentials'), false)
  const ipOrigin = 'http://127.0.0.1:5173'
  const ipAccepted = await handler(new Request('http://localhost:8888/.netlify/functions/sync-hoyolab', { method: 'OPTIONS', headers: { Origin: ipOrigin } }))
  assert.equal(ipAccepted.status, 204)
  assert.equal(ipAccepted.headers.get('access-control-allow-origin'), ipOrigin)
  const rejected = await handler(new Request('http://127.0.0.1:8888/.netlify/functions/sync-hoyolab', { method: 'OPTIONS', headers: { Origin: 'https://attacker.example' } }))
  assert.equal(rejected.status, 403)
  assert.equal(rejected.headers.has('access-control-allow-origin'), false)
  const production = createHoyolabSyncHandler({ env: { SORRISU_ALLOWED_ORIGIN: 'https://sorrisu.example' } })
  const productionAllowed = await production(new Request('https://functions.netlify.app/.netlify/functions/sync-hoyolab', { method: 'OPTIONS', headers: { Origin: 'https://sorrisu.example' } }))
  assert.equal(productionAllowed.status, 204)
  const productionRejectsLoopback = await production(new Request('https://functions.netlify.app/.netlify/functions/sync-hoyolab', { method: 'OPTIONS', headers: { Origin: 'http://127.0.0.1:5173' } }))
  assert.equal(productionRejectsLoopback.status, 403)
})

test('non-POST methods and bodies larger than 8 KB are rejected before authentication', async () => {
  const handler = createHoyolabSyncHandler({ env: {} })
  const get = await handler(new Request('http://127.0.0.1:8888/.netlify/functions/sync-hoyolab', { method: 'GET', headers: { Origin: allowedOrigin } }))
  assert.equal(get.status, 405)
  const largeBody = JSON.stringify({ data: 'x'.repeat(9000) })
  const oversized = await handler(new Request('http://127.0.0.1:8888/.netlify/functions/sync-hoyolab', { method: 'POST', headers: { Origin: allowedOrigin, 'Content-Type': 'application/json' }, body: largeBody }))
  assert.equal(oversized.status, 413)
})

test('synthetic cookie canary is neither logged nor returned on account validation failure', async () => {
  const canary = 'CANARY_SECRET_999'
  const output = []
  const priorLog = console.log
  const priorError = console.error
  console.log = (...args) => output.push(args.join(' '))
  console.error = (...args) => output.push(args.join(' '))
  const query = {
    select() { return this },
    eq() { return this },
    async maybeSingle() { return { data: null, error: null } },
  }
  const client = {
    auth: { async getUser() { return { data: { user: { id: 'synthetic-user' } }, error: null } } },
    from() { return query },
  }
  try {
    const handler = createHoyolabSyncHandler({
      env: { SUPABASE_URL: 'https://db.example', SUPABASE_ANON_KEY: 'synthetic-anon-key' },
      createClient: () => client,
      fetch: async () => { throw new Error('upstream should not be reached') },
    })
    const response = await handler(new Request('http://127.0.0.1:8888/.netlify/functions/sync-hoyolab', {
      method: 'POST',
      headers: { Origin: allowedOrigin, 'Content-Type': 'application/json', Authorization: 'Bearer synthetic-jwt' },
      body: JSON.stringify({ uid: '123456789', gameAccountId: '00000000-0000-4000-8000-000000000001', cookies: { ltuid_v2: canary, ltoken_v2: canary } }),
    }))
    const responseText = await response.text()
    assert.equal(response.status, 404)
    assert.equal(responseText.includes(canary), false)
    assert.equal(output.join('\n').includes(canary), false)
  } finally {
    console.log = priorLog
    console.error = priorError
  }
})

function makeHandlerHarness({ fetcher, domainRows = [], existingStates = [] }) {
  let lockHeld = false
  const writes = []
  const account = { id: '00000000-0000-4000-8000-000000000001', genshin_uid: '600000001', server_region: 'os_usa' }
  const client = {
    auth: { async getUser() { return { data: { user: { id: 'synthetic-user' } }, error: null } } },
    from(table) {
      let upsertRows
      const query = {
        select() { return this },
        eq() { return this },
        upsert(rows) { upsertRows = rows; writes.push({ table, rows }); return this },
        async maybeSingle() {
          return { data: table === 'game_accounts' ? account : table === 'integration_status' ? { last_success_at: '2026-01-01T00:00:00.000Z' } : null, error: null }
        },
        then(resolve, reject) {
          const data = upsertRows
            ? table === 'characters' ? upsertRows.map((row, index) => ({ id: `character-${index + 1}`, genshin_character_id: row.genshin_character_id })) : null
            : table === 'hoyolab_domain_sync_status' ? domainRows
              : table === 'character_source_states' ? existingStates : null
          return Promise.resolve({ data, error: null }).then(resolve, reject)
        },
      }
      return query
    },
    rpc(name, args) {
      if (name === 'acquire_sync_lock') {
        const result = lockHeld
          ? { data: [{ acquired: false, lock_token: null, reason: 'already_running' }], error: null }
          : { data: [{ acquired: true, lock_token: 'synthetic-lock-token', reason: 'acquired' }], error: null }
        if (!lockHeld) lockHeld = true
        return { ...result, async single() { return { ...result, data: result.data[0] } } }
      }
      if (name === 'release_sync_lock') {
        if (args.p_lock_token === 'synthetic-lock-token') lockHeld = false
        return Promise.resolve({ data: true, error: null })
      }
      throw new Error('unexpected_rpc')
    },
  }
  const handler = createHoyolabSyncHandler({
    env: { SUPABASE_URL: 'https://db.example', SUPABASE_ANON_KEY: 'synthetic-anon-key' },
    createClient: () => client,
    fetch: fetcher,
  })
  return { handler, writes }
}

function syncRequest(cookies = { ltuid_v2: 'SYNTHETIC_UID', ltoken_v2: 'SYNTHETIC_TOKEN' }, { includeUid = true } = {}) {
  return new Request('http://127.0.0.1:8888/.netlify/functions/sync-hoyolab', {
    method: 'POST',
    headers: { Origin: allowedOrigin, 'Content-Type': 'application/json', Authorization: 'Bearer synthetic-jwt' },
    body: JSON.stringify({ ...(includeUid ? { uid: '600000001' } : {}), gameAccountId: '00000000-0000-4000-8000-000000000001', server_region: 'os_usa', cookies }),
  })
}

function successfulUpstream(url) {
  const parsed = new URL(url)
  if (parsed.pathname.endsWith('getUserGameRolesOfRegionByCookieToken')) return { retcode: 0, data: { list: [{ game_uid: '600000001', region: 'os_usa' }] } }
  if (parsed.pathname.endsWith('/index')) return { retcode: 0, data: { stats: { active_days: 1 }, world_explorations: [] } }
  if (parsed.pathname.endsWith('/activities')) return { retcode: 0, data: { activities: [] } }
  if (parsed.pathname.endsWith('/character/list')) return { retcode: 0, data: { list: [] } }
  if (parsed.pathname.endsWith('/spiralAbyss')) return { retcode: 0, data: { floors: [] } }
  throw new Error('unexpected_upstream_route')
}

test('simultaneous requests for one account are serialized by the account lock', async () => {
  let markRecordRequested
  const recordRequested = new Promise((resolve) => { markRecordRequested = resolve })
  let releaseRecord
  const recordGate = new Promise((resolve) => { releaseRecord = resolve })
  const fetcher = async (input) => {
    if (new URL(input).pathname.endsWith('/index')) {
      markRecordRequested()
      await recordGate
    }
    return Response.json(successfulUpstream(input))
  }
  const { handler } = makeHandlerHarness({ fetcher })
  const first = handler(syncRequest())
  await recordRequested
  const concurrent = await handler(syncRequest())
  assert.equal(concurrent.status, 409)
  assert.equal((await concurrent.json()).error, 'already_running')
  releaseRecord()
  const completed = await first
  assert.equal(completed.status, 200)
  assert.equal((await completed.json()).result.status, 'connected')
})

test('UID e servidor ja validados permitem consultar Battle Chronicle sem role-discovery por cookie', async () => {
  const paths = []
  const fetcher = async (input, init) => {
    paths.push(new URL(input).pathname)
    assert.match(new Headers(init.headers).get('cookie'), /ltuid_v2=SYNTHETIC_UID; ltoken_v2=SYNTHETIC_TOKEN/)
    return Response.json(successfulUpstream(input))
  }
  const { handler } = makeHandlerHarness({ fetcher })
  const response = await handler(syncRequest())
  assert.equal(response.status, 200)
  assert.equal((await response.json()).result.status, 'connected')
  assert.equal(paths.some((path) => path.endsWith('getUserGameRolesOfRegionByCookieToken')), false)
  assert.equal(paths.some((path) => path.endsWith('/index')), true)
  assert.equal(paths.some((path) => path.endsWith('/character/list')), true)
  assert.equal(paths.filter((path) => path.endsWith('/spiralAbyss')).length, 2)
  assert.equal(paths.some((path) => path.endsWith('/activities')), true)
})

test('role-discovery por cookie permanece como fallback quando UID nao veio na requisicao', async () => {
  const paths = []
  const { handler } = makeHandlerHarness({ fetcher: async (input) => { paths.push(new URL(input).pathname); return Response.json(successfulUpstream(input)) } })
  const response = await handler(syncRequest(undefined, { includeUid: false }))
  assert.equal(response.status, 200)
  assert.equal(paths.some((path) => path.endsWith('getUserGameRolesOfRegionByCookieToken')), true)
})

test('partial upstream failure preserves prior fetched time/count and reports the failed domain', async () => {
  const oldFetchedAt = '2026-11-01T12:00:00.000Z'
  const fetcher = async (input) => {
    const value = successfulUpstream(input)
    if (new URL(input).pathname.endsWith('/activities')) return Response.json({ retcode: -110, message: 'rate limited' })
    return Response.json(value)
  }
  const { handler, writes } = makeHandlerHarness({ fetcher, domainRows: [{ domain: 'activities', fetched_at: oldFetchedAt, item_count: 8 }] })
  const response = await handler(syncRequest())
  const body = await response.json()
  assert.equal(response.status, 200)
  assert.equal(body.result.status, 'partial')
  const activities = body.result.domains.find((domain) => domain.domain === 'activities')
  assert.equal(activities.status, 'unavailable')
  assert.equal(activities.errorCode, 'ERR_HOYO_RATE_LIMIT')
  const statusWrite = writes.find((write) => write.table === 'hoyolab_domain_sync_status')
  const activityRow = statusWrite.rows.find((row) => row.domain === 'activities')
  assert.equal(activityRow.fetched_at, oldFetchedAt)
  assert.equal(activityRow.item_count, 8)
  assert.equal(activityRow.error_code, 'ERR_HOYO_RATE_LIMIT')
})

test('character list without equipment keeps the previous HoYoLAB build when detail is unavailable', async () => {
  const previousEquipment = { weapon: { id: 1 }, artifacts: [{ id: 2 }] }
  const previousAttributes = { FIGHT_PROP_HP: 1234 }
  const previousExtra = { raw: { old_field: 'kept' }, detail: { old_detail: true } }
  const existingStates = [{
    character_id: 'character-1', level: 90, constellation: 2, friendship_level: 8,
    equipment_jsonb: previousEquipment, attributes_jsonb: previousAttributes, extra_data_jsonb: previousExtra,
  }]
  const fetcher = async (input) => {
    const parsed = new URL(input)
    if (parsed.pathname.endsWith('/character/list')) return Response.json({ retcode: 0, data: { list: [{ id: 10000002, name: 'Amber', level: 90 }] } })
    if (parsed.pathname.endsWith('/character/detail')) return Response.json({ retcode: 1034, message: 'verification required' })
    return Response.json(successfulUpstream(input))
  }
  const { handler, writes } = makeHandlerHarness({ fetcher, existingStates })
  const response = await handler(syncRequest())
  assert.equal(response.status, 200)
  const characterStateWrite = writes.find((write) => write.table === 'character_source_states')
  assert.deepEqual(characterStateWrite.rows[0].equipment_jsonb, previousEquipment)
  assert.deepEqual(characterStateWrite.rows[0].attributes_jsonb, previousAttributes)
  assert.deepEqual(characterStateWrite.rows[0].extra_data_jsonb.detail, previousExtra.detail)
  assert.equal(characterStateWrite.rows[0].level, 90)
  assert.equal(characterStateWrite.rows[0].constellation, 2)
})

test('synthetic cookie canary stays out of logs and response when the upstream request throws', async () => {
  const canary = 'CANARY_SECRET_999'
  const logs = []
  const oldLog = console.log
  const oldError = console.error
  console.log = (...values) => logs.push(values.join(' '))
  console.error = (...values) => logs.push(values.join(' '))
  const { handler } = makeHandlerHarness({ fetcher: async (_input, init) => {
    assert.match(new Headers(init.headers).get('cookie'), new RegExp(canary))
    throw new Error(canary)
  } })
  try {
    const response = await handler(syncRequest({ ltuid_v2: canary, ltoken_v2: canary }))
    const text = await response.text()
    assert.equal(text.includes(canary), false)
    assert.equal(logs.join('\n').includes(canary), false)
    assert.equal(response.status, 502)
  } finally {
    console.log = oldLog
    console.error = oldError
  }
})

test('additive migration scopes locks by account and refuses ambiguous live legacy rows', async () => {
  const sql = await readFile(new URL('../supabase/migrations/202612030001_sync_locks_per_account.sql', import.meta.url), 'utf8')
  assert.match(sql, /PRIMARY KEY \(user_id, game_account_id, source\)/i)
  assert.match(sql, /select count\(\*\) from public\.game_accounts/i)
  assert.match(sql, /Cannot safely migrate active legacy sync lock/i)
  assert.match(sql, /lease_expires_at <= now\(\)/i)
  assert.match(sql, /revoke all on table public\.sync_locks from public, authenticated, anon/i)
  assert.match(sql, /create policy sync_locks_owner_select/i)
  assert.match(sql, /on conflict \(user_id, game_account_id, source\) do update/i)
  assert.match(sql, /p_game_account_id uuid/i)
  assert.match(sql, /set search_path = public/i)
  assert.doesNotMatch(sql, /delete\s+from\s+public\.sync_locks\s*;/i)
  assert.match(sql, /lease_expires_at <= pg_catalog\.now\(\)/i)
  assert.match(sql, /and lock_token = p_lock_token/i)
  assert.match(sql, /where ga\.id = p_game_account_id and ga\.user_id = v_user_id/i)
  assert.match(sql, /revoke all on table public\.sync_locks from public, authenticated, anon/i)
})
