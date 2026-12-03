import type { ImportedAccount, Provenance, WishArchive } from './accountData'
import { normalizeAkashaCacheRecord } from './akashaData.ts'
import type { AkashaCacheRecord } from './akashaData'

export const WORKSPACE_STORAGE_KEY = 'sorrisu:workspace:v2'
export const LEGACY_ACCOUNT_STORAGE_KEY = 'sorrisu:imported-accounts:v1'
export const LEGACY_HISTORY_STORAGE_KEY = 'sorrisu:sync-history:v1'

export type GameRegion = 'America' | 'Europe' | 'Asia' | 'China' | 'TW_HK_MO'
export type SourceName = 'enka' | 'hoyolab' | 'wishes'
export type SourceOutcome = 'success' | 'partial' | 'error' | 'auth_expired' | 'unavailable' | 'imported' | 'pending'

export type GameAccount = {
  id: string
  uid: string
  region?: GameRegion
  nickname: string
  adventureRank?: number
  createdAt: string
  updatedAt?: string
  hoyolabAccountKey?: string
  sourceStatus?: Partial<Record<SourceName, { outcome: SourceOutcome; at: string; message?: string }>>
}

export type HoyolabSnapshot = {
  data: Record<string, unknown>
  provenance: Provenance
}

export type UidAccountData = {
  enka?: ImportedAccount
  hoyolab?: HoyolabSnapshot
  wishes?: WishArchive
  /** Independent external-ranking cache; never merged into Enka/HoYoLAB build fields. */
  akasha?: AkashaCacheRecord
  manual?: Record<string, unknown>
  legacyImports?: ImportedAccount[]
}

export type WorkspaceHistoryEntry = {
  uid: string
  source: SourceName
  at: string
  outcome: Exclude<SourceOutcome, 'pending'>
  message?: string
  count?: number
}

export type AccountWorkspace = {
  schemaVersion: 1
  accounts: GameAccount[]
  activeUid?: string
  dataByUid: Record<string, UidAccountData>
  history: WorkspaceHistoryEntry[]
  legacyUnassigned: ImportedAccount[]
}

export type LegacyHistory = { uid: string; at: string; outcome: 'consulted' | 'imported' | 'error'; characters?: number; message?: string }

const EMPTY_WORKSPACE: AccountWorkspace = {
  schemaVersion: 1,
  accounts: [],
  dataByUid: {},
  history: [],
  legacyUnassigned: [],
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const SENSITIVE_KEY = /(cookie|token|authorization|credentialblob|ltuid|ltoken|password|secret)/i

function hasSensitiveFields(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(hasSensitiveFields)
  if (!isRecord(value)) return false
  return Object.entries(value).some(([key, child]) => SENSITIVE_KEY.test(key) || hasSensitiveFields(child))
}

function isRegion(value: unknown): value is GameRegion {
  return ['America', 'Europe', 'Asia', 'China', 'TW_HK_MO'].includes(String(value))
}

function validAccount(value: unknown): value is GameAccount {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.uid === 'string'
    && /^\d{6,12}$/.test(value.uid)
    && typeof value.nickname === 'string'
    && (value.adventureRank === undefined || (typeof value.adventureRank === 'number' && Number.isInteger(value.adventureRank)))
    && typeof value.createdAt === 'string'
    && (value.region === undefined || isRegion(value.region))
}

export function emptyWorkspace(): AccountWorkspace {
  return { ...EMPTY_WORKSPACE, accounts: [], dataByUid: {}, history: [], legacyUnassigned: [] }
}

export function parseWorkspace(serialized: string | null): AccountWorkspace | undefined {
  if (!serialized) return undefined
  try {
    const parsed: unknown = JSON.parse(serialized)
    if (!isRecord(parsed) || hasSensitiveFields(parsed) || parsed.schemaVersion !== 1 || !Array.isArray(parsed.accounts) || !isRecord(parsed.dataByUid)) return undefined
    const accounts = parsed.accounts.filter(validAccount)
    const dataByUid = Object.fromEntries(Object.entries(parsed.dataByUid).filter(([uid, value]) => /^\d{6,12}$/.test(uid) && isRecord(value))) as Record<string, UidAccountData>
    // A malformed optional Akasha cache must not invalidate otherwise valid account imports.
    for (const [uid, data] of Object.entries(dataByUid)) {
      if (data.akasha) {
        const normalized = normalizeAkashaCacheRecord(data.akasha)
        if (normalized && normalized.uid === uid) {
          dataByUid[uid] = { ...data, akasha: normalized }
          continue
        }
        const preserved = { ...data }
        delete preserved.akasha
        dataByUid[uid] = preserved
      }
    }
    if (new Set(accounts.map((account) => account.uid)).size !== accounts.length) return undefined
    if (Object.entries(dataByUid).some(([uid, data]) => !uidDataMatches(uid, data))) return undefined
    const history = Array.isArray(parsed.history) ? parsed.history.filter(isHistoryEntry) : []
    const legacyUnassigned = Array.isArray(parsed.legacyUnassigned) ? parsed.legacyUnassigned as ImportedAccount[] : []
    const activeUid = typeof parsed.activeUid === 'string' && accounts.some((account) => account.uid === parsed.activeUid) ? parsed.activeUid : accounts[0]?.uid
    return { schemaVersion: 1, accounts, activeUid, dataByUid, history, legacyUnassigned }
  } catch {
    return undefined
  }
}

function uidDataMatches(uid: string, data: UidAccountData): boolean {
  if (data.enka?.uid && data.enka.uid !== uid) return false
  if (data.wishes?.uid && data.wishes.uid !== uid) return false
  if (data.hoyolab?.provenance.uid && data.hoyolab.provenance.uid !== uid) return false
  if (data.akasha && (normalizeAkashaCacheRecord(data.akasha)?.uid !== uid)) return false
  return true
}

function isHistoryEntry(value: unknown): value is WorkspaceHistoryEntry {
  return isRecord(value)
    && typeof value.uid === 'string'
    && typeof value.at === 'string'
    && ['enka', 'hoyolab', 'wishes'].includes(String(value.source))
    && ['success', 'partial', 'error', 'auth_expired', 'unavailable', 'imported'].includes(String(value.outcome))
}

export function migrateLegacyWorkspace(legacySerialized: string | null, historySerialized: string | null, now = new Date().toISOString()): AccountWorkspace {
  const workspace = emptyWorkspace()
  if (legacySerialized) {
    try {
      const rows: unknown = JSON.parse(legacySerialized)
      if (Array.isArray(rows)) {
        for (const item of rows) {
          if (!isRecord(item) || !isRecord(item.provenance) || !Array.isArray(item.characters)) continue
          const imported = item as unknown as ImportedAccount
          const uid = typeof imported.uid === 'string' && /^\d{6,12}$/.test(imported.uid) ? imported.uid : undefined
          if (!uid) {
            workspace.legacyUnassigned.push(imported)
            continue
          }
          workspace.dataByUid[uid] ??= {}
          if (imported.provenance.source === 'enka') {
            const current = workspace.dataByUid[uid].enka
            workspace.dataByUid[uid].enka = current ? mergeEnkaAccount(current, imported) : imported
          } else {
            workspace.dataByUid[uid].legacyImports = [...(workspace.dataByUid[uid].legacyImports ?? []), imported]
          }
          if (!workspace.accounts.some((account) => account.uid === uid)) {
            workspace.accounts.push({ id: `legacy-${uid}`, uid, nickname: imported.nickname?.trim() ?? '', createdAt: imported.provenance.importedAt || now, updatedAt: imported.provenance.lastUpdated, ...(imported.provenance.source === 'enka' ? { sourceStatus: { enka: { outcome: imported.nickname?.trim() ? 'imported' as const : 'pending' as const, at: imported.provenance.importedAt || now } } } : {}) })
          }
        }
      }
    } catch {
      // Keep the original key untouched; malformed legacy data remains recoverable.
    }
  }
  if (historySerialized) {
    try {
      const rows: unknown = JSON.parse(historySerialized)
      if (Array.isArray(rows)) {
        workspace.history = rows.filter((row): row is LegacyHistory => isRecord(row) && typeof row.uid === 'string' && typeof row.at === 'string' && ['consulted', 'imported', 'error'].includes(String(row.outcome))).map((row) => ({
          uid: row.uid,
          source: 'enka',
          at: row.at,
          outcome: row.outcome === 'error' ? 'error' : row.outcome === 'imported' ? 'imported' : 'success',
          ...(row.message ? { message: row.message } : {}),
          ...(row.characters !== undefined ? { count: row.characters } : {}),
        }))
      }
    } catch {
      // Keep the original key untouched.
    }
  }
  workspace.activeUid = workspace.accounts[0]?.uid
  return workspace
}

export function addGameAccount(workspace: AccountWorkspace, input: { uid: string; region: GameRegion; nickname?: string; adventureRank?: number }, now = new Date().toISOString(), id = createStableId()): AccountWorkspace {
  const uid = input.uid.trim()
  if (!/^\d{6,12}$/.test(uid)) throw new Error('O UID deve conter de 6 a 12 dígitos.')
  if (workspace.accounts.some((account) => account.uid === uid)) throw new Error('Este UID já está cadastrado.')
  const nickname = input.nickname?.trim() ?? ''
  const account: GameAccount = { id, uid, region: input.region, nickname, ...(input.adventureRank !== undefined ? { adventureRank: input.adventureRank } : {}), createdAt: now, sourceStatus: { enka: { outcome: 'pending', at: now, message: 'Aguardando consulta do perfil público Enka.' } } }
  return { ...workspace, accounts: [...workspace.accounts, account], activeUid: workspace.activeUid ?? uid }
}

function createStableId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `game-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export function selectActiveUid(workspace: AccountWorkspace, uid: string): AccountWorkspace {
  if (!workspace.accounts.some((account) => account.uid === uid)) throw new Error('A conta selecionada não existe.')
  return { ...workspace, activeUid: uid }
}

export function updateGameAccount(workspace: AccountWorkspace, uid: string, patch: Partial<Pick<GameAccount, 'nickname' | 'region' | 'adventureRank' | 'sourceStatus' | 'hoyolabAccountKey' | 'updatedAt'>>): AccountWorkspace {
  if (!workspace.accounts.some((account) => account.uid === uid)) throw new Error('A conta selecionada não existe.')
  return { ...workspace, accounts: workspace.accounts.map((account) => account.uid === uid ? { ...account, ...patch } : account) }
}

export function removeGameAccount(workspace: AccountWorkspace, uid: string): AccountWorkspace {
  const accounts = workspace.accounts.filter((account) => account.uid !== uid)
  const activeUid = workspace.activeUid === uid ? accounts[0]?.uid : workspace.activeUid
  // UID data is intentionally retained to prevent accidental data loss.
  return { ...workspace, accounts, activeUid }
}

export function mergeEnkaAccount(previous: ImportedAccount | undefined, incoming: ImportedAccount): ImportedAccount {
  if (!previous || previous.uid !== incoming.uid) return incoming
  const incomingById = new Map(incoming.characters.map((character) => [character.id, character]))
  const previousById = new Map(previous.characters.map((character) => [character.id, character]))
  const characters = [...incoming.characters.map((character) => {
    const old = previousById.get(character.id)
    if (!old) return character
    return {
      ...old,
      ...character,
      stats: character.stats ?? old.stats,
      weapon: character.weapon ?? old.weapon,
      artifacts: character.artifacts?.length ? character.artifacts : old.artifacts,
      nation: character.nation ?? old.nation,
      avatarUrl: character.avatarUrl ?? old.avatarUrl,
      splashArtUrl: character.splashArtUrl ?? old.splashArtUrl,
    }
  }), ...previous.characters.filter((character) => !incomingById.has(character.id))]
  return {
    ...previous,
    ...incoming,
    characters,
    rawSourcePayload: incoming.rawSourcePayload ?? previous.rawSourcePayload,
    unmappedCharacters: [...(previous.unmappedCharacters ?? []), ...(incoming.unmappedCharacters ?? [])].filter((item, index, all) => all.findIndex((candidate) => candidate.avatarId === item.avatarId && candidate.detectedAt === item.detectedAt) === index),
  }
}

export function saveEnkaData(workspace: AccountWorkspace, uid: string, incoming: ImportedAccount, at = new Date().toISOString()): AccountWorkspace {
  if (incoming.uid && incoming.uid !== uid) throw new Error('A resposta Enka pertence a outro UID.')
  const previous = workspace.dataByUid[uid]?.enka
  const merged = mergeEnkaAccount(previous, incoming)
  return updateUidData(workspace, uid, { enka: merged }, 'enka', { outcome: 'success', at, count: incoming.characters.length })
}

export function saveHoyolabData(workspace: AccountWorkspace, uid: string, data: Record<string, unknown>, provenance: Provenance, at: string, outcome: 'success' | 'partial'): AccountWorkspace {
  if (provenance.uid && provenance.uid !== uid) throw new Error('A resposta HoYoLAB pertence a outro UID.')
  return updateUidData(workspace, uid, { hoyolab: { data, provenance } }, 'hoyolab', { outcome, at })
}

export function saveWishes(workspace: AccountWorkspace, uid: string, incoming: WishArchive, at = new Date().toISOString()): AccountWorkspace {
  if (incoming.uid && incoming.uid !== uid) throw new Error('Este arquivo de desejos pertence a outro UID.')
  const existing = workspace.dataByUid[uid]?.wishes
  const merged = mergeWishArchives(existing, incoming, uid)
  return updateUidData(workspace, uid, { wishes: merged }, 'wishes', { outcome: 'imported', at, count: incoming.records.length })
}

/** Akasha cache is stored under exactly one UID without touching source status/history or other snapshots. */
export function saveAkashaCache(workspace: AccountWorkspace, uid: string, cache: AkashaCacheRecord): AccountWorkspace {
  if (cache.uid !== uid || (cache.snapshot && cache.snapshot.uid !== uid)) throw new Error('O snapshot Akasha pertence a outro UID.')
  return {
    ...workspace,
    dataByUid: { ...workspace.dataByUid, [uid]: { ...workspace.dataByUid[uid], akasha: cache } },
  }
}

/** Ignores delayed results from a UID that stopped being active while its request was in flight. */
export function saveAkashaCacheForActiveUid(workspace: AccountWorkspace, activeUid: string | undefined, uid: string, cache: AkashaCacheRecord): AccountWorkspace {
  return activeUid === uid ? saveAkashaCache(workspace, uid, cache) : workspace
}

export function mergeWishArchives(existing: WishArchive | undefined, incoming: WishArchive, uid: string): WishArchive {
  const key = (record: WishArchive['records'][number]) => record.uigfWishId || record.id || [uid, record.time, record.gachaType, record.name, record.rarity].join('|')
  const byKey = new Map((existing?.records ?? []).map((record) => [key(record), record]))
  for (const record of incoming.records) byKey.set(key(record), record)
  const records = [...byKey.values()].sort((a, b) => Date.parse(a.time) - Date.parse(b.time))
  const bannerBreakdown: Record<string, number> = {}
  for (const record of records) {
    const banner = record.banner ?? record.gachaType
    bannerBreakdown[banner] = (bannerBreakdown[banner] ?? 0) + 1
  }
  return {
    uid,
    records,
    provenance: incoming.provenance,
    totalRecordCount: records.length,
    invalidRecordCount: 0,
    bannerBreakdown,
    ...(incoming.warnings?.length ? { warnings: incoming.warnings } : {}),
  }
}

export function recordSourceState(workspace: AccountWorkspace, uid: string, source: SourceName, outcome: SourceOutcome, at: string, message?: string): AccountWorkspace {
  return {
    ...workspace,
    accounts: workspace.accounts.map((account) => account.uid === uid ? { ...account, updatedAt: at, sourceStatus: { ...account.sourceStatus, [source]: { outcome, at, ...(message ? { message } : {}) } } } : account),
    history: [{ uid, source, at, outcome: outcome === 'pending' ? 'unavailable' : outcome, ...(message ? { message } : {}) }, ...workspace.history].slice(0, 100),
  }
}

export function mergeWorkspaceBackup(current: AccountWorkspace, backup: AccountWorkspace): AccountWorkspace {
  const next = { ...current, accounts: [...current.accounts], dataByUid: { ...current.dataByUid }, history: [...current.history] }
  for (const account of backup.accounts) {
    if (!next.accounts.some((candidate) => candidate.uid === account.uid)) next.accounts.push(account)
  }
  for (const [uid, incoming] of Object.entries(backup.dataByUid)) {
    const existing = next.dataByUid[uid]
    next.dataByUid[uid] = {
      ...incoming,
      ...existing,
      enka: existing?.enka ? mergeEnkaAccount(incoming.enka, existing.enka) : incoming.enka,
      wishes: existing?.wishes ? mergeWishArchives(incoming.wishes, existing.wishes, uid) : incoming.wishes,
      hoyolab: existing?.hoyolab ?? incoming.hoyolab,
      akasha: existing?.akasha ?? incoming.akasha,
      manual: { ...incoming.manual, ...existing?.manual },
      legacyImports: [...(incoming.legacyImports ?? []), ...(existing?.legacyImports ?? [])],
    }
  }
  const known = new Set(next.history.map((entry) => `${entry.uid}|${entry.source}|${entry.at}|${entry.outcome}`))
  next.history.push(...backup.history.filter((entry) => !known.has(`${entry.uid}|${entry.source}|${entry.at}|${entry.outcome}`)))
  next.legacyUnassigned = [...current.legacyUnassigned, ...backup.legacyUnassigned]
  if (!next.activeUid || !next.accounts.some((account) => account.uid === next.activeUid)) next.activeUid = backup.activeUid
  return next
}

export function updateUidData(workspace: AccountWorkspace, uid: string, patch: Partial<UidAccountData>, source: SourceName, state: { outcome: SourceOutcome; at: string; count?: number; message?: string }): AccountWorkspace {
  const next: AccountWorkspace = {
    ...workspace,
    dataByUid: { ...workspace.dataByUid, [uid]: { ...workspace.dataByUid[uid], ...patch } },
    accounts: workspace.accounts.map((account) => account.uid === uid ? { ...account, updatedAt: state.at, sourceStatus: { ...account.sourceStatus, [source]: { outcome: state.outcome, at: state.at, ...(state.message ? { message: state.message } : {}) } } } : account),
    history: [{ uid, source, at: state.at, outcome: state.outcome === 'pending' ? 'unavailable' : state.outcome, ...(state.message ? { message: state.message } : {}), ...(state.count !== undefined ? { count: state.count } : {}) }, ...workspace.history].slice(0, 100),
  }
  return next
}

export function createWorkspaceBackup(workspace: AccountWorkspace): AccountWorkspace {
  return JSON.parse(JSON.stringify(workspace, (key, value: unknown) => SENSITIVE_KEY.test(key) ? undefined : value)) as AccountWorkspace
}

export function parseWorkspaceBackup(serialized: string): AccountWorkspace {
  const parsed = parseWorkspace(serialized)
  if (!parsed) throw new Error('O arquivo de backup SORRISU não é válido ou não é compatível.')
  return parsed
}
