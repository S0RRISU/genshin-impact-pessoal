import type { SupabaseClient } from '@supabase/supabase-js'
import type { AkashaCacheRecord, AkashaRanking } from '../data/akashaData'
import { normalizeAkashaCacheRecord } from '../data/akashaData'
import type { AccountWorkspace, CloudHydrationAccount, GameAccount, GameRegion, UidAccountData, WorkspaceHistoryEntry } from '../data/accountWorkspace'
import { emptyWorkspace } from '../data/accountWorkspace'
import type { Database, Json } from '../lib/database.types'
import { supabase } from '../lib/supabaseClient'
import { mapEnkaSnapshot } from './enkaService'
import { readPersistedHoyolab } from './hoyolabCloudSyncService'
import { loadWishArchiveFromSupabase } from './wishCloudService'

type Client = SupabaseClient<Database>
type CloudAccountRow = Database['public']['Tables']['game_accounts']['Row']
type CloudStatusRow = Database['public']['Tables']['integration_status']['Row']
type SourceSnapshotRow = Database['public']['Tables']['account_source_snapshots']['Row']

const REGION_BY_SERVER: Record<string, GameRegion> = {
  os_usa: 'America',
  os_euro: 'Europe',
  os_asia: 'Asia',
  os_cht: 'TW_HK_MO',
  cn_gf01: 'China',
  cn_qd01: 'China',
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function cloudSourceOutcome(value: string): 'success' | 'partial' | 'error' | 'auth_expired' | 'unavailable' | 'imported' | 'pending' {
  if (value === 'partial') return 'partial'
  if (value === 'failed_auth' || value === 'auth_expired') return 'auth_expired'
  if (value === 'failed_upstream' || value === 'failed_timeout' || value === 'unavailable') return 'unavailable'
  if (value === 'succeeded' || value === 'connected') return 'success'
  if (value.startsWith('imported') || value === 'unranked_manual') return 'imported'
  if (value === 'failed') return 'error'
  return 'pending'
}

function accountFromRow(row: CloudAccountRow, statuses: CloudStatusRow[]): GameAccount {
  const sourceStatus: NonNullable<GameAccount['sourceStatus']> = {}
  for (const status of statuses) {
    const source = status.source === 'uigf' ? 'wishes' : status.source
    if (source !== 'enka' && source !== 'hoyolab' && source !== 'wishes') continue
    sourceStatus[source] = {
      outcome: cloudSourceOutcome(status.status),
      at: status.last_attempt_at ?? status.last_success_at ?? status.updated_at,
      ...(status.last_error_code ? { message: status.last_error_code } : {}),
    }
  }
  return {
    id: row.id,
    uid: row.genshin_uid,
    ...(REGION_BY_SERVER[row.server_region] ? { region: REGION_BY_SERVER[row.server_region] } : {}),
    nickname: row.nickname?.trim() ?? '',
    ...(row.adventure_rank !== null ? { adventureRank: row.adventure_rank } : {}),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    sourceStatus,
  }
}

function akashaFromSourceStates(uid: string, lastAttemptAt: string, rows: Array<{ genshin_character_id: number; source_updated_at: string; extra_data_jsonb: Json }>): AkashaCacheRecord | undefined {
  const rankings: AkashaRanking[] = []
  let fetchedAt: string | undefined
  let snapshotStatus: 'available' | 'unranked' | undefined
  for (const row of rows) {
    if (!isRecord(row.extra_data_jsonb) || !Array.isArray(row.extra_data_jsonb.rankings)) continue
    const rawStatus = row.extra_data_jsonb.snapshotStatus
    if (rawStatus !== 'available' && rawStatus !== 'unranked') continue
    snapshotStatus ??= rawStatus
    if (snapshotStatus !== rawStatus) continue
    fetchedAt = !fetchedAt || row.source_updated_at > fetchedAt ? row.source_updated_at : fetchedAt
    for (const item of row.extra_data_jsonb.rankings) {
      if (!isRecord(item) || !Number.isSafeInteger(item.characterId) || typeof item.leaderboard !== 'string') continue
      rankings.push(item as unknown as AkashaRanking)
    }
  }
  if (!snapshotStatus || !fetchedAt) return undefined
  return normalizeAkashaCacheRecord({
    uid,
    lastAttemptAt,
    fetchStatus: 'success',
    snapshot: { uid, fetchedAt, status: snapshotStatus, rankings },
  })
}

async function loadAccountData(client: Client, row: CloudAccountRow, statuses: CloudStatusRow[]): Promise<UidAccountData> {
  const data: UidAccountData = {}
  const { data: snapshots, error: snapshotError } = await client.from('account_source_snapshots')
    .select('game_account_id,source,payload_jsonb,fetched_at,expires_at,updated_at')
    .eq('game_account_id', row.id)
  if (snapshotError || !snapshots) throw new Error('Não foi possível carregar os snapshots da nuvem sob RLS.')

  const enka = (snapshots as SourceSnapshotRow[]).find((snapshot) => snapshot.source === 'enka')
  if (enka) {
    if (!enka.expires_at) throw new Error('O snapshot Enka da nuvem está sem uma validade verificável.')
    const preview = await mapEnkaSnapshot(row.genshin_uid, enka.payload_jsonb, enka.fetched_at, enka.expires_at)
    data.enka = preview.account
  }

  const akashaRow = (snapshots as SourceSnapshotRow[]).find((snapshot) => snapshot.source === 'akasha')
  const statusRows = statuses.filter((status) => status.game_account_id === row.id)
  const akashaStatus = statusRows.find((status) => status.source === 'akasha')
  const cloudAkasha = akashaRow ? normalizeAkashaCacheRecord(akashaRow.payload_jsonb) : undefined
  const [akashaStatesResult, charactersResult] = await Promise.all([
    client.from('character_source_states').select('character_id,source_updated_at,extra_data_jsonb')
      .eq('game_account_id', row.id).eq('source', 'akasha'),
    client.from('characters').select('id,genshin_character_id').eq('game_account_id', row.id),
  ])
  if (akashaStatesResult.error || charactersResult.error || !akashaStatesResult.data || !charactersResult.data) {
    throw new Error('Não foi possível carregar os rankings Akasha sob RLS.')
  }
  const gameIdByCharacter = new Map(charactersResult.data.map((character) => [character.id, character.genshin_character_id]))
  const fallbackStates = akashaStatesResult.data.flatMap((state) => {
    const characterId = gameIdByCharacter.get(state.character_id)
    return characterId === undefined ? [] : [{
      genshin_character_id: characterId,
      source_updated_at: state.source_updated_at,
      extra_data_jsonb: state.extra_data_jsonb,
    }]
  })
  const legacyAkasha = akashaStatus?.last_attempt_at
    ? akashaFromSourceStates(row.genshin_uid, akashaStatus.last_attempt_at, fallbackStates)
    : undefined
  const akasha = cloudAkasha?.uid === row.genshin_uid ? cloudAkasha : legacyAkasha
  if (akasha) data.akasha = akasha

  const hoyolabStatus = statusRows.find((status) => status.source === 'hoyolab')
  if (hoyolabStatus?.last_success_at) {
    const hoyolabData = await readPersistedHoyolab(client, row.genshin_uid, row.id)
    data.hoyolab = {
      data: hoyolabData,
      provenance: {
        source: 'hoyolab',
        sourceLabel: 'HoYoLAB · Supabase',
        importedAt: hoyolabStatus.last_success_at,
        lastUpdated: hoyolabStatus.last_success_at,
        uid: row.genshin_uid,
      },
    }
  }

  const wishes = await loadWishArchiveFromSupabase(row.genshin_uid, { client })
  if (wishes) data.wishes = wishes
  return data
}

export async function loadCloudWorkspace(userId: string, client: Client | null = supabase): Promise<AccountWorkspace> {
  if (!client) throw new Error('A nuvem Supabase não está configurada neste ambiente.')
  if (!userId) throw new Error('Não há uma sessão autenticada para hidratar.')
  const { data: rows, error: accountError } = await client.from('game_accounts')
    .select('id,user_id,genshin_uid,server_region,nickname,adventure_rank,is_primary,verification_status,created_at,updated_at')
    .eq('user_id', userId)
    .order('is_primary', { ascending: false })
    .order('created_at', { ascending: true })
  if (accountError || !rows) throw new Error('Não foi possível carregar as contas da nuvem sob RLS.')

  const statusResult = rows.length
    ? await client.from('integration_status').select('*').in('game_account_id', rows.map((row) => row.id))
    : { data: [], error: null }
  if (statusResult.error || !statusResult.data) throw new Error('Não foi possível carregar os estados das integrações sob RLS.')
  const statuses = statusResult.data as CloudStatusRow[]
  const accounts: CloudHydrationAccount[] = rows.map((row) => ({
    account: accountFromRow(row, statuses.filter((status) => status.game_account_id === row.id)),
    isPrimary: row.is_primary,
  }))
  const dataEntries = await Promise.all(rows.map(async (row) => [row.genshin_uid, await loadAccountData(client, row, statuses)] as const))
  const workspace = emptyWorkspace()
  workspace.accounts = accounts.map(({ account }) => account)
  workspace.activeUid = accounts.find(({ isPrimary }) => isPrimary)?.account.uid ?? accounts[0]?.account.uid
  workspace.dataByUid = Object.fromEntries(dataEntries)
  workspace.history = statuses.flatMap((status): WorkspaceHistoryEntry[] => {
    const source = status.source === 'uigf' ? 'wishes' : status.source
    if (source !== 'enka' && source !== 'hoyolab' && source !== 'wishes') return []
    const outcome = cloudSourceOutcome(status.status)
    if (outcome === 'pending') return []
    const uid = rows.find((row) => row.id === status.game_account_id)?.genshin_uid
    if (!uid) return []
    return [{
      uid,
      source,
      at: status.last_attempt_at ?? status.last_success_at ?? status.updated_at,
      outcome,
      ...(status.last_error_code ? { message: status.last_error_code } : {}),
    }]
  }).sort((left, right) => right.at.localeCompare(left.at)).slice(0, 100)
  return workspace
}
