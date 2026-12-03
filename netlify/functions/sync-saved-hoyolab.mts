import { createClient } from '@supabase/supabase-js'
import type { Database } from '../../src/lib/database.types.js'
import type { EncryptedCredential } from './_shared/hoyolabCredentialCrypto.mjs'

type Client = ReturnType<typeof createClient<Database>>
type Dependencies = {
  env?: Record<string, string | undefined>
  fetch?: typeof fetch
  createClient?: (url: string, key: string, options: Parameters<typeof createClient<Database>>[2]) => Client
  sync?: (request: Request) => Promise<Response>
  decrypt?: (credential: EncryptedCredential, env: Record<string, string | undefined>) => string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isLoopbackRequest(request: Request): boolean {
  const isLoopback = (value: string | null) => {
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

function allowedOrigins(env: Record<string, string | undefined>, request: Request): Set<string> {
  const configured = (env.SORRISU_ALLOWED_ORIGIN ?? '').split(',').map((origin) => origin.trim()).filter(Boolean)
  if (isLoopbackRequest(request)) configured.push('http://127.0.0.1:5173', 'http://localhost:5173')
  return new Set(configured)
}

function responseHeaders(origin: string, allowed: Set<string>): Headers {
  const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Origin' })
  if (allowed.has(origin)) {
    headers.set('Access-Control-Allow-Origin', origin)
    headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS')
    headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type')
    headers.set('Access-Control-Max-Age', '600')
  }
  return headers
}

function jsonResponse(body: Record<string, unknown>, status: number, headers: Headers): Response {
  headers.set('Content-Type', 'application/json; charset=utf-8')
  return new Response(JSON.stringify(body), { status, headers })
}

async function readBody(request: Request): Promise<unknown> {
  const contentLength = Number(request.headers.get('content-length'))
  if (Number.isFinite(contentLength) && contentLength > 1024) return undefined
  const text = await request.text()
  if (text.length > 1024) return undefined
  try { return JSON.parse(text) } catch { return undefined }
}

export function createSavedHoyolabSyncHandler(dependencies: Dependencies = {}) {
  const env = dependencies.env ?? process.env
  const fetcher = dependencies.fetch ?? fetch
  const makeClient = dependencies.createClient ?? ((url, key, options) => createClient<Database>(url, key, options))
  let runSync = dependencies.sync

  async function sync(request: Request): Promise<Response> {
    if (!runSync) {
      const { createHoyolabSyncHandler } = await import('./sync-hoyolab.mjs')
      runSync = createHoyolabSyncHandler({ env, fetch: fetcher })
    }
    return runSync(request)
  }

  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get('origin') ?? ''
    const allowed = allowedOrigins(env, request)
    const headers = responseHeaders(origin, allowed)
    if (!allowed.has(origin)) return jsonResponse({ error: 'origin_not_allowed' }, 403, headers)
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    if (request.method !== 'POST') {
      headers.set('Allow', 'POST, OPTIONS')
      return jsonResponse({ error: 'method_not_allowed' }, 405, headers)
    }
    if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
      return jsonResponse({ error: 'content_type_required' }, 415, headers)
    }

    const authorization = request.headers.get('authorization') ?? ''
    const token = /^Bearer\s+([^\s]+)$/i.exec(authorization)?.[1]
    const body = await readBody(request)
    if (!token || !isRecord(body) || typeof body.gameAccountId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.gameAccountId)) {
      return jsonResponse({ error: 'invalid_request' }, 400, headers)
    }

    const supabaseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL
    const anonKey = env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY
    const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY
    const scheduledSecret = env.SCHEDULED_SYNC_SECRET
    if (!supabaseUrl || !anonKey || !serviceKey || !scheduledSecret || !env.HOYO_CREDENTIALS_ENCRYPTION_KEY) {
      return jsonResponse({ error: 'saved_sync_not_configured' }, 503, headers)
    }

    try {
      const authClient = makeClient(supabaseUrl, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        global: { headers: { Authorization: `Bearer ${token}` }, fetch: fetcher },
      })
      const { data: authData, error: authError } = await authClient.auth.getUser(token)
      if (authError || !authData.user) return jsonResponse({ error: 'authentication_required' }, 401, headers)

      const serviceClient = makeClient(supabaseUrl, serviceKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        global: { fetch: fetcher },
      })
      const { data: account, error: accountError } = await serviceClient.from('game_accounts')
        .select('id,user_id,genshin_uid,server_region')
        .eq('id', body.gameAccountId)
        .eq('user_id', authData.user.id)
        .maybeSingle()
      if (accountError || !account) return jsonResponse({ error: 'account_not_available' }, 404, headers)

      const { data: credential, error: credentialError } = await serviceClient.from('hoyolab_credentials')
        .select('ciphertext,nonce,auth_tag')
        .eq('game_account_id', account.id)
        .eq('user_id', authData.user.id)
        .maybeSingle()
      if (credentialError || !credential) return jsonResponse({ error: 'credentials_not_available' }, 404, headers)

      const decrypt = dependencies.decrypt ?? (async (encrypted: EncryptedCredential) => (await import('./_shared/hoyolabCredentialCrypto.mjs')).decryptHoyolabCredentials(encrypted, env))
      const parsed: unknown = JSON.parse(await decrypt(credential, env))
      if (!isRecord(parsed) || typeof parsed.ltuid_v2 !== 'string' || typeof parsed.ltoken_v2 !== 'string') {
        return jsonResponse({ error: 'credentials_not_available' }, 404, headers)
      }

      const internalRequest = new Request('https://netlify.internal/.netlify/functions/sync-hoyolab', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-scheduled-sync': scheduledSecret },
        body: JSON.stringify({
          uid: account.genshin_uid,
          server_region: account.server_region,
          gameAccountId: account.id,
          scheduler_user_id: authData.user.id,
          cookies: parsed,
        }),
      })
      const syncResponse = await sync(internalRequest)
      const responseBody = await syncResponse.json().catch(() => ({ error: 'sync_failed' }))
      return jsonResponse(isRecord(responseBody) ? responseBody : { error: 'sync_failed' }, syncResponse.status, headers)
    } catch {
      return jsonResponse({ error: 'saved_sync_failed' }, 502, headers)
    }
  }
}

export default createSavedHoyolabSyncHandler()
