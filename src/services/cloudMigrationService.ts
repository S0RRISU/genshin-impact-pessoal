import type { SupabaseClient } from '@supabase/supabase-js'
import type { AccountWorkspace, UidAccountData } from '../data/accountWorkspace'
import { createWorkspaceBackup, LEGACY_ACCOUNT_STORAGE_KEY, LEGACY_HISTORY_STORAGE_KEY, migrateLegacyWorkspace, parseWorkspace, WORKSPACE_STORAGE_KEY } from '../data/accountWorkspace'
import type { WishRecord } from '../data/accountData'
import { readBuildHistory } from '../data/buildHistory'
import type { BuildSnapshot } from '../data/buildHistory'
import type { Database, Json } from '../lib/database.types'
import { supabase } from '../lib/supabaseClient'

export type CloudMigrationProgress = { phase: string; completed: number; total: number }
export type CloudMigrationCounts = {
  account: number
  characters: number
  skippedCharacters: number
  sourceStates: number
  snapshots: number
  accountRecords: number
  wishRecords: number
  skippedWishRecords: number
  integrationStatuses: number
}

export type LocalAccountSummary = {
  characters: number
  wishes: number
  snapshots: number
  explorations: number
  abyssRecords: number
  statistics: number
}

type CloudClient = SupabaseClient<Database>
type CharacterRow = Database['public']['Tables']['characters']['Insert']
type SourceStateRow = Database['public']['Tables']['character_source_states']['Insert']
type SnapshotRow = Database['public']['Tables']['character_build_snapshots']['Insert']
type AccountRecordRow = Database['public']['Tables']['account_records']['Insert']
type WishRow = Database['public']['Tables']['wish_records']['Insert']
type StatusRow = Database['public']['Tables']['integration_status']['Insert']
type RecordValue = Record<string, unknown>

const SENSITIVE_KEY = /(cookie|token|authorization|credentialblob|ltuid|ltoken|password|secret|service.?role)/i
const CHARACTER_ID = /^\d{1,12}$/

function isRecord(value: unknown): value is RecordValue {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function assertNoSensitiveData(value: unknown): void {
  if (Array.isArray(value)) {
    value.forEach(assertNoSensitiveData)
    return
  }
  if (!isRecord(value)) return
  for (const [key, child] of Object.entries(value)) {
    if (SENSITIVE_KEY.test(key)) throw new Error('Foram encontrados campos sensíveis nos dados locais. A migração foi interrompida sem enviar dados.')
    assertNoSensitiveData(child)
  }
}

function asJson(value: unknown): Json {
  assertNoSensitiveData(value)
  const serialized = JSON.stringify(value)
  if (serialized === undefined) throw new Error('Um dado local não pôde ser convertido para JSON.')
  return JSON.parse(serialized) as Json
}

function validTimestamp(...values: (string | undefined)[]): string | undefined {
  return values.find((value) => typeof value === 'string' && value.trim() && Number.isFinite(Date.parse(value)))
}

function idFrom(value: unknown): string | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined
  const id = String(value)
  return CHARACTER_ID.test(id) && Number(id) > 0 ? String(Number(id)) : undefined
}

function rowsFrom(value: unknown): RecordValue[] {
  if (Array.isArray(value)) return value.filter(isRecord)
  if (!isRecord(value)) return []
  for (const key of ['list', 'characters', 'avatars']) {
    if (Array.isArray(value[key])) return (value[key] as unknown[]).filter(isRecord)
  }
  return []
}

function localBuildSnapshots(uid: string, storage: Pick<Storage, 'getItem'>): BuildSnapshot[] {
  const result = readBuildHistory(storage, uid)
  if (!result.ok) throw new Error('Não foi possível ler o histórico local de builds. Nenhum dado foi enviado.')
  return result.snapshots
}

function allLocalBuildSnapshots(workspace: AccountWorkspace, storage: Pick<Storage, 'getItem'>): Record<string, BuildSnapshot[]> {
  const uids = new Set([...workspace.accounts.map((account) => account.uid), ...Object.keys(workspace.dataByUid)])
  return Object.fromEntries([...uids].filter((uid) => /^\d{6,12}$/.test(uid)).map((uid) => [uid, localBuildSnapshots(uid, storage)]))
}

function regionFromUid(uid: string): string {
  const regions: Record<string, string> = { '6': 'os_usa', '7': 'os_euro', '8': 'os_asia', '9': 'os_cht' }
  const region = regions[uid[0]]
  if (!region) throw new Error('Não foi possível identificar a região pelo prefixo deste UID. Nenhum dado foi enviado.')
  return region
}

function localCharacterRows(data: UidAccountData, uid: string): { rows: CharacterRow[]; skipped: number } {
  const candidates = new Map<string, { name?: string; element?: string; rarity?: number }>()
  const add = (idValue: unknown, nameValue: unknown, elementValue?: unknown, rarityValue?: unknown) => {
    const id = idFrom(idValue)
    if (!id) return
    const current = candidates.get(id) ?? {}
    const name = typeof nameValue === 'string' && nameValue.trim() && nameValue !== `Personagem ${id}` ? nameValue.trim() : current.name
    const element = typeof elementValue === 'string' && elementValue.trim() ? elementValue : current.element
    const rarity = typeof rarityValue === 'number' && Number.isFinite(rarityValue) ? rarityValue : current.rarity
    candidates.set(id, { name, element, rarity })
  }

  for (const character of data.enka?.characters ?? []) {
    if (character.provenance.uid && character.provenance.uid !== uid) continue
    add(character.id.split('-')[0], character.name, character.element, character.rarity)
  }
  for (const raw of rowsFrom(data.hoyolab?.data.characters)) {
    const provenanceUid = data.hoyolab?.provenance.uid
    if (provenanceUid && provenanceUid !== uid) continue
    add(raw.id ?? raw.characterId ?? raw.avatar_id, raw.name, raw.element, raw.rarity)
  }

  const rows: CharacterRow[] = []
  let skipped = 0
  for (const [id, character] of candidates) {
    if (!character.name) {
      skipped += 1
      continue
    }
    rows.push({ game_account_id: '', genshin_character_id: Number(id), name: character.name, ...(character.element ? { element: character.element } : {}), ...(character.rarity !== undefined ? { rarity: character.rarity } : {}) })
  }
  return { rows, skipped }
}

function sourceCharacterRows(value: unknown, uid: string, fallbackTimestamp: string | undefined): { id: string; data: RecordValue; timestamp?: string }[] {
  return rowsFrom(value).flatMap((row) => {
    const id = idFrom(row.id ?? row.characterId ?? row.avatar_id)
    if (!id) return []
    const provenance = isRecord(row.provenance) ? row.provenance : undefined
    if (typeof provenance?.uid === 'string' && provenance.uid !== uid) return []
    return [{ id, data: row, timestamp: validTimestamp(typeof provenance?.lastUpdated === 'string' ? provenance.lastUpdated : undefined, typeof provenance?.importedAt === 'string' ? provenance.importedAt : undefined, fallbackTimestamp) }]
  })
}

function makeSourceState(
  characterId: string,
  gameAccountId: string,
  source: 'hoyolab' | 'enka' | 'akasha',
  raw: RecordValue,
  timestamp: string | undefined,
): SourceStateRow | undefined {
  if (!timestamp) return undefined
  const equipment: RecordValue = {}
  if (raw.weapon !== undefined) equipment.weapon = raw.weapon
  if (raw.baseWeapon !== undefined) equipment.baseWeapon = raw.baseWeapon
  if (raw.artifacts !== undefined) equipment.artifacts = raw.artifacts
  if (raw.equipment !== undefined) equipment.equipment = raw.equipment
  const attributes = isRecord(raw.stats) ? raw.stats : isRecord(raw.attributes) ? raw.attributes : {}
  return {
    character_id: characterId,
    game_account_id: gameAccountId,
    source,
    availability_status: 'available',
    ...(typeof raw.level === 'number' ? { level: raw.level } : {}),
    ...(typeof raw.constellation === 'number' ? { constellation: raw.constellation } : {}),
    ...(typeof raw.friendship === 'number' ? { friendship_level: raw.friendship } : {}),
    equipment_jsonb: asJson(equipment),
    attributes_jsonb: asJson(attributes),
    extra_data_jsonb: asJson(raw),
    source_updated_at: timestamp,
  }
}

function asItemType(record: WishRecord): string | undefined {
  if (record.itemType?.trim()) return record.itemType
  const metadata = record.sourceMetadata
  const type = metadata?.item_type ?? metadata?.itemType
  return typeof type === 'string' && type.trim() ? type : undefined
}

function wishRow(uid: string, gameAccountId: string, record: WishRecord): WishRow | undefined {
  if (record.provenance.uid && record.provenance.uid !== uid) return undefined
  const rarity = record.rarity
  const pulledAt = validTimestamp(record.time)
  const itemType = asItemType(record)
  const uigfWishId = record.uigfWishId?.trim() ?? ((record.provenance.source === 'uigf' || record.provenance.source === 'json') && /^\d{1,19}$/.test(record.id.trim()) ? record.id.trim() : undefined)
  if (!uigfWishId || !record.name.trim() || /^id\s+/i.test(record.name) || !record.gachaType.trim() || !itemType || rarity === null || !Number.isInteger(rarity) || !pulledAt) return undefined
  const pity = typeof record.pity === 'number' && Number.isInteger(record.pity) ? record.pity : undefined
  return {
    game_account_id: gameAccountId,
    uigf_wish_id: uigfWishId,
    gacha_type: record.gachaType,
    item_name: record.name,
    item_type: itemType,
    rank_type: rarity,
    ...(pity !== undefined ? { pity_count: pity } : {}),
    pulled_at: pulledAt,
  }
}

function integrationStatus(gameAccountId: string, source: StatusRow['source'], timestamp: string, metadata: RecordValue): StatusRow {
  return { game_account_id: gameAccountId, source, status: 'migrated_local', last_attempt_at: timestamp, last_success_at: timestamp, metadata: asJson(metadata) }
}

export function getLocalAccountSummary(uid: string, workspace: AccountWorkspace, storage: Pick<Storage, 'getItem'> = window.localStorage): LocalAccountSummary {
  if (!workspace.accounts.some((account) => account.uid === uid)) return { characters: 0, wishes: 0, snapshots: 0, explorations: 0, abyssRecords: 0, statistics: 0 }
  const data = workspace.dataByUid[uid] ?? {}
  const characters = localCharacterRows(data, uid).rows.length
  const hoyolab = data.hoyolab?.data
  return {
    characters,
    wishes: data.wishes?.records.length ?? 0,
    snapshots: localBuildSnapshots(uid, storage).length,
    explorations: Array.isArray(hoyolab?.explorations) ? hoyolab.explorations.length : 0,
    abyssRecords: hoyolab?.abyss === undefined || hoyolab.abyss === null ? 0 : 1,
    statistics: hoyolab?.statistics == null && hoyolab?.stats == null ? 0 : 1,
  }
}

export function exportLocalBackupJson(
  workspace: AccountWorkspace,
  storage: Pick<Storage, 'getItem'> = window.localStorage,
): string {
  const backup = {
    format: 'teyvat-nexus-local-backup',
    formatVersion: 1,
    exportedAt: new Date().toISOString(),
    workspace: createWorkspaceBackup(workspace),
    buildSnapshotsByUid: allLocalBuildSnapshots(workspace, storage),
  }
  const serialized = JSON.stringify(backup, null, 2)
  const blob = new Blob([serialized], { type: 'application/json' })
  const objectUrl = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download = `teyvat-nexus-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`
  anchor.click()
  URL.revokeObjectURL(objectUrl)
  return serialized
}

export async function migrateLocalAccountToSupabase(
  uid: string,
  workspace: AccountWorkspace,
  options: { client?: CloudClient; storage?: Pick<Storage, 'getItem'>; onProgress?: (progress: CloudMigrationProgress) => void } = {},
): Promise<CloudMigrationCounts> {
  const client = options.client ?? supabase
  if (!client) throw new Error('A configuração do Supabase não está ativa neste ambiente.')
  if (!/^\d{6,12}$/.test(uid)) throw new Error('UID inválido para migração.')
  const account = workspace.accounts.find((item) => item.uid === uid)
  if (!account) throw new Error('Selecione uma conta local cadastrada antes de migrar.')
  const data = workspace.dataByUid[uid] ?? {}
  assertNoSensitiveData(data)
  const storage = options.storage ?? window.localStorage
  const snapshots = localBuildSnapshots(uid, storage)
  const { data: authData, error: authError } = await client.auth.getUser()
  if (authError || !authData.user) throw new Error('Entre na sua conta Supabase antes de iniciar a migração.')
  const userId = authData.user.id
  const counts: CloudMigrationCounts = { account: 0, characters: 0, skippedCharacters: 0, sourceStates: 0, snapshots: 0, accountRecords: 0, wishRecords: 0, skippedWishRecords: 0, integrationStatuses: 0 }
  const notify = options.onProgress ?? (() => undefined)
  const update = (phase: string, completed: number, total: number) => notify({ phase, completed, total })
  update('Conta', 0, 7)

  const accountUpsert: Database['public']['Tables']['game_accounts']['Insert'] = {
    user_id: userId,
    genshin_uid: uid,
    server_region: regionFromUid(uid),
    nickname: account.nickname,
    ...(data.enka?.adventureRank !== undefined ? { adventure_rank: data.enka.adventureRank } : {}),
  }
  const { data: accountResult, error: accountError } = await client.from('game_accounts').upsert(accountUpsert, { onConflict: 'user_id,genshin_uid' }).select('id').single()
  if (accountError) throw new Error(`Não foi possível migrar a conta: ${accountError.message}`)
  const gameAccountId = accountResult.id
  counts.account = 1
  update('Conta', 1, 7)

  const localCharacters = localCharacterRows(data, uid)
  counts.skippedCharacters = localCharacters.skipped
  const characterRows = localCharacters.rows.map((row) => ({ ...row, game_account_id: gameAccountId }))
  let characterIds = new Map<string, string>()
  if (characterRows.length) {
    const { data: savedCharacters, error } = await client.from('characters').upsert(characterRows, { onConflict: 'game_account_id,genshin_character_id' }).select('id,genshin_character_id')
    if (error) throw new Error(`Conta migrada, mas os personagens falharam: ${error.message}. É seguro tentar novamente.`)
    characterIds = new Map(savedCharacters.map((row) => [String(row.genshin_character_id), row.id]))
    counts.characters = savedCharacters.length
  }
  update('Personagens', 2, 7)

  const sourceRows: SourceStateRow[] = []
  const enkaTimestamp = validTimestamp(data.enka?.provenance.lastUpdated, data.enka?.provenance.importedAt)
  for (const row of sourceCharacterRows(data.enka?.characters, uid, enkaTimestamp)) {
    const characterId = characterIds.get(row.id)
    if (!characterId) continue
    const state = makeSourceState(characterId, gameAccountId, 'enka', row.data as RecordValue, row.timestamp)
    if (state) sourceRows.push(state)
  }
  const hoyolabTimestamp = validTimestamp(data.hoyolab?.provenance.lastUpdated, data.hoyolab?.provenance.importedAt)
  for (const row of sourceCharacterRows(data.hoyolab?.data.characters, uid, hoyolabTimestamp)) {
    const characterId = characterIds.get(row.id)
    if (!characterId) continue
    const state = makeSourceState(characterId, gameAccountId, 'hoyolab', row.data, row.timestamp)
    if (state) sourceRows.push(state)
  }
  const akashaSnapshot = data.akasha?.snapshot
  if (akashaSnapshot?.uid === uid) {
    const rankingsByCharacter = new Map<number, typeof akashaSnapshot.rankings>()
    for (const ranking of akashaSnapshot.rankings) rankingsByCharacter.set(ranking.characterId, [...(rankingsByCharacter.get(ranking.characterId) ?? []), ranking])
    for (const [numericId, rankings] of rankingsByCharacter) {
      const characterId = characterIds.get(String(numericId))
      if (!characterId) continue
      const state = makeSourceState(characterId, gameAccountId, 'akasha', { rankings, snapshotStatus: akashaSnapshot.status }, akashaSnapshot.fetchedAt)
      if (state) sourceRows.push(state)
    }
  }
  if (sourceRows.length) {
    const { data: savedStates, error } = await client.from('character_source_states').upsert(sourceRows, { onConflict: 'character_id,source' }).select('id')
    if (error) throw new Error(`Conta e personagens migrados, mas estados de fonte falharam: ${error.message}. É seguro tentar novamente.`)
    counts.sourceStates = savedStates.length
  }
  update('Estados por fonte', 3, 7)

  const snapshotRows: SnapshotRow[] = snapshots.flatMap((snapshot) => {
    if (snapshot.uid !== uid) return []
    return [{
      game_account_id: gameAccountId,
      genshin_character_id: Number(snapshot.characterId),
      source: snapshot.source,
      build_hash: snapshot.fingerprint,
      equipment_snapshot: asJson({ weapon: snapshot.weapon, artifacts: snapshot.artifacts, talents: snapshot.talents }),
      attributes_snapshot: asJson({ stats: snapshot.stats, capturedAt: snapshot.capturedAt }),
      captured_at: snapshot.capturedAt,
    }]
  })
  if (snapshotRows.length) {
    const { data: savedSnapshots, error } = await client.from('character_build_snapshots').upsert(snapshotRows, { onConflict: 'game_account_id,genshin_character_id,source,build_hash', ignoreDuplicates: true }).select('id')
    if (error) throw new Error(`Dados anteriores migrados, mas snapshots falharam: ${error.message}. É seguro tentar novamente.`)
    counts.snapshots = savedSnapshots.length
  }
  update('Snapshots', 4, 7)

  const recordRows: AccountRecordRow[] = []
  const sourceTimestamp = hoyolabTimestamp
  const hoyolabData = data.hoyolab?.data
  if (sourceTimestamp && hoyolabData) {
    const statistics = hoyolabData.statistics ?? hoyolabData.stats
    if (statistics !== undefined && statistics !== null) recordRows.push({ game_account_id: gameAccountId, record_type: 'statistics', period_key: 'current', payload_jsonb: asJson(statistics), source_updated_at: sourceTimestamp })
    if (hoyolabData.explorations !== undefined && hoyolabData.explorations !== null) recordRows.push({ game_account_id: gameAccountId, record_type: 'exploration', period_key: 'current', payload_jsonb: asJson(hoyolabData.explorations), source_updated_at: sourceTimestamp })
    if (hoyolabData.abyss !== undefined && hoyolabData.abyss !== null) {
      const abyss = isRecord(hoyolabData.abyss) ? hoyolabData.abyss : {}
      const season = abyss.schedule_id ?? abyss.season
      recordRows.push({ game_account_id: gameAccountId, record_type: 'abyss', period_key: season === undefined ? 'current' : String(season), payload_jsonb: asJson(hoyolabData.abyss), source_updated_at: sourceTimestamp })
    }
  }
  if (recordRows.length) {
    const { data: savedRecords, error } = await client.from('account_records').upsert(recordRows, { onConflict: 'game_account_id,record_type,period_key' }).select('id')
    if (error) throw new Error(`Dados de conta migrados parcialmente; estatísticas, exploração ou Abismo falharam: ${error.message}. É seguro tentar novamente.`)
    counts.accountRecords = savedRecords.length
  }
  update('Registros de conta', 5, 7)

  const wishes = data.wishes?.records ?? []
  const wishRows = wishes.flatMap((record) => {
    const row = wishRow(uid, gameAccountId, record)
    return row ? [row] : []
  })
  counts.skippedWishRecords = wishes.length - wishRows.length
  for (let offset = 0; offset < wishRows.length; offset += 500) {
    const batch = wishRows.slice(offset, offset + 500)
    const { data: savedWishes, error } = await client.from('wish_records').upsert(batch, { onConflict: 'game_account_id,uigf_wish_id', ignoreDuplicates: true }).select('id')
    if (error) throw new Error(`Migração parcial: desejos até o lote ${Math.floor(offset / 500) + 1} foram processados, mas este lote falhou: ${error.message}. Reimportação é idempotente.`)
    counts.wishRecords += savedWishes.length
    update('Desejos', 5, 7)
  }
  update('Desejos', 6, 7)

  const statuses: StatusRow[] = []
  const status = (source: StatusRow['source'], provenance: { importedAt: string; lastUpdated?: string; sourceLabel: string } | undefined, metadata: RecordValue) => {
    const timestamp = provenance && validTimestamp(provenance.lastUpdated, provenance.importedAt)
    if (timestamp) statuses.push(integrationStatus(gameAccountId, source, timestamp, { sourceLabel: provenance.sourceLabel, ...metadata }))
  }
  status('enka', data.enka?.provenance, { characters: data.enka?.characters.length ?? 0 })
  status('hoyolab', data.hoyolab?.provenance, { characters: rowsFrom(data.hoyolab?.data.characters).length, accountRecords: recordRows.length })
  if (data.akasha?.snapshot?.uid === uid) statuses.push(integrationStatus(gameAccountId, 'akasha', data.akasha.snapshot.fetchedAt, { rankingCount: data.akasha.snapshot.rankings.length, snapshotStatus: data.akasha.snapshot.status }))
  status('uigf', data.wishes?.provenance, { wishRecords: wishRows.length, skippedWishRecords: counts.skippedWishRecords })
  if (statuses.length) {
    const { data: savedStatuses, error } = await client.from('integration_status').upsert(statuses, { onConflict: 'game_account_id,source' }).select('id')
    if (error) throw new Error(`Os dados foram enviados, mas o status das fontes não foi atualizado: ${error.message}. É seguro tentar novamente.`)
    counts.integrationStatuses = savedStatuses.length
  }
  update('Concluído', 7, 7)
  return counts
}

/** Read-only helper used to seed an in-memory workspace from the same local keys as the app. */
export function readCurrentLocalWorkspace(storage: Pick<Storage, 'getItem'> = window.localStorage): AccountWorkspace {
  const serialized = storage.getItem(WORKSPACE_STORAGE_KEY)
  return parseWorkspace(serialized) ?? migrateLegacyWorkspace(storage.getItem(LEGACY_ACCOUNT_STORAGE_KEY), storage.getItem(LEGACY_HISTORY_STORAGE_KEY))
}
