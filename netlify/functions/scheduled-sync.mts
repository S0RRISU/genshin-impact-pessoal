import { createClient } from '@supabase/supabase-js'
import type { Database } from '../../src/lib/database.types.js'
import { decryptHoyolabCredentials } from './_shared/hoyolabCredentialCrypto.mjs'
import { createHoyolabSyncHandler } from './sync-hoyolab.mjs'

type Client = ReturnType<typeof createClient<Database>>
type Account = { id: string; user_id: string; genshin_uid: string; server_region: string }
type Credential = { game_account_id: string; user_id: string; ciphertext: string; nonce: string; auth_tag: string }
type IntegrationStatus = { game_account_id: string; source: string; last_success_at: string | null; last_attempt_at: string | null }
type Snapshot = { game_account_id: string; source: string; expires_at: string | null }

const ACCOUNT_BATCH_LIMIT = 8
const HOYOLAB_REFRESH_MS = 24 * 60 * 60 * 1000
const ENKA_RETRY_MS = 6 * 60 * 60 * 1000
const USER_AGENT = 'TEYVAT-NEXUS-Background-Sync/1.0'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

function toJson(value: unknown): Database['public']['Tables']['account_source_snapshots']['Insert']['payload_jsonb'] {
  const serialized = JSON.stringify(value)
  if (serialized === undefined) throw new Error('invalid_json')
  return JSON.parse(serialized) as Database['public']['Tables']['account_source_snapshots']['Insert']['payload_jsonb']
}

function isValidUpstreamEnka(value: unknown): value is Record<string, unknown> {
  return isRecord(value) && isRecord(value.playerInfo)
    && (value.avatarInfoList === undefined || Array.isArray(value.avatarInfoList))
    && typeof value.ttl === 'number' && Number.isFinite(value.ttl) && value.ttl >= 0
}

function dueHoyolab(
  accountId: string,
  statuses: Map<string, IntegrationStatus>,
  now: number,
): boolean {
  const status = statuses.get(`${accountId}:hoyolab`)
  const reference = status?.last_attempt_at ?? status?.last_success_at
  return !reference || !Number.isFinite(Date.parse(reference)) || now - Date.parse(reference) >= HOYOLAB_REFRESH_MS
}

async function fetchEnkaSnapshot(
  client: Client,
  account: Account,
  fetcher: typeof fetch,
  now: number,
): Promise<boolean> {
  let response: Response
  try {
    response = await fetcher(`https://enka.network/api/uid/${encodeURIComponent(account.genshin_uid)}/`, {
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(10_000),
    })
  } catch {
    await client.from('integration_status').upsert({
      game_account_id: account.id, source: 'enka', status: 'failed_upstream',
      last_attempt_at: new Date(now).toISOString(), last_error_code: 'ENKA_NETWORK_ERROR',
      metadata: {},
    }, { onConflict: 'game_account_id,source' })
    return false
  }

  const payload: unknown = await response.json().catch(() => undefined)
  if (!response.ok || !isValidUpstreamEnka(payload)) {
    const code = response.status === 429 ? 'ENKA_RATE_LIMIT' : !response.ok ? `ENKA_HTTP_${response.status}` : 'ENKA_INVALID_RESPONSE'
    await client.from('integration_status').upsert({
      game_account_id: account.id, source: 'enka', status: 'failed_upstream',
      last_attempt_at: new Date(now).toISOString(), last_error_code: code,
      metadata: {},
    }, { onConflict: 'game_account_id,source' })
    return false
  }

  const fetchedAt = new Date(now).toISOString()
  const expiresAt = new Date(now + Math.floor(payload.ttl as number) * 1000).toISOString()
  const { error: snapshotError } = await client.from('account_source_snapshots').upsert({
    game_account_id: account.id, source: 'enka', payload_jsonb: toJson(payload),
    fetched_at: fetchedAt, expires_at: expiresAt, updated_at: fetchedAt,
  }, { onConflict: 'game_account_id,source' })
  if (snapshotError) return false

  const playerInfo = payload.playerInfo as Record<string, unknown>
  const { error: accountError } = await client.from('game_accounts').update({
    ...(typeof playerInfo.nickname === 'string' && playerInfo.nickname !== '???' ? { nickname: playerInfo.nickname } : {}),
    ...(typeof playerInfo.level === 'number' && Number.isInteger(playerInfo.level) ? { adventure_rank: playerInfo.level } : {}),
    updated_at: fetchedAt,
  }).eq('id', account.id).eq('user_id', account.user_id)
  if (accountError) return false

  const { error: statusError } = await client.from('integration_status').upsert({
    game_account_id: account.id, source: 'enka', status: 'succeeded',
    last_attempt_at: fetchedAt, last_success_at: fetchedAt, last_error_code: null,
    metadata: { expiresAt, ttlSeconds: Math.floor(payload.ttl as number) },
  }, { onConflict: 'game_account_id,source' })
  return !statusError
}

async function loadAll<T>(query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += 500) {
    const { data, error } = await query(from, from + 499)
    if (error || !data) throw new Error('scheduled_query_failed')
    rows.push(...data)
    if (data.length < 500) return rows
  }
}

export function createScheduledSyncHandler(dependencies: {
  env?: Record<string, string | undefined>
  fetch?: typeof fetch
  now?: () => number
  createClient?: (url: string, key: string, options: Parameters<typeof createClient<Database>>[2]) => Client
} = {}) {
  const env = dependencies.env ?? process.env
  const fetcher = dependencies.fetch ?? fetch
  const now = dependencies.now ?? Date.now
  const makeClient = dependencies.createClient ?? ((url, key, options) => createClient<Database>(url, key, options))

  return async (_request: Request): Promise<Response> => {
    void _request
    const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL
    const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY
    const scheduleSecret = env.SCHEDULED_SYNC_SECRET
    if (!url || !serviceKey || !scheduleSecret || !env.HOYO_CREDENTIALS_ENCRYPTION_KEY) {
      return jsonResponse({ error: 'scheduled_sync_not_configured' }, 503)
    }

    try {
      const client = makeClient(url, serviceKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        global: { fetch: fetcher },
      })
      const [accounts, credentials, statuses, snapshots] = await Promise.all([
        loadAll((from, to) => client.from('game_accounts').select('id,user_id,genshin_uid,server_region').order('created_at').range(from, to)),
        loadAll((from, to) => client.from('hoyolab_credentials').select('game_account_id,user_id,ciphertext,nonce,auth_tag').range(from, to)),
        loadAll((from, to) => client.from('integration_status').select('game_account_id,source,last_success_at,last_attempt_at').in('source', ['enka', 'hoyolab']).range(from, to)),
        loadAll((from, to) => client.from('account_source_snapshots').select('game_account_id,source,expires_at').eq('source', 'enka').range(from, to)),
      ])
      const statusByKey = new Map((statuses as IntegrationStatus[]).map((status) => [`${status.game_account_id}:${status.source}`, status]))
      const snapshotByAccount = new Map((snapshots as Snapshot[]).map((snapshot) => [snapshot.game_account_id, snapshot]))
      const credentialByAccount = new Map((credentials as Credential[]).map((credential) => [credential.game_account_id, credential]))
      const currentTime = now()
      const candidates = (accounts as Account[]).map((account) => ({
        account,
        enkaDue: (() => {
          const snapshot = snapshotByAccount.get(account.id)
          const status = statusByKey.get(`${account.id}:enka`)
          const lastAttempt = status?.last_attempt_at ? Date.parse(status.last_attempt_at) : Number.NaN
          const expired = !snapshot?.expires_at || !Number.isFinite(Date.parse(snapshot.expires_at)) || Date.parse(snapshot.expires_at) <= currentTime
          const retryReady = !Number.isFinite(lastAttempt) || currentTime - lastAttempt >= ENKA_RETRY_MS
          return expired && retryReady
        })(),
        hoyolabDue: Boolean(credentialByAccount.has(account.id)) && dueHoyolab(account.id, statusByKey, currentTime),
      })).filter((item) => item.enkaDue || item.hoyolabDue)
        .sort((left, right) => {
          const oldestDueAttempt = (accountId: string, enkaDue: boolean, hoyolabDue: boolean) => {
            const attempts = [
              ...(enkaDue ? [statusByKey.get(`${accountId}:enka`)?.last_attempt_at] : []),
              ...(hoyolabDue ? [statusByKey.get(`${accountId}:hoyolab`)?.last_attempt_at] : []),
            ].map((value) => value ? Date.parse(value) : Number.NaN).filter(Number.isFinite)
            return attempts.length ? Math.min(...attempts) : 0
          }
          return oldestDueAttempt(left.account.id, left.enkaDue, left.hoyolabDue)
            - oldestDueAttempt(right.account.id, right.enkaDue, right.hoyolabDue)
        }).slice(0, ACCOUNT_BATCH_LIMIT)

      const syncHoyolab = createHoyolabSyncHandler({ env, fetch: fetcher })
      let enkaUpdated = 0
      let hoyolabAttempted = 0
      for (const candidate of candidates) {
        if (candidate.enkaDue && await fetchEnkaSnapshot(client, candidate.account, fetcher, now())) enkaUpdated += 1
        if (!candidate.hoyolabDue) continue
        const credential = credentialByAccount.get(candidate.account.id)
        if (!credential) continue
        try {
          const parsed: unknown = JSON.parse(decryptHoyolabCredentials(credential, env))
          if (!isRecord(parsed) || typeof parsed.ltuid_v2 !== 'string' || typeof parsed.ltoken_v2 !== 'string') continue
          const request = new Request('https://netlify.internal/.netlify/functions/sync-hoyolab', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-scheduled-sync': scheduleSecret },
            body: JSON.stringify({
              uid: candidate.account.genshin_uid,
              server_region: candidate.account.server_region,
              gameAccountId: candidate.account.id,
              scheduler_user_id: candidate.account.user_id,
              cookies: parsed,
            }),
          })
          await syncHoyolab(request)
          hoyolabAttempted += 1
        } catch {
          hoyolabAttempted += 1
        }
      }
      return jsonResponse({ processed: candidates.length, enkaUpdated, hoyolabAttempted })
    } catch {
      return jsonResponse({ error: 'scheduled_sync_failed' }, 502)
    }
  }
}

export const config = { schedule: '0 */6 * * *' }
export default createScheduledSyncHandler()
