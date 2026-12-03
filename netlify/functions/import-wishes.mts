import { createClient } from '@supabase/supabase-js'
import type { Database } from '../../src/lib/database.types.ts'

type AuthenticatedDatabaseClient = Pick<ReturnType<typeof createClient<Database>>, 'auth' | 'from'>
type Dependencies = { env?: Record<string, string | undefined>; fetch?: typeof fetch; now?: () => number; createSupabaseClient?: () => AuthenticatedDatabaseClient }
type WishApiRow = Record<string, unknown>
const LOCAL_ORIGINS = new Set(['http://127.0.0.1:5173', 'http://localhost:5173', 'http://127.0.0.1:8888', 'http://localhost:8888'])
const WISH_PATH = '/event/gacha_info/api/getGachaLog'
const WISH_HOST = /^hk4e-api(?:-os)?\.hoyoverse\.com$/i
const GACHA_TYPES = ['100', '200', '301', '302', '400', '500']
const MAX_PAGES = 100
const TOTAL_BUDGET_MS = 45_000
const REQUEST_TIMEOUT_MS = 10_000

function json(body: Record<string, unknown>, status: number, headers: Headers): Response {
  headers.set('Content-Type', 'application/json; charset=utf-8')
  return new Response(JSON.stringify(body), { status, headers })
}

function allowedOrigins(env: Record<string, string | undefined>): Set<string> {
  return new Set([...LOCAL_ORIGINS, ...(env.SORRISU_ALLOWED_ORIGIN ?? '').split(',').map((origin) => origin.trim()).filter(Boolean)])
}

function safeWishUrl(value: unknown): URL | undefined {
  if (typeof value !== 'string' || value.length > 16_384) return undefined
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || !WISH_HOST.test(url.hostname) || url.port || url.username || url.password
      || url.pathname !== WISH_PATH || url.hash || !url.searchParams.has('authkey') || !url.searchParams.has('gacha_type')) return undefined
    if (url.searchParams.getAll('authkey').length !== 1 || !url.searchParams.get('authkey')) return undefined
    return url
  } catch { return undefined }
}

function normalizedRow(row: WishApiRow, uid: string, gachaType: string): WishApiRow | undefined {
  const id = row.id
  const time = row.time
  const returnedType = row.gacha_type ?? row.uigf_gacha_type
  if ((typeof id !== 'string' && typeof id !== 'number') || !String(id).trim()
    || typeof time !== 'string' || !Number.isFinite(Date.parse(time))
    || (typeof returnedType !== 'string' && typeof returnedType !== 'number')) return undefined
  if (row.uid !== undefined && String(row.uid) !== uid) return undefined
  const itemId = row.item_id
  const rarity = row.rank_type
  return {
    id: String(id),
    time,
    gacha_type: String(returnedType),
    uigf_gacha_type: gachaType === '400' ? '301' : gachaType,
    ...(typeof row.name === 'string' ? { name: row.name } : {}),
    ...(typeof itemId === 'string' || typeof itemId === 'number' ? { item_id: String(itemId) } : {}),
    ...(typeof rarity === 'string' || typeof rarity === 'number' ? { rank_type: String(rarity) } : {}),
    ...(typeof row.item_type === 'string' ? { item_type: row.item_type } : {}),
    uid,
  }
}

function safeHeaders(origin: string, allowed: Set<string>): Headers {
  const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Origin' })
  if (origin && allowed.has(origin)) {
    headers.set('Access-Control-Allow-Origin', origin)
    headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS')
    headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type')
    headers.set('Access-Control-Max-Age', '600')
  }
  return headers
}

export function createImportWishesHandler(dependencies: Dependencies = {}) {
  const env = dependencies.env ?? process.env
  const fetcher = dependencies.fetch ?? fetch
  const clock = dependencies.now ?? Date.now
  const allowed = allowedOrigins(env)

  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get('origin') ?? ''
    const headers = safeHeaders(origin, allowed)
    if (origin && !allowed.has(origin)) return json({ error: 'invalid_origin' }, 403, headers)
    if (request.method === 'OPTIONS') return origin && allowed.has(origin) ? new Response(null, { status: 204, headers }) : json({ error: 'invalid_origin' }, 403, headers)
    if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, headers)
    if (!origin || !allowed.has(origin)) return json({ error: 'invalid_origin' }, 403, headers)

    const authorization = request.headers.get('authorization') ?? ''
    const bearer = authorization.match(/^Bearer\s+([\w.-]+)$/i)?.[1]
    const projectUrl = env.SUPABASE_URL ?? env.VITE_SUPABASE_URL
    const anonKey = env.SUPABASE_ANON_KEY ?? env.VITE_SUPABASE_ANON_KEY
    if (!bearer || !projectUrl || !anonKey) return json({ error: 'unauthenticated' }, 401, headers)
    const client = dependencies.createSupabaseClient?.() ?? createClient<Database>(projectUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { Authorization: `Bearer ${bearer}` } },
    })
    const { data: auth, error: authError } = await client.auth.getUser(bearer)
    if (authError || !auth.user) return json({ error: 'unauthenticated' }, 401, headers)

    let body: unknown
    try { body = await request.json() } catch { return json({ error: 'invalid_request' }, 400, headers) }
    if (typeof body !== 'object' || body === null || Array.isArray(body)) return json({ error: 'invalid_request' }, 400, headers)
    const input = body as Record<string, unknown>
    const uid = typeof input.uid === 'string' ? input.uid : ''
    const startUrl = safeWishUrl(input.url)
    if (!/^\d{9}$/.test(uid)) return json({ error: 'invalid_uid' }, 400, headers)
    if (!startUrl) return json({ error: 'invalid_wish_url' }, 400, headers)

    const { data: account, error: accountError } = await client.from('game_accounts').select('id').eq('genshin_uid', uid).maybeSingle()
    if (accountError || !account) return json({ error: 'account_not_found' }, 404, headers)

    const records = new Map<string, WishApiRow>()
    let complete = true
    let pages = 0
    let warningCode: string | undefined
    const started = clock()
    const deadline = started + TOTAL_BUDGET_MS
    let stop = false
    let timeoutReached = false
    for (const gachaType of GACHA_TYPES) {
      let endId: string | undefined
      let typeComplete = false
      for (let page = 1; page <= MAX_PAGES; page += 1) {
        const remainingMs = deadline - clock()
        if (remainingMs <= 0) {
          timeoutReached = true
          stop = true
          break
        }
        if (pages >= MAX_PAGES) {
          warningCode = 'too_many_pages'
          stop = true
          break
        }
        pages += 1
        const pageUrl = new URL(startUrl)
        pageUrl.searchParams.set('gacha_type', gachaType)
        pageUrl.searchParams.set('page', String(page))
        pageUrl.searchParams.set('size', '20')
        if (endId) pageUrl.searchParams.set('end_id', endId)
        else pageUrl.searchParams.delete('end_id')
        const requestSignal = AbortSignal.timeout(Math.min(REQUEST_TIMEOUT_MS, remainingMs))
        let upstream: Response
        try {
          upstream = await fetcher(pageUrl.toString(), {
            method: 'GET',
            headers: { Accept: 'application/json', 'User-Agent': 'TEYVAT-NEXUS-Wish-Import/1.0' },
            signal: requestSignal,
          })
        } catch {
          if (requestSignal.aborted || clock() >= deadline) {
            timeoutReached = true
            warningCode = 'ERR_WISH_TIMEOUT'
            stop = true
            break
          }
          if (!records.size) return json({ error: 'upstream_unavailable' }, 502, headers)
          warningCode = 'upstream_unavailable'; stop = true; break
        }
        if (requestSignal.aborted || clock() >= deadline) {
          timeoutReached = true
          warningCode = 'ERR_WISH_TIMEOUT'
          stop = true
          break
        }
        if (upstream.status === 401 || upstream.status === 403) {
          if (!records.size) return json({ error: 'upstream_auth' }, 401, headers)
          warningCode = 'upstream_auth'; stop = true; break
        }
        if (upstream.status === 429) {
          if (!records.size) return json({ error: 'upstream_rate_limited' }, 429, headers)
          warningCode = 'upstream_rate_limited'; stop = true; break
        }
        if (!upstream.ok) {
          if (!records.size) return json({ error: 'upstream_unavailable' }, 502, headers)
          warningCode = 'upstream_unavailable'; stop = true; break
        }
        const contentType = upstream.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() ?? ''
        if (!contentType.endsWith('/json') && !contentType.endsWith('+json')) {
          if (!records.size) return json({ error: 'invalid_upstream' }, 502, headers)
          warningCode = 'invalid_upstream'; stop = true; break
        }
        const payload: unknown = await upstream.json().catch(() => undefined)
        if (requestSignal.aborted || clock() >= deadline) {
          timeoutReached = true
          warningCode = 'ERR_WISH_TIMEOUT'
          stop = true
          break
        }
        if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
          if (!records.size) return json({ error: 'invalid_upstream' }, 502, headers)
          warningCode = 'invalid_upstream'; stop = true; break
        }
        const response = payload as Record<string, unknown>
        if (typeof response.retcode === 'number' && response.retcode !== 0) {
          const failure = response.retcode === -101 ? { code: 'ERR_WISH_AUTHKEY_EXPIRED', status: 401 }
            : response.retcode === -110 ? { code: 'ERR_WISH_RATE_LIMIT', status: 429 }
              : response.retcode === -100 ? { code: 'ERR_WISH_INVALID_PARAMS', status: 400 }
                : response.retcode === -1 || response.retcode === 10101 ? { code: 'upstream_auth', status: 502 }
                  : { code: 'invalid_upstream', status: 502 }
          if (!records.size) return json({ error: failure.code }, failure.status, headers)
          warningCode = failure.code; stop = true; break
        }
        const data = response.data
        const list = typeof data === 'object' && data !== null && !Array.isArray(data) && 'list' in data && Array.isArray((data as { list: unknown }).list)
          ? (data as { list: unknown[] }).list : undefined
        if (!list) {
          if (!records.size) return json({ error: 'invalid_upstream' }, 502, headers)
          warningCode = 'invalid_upstream'; stop = true; break
        }
        if (list.length === 0) { typeComplete = true; break }
        for (const raw of list) {
          if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) continue
          const normalized = normalizedRow(raw as WishApiRow, uid, gachaType)
          if (normalized) records.set(String(normalized.id), normalized)
        }
        const last = list.at(-1)
        const nextEndId = typeof last === 'object' && last !== null && 'id' in last ? String((last as { id: unknown }).id) : ''
        if (!nextEndId || nextEndId === endId || list.length < 20) { typeComplete = true; break }
        endId = nextEndId
      }
      if (stop || timeoutReached) { complete = false; break }
      if (!typeComplete) {
        complete = false
        warningCode = warningCode ?? 'too_many_pages'
        break
      }
    }
    if (timeoutReached) {
      if (!records.size) return json({ error: 'ERR_WISH_TIMEOUT' }, 504, headers)
      complete = false
      warningCode = 'ERR_WISH_TIMEOUT'
    }
    if (records.size === 0) return json({ error: 'invalid_upstream' }, 502, headers)
    return json({ list: [...records.values()], complete, fetchedCount: records.size, pages, ...(warningCode ? { warningCode } : {}) }, 200, headers)
  }
}

export default createImportWishesHandler()
