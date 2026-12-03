import type { ImportedAccountCharacter } from '../data/accountData'
import type { ImportedAkashaSnapshot } from './akashaService'
import type { Database, Json } from '../lib/database.types'
import { supabase } from '../lib/supabaseClient'

type CloudClient = NonNullable<typeof supabase>
type CharacterInsert = Database['public']['Tables']['characters']['Insert']
type SourceStateInsert = Database['public']['Tables']['character_source_states']['Insert']
type StatusInsert = Database['public']['Tables']['integration_status']['Insert']

export type AkashaCloudPersistence = { synced: boolean; sourceStates: number; reason?: string }

/** Writes only Akasha source rows with the current user's RLS session. */
export async function persistAkashaSnapshotToSupabase(
  uid: string,
  snapshot: ImportedAkashaSnapshot,
  characters: ImportedAccountCharacter[],
  client: CloudClient | null = supabase,
  now = new Date().toISOString(),
): Promise<AkashaCloudPersistence> {
  if (!client) return { synced: false, sourceStates: 0, reason: 'Supabase não está configurado neste ambiente; os dados foram salvos localmente.' }
  if (snapshot.uid !== uid || !/^\d{9}$/.test(uid)) throw new Error('O UID do snapshot não corresponde à conta ativa.')
  const { data: auth, error: authError } = await client.auth.getUser()
  if (authError) throw new Error(`Não foi possível validar a sessão Supabase: ${authError.message}`)
  if (!auth.user) return { synced: false, sourceStates: 0, reason: 'Entre na conta TEYVAT NEXUS para enviar este snapshot à nuvem.' }

  const { data: account, error: accountError } = await client.from('game_accounts')
    .select('id').eq('user_id', auth.user.id).eq('genshin_uid', uid).maybeSingle()
  if (accountError) throw new Error(`Não foi possível localizar a conta Supabase: ${accountError.message}`)
  if (!account) return { synced: false, sourceStates: 0, reason: 'Esta conta de jogo ainda não foi migrada para o Supabase; o snapshot permanece salvo localmente.' }

  const characterByGameId = new Map<string, ImportedAccountCharacter>()
  const rankingCharacterIds = new Set(snapshot.rankings.map((ranking) => String(ranking.characterId)))
  for (const character of characters) {
    if (!/^\d+$/.test(character.id) || !Number.isSafeInteger(Number(character.id)) || Number(character.id) <= 0 || !character.name.trim()) continue
    const id = String(Number(character.id))
    if (rankingCharacterIds.has(id)) characterByGameId.set(id, character)
  }
  const characterRows: CharacterInsert[] = [...characterByGameId].map(([id, character]) => ({
    game_account_id: account.id,
    genshin_character_id: Number(id),
    name: character.name,
    ...(character.element ? { element: character.element } : {}),
    ...(character.rarity !== undefined ? { rarity: character.rarity } : {}),
  }))
  if (characterRows.length) {
    const { error } = await client.from('characters').upsert(characterRows, { onConflict: 'game_account_id,genshin_character_id' })
    if (error) throw new Error(`Não foi possível preparar os personagens da conta: ${error.message}`)
  }
  const { data: savedCharacters, error: readCharactersError } = await client.from('characters')
    .select('id,genshin_character_id').eq('game_account_id', account.id)
  if (readCharactersError) throw new Error(`Não foi possível localizar personagens no Supabase: ${readCharactersError.message}`)
  const cloudCharacterIds = new Map((savedCharacters ?? []).map((row) => [String(row.genshin_character_id), row.id]))
  const grouped = new Map<number, typeof snapshot.rankings>()
  for (const ranking of snapshot.rankings) grouped.set(ranking.characterId, [...(grouped.get(ranking.characterId) ?? []), ranking])
  const sourceTimestamp = snapshot.fetchedAt && Number.isFinite(Date.parse(snapshot.fetchedAt)) ? snapshot.fetchedAt : now
  const sourceRows: SourceStateInsert[] = [...grouped].flatMap(([gameCharacterId, rankings]) => {
    const characterId = cloudCharacterIds.get(String(gameCharacterId))
    if (!characterId) return []
    return [{
      character_id: characterId,
      game_account_id: account.id,
      source: 'akasha',
      availability_status: 'available',
      equipment_jsonb: {} as Json,
      attributes_jsonb: {} as Json,
      extra_data_jsonb: { rankings, snapshotStatus: snapshot.status, importMethod: 'manual_json' } as Json,
      source_updated_at: sourceTimestamp,
    }]
  })
  if (sourceRows.length) {
    const { error } = await client.from('character_source_states').upsert(sourceRows, { onConflict: 'character_id,source' })
    if (error) throw new Error(`Os rankings foram importados localmente, mas a gravação Akasha na nuvem falhou: ${error.message}`)
  }
  const status: StatusInsert = {
    game_account_id: account.id,
    source: 'akasha',
    status: snapshot.status === 'available' ? 'imported_manual' : 'unranked_manual',
    last_attempt_at: now,
    last_success_at: now,
    last_error_code: null,
    metadata: { importMethod: 'manual_json', snapshotFetchedAt: sourceTimestamp, snapshotStatus: snapshot.status, rankingCount: snapshot.rankings.length, unmappedCharacterCount: grouped.size - sourceRows.length } as Json,
  }
  const { error: statusError } = await client.from('integration_status').upsert(status, { onConflict: 'game_account_id,source' })
  if (statusError) throw new Error(`Os rankings foram importados localmente, mas o status Akasha na nuvem falhou: ${statusError.message}`)
  const unmapped = grouped.size - sourceRows.length
  return {
    synced: true,
    sourceStates: sourceRows.length,
    ...(unmapped ? { reason: `${unmapped} personagem(ns) sem correspondência no catálogo local não tiveram estado individual enviado.` } : {}),
  }
}
