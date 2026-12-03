import { createClient } from '@supabase/supabase-js'
import type { Database } from '../../src/lib/database.types.js'
import { encryptHoyolabCredentials } from './_shared/hoyolabCredentialCrypto.mjs'

const LOCAL_ORIGINS = new Set(['http://127.0.0.1:5173', 'http://localhost:5173', 'http://127.0.0.1:8888', 'http://localhost:8888'])
const BODY_LIMIT_BYTES = 8 * 1024
type Client = ReturnType<typeof createClient<Database>>

function jsonResponse(body: Record<string, unknown>, status: number, origin: string, allowed: Set<string>): Response {
  const headers = new Headers({
    'Cache-Control': 'no-store',
    Vary: 'Origin',
    ...(allowed.has(origin) ? { 'Access-Control-Allow-Origin': origin } : {}),
    ...(status === 204 ? { 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, Content-Type' } : {}),
  })
  return status === 204 ? new Response(null, { status, headers }) : Response.json(body, { status, headers })
}

function allowedOrigins(env: Record<string, string | undefined>): Set<string> {
  return new Set([...LOCAL_ORIGINS, ...(env.SORRISU_ALLOWED_ORIGIN ?? '').split(',').map((item) => item.trim()).filter(Boolean)])
}

function cookiesFrom(value: unknown): { ltuid_v2: string; ltoken_v2: string; ltmid_v2?: string } | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const cookies = value as Record<string, unknown>
  const valid = (item: unknown) => typeof item === 'string' && item.trim().length <= 4096 && !/[;\r\n\0]/.test(item) && Boolean(item.trim())
  if (!valid(cookies.ltuid_v2) || !valid(cookies.ltoken_v2)) return undefined
  if (cookies.ltmid_v2 !== undefined && cookies.ltmid_v2 !== '' && !valid(cookies.ltmid_v2)) return undefined
  return {
    ltuid_v2: (cookies.ltuid_v2 as string).trim(),
    ltoken_v2: (cookies.ltoken_v2 as string).trim(),
    ...(typeof cookies.ltmid_v2 === 'string' && cookies.ltmid_v2.trim() ? { ltmid_v2: cookies.ltmid_v2.trim() } : {}),
  }
}

export function createSaveHoyolabCredentialsHandler(dependencies: {
  env?: Record<string, string | undefined>
  fetch?: typeof fetch
  createClient?: (url: string, key: string, options: Parameters<typeof createClient<Database>>[2]) => Client
} = {}) {
  const env = dependencies.env ?? process.env
  const fetcher = dependencies.fetch ?? fetch
  const makeClient = dependencies.createClient ?? ((url, key, options) => createClient<Database>(url, key, options))

  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get('origin') ?? ''
    const allowed = allowedOrigins(env)
    if (!origin || !allowed.has(origin)) return jsonResponse({ error: 'origin_not_allowed' }, 403, origin, allowed)
    if (request.method === 'OPTIONS') return jsonResponse({}, 204, origin, allowed)
    if (request.method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405, origin, allowed)
    if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return jsonResponse({ error: 'invalid_request' }, 415, origin, allowed)

    const declaredLength = Number(request.headers.get('content-length'))
    if (Number.isFinite(declaredLength) && declaredLength > BODY_LIMIT_BYTES) return jsonResponse({ error: 'invalid_request' }, 413, origin, allowed)
    const bodyText = await request.text()
    if (new TextEncoder().encode(bodyText).byteLength > BODY_LIMIT_BYTES) return jsonResponse({ error: 'invalid_request' }, 413, origin, allowed)
    let body: unknown
    try { body = JSON.parse(bodyText) } catch { return jsonResponse({ error: 'invalid_request' }, 400, origin, allowed) }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return jsonResponse({ error: 'invalid_request' }, 400, origin, allowed)
    const input = body as Record<string, unknown>
    const accountId = input.gameAccountId
    const cookies = cookiesFrom(input.cookies)
    if (typeof accountId !== 'string' || !/^[0-9a-f-]{36}$/i.test(accountId) || !cookies) return jsonResponse({ error: 'invalid_request' }, 400, origin, allowed)

    const jwt = /^Bearer\s+([^\s]+)$/i.exec(request.headers.get('authorization') ?? '')?.[1]
    const url = env.VITE_SUPABASE_URL || env.SUPABASE_URL
    const anonKey = env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY
    if (!jwt) return jsonResponse({ error: 'authentication_required' }, 401, origin, allowed)
    if (!url || !anonKey) return jsonResponse({ error: 'cloud_not_configured' }, 503, origin, allowed)

    try {
      const client = makeClient(url, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        global: { headers: { Authorization: `Bearer ${jwt}` }, fetch: fetcher },
      })
      const { data: auth, error: authError } = await client.auth.getUser(jwt)
      if (authError || !auth.user) return jsonResponse({ error: 'authentication_required' }, 401, origin, allowed)
      const { data: account, error: accountError } = await client.from('game_accounts')
        .select('id').eq('id', accountId).eq('user_id', auth.user.id).maybeSingle()
      if (accountError || !account) return jsonResponse({ error: 'account_not_available' }, 404, origin, allowed)

      const encrypted = encryptHoyolabCredentials(JSON.stringify(cookies), env)
      const { data: saved, error: saveError } = await client.rpc('save_hoyolab_credentials', {
        p_game_account_id: accountId,
        p_ciphertext: encrypted.ciphertext,
        p_nonce: encrypted.nonce,
        p_auth_tag: encrypted.auth_tag,
      })
      if (saveError || saved !== true) return jsonResponse({ error: 'credential_save_failed' }, 502, origin, allowed)
      return jsonResponse({ saved: true }, 200, origin, allowed)
    } catch (error) {
      const code = error instanceof Error ? error.message : ''
      return jsonResponse({ error: code === 'encryption_key_missing' ? 'encryption_not_configured' : 'credential_save_failed' }, code === 'encryption_key_missing' ? 503 : 502, origin, allowed)
    }
  }
}

export default createSaveHoyolabCredentialsHandler()
