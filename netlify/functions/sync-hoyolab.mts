import { createHash, randomInt, timingSafeEqual } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json } from '../../src/lib/database.types.js'

type JsonObject = Record<string, unknown>
type CookieInput = { ltuid_v2: string; ltoken_v2: string; ltmid_v2?: string }
type DomainName = 'account_discovery' | 'statistics' | 'exploration' | 'activities' | 'characters' | 'abyss_current' | 'abyss_previous' | 'character_detail'
type DomainResult = { domain: DomainName; status: 'connected' | 'unavailable'; fetchedAt?: string; retcode?: number; count?: number; data?: JsonObject; errorCode?: string }
type SyncSummary = { status: 'connected' | 'partial' | 'auth_expired' | 'antibot_blocked' | 'unavailable'; uid: string; domains: Array<Omit<DomainResult, 'data'>>; counts: Record<string, number>; startedAt: string; completedAt: string; errorCode?: string }
type HandlerDependencies = {
  env?: Record<string, string | undefined>
  fetch?: typeof fetch
  createClient?: (url: string, key: string, options: Parameters<typeof createClient<Database>>[2]) => SupabaseClient<Database>
  now?: () => number
}

const BODY_LIMIT_BYTES = 8 * 1024
const COLLECTION_DEADLINE_MS = 45_000
const LEASE_SECONDS = 55
const OVERSEAS_SALT = '6s25p5ox5y14umn1p61aqyyvbvvl3lrt'
const CHINESE_SALT = 'xV8v4Qu54lUKrEYFZkJhB8cuOh9Asafs'
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/58.0.3029.110 Safari/537.36'
const ERROR_CODES: Record<number, string> = {
  [-100]: 'ERR_HOYO_AUTH',
  10001: 'ERR_HOYO_AUTH',
  10103: 'ERR_HOYO_AUTH',
  10102: 'ERR_HOYO_PRIVATE',
  1034: 'ERR_HOYO_ANTIBOT',
  [-110]: 'ERR_HOYO_RATE_LIMIT',
  1028: 'ERR_HOYO_RATE_LIMIT',
  [-10001]: 'ERR_HOYO_DS',
}

export function hoyolabErrorCode(retcode: number): string | undefined {
  return ERROR_CODES[retcode]
}

function isRecord(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function toJson(value: unknown): Json {
  const text = JSON.stringify(value)
  if (text === undefined) throw new Error('invalid_json')
  return JSON.parse(text) as Json
}

function isLoopbackRequestHost(request: Request): boolean {
  const isLoopback = (value: string | null): boolean => {
    if (!value) return false
    try {
      const hostname = new URL(value.includes('://') ? value : `http://${value}`).hostname.toLowerCase()
      return hostname === '127.0.0.1' || hostname === 'localhost'
    } catch {
      return false
    }
  }
  return isLoopback(request.headers.get('host')) || isLoopback(request.url)
}

function getAllowedOrigins(env: Record<string, string | undefined>, request: Request): Set<string> {
  const configured = (env.SORRISU_ALLOWED_ORIGIN ?? '').split(',').map((origin) => origin.trim()).filter(Boolean)
  const allowed = new Set(configured)
  if (isLoopbackRequestHost(request)) {
    allowed.add('http://127.0.0.1:5173')
    allowed.add('http://localhost:5173')
  }
  return allowed
}

function corsHeaders(origin: string, allowedOrigins: Set<string>): Headers {
  const headers = new Headers({ Vary: 'Origin', 'Cache-Control': 'no-store' })
  if (allowedOrigins.has(origin)) {
    headers.set('Access-Control-Allow-Origin', origin)
    headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS')
    headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type')
    headers.set('Access-Control-Max-Age', '600')
  }
  return headers
}

function hasScheduledAuthorization(request: Request, secret: string | undefined): boolean {
  const supplied = request.headers.get('x-scheduled-sync') ?? ''
  if (!secret || !supplied) return false
  const expectedBytes = Buffer.from(secret)
  const suppliedBytes = Buffer.from(supplied)
  return expectedBytes.length === suppliedBytes.length && timingSafeEqual(expectedBytes, suppliedBytes)
}

function jsonResponse(body: JsonObject, status: number, headers: Headers): Response {
  headers.set('Content-Type', 'application/json; charset=utf-8')
  return new Response(JSON.stringify(body), { status, headers })
}

async function readLimitedBody(request: Request): Promise<string | undefined> {
  const length = Number(request.headers.get('content-length'))
  if (Number.isFinite(length) && length > BODY_LIMIT_BYTES) return undefined
  if (!request.body) return ''
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > BODY_LIMIT_BYTES) {
        await reader.cancel()
        return undefined
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength }
  return new TextDecoder().decode(bytes)
}

function safeCookie(value: unknown, required: boolean): string | undefined {
  if (typeof value !== 'string' || !value.trim()) return required ? undefined : ''
  const trimmed = value.trim()
  if (trimmed.length > 4096 || /[;\r\n\0]/.test(trimmed)) return undefined
  return trimmed
}

function randomLetters(length: number): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
  return Array.from({ length }, () => alphabet[randomInt(alphabet.length)]).join('')
}

function pythonJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(pythonJson).join(', ')}]`
  const record = value as Record<string, unknown>
  return `{${Object.entries(record).map(([key, child]) => `${JSON.stringify(key)}: ${pythonJson(child)}`).join(', ')}}`
}

export function generateOverseasDs(timestampSeconds: number, random = randomLetters(6)): string {
  const digest = createHash('md5').update(`salt=${OVERSEAS_SALT}&t=${timestampSeconds}&r=${random}`).digest('hex')
  return `${timestampSeconds},${random},${digest}`
}

export function generateChineseDs(timestampSeconds: number, random: number, body?: unknown, params?: Record<string, string | number | boolean>): string {
  const bodyText = body ? pythonJson(body) : ''
  const queryText = params ? Object.keys(params).sort().map((key) => `${key}=${params[key]}`).join('&') : ''
  const digest = createHash('md5').update(`salt=${CHINESE_SALT}&t=${timestampSeconds}&r=${random}&b=${bodyText}&q=${queryText}`).digest('hex')
  return `${timestampSeconds},${random},${digest}`
}

export function genshinRecordRequestSpec(uid: string, route: 'index' | 'activities' | 'character/list' | 'character/detail' | 'spiralAbyss', options: { characterIds?: number[]; scheduleType?: 1 | 2 } = {}) {
  const prefix = uid.slice(0, -8)
  const servers: Record<string, string> = { '1': 'cn_gf01', '2': 'cn_gf01', '3': 'cn_gf01', '5': 'cn_qd01', '6': 'os_usa', '7': 'os_euro', '8': 'os_asia', '9': 'os_cht' }
  const server = servers[prefix]
  if (!server) throw new Error('unsupported_uid_region')
  const chinese = prefix === '1' || prefix === '2' || prefix === '3' || prefix === '5'
  const base = chinese
    ? 'https://api-takumi-record.mihoyo.com/game_record/app/genshin/api'
    : 'https://sg-public-api.hoyolab.com/event/game_record/genshin/api'
  const method = route === 'character/list' || route === 'character/detail' ? 'POST' : 'GET'
  const payload: Record<string, unknown> = { role_id: Number(uid), server }
  if (route === 'index') payload.avatar_list_type = 0
  if (route === 'character/detail') payload.character_ids = options.characterIds ?? []
  if (route === 'spiralAbyss') payload.schedule_type = options.scheduleType ?? 1
  return { url: `${base}/${route}`, method, payload, chinese }
}

function responseRetcode(body: unknown): number {
  return isRecord(body) && typeof body.retcode === 'number' ? body.retcode : 0
}

function responseData(body: unknown): JsonObject | undefined {
  if (!isRecord(body) || body.retcode !== 0 || !isRecord(body.data)) return undefined
  return body.data
}

export function requestHeaders(uid: string, route: string, payload: Record<string, unknown>, method: string, cookies: CookieInput, timestampSeconds: number): Headers {
  const spec = genshinRecordRequestSpec(uid, route as Parameters<typeof genshinRecordRequestSpec>[1], {
    characterIds: Array.isArray(payload.character_ids) ? payload.character_ids as number[] : undefined,
    scheduleType: payload.schedule_type === 2 ? 2 : 1,
  })
  const params = method === 'GET' ? Object.fromEntries(Object.entries(payload).map(([key, value]) => [key, String(value)])) : undefined
  const json = method === 'POST' ? payload : undefined
  const headers = new Headers({
    Accept: 'application/json, text/plain, */*',
    'Content-Type': 'application/json;charset=UTF-8',
    'User-Agent': USER_AGENT,
    Cookie: [`ltuid_v2=${cookies.ltuid_v2}`, `ltoken_v2=${cookies.ltoken_v2}`, ...(cookies.ltmid_v2 ? [`ltmid_v2=${cookies.ltmid_v2}`] : [])].join('; '),
  })
  const ds = spec.chinese
    ? generateChineseDs(timestampSeconds, randomInt(100001, 200001), json, params)
    : generateOverseasDs(timestampSeconds)
  headers.set('DS', ds)
  headers.set('x-rpc-app_version', spec.chinese ? '2.11.1' : '1.5.0')
  headers.set('x-rpc-client_type', '5')
  if (!spec.chinese) {
    headers.set('x-rpc-language', 'pt-pt')
    headers.set('x-rpc-lang', 'pt-pt')
  }
  return headers
}

async function fetchJson(fetcher: typeof fetch, url: string, init: RequestInit, timeoutMs: number, deadlineSignal?: AbortSignal): Promise<{ body?: unknown; retcode?: number; errorCode?: string }> {
  let response: Response
  try {
    const timeout = AbortSignal.timeout(timeoutMs)
    response = await fetcher(url, { ...init, signal: deadlineSignal ? AbortSignal.any([timeout, deadlineSignal]) : timeout })
  } catch (error) {
    return { errorCode: deadlineSignal?.aborted || (error instanceof DOMException && error.name === 'TimeoutError') ? 'ERR_HOYO_TIMEOUT' : 'ERR_HOYO_NETWORK' }
  }
  let body: unknown
  try { body = await response.json() } catch { return { errorCode: 'ERR_HOYO_INVALID_RESPONSE' } }
  const retcode = responseRetcode(body)
  if (!response.ok) return { retcode, errorCode: ERROR_CODES[retcode] ?? `ERR_HOYO_HTTP_${response.status}` }
  if (!isRecord(body) || typeof body.retcode !== 'number') return { errorCode: 'ERR_HOYO_INVALID_RESPONSE' }
  if (retcode !== 0) return { retcode, errorCode: ERROR_CODES[retcode] ?? 'ERR_HOYO_UPSTREAM' }
  return { body, retcode }
}

async function postRecord(fetcher: typeof fetch, uid: string, route: 'character/list' | 'character/detail', payload: Record<string, unknown>, cookies: CookieInput, timeoutMs: number, deadlineSignal?: AbortSignal): Promise<{ body?: unknown; retcode?: number; errorCode?: string }> {
  const spec = genshinRecordRequestSpec(uid, route, { characterIds: Array.isArray(payload.character_ids) ? payload.character_ids as number[] : undefined })
  const headers = requestHeaders(uid, route, payload, 'POST', cookies, Math.floor(Date.now() / 1000))
  return fetchJson(fetcher, spec.url, { method: 'POST', headers, body: JSON.stringify(payload) }, timeoutMs, deadlineSignal)
}

async function getRecord(fetcher: typeof fetch, uid: string, route: 'index' | 'activities' | 'spiralAbyss', options: { scheduleType?: 1 | 2 } = {}, cookies: CookieInput, timeoutMs: number, deadlineSignal?: AbortSignal): Promise<{ body?: unknown; retcode?: number; errorCode?: string }> {
  const spec = genshinRecordRequestSpec(uid, route, options)
  const payload = spec.payload
  const headers = requestHeaders(uid, route, payload, 'GET', cookies, Math.floor(Date.now() / 1000))
  const query = new URLSearchParams(Object.entries(payload).map(([key, value]) => [key, String(value)]))
  return fetchJson(fetcher, `${spec.url}?${query}`, { method: 'GET', headers }, timeoutMs, deadlineSignal)
}

function getDomain(domain: DomainName, result: { body?: unknown; retcode?: number; errorCode?: string }, count?: number): DomainResult {
  const data = responseData(result.body)
  return data
    ? { domain, status: 'connected', fetchedAt: new Date().toISOString(), retcode: result.retcode ?? 0, ...(count !== undefined ? { count } : {}), data }
    : { domain, status: 'unavailable', ...(result.retcode !== undefined ? { retcode: result.retcode } : {}), errorCode: result.errorCode ?? 'ERR_HOYO_UPSTREAM' }
}

function arrayAt(data: JsonObject | undefined, ...keys: string[]): JsonObject[] {
  if (!data) return []
  for (const key of keys) if (Array.isArray(data[key])) return (data[key] as unknown[]).filter(isRecord)
  return []
}

function domainErrorCode(domains: DomainResult[]): string | undefined {
  return domains.find((domain) => domain.status === 'unavailable')?.errorCode
}

function summarizeStatus(domains: DomainResult[]): SyncSummary['status'] {
  const core = domains.filter((domain) => domain.domain !== 'character_detail')
  const successes = core.filter((domain) => domain.status === 'connected').length
  if (successes === core.length && core.length > 0) return 'connected'
  if (successes > 0) return 'partial'
  const codes = new Set(domains.map((domain) => domain.errorCode))
  if (codes.has('ERR_HOYO_AUTH')) return 'auth_expired'
  if (codes.has('ERR_HOYO_ANTIBOT')) return 'antibot_blocked'
  return 'unavailable'
}

async function upsertAccountRecord(client: SupabaseClient<Database>, accountId: string, type: 'statistics' | 'exploration' | 'abyss', periodKey: string, payload: unknown, at: string): Promise<void> {
  const { error } = await client.from('account_records').upsert({
    game_account_id: accountId, record_type: type, period_key: periodKey, payload_jsonb: toJson(payload), source_updated_at: at,
  }, { onConflict: 'game_account_id,record_type,period_key' })
  if (error) throw new Error('persist_domain_failed')
}

async function persistCharacters(client: SupabaseClient<Database>, accountId: string, data: JsonObject, at: string): Promise<number> {
  const rows = arrayAt(data, 'list', 'characters', 'avatar_list').flatMap((item) => {
    const id = item.id ?? item.avatar_id ?? item.character_id
    const name = item.name ?? item.name_mi18n
    if ((typeof id !== 'number' && typeof id !== 'string') || !/^\d{1,12}$/.test(String(id)) || typeof name !== 'string' || !name.trim()) return []
    return [{ game_account_id: accountId, genshin_character_id: Number(id), name: name.trim(), ...(typeof item.element === 'string' ? { element: item.element } : {}), ...(typeof item.rarity === 'number' ? { rarity: item.rarity } : {}) }]
  })
  if (!rows.length) return 0
  const { data: saved, error } = await client.from('characters').upsert(rows, { onConflict: 'game_account_id,genshin_character_id' }).select('id,genshin_character_id')
  if (error || !saved) throw new Error('persist_characters_failed')
  const { data: priorStates, error: priorStateError } = await client.from('character_source_states')
    .select('character_id,level,constellation,friendship_level,equipment_jsonb,attributes_jsonb,extra_data_jsonb')
    .eq('game_account_id', accountId).eq('source', 'hoyolab')
  if (priorStateError || !priorStates) throw new Error('read_character_states_failed')
  const priorByCharacter = new Map(priorStates.map((state) => [state.character_id, state]))
  const states = saved.map((character) => {
    const raw = rows.find((row) => row.genshin_character_id === character.genshin_character_id)
    const original = arrayAt(data, 'list', 'characters', 'avatar_list').find((item) => Number(item.id ?? item.avatar_id ?? item.character_id) === character.genshin_character_id)
    const previous = priorByCharacter.get(character.id)
    const equipment: JsonObject = isRecord(previous?.equipment_jsonb) ? { ...previous.equipment_jsonb } : {}
    if (original?.weapon !== undefined) equipment.weapon = original.weapon
    if (original?.relics !== undefined) equipment.artifacts = original.relics
    if (original?.artifacts !== undefined) equipment.artifacts = original.artifacts
    const previousExtra = isRecord(previous?.extra_data_jsonb) ? previous.extra_data_jsonb : {}
    const previousRaw = isRecord(previousExtra.raw) ? previousExtra.raw : {}
    const incomingStats = original?.stats ?? original?.attributes
    return {
      character_id: character.id, game_account_id: accountId, source: 'hoyolab' as const,
      availability_status: 'available',
      ...(typeof original?.level === 'number' ? { level: original.level } : typeof previous?.level === 'number' ? { level: previous.level } : {}),
      ...(typeof original?.constellation === 'number' ? { constellation: original.constellation } : typeof previous?.constellation === 'number' ? { constellation: previous.constellation } : {}),
      ...(typeof original?.friendship === 'number' ? { friendship_level: original.friendship } : typeof previous?.friendship_level === 'number' ? { friendship_level: previous.friendship_level } : {}),
      equipment_jsonb: toJson(equipment),
      attributes_jsonb: incomingStats !== undefined ? toJson(incomingStats) : previous?.attributes_jsonb ?? toJson({}),
      extra_data_jsonb: toJson({ ...previousExtra, ...(raw ?? {}), raw: { ...previousRaw, ...(original ?? {}) } }), source_updated_at: at,
    }
  })
  const { error: stateError } = await client.from('character_source_states').upsert(states, { onConflict: 'character_id,source' })
  if (stateError) throw new Error('persist_character_states_failed')
  return saved.length
}

async function persistCharacterDetails(client: SupabaseClient<Database>, accountId: string, data: JsonObject, at: string): Promise<number> {
  const detailRows = arrayAt(data, 'list', 'avatars', 'avatar_list')
  if (!detailRows.length) return 0
  const [charactersResult, statesResult] = await Promise.all([
    client.from('characters').select('id,genshin_character_id').eq('game_account_id', accountId),
    client.from('character_source_states').select('character_id,level,constellation,friendship_level,equipment_jsonb,attributes_jsonb,extra_data_jsonb,availability_status').eq('game_account_id', accountId).eq('source', 'hoyolab'),
  ])
  if (charactersResult.error || statesResult.error || !charactersResult.data || !statesResult.data) throw new Error('read_character_details_failed')
  const characterIdByGenshinId = new Map(charactersResult.data.map((row) => [String(row.genshin_character_id), row.id]))
  const statesById = new Map(statesResult.data.map((row) => [row.character_id, row]))
  const updates = detailRows.flatMap((detail) => {
    const externalId = detail.id ?? detail.avatar_id ?? detail.character_id
    if ((typeof externalId !== 'string' && typeof externalId !== 'number') || !/^\d{1,12}$/.test(String(externalId))) return []
    const characterId = characterIdByGenshinId.get(String(externalId))
    if (!characterId) return []
    const previous = statesById.get(characterId)
    if (!previous) return []
    const priorExtra = isRecord(previous.extra_data_jsonb) ? previous.extra_data_jsonb : {}
    const priorEquipment = isRecord(previous.equipment_jsonb) ? previous.equipment_jsonb : {}
    const detailEquipment: JsonObject = { ...priorEquipment }
    if (detail.weapon !== undefined) detailEquipment.weapon = detail.weapon
    if (detail.relics !== undefined) detailEquipment.artifacts = detail.relics
    if (detail.artifacts !== undefined) detailEquipment.artifacts = detail.artifacts
    return [{
      character_id: characterId, game_account_id: accountId, source: 'hoyolab' as const,
      availability_status: previous.availability_status,
      ...(previous.level !== null ? { level: previous.level } : {}),
      ...(previous.constellation !== null ? { constellation: previous.constellation } : {}),
      ...(previous.friendship_level !== null ? { friendship_level: previous.friendship_level } : {}),
      equipment_jsonb: toJson(detailEquipment), attributes_jsonb: previous.attributes_jsonb,
      extra_data_jsonb: toJson({ ...priorExtra, detail }), source_updated_at: at,
    }]
  })
  if (!updates.length) return 0
  const { error } = await client.from('character_source_states').upsert(updates, { onConflict: 'character_id,source' })
  if (error) throw new Error('persist_character_details_failed')
  return updates.length
}

async function updateDomainStatuses(client: SupabaseClient<Database>, accountId: string, domains: DomainResult[], oldRows: Array<{ domain: string; fetched_at: string | null; item_count: number | null }>, attemptedAt: string): Promise<void> {
  const prior = new Map(oldRows.map((row) => [row.domain, row.fetched_at]))
  const priorCount = new Map(oldRows.map((row) => [row.domain, row.item_count]))
  const rows = domains.map((domain) => ({
    game_account_id: accountId, source: 'hoyolab' as const, domain: domain.domain,
    status: domain.status, last_attempt_at: attemptedAt,
    fetched_at: domain.status === 'connected' ? domain.fetchedAt! : prior.get(domain.domain),
    retcode: domain.retcode ?? null,
    error_code: domain.errorCode ?? null,
    item_count: domain.status === 'connected' ? domain.count ?? null : priorCount.get(domain.domain) ?? null,
  }))
  const { error } = await client.from('hoyolab_domain_sync_status').upsert(rows, { onConflict: 'game_account_id,source,domain' })
  if (error) throw new Error('persist_domain_status_failed')
}

function parseCookies(value: unknown): CookieInput | undefined {
  if (!isRecord(value)) return undefined
  const ltuid = safeCookie(value.ltuid_v2, true)
  const ltoken = safeCookie(value.ltoken_v2, true)
  const ltmid = safeCookie(value.ltmid_v2, false)
  if (!ltuid || !ltoken || ltmid === undefined) return undefined
  return { ltuid_v2: ltuid, ltoken_v2: ltoken, ...(ltmid ? { ltmid_v2: ltmid } : {}) }
}

function isValidUid(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{9}$/.test(value)) return false
  try { genshinRecordRequestSpec(value, 'index'); return true } catch { return false }
}

export function createHoyolabSyncHandler(dependencies: HandlerDependencies = {}) {
  const env = dependencies.env ?? process.env
  const fetcher = dependencies.fetch ?? fetch
  const makeClient = dependencies.createClient ?? ((url, key, options) => createClient<Database>(url, key, options))
  const clock = dependencies.now ?? Date.now

  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get('origin') ?? ''
    const allowedOrigins = getAllowedOrigins(env, request)
    const headers = corsHeaders(origin, allowedOrigins)
    const scheduled = hasScheduledAuthorization(request, env.SCHEDULED_SYNC_SECRET)
    if (!scheduled && !allowedOrigins.has(origin)) return jsonResponse({ error: 'origin_not_allowed' }, 403, headers)
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    if (request.method !== 'POST') {
      headers.set('Allow', 'POST, OPTIONS')
      return jsonResponse({ error: 'method_not_allowed' }, 405, headers)
    }
    if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return jsonResponse({ error: 'content_type_required' }, 415, headers)
    const bodyText = await readLimitedBody(request)
    if (bodyText === undefined) return jsonResponse({ error: 'payload_too_large' }, 413, headers)
    let body: unknown
    try { body = JSON.parse(bodyText) } catch { return jsonResponse({ error: 'invalid_json' }, 400, headers) }
    if (!isRecord(body)) return jsonResponse({ error: 'invalid_request' }, 400, headers)
    const requestedUid = body.uid ?? body.target_uid
    const requestedServerRegion = body.server_region
    const gameAccountId = body.gameAccountId
    const scheduledUserId = body.scheduler_user_id
    const cookies = parseCookies(body.cookies)
    if ((requestedUid !== undefined && !isValidUid(requestedUid)) || (requestedServerRegion !== undefined && (typeof requestedServerRegion !== 'string' || !/^(?:os_usa|os_euro|os_asia|os_cht|cn_gf01|cn_qd01)$/.test(requestedServerRegion))) || typeof gameAccountId !== 'string' || !/^[0-9a-f-]{36}$/i.test(gameAccountId) || !cookies || (scheduled && (typeof scheduledUserId !== 'string' || !/^[0-9a-f-]{36}$/i.test(scheduledUserId)))) return jsonResponse({ error: 'invalid_request' }, 400, headers)
    const authorization = request.headers.get('authorization') ?? ''
    const jwt = /^Bearer\s+([^\s]+)$/i.exec(authorization)?.[1]
    if (!scheduled && !jwt) return jsonResponse({ error: 'authentication_required' }, 401, headers)
    const supabaseUrl = env.VITE_SUPABASE_URL || env.SUPABASE_URL
    const supabaseKey = scheduled
      ? env.SUPABASE_SERVICE_ROLE_KEY
      : env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY
    if (!supabaseUrl || !supabaseKey) return jsonResponse({ error: 'cloud_not_configured' }, 503, headers)

    let client: SupabaseClient<Database>
    let collectionSignal: AbortSignal | undefined
    try {
      client = makeClient(supabaseUrl, supabaseKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        global: {
          ...(scheduled ? {} : { headers: { Authorization: `Bearer ${jwt}` } }),
          fetch: (input: RequestInfo | URL, init?: RequestInit) => {
            const requestInit = init ?? {}
            const requestTimeout = AbortSignal.timeout(3_000)
            const signal = collectionSignal && requestInit.signal
            ? AbortSignal.any([collectionSignal, requestInit.signal, requestTimeout])
            : collectionSignal ? AbortSignal.any([collectionSignal, requestTimeout])
              : requestInit.signal ? AbortSignal.any([requestInit.signal, requestTimeout]) : requestTimeout
            return fetcher(input, { ...requestInit, signal })
          },
        },
      })
      const { data: userData, error: authError } = scheduled
        ? { data: { user: { id: scheduledUserId as string } }, error: null }
        : await client.auth.getUser(jwt)
      if (authError || !userData.user) return jsonResponse({ error: 'authentication_required' }, 401, headers)
      const { data: account, error: accountError } = await client.from('game_accounts')
        .select('id,genshin_uid,server_region').eq('id', gameAccountId).eq('user_id', userData.user.id).maybeSingle()
      if (accountError || !account || !isValidUid(account.genshin_uid) || (requestedUid && account.genshin_uid !== requestedUid)) return jsonResponse({ error: 'account_not_available' }, 404, headers)
      if (requestedServerRegion && requestedServerRegion !== account.server_region) return jsonResponse({ error: 'account_region_mismatch' }, 409, headers)
      const uid = account.genshin_uid

      const startedAt = new Date(clock()).toISOString()
      const { data: acquired, error: lockError } = await client.rpc(scheduled ? 'acquire_scheduled_sync_lock' : 'acquire_sync_lock', {
        ...(scheduled ? { p_user_id: userData.user.id } : {}),
        p_game_account_id: gameAccountId, p_source: 'hoyolab', p_lease_seconds: LEASE_SECONDS,
      }).single()
      if (lockError || !acquired) return jsonResponse({ error: 'lock_unavailable' }, 503, headers)
      if (!acquired.acquired || !acquired.lock_token) return jsonResponse({ error: acquired.reason === 'cooldown' ? 'cooldown' : 'already_running' }, acquired.reason === 'cooldown' ? 429 : 409, headers)

      const lockToken = acquired.lock_token
      const attemptMs = clock()
      const deadline = attemptMs + COLLECTION_DEADLINE_MS
      const deadlineController = new AbortController()
      const deadlineTimer = setTimeout(() => deadlineController.abort(), COLLECTION_DEADLINE_MS)
      collectionSignal = deadlineController.signal
      let lockStatus: 'succeeded' | 'partial' | 'failed_auth' | 'failed_upstream' | 'failed_timeout' = 'failed_upstream'
      let cooldownSeconds = 60
      let result: SyncSummary | undefined
      let responseStatus = 200
      let previousDomainRows: Array<{ domain: string; fetched_at: string | null; item_count: number | null }> = []
      let previousIntegration: { last_success_at: string | null } | null = null

      try {
        const [{ data: oldDomains }, { data: oldIntegration }] = await Promise.all([
          client.from('hoyolab_domain_sync_status').select('domain,fetched_at,item_count').eq('game_account_id', gameAccountId).eq('source', 'hoyolab'),
          client.from('integration_status').select('last_success_at').eq('game_account_id', gameAccountId).eq('source', 'hoyolab').maybeSingle(),
        ])
        previousDomainRows = oldDomains ?? []
        previousIntegration = oldIntegration

        const expectedServer = String(genshinRecordRequestSpec(uid, 'index').payload.server)
        const configuredServer = String(account.server_region)
        let roleList: JsonObject[] = []
        let discoveryFailure: DomainResult | undefined
        if (!requestedUid) {
          const roleQuery = new URLSearchParams({ game_biz: uid.startsWith('1') || uid.startsWith('2') || uid.startsWith('3') || uid.startsWith('5') ? 'hk4e_cn' : 'hk4e_global' })
          const roleUrl = `https://api-account-os.hoyoverse.com/account/binding/api/getUserGameRolesOfRegionByCookieToken?${roleQuery}`
          const roleHeaders = new Headers({ Accept: 'application/json', 'User-Agent': USER_AGENT, Cookie: [`ltuid_v2=${cookies.ltuid_v2}`, `ltoken_v2=${cookies.ltoken_v2}`, ...(cookies.ltmid_v2 ? [`ltmid_v2=${cookies.ltmid_v2}`] : [])].join('; ') })
          const roleResponse = await fetchJson(fetcher, roleUrl, { method: 'GET', headers: roleHeaders }, 8_000, collectionSignal)
          const roleData = responseData(roleResponse.body)
          roleList = arrayAt(roleData, 'list')
          const matchingRoles = roleList.filter((item) => String(item.game_uid ?? '') === uid)
          const expectedRegionRoles = matchingRoles.filter((item) => item.region === expectedServer)
          const matchingRole = expectedRegionRoles.length === 1
            ? expectedRegionRoles[0]
            : expectedRegionRoles.length === 0 && matchingRoles.length === 1 && typeof matchingRoles[0]?.region !== 'string'
              ? matchingRoles[0]
              : undefined
          if (!roleData || !matchingRole) {
            discoveryFailure = roleData
              ? { domain: 'account_discovery', status: 'unavailable', errorCode: matchingRoles.length ? 'ERR_HOYO_ACCOUNT_REGION_MISMATCH' : 'ERR_HOYO_ACCOUNT_MISMATCH' }
              : { domain: 'account_discovery', status: 'unavailable', ...(roleResponse.retcode !== undefined ? { retcode: roleResponse.retcode } : {}), errorCode: roleResponse.errorCode ?? 'ERR_HOYO_ACCOUNT_DISCOVERY' }
          }
        }
        if (!discoveryFailure && configuredServer !== expectedServer) {
          discoveryFailure = { domain: 'account_discovery', status: 'unavailable', errorCode: 'ERR_HOYO_ACCOUNT_REGION_MISMATCH' }
        }
        if (discoveryFailure) {
          const discovery = discoveryFailure
          const discoveryStatus: SyncSummary['status'] = discovery.errorCode === 'ERR_HOYO_AUTH'
            ? 'auth_expired'
            : discovery.errorCode === 'ERR_HOYO_ANTIBOT' ? 'antibot_blocked' : 'unavailable'
          result = { status: discoveryStatus, uid, domains: [discovery], counts: {}, startedAt, completedAt: new Date(clock()).toISOString(), errorCode: discovery.errorCode }
          lockStatus = discovery.errorCode === 'ERR_HOYO_AUTH' ? 'failed_auth' : 'failed_upstream'
          cooldownSeconds = lockStatus === 'failed_auth' ? 10 : 60
          responseStatus = 502
          await updateDomainStatuses(client, gameAccountId, [discovery], previousDomainRows, result.completedAt).catch(() => undefined)
          try {
            await client.from('integration_status').upsert({
              game_account_id: gameAccountId, source: 'hoyolab', status: discoveryStatus,
              last_attempt_at: result.completedAt, last_success_at: previousIntegration?.last_success_at ?? null,
              last_error_code: discovery.errorCode, metadata: toJson({ domains: result.domains, counts: {} }),
            }, { onConflict: 'game_account_id,source' })
          } catch { /* Do not expose database or request details. */ }
        } else {
          const remaining = Math.max(1, deadline - clock())
          const timeoutEach = Math.min(12_000, remaining)
          const specs = await Promise.allSettled([
            getRecord(fetcher, uid, 'index', {}, cookies, timeoutEach, collectionSignal),
            getRecord(fetcher, uid, 'activities', {}, cookies, timeoutEach, collectionSignal),
            postRecord(fetcher, uid, 'character/list', genshinRecordRequestSpec(uid, 'character/list').payload, cookies, timeoutEach, collectionSignal),
            getRecord(fetcher, uid, 'spiralAbyss', { scheduleType: 1 }, cookies, timeoutEach, collectionSignal),
            getRecord(fetcher, uid, 'spiralAbyss', { scheduleType: 2 }, cookies, timeoutEach, collectionSignal),
          ])
          const asResult = (index: number) => specs[index].status === 'fulfilled' ? specs[index].value : { errorCode: 'ERR_HOYO_NETWORK' }
          const indexData = responseData(asResult(0).body)
          const activitiesData = responseData(asResult(1).body)
          const charactersData = responseData(asResult(2).body)
          const currentAbyss = responseData(asResult(3).body)
          const previousAbyss = responseData(asResult(4).body)
          const indexResult = asResult(0)
          const indexFields = indexData
          const indexStatsReady = Boolean(indexFields && Object.hasOwn(indexFields, 'stats') && indexFields.stats !== null)
          const indexExplorationReady = Boolean(indexFields && (Object.hasOwn(indexFields, 'world_explorations') || Object.hasOwn(indexFields, 'explorations')))
          const activityReady = Boolean(activitiesData)
          const characterList = arrayAt(charactersData, 'list', 'characters', 'avatar_list')
          const characterListReady = Boolean(charactersData && ['list', 'characters', 'avatar_list'].some((key) => Array.isArray(charactersData[key])))
          const domainResults: DomainResult[] = [
            { domain: 'account_discovery', status: 'connected', fetchedAt: new Date(clock()).toISOString(), count: requestedUid ? 1 : roleList.length },
            indexStatsReady ? getDomain('statistics', indexResult, isRecord(indexData?.stats) ? Object.keys(indexData.stats).length : undefined) : { domain: 'statistics', status: 'unavailable', ...(indexResult.retcode !== undefined ? { retcode: indexResult.retcode } : {}), errorCode: indexResult.errorCode ?? 'ERR_HOYO_MISSING_FIELD' },
            indexExplorationReady ? getDomain('exploration', indexResult, arrayAt(indexData, 'world_explorations', 'explorations').length) : { domain: 'exploration', status: 'unavailable', ...(indexResult.retcode !== undefined ? { retcode: indexResult.retcode } : {}), errorCode: indexResult.errorCode ?? 'ERR_HOYO_MISSING_FIELD' },
            activityReady ? getDomain('activities', asResult(1), arrayAt(activitiesData, 'activities', 'list').length) : { domain: 'activities', status: 'unavailable', ...(asResult(1).retcode !== undefined ? { retcode: asResult(1).retcode } : {}), errorCode: asResult(1).errorCode ?? 'ERR_HOYO_INVALID_RESPONSE' },
            characterListReady ? getDomain('characters', asResult(2), characterList.length) : { domain: 'characters', status: 'unavailable', ...(asResult(2).retcode !== undefined ? { retcode: asResult(2).retcode } : {}), errorCode: asResult(2).errorCode ?? 'ERR_HOYO_MISSING_FIELD' },
            getDomain('abyss_current', asResult(3)),
            getDomain('abyss_previous', asResult(4)),
          ]
          const counts: Record<string, number> = {}
          let persistenceFailed = false
          const atFor = (domain: DomainName) => domainResults.find((item) => item.domain === domain)?.fetchedAt ?? new Date(clock()).toISOString()
          const attemptPersist = async (domain: DomainName, operation: () => Promise<void>) => {
            if (domainResults.find((item) => item.domain === domain)?.status !== 'connected') return
            try { await operation() } catch {
              persistenceFailed = true
              const item = domainResults.find((candidate) => candidate.domain === domain)
              if (item) { item.status = 'unavailable'; item.errorCode = 'ERR_HOYO_PERSISTENCE' }
            }
          }
          await Promise.all([
            attemptPersist('statistics', async () => { await upsertAccountRecord(client, gameAccountId, 'statistics', 'current', indexData!.stats, atFor('statistics')); counts.statistics = isRecord(indexData!.stats) ? Object.keys(indexData!.stats).length : 1 }),
            attemptPersist('exploration', async () => { await upsertAccountRecord(client, gameAccountId, 'exploration', 'current', indexData!.world_explorations ?? indexData!.explorations, atFor('exploration')); counts.exploration = arrayAt(indexData, 'world_explorations', 'explorations').length }),
            attemptPersist('activities', async () => { await upsertAccountRecord(client, gameAccountId, 'exploration', 'activities', activitiesData!, atFor('activities')); counts.activities = arrayAt(activitiesData, 'activities', 'list').length }),
            attemptPersist('characters', async () => { counts.characters = await persistCharacters(client, gameAccountId, charactersData!, atFor('characters')) }),
            attemptPersist('abyss_current', async () => { await upsertAccountRecord(client, gameAccountId, 'abyss', 'current', currentAbyss, atFor('abyss_current')); counts.abyssCurrent = 1 }),
            attemptPersist('abyss_previous', async () => { await upsertAccountRecord(client, gameAccountId, 'abyss', 'previous', previousAbyss, atFor('abyss_previous')); counts.abyssPrevious = 1 }),
          ])

          // Details are supplemental and run only after all primary domains settle.
          const ids = arrayAt(charactersData, 'list', 'characters', 'avatar_list').flatMap((item) => {
            const id = item.id ?? item.avatar_id ?? item.character_id
            return (typeof id === 'number' || (typeof id === 'string' && /^\d+$/.test(id))) ? [Number(id)] : []
          })
          let detailResult: { body?: unknown; retcode?: number; errorCode?: string } = { errorCode: 'ERR_HOYO_TIMEOUT' }
          if (ids.length && clock() < deadline - 1_000) {
            const payload = { ...genshinRecordRequestSpec(uid, 'character/detail', { characterIds: ids }).payload, character_ids: ids }
            detailResult = await postRecord(fetcher, uid, 'character/detail', payload, cookies, Math.min(8_000, Math.max(1, deadline - clock())), collectionSignal)
          }
          domainResults.push(getDomain('character_detail', detailResult, arrayAt(responseData(detailResult.body), 'list', 'avatars', 'avatar_list').length))
          if (responseData(detailResult.body)) {
            try {
              counts.characterDetails = await persistCharacterDetails(client, gameAccountId, responseData(detailResult.body)!, new Date(clock()).toISOString())
              domainResults[domainResults.length - 1]!.count = counts.characterDetails
            } catch {
              domainResults[domainResults.length - 1]!.status = 'unavailable'
              domainResults[domainResults.length - 1]!.errorCode = 'ERR_HOYO_PERSISTENCE'
            }
          }
          for (const domain of domainResults) {
            if (domain.status !== 'connected' && !domain.fetchedAt) {
              const previous = previousDomainRows.find((row) => row.domain === domain.domain)
              if (previous?.fetched_at) domain.fetchedAt = previous.fetched_at
              if (domain.count === undefined && previous?.item_count !== null && previous?.item_count !== undefined) domain.count = previous.item_count
            }
          }

          let status = summarizeStatus(domainResults)
          if (persistenceFailed && status === 'connected') status = 'partial'
          const successfulCore = domainResults.filter((item) => item.status === 'connected' && item.domain !== 'character_detail' && item.domain !== 'account_discovery').length
          if (status === 'connected') { lockStatus = 'succeeded'; cooldownSeconds = 300 }
          else if (status === 'partial') { lockStatus = 'partial'; cooldownSeconds = 120 }
          else if (status === 'auth_expired') { lockStatus = 'failed_auth'; cooldownSeconds = 10 }
          else { lockStatus = domainResults.some((item) => item.errorCode === 'ERR_HOYO_TIMEOUT') ? 'failed_timeout' : 'failed_upstream'; cooldownSeconds = lockStatus === 'failed_timeout' ? 15 : 60 }
          if (successfulCore === 0 && status === 'partial') status = 'unavailable'
          const errorCode = domainErrorCode(domainResults)
          result = { status, uid, domains: domainResults.map((domain) => {
            const summary = { ...domain }
            delete summary.data
            return summary
          }), counts, startedAt, completedAt: new Date(clock()).toISOString(), ...(errorCode ? { errorCode } : {}) }

          try {
            await updateDomainStatuses(client, gameAccountId, domainResults, previousDomainRows, result.completedAt)
            const integrationState = status === 'connected' ? 'connected' : status === 'partial' ? 'partial' : status
            const lastSuccessAt = status === 'connected' ? result.completedAt : previousIntegration?.last_success_at ?? null
            const { error: integrationError } = await client.from('integration_status').upsert({
              game_account_id: gameAccountId, source: 'hoyolab', status: integrationState,
              last_attempt_at: result.completedAt, last_success_at: lastSuccessAt,
              last_error_code: errorCode ?? null,
              metadata: toJson({ domains: result.domains, counts: result.counts }),
            }, { onConflict: 'game_account_id,source' })
            if (integrationError) throw new Error('persist_integration_status_failed')
          } catch {
            result.status = 'partial'
            result.errorCode = 'ERR_HOYO_PERSISTENCE'
            lockStatus = 'partial'
            cooldownSeconds = 120
          }
          responseStatus = result.status === 'connected' || result.status === 'partial' ? 200 : 502
        }
      } catch {
        const timedOut = clock() >= deadline
        lockStatus = timedOut ? 'failed_timeout' : 'failed_upstream'
        cooldownSeconds = timedOut ? 15 : 60
        responseStatus = 502
        result = { status: 'unavailable', uid, domains: [], counts: {}, startedAt, completedAt: new Date(clock()).toISOString(), errorCode: timedOut ? 'ERR_HOYO_TIMEOUT' : 'ERR_HOYO_UPSTREAM' }
      } finally {
        clearTimeout(deadlineTimer)
        collectionSignal = undefined
        try {
          await client.rpc(scheduled ? 'release_scheduled_sync_lock' : 'release_sync_lock', {
            ...(scheduled ? { p_user_id: userData.user.id } : {}),
            p_game_account_id: gameAccountId, p_source: 'hoyolab', p_lock_token: lockToken,
            p_new_status: lockStatus, p_cooldown_seconds: cooldownSeconds,
          })
        } catch {
          // The lock lease expires automatically. Never replace the collection result with cleanup failure.
        }
      }
      return jsonResponse(result ? { result } : { error: 'sync_failed' }, responseStatus, headers)
    } catch {
      return jsonResponse({ error: 'sync_failed' }, 502, headers)
    } finally {
      // Cookie strings are request-scoped and are never written to storage or logs.
    }
  }
}

export default createHoyolabSyncHandler()
