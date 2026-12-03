import type { SupabaseClient } from '@supabase/supabase-js'
import { isBuildSnapshotForUid } from '../data/buildHistory'
import type { BuildSnapshot } from '../data/buildHistory'
import type { Database, Json } from '../lib/database.types'
import { supabase } from '../lib/supabaseClient'

type Client = SupabaseClient<Database>
type BuildRow = Database['public']['Tables']['character_build_snapshots']['Row']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function asJson(value: unknown): Json {
  const serialized = JSON.stringify(value)
  if (serialized === undefined) throw new Error('O snapshot de build não pôde ser serializado.')
  return JSON.parse(serialized) as Json
}

function toBuildSnapshot(row: BuildRow, uid: string): BuildSnapshot | undefined {
  if (row.source !== 'enka' || !Number.isSafeInteger(row.genshin_character_id)) return undefined
  const equipment = row.equipment_snapshot
  const attributes = row.attributes_snapshot
  if (!isRecord(equipment) || !isRecord(attributes)) return undefined
  const snapshot = {
    id: row.id,
    uid,
    characterId: String(row.genshin_character_id),
    capturedAt: row.captured_at,
    source: 'enka',
    fingerprint: row.build_hash,
    weapon: equipment.weapon,
    artifacts: equipment.artifacts,
    talents: equipment.talents,
    stats: attributes.stats,
  }
  return isBuildSnapshotForUid(snapshot, uid) ? snapshot : undefined
}

async function findGameAccountId(uid: string, client: Client): Promise<string | undefined> {
  const { data, error } = await client.from('game_accounts').select('id').eq('genshin_uid', uid).maybeSingle()
  if (error) throw new Error('Não foi possível localizar a conta para carregar o histórico de builds.')
  return data?.id
}

export async function loadBuildHistoryFromSupabase(uid: string, client: Client | null = supabase): Promise<BuildSnapshot[]> {
  if (!client) throw new Error('O Supabase não está configurado para carregar o histórico de builds.')
  if (!/^\d{6,12}$/.test(uid)) throw new Error('UID inválido para carregar o histórico de builds.')
  const gameAccountId = await findGameAccountId(uid, client)
  if (!gameAccountId) return []
  const { data, error } = await client.from('character_build_snapshots')
    .select('id,game_account_id,genshin_character_id,source,build_hash,equipment_snapshot,attributes_snapshot,captured_at')
    .eq('game_account_id', gameAccountId)
    .eq('source', 'enka')
    .order('captured_at', { ascending: true })
  if (error || !data) throw new Error('Não foi possível carregar o histórico de builds da nuvem.')
  return data.flatMap((row) => {
    const snapshot = toBuildSnapshot(row, uid)
    return snapshot ? [snapshot] : []
  })
}

export async function saveBuildHistoryToSupabase(uid: string, snapshots: BuildSnapshot[], client: Client | null = supabase): Promise<void> {
  if (!client) throw new Error('O Supabase não está configurado para salvar o histórico de builds.')
  if (!/^\d{6,12}$/.test(uid) || snapshots.some((snapshot) => snapshot.uid !== uid || !isBuildSnapshotForUid(snapshot, uid))) {
    throw new Error('O histórico de builds não corresponde ao UID ativo.')
  }
  const gameAccountId = await findGameAccountId(uid, client)
  if (!gameAccountId) throw new Error('A conta ativa não foi encontrada no Supabase para salvar builds.')

  const rows = snapshots.map((snapshot) => ({
    game_account_id: gameAccountId,
    genshin_character_id: Number(snapshot.characterId),
    source: snapshot.source,
    build_hash: snapshot.fingerprint,
    equipment_snapshot: asJson({ weapon: snapshot.weapon, artifacts: snapshot.artifacts, talents: snapshot.talents }),
    attributes_snapshot: asJson({ stats: snapshot.stats }),
    captured_at: snapshot.capturedAt,
  }))
  if (rows.length) {
    const { error } = await client.from('character_build_snapshots').upsert(rows, {
      onConflict: 'game_account_id,genshin_character_id,source,build_hash',
      ignoreDuplicates: true,
    })
    if (error) throw new Error('O histórico de builds não pôde ser salvo na nuvem.')
  }

  const retainedKeys = new Set(snapshots.map((snapshot) => `${snapshot.characterId}:${snapshot.fingerprint}`))
  const { data: existingRows, error: existingError } = await client.from('character_build_snapshots')
    .select('id,genshin_character_id,build_hash')
    .eq('game_account_id', gameAccountId)
    .eq('source', 'enka')
  if (existingError || !existingRows) throw new Error('Não foi possível verificar o limite do histórico de builds na nuvem.')
  const expiredIds = existingRows
    .filter((row) => !retainedKeys.has(`${row.genshin_character_id}:${row.build_hash}`))
    .map((row) => row.id)
  for (let offset = 0; offset < expiredIds.length; offset += 100) {
    const { error } = await client.from('character_build_snapshots').delete()
      .eq('game_account_id', gameAccountId)
      .in('id', expiredIds.slice(offset, offset + 100))
    if (error) throw new Error('Os snapshots antigos ultrapassando o limite não puderam ser removidos da nuvem.')
  }
}
