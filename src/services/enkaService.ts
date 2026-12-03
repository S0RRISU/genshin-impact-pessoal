import type { Account, Artifact, Character, Provenance, UnmappedCharacterRecord, Weapon } from '../data/accountData'

const ENKA_FUNCTION_URL = '/.netlify/functions/enka'
const ENKA_ASSET_URL = 'https://enka.network/ui/'
const GAME_ASSET_BASE = 'https://enka.network/ui/'
const CLIENT_CACHE_PREFIX = 'sorrisu:enka:uid:v2:'

type JsonRecord = Record<string, unknown>
type CostumeCatalogEntry = { avatarId?: number | string; art?: string }
type CharacterCatalogEntry = { Element?: string; NameTextMapHash?: number; SideIconName?: string; Costumes?: Record<string, CostumeCatalogEntry> }
type SupplementalCharacterEntry = { name: string; element?: string; nation?: string; sideIconName?: string; portraitIconName?: string; splashIconName?: string }
export type EnkaCatalog = { characters: Record<string, CharacterCatalogEntry>; loc: Record<string, Record<string, string>>; supplemental: Record<string, SupplementalCharacterEntry> }

const ELEMENTS: Record<string, string> = {
  Water: 'Hydro', Hydro: 'Hydro', Fire: 'Pyro', Pyro: 'Pyro', Grass: 'Dendro', Dendro: 'Dendro',
  Electric: 'Electro', Electro: 'Electro', Ice: 'Cryo', Frost: 'Cryo', Cryo: 'Cryo',
  Wind: 'Anemo', Anemo: 'Anemo', Rock: 'Geo', Geo: 'Geo',
}
export type EnkaPreview = {
  account: Account
  fetchedAt: string
  expiresAt: string
  ttlSeconds: number
  servedFromCache: boolean
}

type EnkaFunctionResponse = {
  uid: string
  apiData: unknown
  fetchedAt: string
  expiresAt: string
  ttlSeconds: number
  servedFromCache: boolean
}

export class EnkaServiceError extends Error {
  readonly status?: number
  readonly code?: string

  constructor(message: string, status?: number, code?: string) {
    super(message)
    this.status = status
    this.code = code
    this.name = 'EnkaServiceError'
  }
}

let catalogPromise: Promise<EnkaCatalog> | undefined

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function finiteNumber(value: unknown): number | undefined {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
  return Number.isFinite(parsed) ? parsed : undefined
}

function firstRecordValue(value: unknown): unknown {
  if (!isRecord(value)) return value
  return Object.values(value).find((entry) => entry !== undefined && entry !== null)
}

function resolveText(flat: JsonRecord, loc: Record<string, string>): string | undefined {
  const value = flat.nameTextHashMap ?? flat.nameTextMapHash ?? flat.nameTextHash
  if (typeof value === 'string' && !/^\d+$/.test(value)) return value
  const hash = typeof value === 'number' || typeof value === 'string' ? String(value) : undefined
  if (hash && loc[hash]) return loc[hash]
  if (isRecord(value)) {
    const localized = value.pt ?? value['pt-br'] ?? value.en ?? firstRecordValue(value)
    return typeof localized === 'string' ? localized : undefined
  }
  return undefined
}

function makeIconUrl(icon: unknown): string | undefined {
  if (typeof icon !== 'string' || !/^[A-Za-z0-9_-]+$/.test(icon)) return undefined
  return `${ENKA_ASSET_URL}${icon}.png`
}

function makeGameAssetUrl(icon: unknown): string | undefined {
  return typeof icon === 'string' && /^UI_[A-Za-z0-9_]+$/.test(icon) ? `${GAME_ASSET_BASE}${icon}.png` : undefined
}

function resolveCostumeArtUrl(costumeId: number | string | undefined, characterId: string, entry?: CharacterCatalogEntry): string | undefined {
  if (costumeId === undefined) return undefined
  const key = String(costumeId).trim()
  if (!/^\d+$/.test(key)) return undefined
  const costume = entry?.Costumes?.[key]
  if (!costume || String(costume.avatarId ?? '').split('-')[0] !== characterId) return undefined
  return makeGameAssetUrl(costume.art)
}

async function loadCatalog(): Promise<EnkaCatalog> {
  if (!catalogPromise) {
    catalogPromise = Promise.all([
      fetch('/data/enka/characters.json'),
      fetch('/data/enka/loc.json'),
      fetch('/data/characters/catalog.json'),
    ]).then(async ([charactersResponse, locResponse, supplementalResponse]) => {
      if (!charactersResponse.ok || !locResponse.ok) throw new EnkaServiceError('Não foi possível carregar o catálogo oficial de nomes e ícones do Enka.')
      const [characters, loc, supplementalRaw]: unknown[] = await Promise.all([charactersResponse.json(), locResponse.json(), supplementalResponse.json()])
      if (!isRecord(characters) || !isRecord(loc) || !isRecord(loc.pt)) throw new EnkaServiceError('O catálogo oficial do Enka está em formato inválido.')
      if (!isRecord(supplementalRaw) || !isRecord(supplementalRaw.characters)) throw new EnkaServiceError('O catálogo complementar de personagens está inválido.')
      return { characters: characters as Record<string, CharacterCatalogEntry>, loc: loc as Record<string, Record<string, string>>, supplemental: supplementalRaw.characters as Record<string, SupplementalCharacterEntry> }
    }).catch((error: unknown) => {
      catalogPromise = undefined
      throw error
    })
  }
  return catalogPromise
}

function mapWeapon(raw: unknown, uid: string, importedAt: string, loc: Record<string, string>): Weapon | undefined {
  if (!isRecord(raw) || !isRecord(raw.weapon) || !isRecord(raw.flat)) return undefined
  const flat = raw.flat
  const itemId = String(raw.itemId ?? '')
  const provenance: Provenance = { source: 'enka', sourceLabel: 'Enka.Network', importedAt, lastUpdated: importedAt, uid, externalId: itemId || undefined }
  const weaponData = raw.weapon
  const iconUrl = makeIconUrl(flat.icon)
  return {
    id: itemId || `weapon-${uid}-${importedAt}`,
    name: resolveText(flat, loc) ?? 'Nome da arma indisponível no catálogo',
    level: finiteNumber(weaponData.level),
    iconUrl,
    provenance,
    iconSource: iconUrl ? 'Enka.Network · flat.icon' : undefined,
  }
}

function mapArtifact(raw: unknown, uid: string, importedAt: string, loc: Record<string, string>): Artifact | undefined {
  if (!isRecord(raw) || !isRecord(raw.reliquary) || !isRecord(raw.flat)) return undefined
  const flat = raw.flat
  const artifactData = raw.reliquary
  const itemId = String(raw.itemId ?? '')
  const main = isRecord(flat.reliquaryMainstat) ? flat.reliquaryMainstat : undefined
  const substats = Array.isArray(flat.reliquarySubstats) ? flat.reliquarySubstats : []
  const provenance: Provenance = { source: 'enka', sourceLabel: 'Enka.Network', importedAt, lastUpdated: importedAt, uid, externalId: itemId || undefined }
  const mainName = main ? String(main.mainPropId ?? main.appendPropId ?? '') : ''
  const setName = resolveText({ nameTextHashMap: flat.setNameTextHashMap }, loc)
  const mainValue = main ? finiteNumber(main.propValue) : undefined
  const iconUrl = makeIconUrl(flat.icon)
  const name = resolveText(flat, loc) ?? (setName ? `${setName} · ${String(flat.equipType ?? 'Artefato')}` : undefined)
  return {
    id: itemId || `artifact-${uid}-${importedAt}`,
    name: name ?? 'Nome do artefato indisponível',
    // Enka reliquary.level is one-based: 1 means +0, 21 means +20.
    level: (() => { const value = finiteNumber(artifactData.level); return value !== undefined && Number.isInteger(value) && value >= 1 && value <= 21 ? value - 1 : undefined })(),
    iconUrl,
    slot: typeof flat.equipType === 'string' ? flat.equipType : undefined,
    setName,
    mainStat: main && mainValue !== undefined ? { name: loc[mainName] ?? mainName, value: mainValue } : undefined,
    substats: substats.filter(isRecord).flatMap((stat) => {
      const statName = String(stat.appendPropId ?? stat.mainPropId ?? '')
      const value = finiteNumber(stat.propValue)
      return statName && value !== undefined ? [{ name: loc[statName] ?? statName, value }] : []
    }),
    provenance,
    iconSource: iconUrl ? 'Enka.Network · flat.icon' : undefined,
  }
}

function normalizeElement(element?: string): string | undefined {
  return element ? ELEMENTS[element] : undefined
}

function mapStats(raw: unknown, element?: string): Record<string, number> | undefined {
  if (!isRecord(raw)) return undefined
  const ids: Record<string, string> = {
    '2000': 'maxHp', '2001': 'attack', '2002': 'defense', '20': 'critRate',
    '22': 'critDmg', '23': 'energyRecharge', '28': 'elementalMastery',
  }
  const elementId: Record<string, string> = { Pyro: '40', Electro: '41', Hydro: '42', Dendro: '43', Anemo: '44', Geo: '45', Cryo: '46' }
  const bonusKey: Record<string, string> = { Pyro: 'pyroBonus', Electro: 'electroBonus', Hydro: 'hydroBonus', Dendro: 'dendroBonus', Anemo: 'anemoBonus', Geo: 'geoBonus', Cryo: 'cryoBonus' }
  const values: Record<string, number> = {}
  for (const [id, key] of Object.entries(ids)) {
    const value = finiteNumber(raw[id])
    if (value !== undefined) values[key] = value
  }
  const canonicalElement = normalizeElement(element)
  if (canonicalElement && elementId[canonicalElement]) {
    const value = finiteNumber(raw[elementId[canonicalElement]])
    if (value !== undefined) values[bonusKey[canonicalElement]] = value
  }
  return Object.keys(values).length ? values : undefined
}

type ShowcaseAvatarMetadata = { level?: number; costumeId?: number | string }

function mapCharacter(raw: JsonRecord, avatarMetadataById: Map<string, ShowcaseAvatarMetadata>, uid: string, importedAt: string, catalog: EnkaCatalog): Character | undefined {
  const rawId = raw.avatarID ?? raw.avatarId
  if (rawId === undefined || rawId === null) return undefined
  const id = String(rawId)
  const baseId = id.split('-')[0]
  const entry = catalog.characters[id] ?? catalog.characters[baseId]
  const supplemental = catalog.supplemental[id] ?? catalog.supplemental[baseId]
  if (!entry && !supplemental) return undefined
  const nameHash = entry?.NameTextMapHash
  const name = (nameHash ? catalog.loc.pt[String(nameHash)] : undefined) ?? supplemental?.name
  if (!name) return undefined
  const element = normalizeElement(entry?.Element ?? supplemental?.element)
  const provenance: Provenance = { source: 'enka', sourceLabel: 'Enka.Network', importedAt, lastUpdated: importedAt, uid, externalId: id }
  const equipment = Array.isArray(raw.equipList) ? raw.equipList : []
  const weapon = equipment.map((item) => mapWeapon(item, uid, importedAt, catalog.loc.pt)).find((item) => item !== undefined)
  const artifacts = equipment.map((item) => mapArtifact(item, uid, importedAt, catalog.loc.pt)).filter((item): item is Artifact => item !== undefined)
  const avatarMetadata = avatarMetadataById.get(id) ?? avatarMetadataById.get(baseId)
  const costumeId = avatarMetadata?.costumeId
  const costumeArtUrl = resolveCostumeArtUrl(costumeId, baseId, entry)
  const avatarIconName = supplemental?.sideIconName ?? entry?.SideIconName
  const portraitIconName = supplemental?.portraitIconName ?? (avatarIconName?.startsWith('UI_AvatarIcon_Side_') ? avatarIconName.replace('UI_AvatarIcon_Side_', 'UI_AvatarIcon_') : undefined)
  const splashIconName = supplemental?.splashIconName ?? (avatarIconName?.startsWith('UI_AvatarIcon_Side_') ? avatarIconName.replace('UI_AvatarIcon_Side_', 'UI_Gacha_AvatarImg_') : undefined)
  const avatarUrl = makeGameAssetUrl(portraitIconName)
  const splashArtUrl = makeGameAssetUrl(splashIconName)
  const elementIconUrl = element ? `/assets/elements/${element.toLowerCase()}.png` : undefined
  return {
    id,
    name,
    ...(costumeId !== undefined ? { costumeId } : {}),
    ...(costumeArtUrl ? { costumeArtUrl } : {}),
    level: avatarMetadata?.level,
    element,
    nation: supplemental?.nation,
    avatarUrl,
    splashArtUrl,
    assetSources: {
      ...(avatarUrl ? { avatar: 'Genshin UI · retrato original · CDN de assets' } : {}),
      ...(splashArtUrl ? { splash: 'Genshin UI · arte original · CDN de assets' } : {}),
      ...(costumeArtUrl ? { costume: 'Genshin UI · arte de traje original · CDN de assets' } : {}),
      ...(elementIconUrl ? { element: 'CMHopeSunshine/GenshinWikiMap · resources/icon' } : {}),
    },
    stats: mapStats(raw.fightPropMap, element),
    weapon,
    artifacts,
    provenance,
  }
}

export function mapEnkaApiData(uid: string, apiData: unknown, importedAt: string, catalog: EnkaCatalog): Account {
  if (!isRecord(apiData)) throw new EnkaServiceError('A API Enka retornou um corpo inválido.')
  const raw = apiData as JsonRecord
  const playerInfo = isRecord(raw.playerInfo) ? raw.playerInfo : undefined
  const avatarInfoList = Array.isArray(raw.avatarInfoList) ? raw.avatarInfoList.filter(isRecord) : []
  if (!playerInfo && avatarInfoList.length === 0) throw new EnkaServiceError('A resposta não contém perfil nem personagens de showcase.')

  const profileUnavailable = raw.profileUnavailable === true
  const avatarMetadataById = new Map<string, ShowcaseAvatarMetadata>()
  if (!profileUnavailable && playerInfo && Array.isArray(playerInfo.showAvatarInfoList)) {
    for (const item of playerInfo.showAvatarInfoList) {
      if (!isRecord(item)) continue
      const id = item.avatarId ?? item.avatarID
      const level = finiteNumber(item.level)
      const costumeId = typeof item.costumeId === 'number' || typeof item.costumeId === 'string' ? item.costumeId : undefined
      if (id !== undefined) avatarMetadataById.set(String(id), {
        ...(level !== undefined ? { level } : {}),
        ...(costumeId !== undefined ? { costumeId } : {}),
      })
    }
  }

  const provenance: Provenance = { source: 'enka', sourceLabel: 'Enka.Network · showcase público', importedAt, lastUpdated: importedAt, uid, externalId: uid }
  const characters: Character[] = []
  const unmappedCharacters: UnmappedCharacterRecord[] = []
  for (const item of avatarInfoList) {
    const mapped = mapCharacter(item, avatarMetadataById, uid, importedAt, catalog)
    if (mapped) characters.push(mapped)
    else {
      const avatarId = String(item.avatarID ?? item.avatarId ?? 'unknown')
      const baseId = avatarId.split('-')[0]
      const known = catalog.characters[avatarId] || catalog.characters[baseId] || catalog.supplemental[avatarId] || catalog.supplemental[baseId]
      unmappedCharacters.push({ avatarId, reason: known ? 'missing_name' : 'missing_catalog_entry', rawKind: 'enka-avatar-info', detectedAt: importedAt, raw: item })
    }
  }
  return {
    uid,
    nickname: !profileUnavailable && typeof playerInfo?.nickname === 'string' && playerInfo.nickname !== '???' ? playerInfo.nickname : undefined,
    adventureRank: !profileUnavailable ? finiteNumber(playerInfo?.level) : undefined,
    worldLevel: !profileUnavailable ? finiteNumber(playerInfo?.worldLevel) : undefined,
    finishAchievementCount: !profileUnavailable ? finiteNumber(playerInfo?.finishAchievementNum) : undefined,
    profileUnavailable,
    characters,
    rawSourcePayload: raw,
    unmappedCharacters,
    provenance: { ...provenance, sourceLabel: !profileUnavailable && typeof playerInfo?.nickname === 'string' && playerInfo.nickname !== '???' ? 'Enka.Network · showcase público' : 'Enka.Network · showcase parcial' },
  }
}

export async function refreshImportedAccountMetadata(account: Account): Promise<Account> {
  const catalog = await loadCatalog()
  if (account.uid && isRecord(account.rawSourcePayload)) {
    return mapEnkaApiData(account.uid, account.rawSourcePayload, account.provenance.importedAt, catalog)
  }

  const characters: Character[] = []
  const unmapped = [...(account.unmappedCharacters ?? [])]
  for (const character of account.characters) {
    const baseId = character.id.split('-')[0]
    const entry = catalog.characters[character.id] ?? catalog.characters[baseId]
    const supplemental = catalog.supplemental[character.id] ?? catalog.supplemental[baseId]
    if (!entry && !supplemental) {
      unmapped.push({ avatarId: character.id, reason: 'missing_catalog_entry', rawKind: 'legacy-mapped-record', detectedAt: new Date().toISOString(), raw: character as unknown as JsonRecord })
      continue
    }
    const hash = entry?.NameTextMapHash
    const name = (hash ? catalog.loc.pt[String(hash)] : undefined) ?? supplemental?.name
    if (!name) {
      unmapped.push({ avatarId: character.id, reason: 'missing_name', rawKind: 'legacy-mapped-record', detectedAt: new Date().toISOString(), raw: character as unknown as JsonRecord })
      continue
    }
    const iconName = supplemental?.sideIconName ?? entry?.SideIconName
    const portraitIconName = supplemental?.portraitIconName ?? (iconName?.startsWith('UI_AvatarIcon_Side_') ? iconName.replace('UI_AvatarIcon_Side_', 'UI_AvatarIcon_') : undefined)
    const splashIconName = supplemental?.splashIconName ?? (iconName?.startsWith('UI_AvatarIcon_Side_') ? iconName.replace('UI_AvatarIcon_Side_', 'UI_Gacha_AvatarImg_') : undefined)
    const avatarUrl = makeGameAssetUrl(portraitIconName)
    const splashArtUrl = makeGameAssetUrl(splashIconName)
    const element = normalizeElement(entry?.Element ?? supplemental?.element ?? character.element)
    const costumeArtUrl = resolveCostumeArtUrl(character.costumeId, baseId, entry)
    characters.push({
      ...character, name, element, nation: supplemental?.nation ?? character.nation,
      avatarUrl, splashArtUrl, costumeArtUrl,
      assetSources: {
        ...character.assetSources,
        ...(avatarUrl ? { avatar: 'Genshin UI · retrato original · CDN de assets' } : {}),
        ...(splashArtUrl ? { splash: 'Genshin UI · arte original · CDN de assets' } : {}),
        ...(costumeArtUrl ? { costume: 'Genshin UI · arte de traje original · CDN de assets' } : { costume: undefined }),
        ...(element ? { element: 'CMHopeSunshine/GenshinWikiMap · resources/icon' } : {}),
      },
    })
  }
  return { ...account, characters, unmappedCharacters: unmapped }
}

function readCachedPreview(uid: string): EnkaPreview | undefined {
  try {
    const raw = localStorage.getItem(`${CLIENT_CACHE_PREFIX}${uid}`)
    if (!raw) return undefined
    const cached = JSON.parse(raw) as EnkaPreview
    if (Date.parse(cached.expiresAt) <= Date.now()) {
      localStorage.removeItem(`${CLIENT_CACHE_PREFIX}${uid}`)
      return undefined
    }
    return { ...cached, servedFromCache: true, ttlSeconds: Math.max(0, Math.ceil((Date.parse(cached.expiresAt) - Date.now()) / 1000)) }
  } catch {
    return undefined
  }
}

export async function fetchEnkaPreview(uidInput: string): Promise<EnkaPreview> {
  const uid = uidInput.trim()
  if (!/^\d{9}$/.test(uid)) throw new EnkaServiceError('O UID deve conter exatamente 9 dígitos.', 400, 'invalid_uid')
  const cached = readCachedPreview(uid)
  if (cached) return cached

  const response = await fetch(`${ENKA_FUNCTION_URL}?uid=${encodeURIComponent(uid)}`, { headers: { Accept: 'application/json' } })
  const body: unknown = await response.json().catch(() => undefined)
  if (!response.ok) {
    const error = isRecord(body) ? body : {}
    throw new EnkaServiceError(typeof error.message === 'string' ? error.message : 'A consulta Enka falhou.', response.status, typeof error.code === 'string' ? error.code : undefined)
  }
  if (!isRecord(body) || body.uid !== uid || typeof body.fetchedAt !== 'string' || typeof body.expiresAt !== 'string' || typeof body.ttlSeconds !== 'number') {
    throw new EnkaServiceError('A resposta do serviço SORRISU está incompleta.')
  }
  const functionResponse = body as unknown as EnkaFunctionResponse
  const catalog = await loadCatalog()
  const preview: EnkaPreview = {
    account: mapEnkaApiData(functionResponse.uid, functionResponse.apiData, functionResponse.fetchedAt, catalog),
    fetchedAt: functionResponse.fetchedAt,
    expiresAt: functionResponse.expiresAt,
    ttlSeconds: functionResponse.ttlSeconds,
    servedFromCache: functionResponse.servedFromCache,
  }
  if (preview.ttlSeconds > 0) {
    try { localStorage.setItem(`${CLIENT_CACHE_PREFIX}${uid}`, JSON.stringify(preview)) } catch { /* storage can be disabled */ }
  }
  return preview
}
