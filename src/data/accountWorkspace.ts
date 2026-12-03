import type { ImportedAccount, Provenance, WishArchive } from './accountData'
import type { AkashaCacheRecord } from './akashaData'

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

export type CloudHydrationAccount = { account: GameAccount; isPrimary: boolean }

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
}

export const MAX_GAME_ACCOUNTS = 6

const EMPTY_WORKSPACE: AccountWorkspace = {
  schemaVersion: 1,
  accounts: [],
  dataByUid: {},
  history: [],
}

export function emptyWorkspace(): AccountWorkspace {
  return { ...EMPTY_WORKSPACE, accounts: [], dataByUid: {}, history: [] }
}

export function addGameAccount(workspace: AccountWorkspace, input: { uid: string; region: GameRegion; nickname?: string; adventureRank?: number }, now = new Date().toISOString(), id = createStableId()): AccountWorkspace {
  const uid = input.uid.trim()
  if (!/^\d{6,12}$/.test(uid)) throw new Error('O UID deve conter de 6 a 12 dígitos.')
  if (workspace.accounts.some((account) => account.uid === uid)) throw new Error('Este UID já está cadastrado.')
  if (workspace.accounts.length >= MAX_GAME_ACCOUNTS) throw new Error(`O limite de ${MAX_GAME_ACCOUNTS} contas por login foi atingido.`)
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
  const dataByUid = { ...workspace.dataByUid }
  delete dataByUid[uid]
  return { ...workspace, accounts, activeUid, dataByUid, history: workspace.history.filter((entry) => entry.uid !== uid) }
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

export function updateUidData(workspace: AccountWorkspace, uid: string, patch: Partial<UidAccountData>, source: SourceName, state: { outcome: SourceOutcome; at: string; count?: number; message?: string }): AccountWorkspace {
  const next: AccountWorkspace = {
    ...workspace,
    dataByUid: { ...workspace.dataByUid, [uid]: { ...workspace.dataByUid[uid], ...patch } },
    accounts: workspace.accounts.map((account) => account.uid === uid ? { ...account, updatedAt: state.at, sourceStatus: { ...account.sourceStatus, [source]: { outcome: state.outcome, at: state.at, ...(state.message ? { message: state.message } : {}) } } } : account),
    history: [{ uid, source, at: state.at, outcome: state.outcome === 'pending' ? 'unavailable' : state.outcome, ...(state.message ? { message: state.message } : {}), ...(state.count !== undefined ? { count: state.count } : {}) }, ...workspace.history].slice(0, 100),
  }
  return next
}
