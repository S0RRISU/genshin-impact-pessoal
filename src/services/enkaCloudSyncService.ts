import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json } from '../lib/database.types'
import { supabase } from '../lib/supabaseClient'
import type { EnkaPreview } from './enkaService'

type Client = SupabaseClient<Database>

function asJson(value: unknown): Json {
  const serialized = JSON.stringify(value)
  if (serialized === undefined) throw new Error('O snapshot Enka não pôde ser serializado.')
  return JSON.parse(serialized) as Json
}

export async function persistEnkaSnapshotToSupabase(
  uid: string,
  preview: EnkaPreview,
  client: Client | null = supabase,
): Promise<boolean> {
  if (!client) return false
  if (preview.account.uid !== uid || !/^\d{9}$/.test(uid) || !preview.account.rawSourcePayload
    || !Number.isFinite(Date.parse(preview.fetchedAt)) || !Number.isFinite(Date.parse(preview.expiresAt))) {
    throw new Error('O snapshot Enka não corresponde à conta ou está sem validade verificável.')
  }
  const { data: auth, error: authError } = await client.auth.getUser()
  if (authError) throw new Error('Não foi possível validar a sessão Supabase para salvar o showcase.')
  if (!auth.user) return false
  const { data: account, error: accountError } = await client.from('game_accounts')
    .select('id').eq('user_id', auth.user.id).eq('genshin_uid', uid).maybeSingle()
  if (accountError) throw new Error('Não foi possível localizar a conta Enka no Supabase.')
  if (!account) return false
  const { error: snapshotError } = await client.from('account_source_snapshots').upsert({
    game_account_id: account.id,
    source: 'enka',
    payload_jsonb: asJson(preview.account.rawSourcePayload),
    fetched_at: preview.fetchedAt,
    expires_at: preview.expiresAt,
    updated_at: preview.fetchedAt,
  }, { onConflict: 'game_account_id,source' })
  if (snapshotError) throw new Error('O showcase Enka foi consultado, mas não pôde ser salvo na nuvem.')
  const { error: statusError } = await client.from('integration_status').upsert({
    game_account_id: account.id,
    source: 'enka',
    status: 'succeeded',
    last_attempt_at: preview.fetchedAt,
    last_success_at: preview.fetchedAt,
    last_error_code: null,
    metadata: { expiresAt: preview.expiresAt, ttlSeconds: preview.ttlSeconds } as Json,
  }, { onConflict: 'game_account_id,source' })
  if (statusError) throw new Error('O showcase foi salvo, mas o status Enka não pôde ser atualizado.')
  return true
}
