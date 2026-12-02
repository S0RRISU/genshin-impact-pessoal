import type { ImportedAccountCharacter, ImportedWeapon, Provenance } from './accountData'

type RecordValue = Record<string, unknown>
export type CharacterCatalogEntry = { name?: string; element?: string; nation?: string }

function record(value: unknown): RecordValue | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as RecordValue : undefined
}

function first(value: RecordValue, ...keys: string[]): unknown {
  for (const key of keys) if (value[key] !== undefined && value[key] !== null) return value[key]
  return undefined
}

function numeric(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) return Number(value)
  return undefined
}

function characterId(value: unknown): string | undefined {
  if (typeof value === 'string' && !/^\d+$/.test(value)) return undefined
  const id = numeric(value)
  return id !== undefined && Number.isInteger(id) && id > 0 ? String(id) : undefined
}

function normalizedElement(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined
  const normalized: Record<string, string> = { water: 'Hydro', fire: 'Pyro', grass: 'Dendro', electric: 'Electro', ice: 'Cryo', wind: 'Anemo', rock: 'Geo' }
  const trimmed = value.trim()
  return normalized[trimmed.toLowerCase()] ?? trimmed
}

function imageUrl(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined
}

function baseWeapon(value: unknown, uid: string, provenance: Provenance): ImportedWeapon | undefined {
  const raw = record(value)
  if (!raw) return undefined
  const id = characterId(first(raw, 'id', 'weapon_id'))
  const name = first(raw, 'name')
  if (!id || typeof name !== 'string' || !name.trim()) return undefined
  const level = numeric(first(raw, 'level'))
  const refinement = numeric(first(raw, 'refinement', 'affix_level'))
  const rarity = numeric(first(raw, 'rarity'))
  return {
    id,
    name,
    ...(rarity !== undefined ? { rarity } : {}),
    ...(level !== undefined ? { level } : {}),
    ...(refinement !== undefined ? { refinement } : {}),
    ...(imageUrl(first(raw, 'icon', 'iconUrl')) ? { iconUrl: imageUrl(first(raw, 'icon', 'iconUrl')) } : {}),
    provenance: { ...provenance, uid, externalId: id },
  }
}

function baseCharacter(value: unknown, uid: string, provenance: Provenance, catalog: Record<string, CharacterCatalogEntry>): ImportedAccountCharacter | undefined {
  const raw = record(value)
  if (!raw) return undefined
  const id = characterId(first(raw, 'id', 'characterId', 'avatar_id'))
  if (!id) return undefined
  const catalogEntry = catalog[id]
  const nameValue = first(raw, 'name')
  const name = typeof nameValue === 'string' && nameValue.trim() ? nameValue : `Personagem ${id}`
  const level = numeric(first(raw, 'level'))
  const rarity = numeric(first(raw, 'rarity'))
  const friendship = numeric(first(raw, 'friendship', 'fetter'))
  const constellation = numeric(first(raw, 'constellation', 'actived_constellation_num'))
  const icon = imageUrl(first(raw, 'icon', 'avatarUrl'))
  const weapon = baseWeapon(first(raw, 'weapon'), uid, provenance)
  const element = normalizedElement(first(raw, 'element')) ?? catalogEntry?.element
  return {
    id,
    name,
    ...(level !== undefined ? { level } : {}),
    ...(rarity !== undefined ? { rarity } : {}),
    ...(friendship !== undefined ? { friendship } : {}),
    ...(constellation !== undefined ? { constellation } : {}),
    ...(element ? { element } : {}),
    ...(typeof catalogEntry?.nation === 'string' && catalogEntry.nation.trim() ? { nation: catalogEntry.nation } : {}),
    ...(icon ? { avatarUrl: icon } : {}),
    ...(weapon ? { weapon } : {}),
    ...(weapon ? { baseWeapon: weapon } : {}),
    hasDetailedBuild: false,
    sourceProvenance: { hoyolab: { ...provenance, uid, externalId: id } },
    provenance: { ...provenance, uid, externalId: id },
  }
}

/** Merge roster data with Enka details by numeric character ID only. */
export function mergeAccountCharacters(
  hoyolabRows: unknown,
  enkaRows: ImportedAccountCharacter[] | undefined,
  uid: string,
  hoyolabProvenance?: Provenance,
  catalog: Record<string, CharacterCatalogEntry> = {},
): ImportedAccountCharacter[] {
  const hoyolabSource = hoyolabProvenance ?? {
    source: 'hoyolab' as const,
    sourceLabel: 'HoYoLAB · Local Bridge',
    importedAt: '',
    uid,
  }
  const roster = hoyolabProvenance?.uid && hoyolabProvenance.uid !== uid ? [] : Array.isArray(hoyolabRows) ? hoyolabRows : (() => {
    const object = record(hoyolabRows)
    const nested = object ? first(object, 'list', 'characters', 'avatars') : undefined
    return Array.isArray(nested) ? nested : []
  })()
  const bases = roster.length
    ? roster.map((item) => baseCharacter(item, uid, hoyolabSource, catalog)).filter((item): item is ImportedAccountCharacter => Boolean(item))
    : []
  const enkaById = new Map<string, ImportedAccountCharacter>()
  for (const character of enkaRows ?? []) {
    if (character.provenance.uid && character.provenance.uid !== uid) continue
    const id = characterId(character.id)
    if (id) enkaById.set(id, character)
  }
  const seen = new Set<string>()
  const merged = bases.map((base) => {
    seen.add(base.id)
    const detailed = enkaById.get(base.id)
    if (!detailed) return base
    const hoyolabWeapon = base.weapon
    return {
      ...base,
      ...detailed,
      id: base.id,
      name: detailed.name || base.name,
      level: detailed.level ?? base.level,
      rarity: base.rarity ?? detailed.rarity,
      friendship: base.friendship,
      constellation: base.constellation ?? detailed.constellation,
      element: detailed.element ?? base.element,
      avatarUrl: detailed.avatarUrl ?? base.avatarUrl,
      weapon: detailed.weapon ?? hoyolabWeapon,
      baseWeapon: hoyolabWeapon,
      artifacts: detailed.artifacts,
      hasDetailedBuild: Boolean(detailed.weapon || detailed.artifacts?.length || detailed.stats),
      sourceProvenance: {
        hoyolab: base.sourceProvenance?.hoyolab,
        enka: detailed.provenance,
      },
      provenance: detailed.provenance,
    }
  })

  for (const [id, character] of enkaById) {
    if (seen.has(id)) continue
    merged.push({ ...character, hasDetailedBuild: Boolean(character.weapon || character.artifacts?.length || character.stats), sourceProvenance: { enka: character.provenance } })
  }
  return merged
}

export type ExplorationEntry = {
  id?: number
  name: string
  percentage?: number
  level?: number
  subregions: { name: string; percentage?: number }[]
  offerings: { name: string; level?: number; icon?: string }[]
  reputation: { name: string; level?: number }[]
}

export type ExplorationScale = 'auto' | 'genshin-py-0-1000' | 'percent-0-100'

function exploredPercent(raw: RecordValue, scale: ExplorationScale): number | undefined {
  const direct = numeric(raw.explored)
  if (direct !== undefined) return direct
  const rawExplored = numeric(first(raw, 'raw_explored'))
  if (rawExplored !== undefined) return rawExplored / 10
  const aliased = numeric(first(raw, 'exploration_percentage'))
  if (aliased === undefined) return undefined
  // genshin.py serializes the raw 0–1000 HoYoLAB integer under this alias;
  // some compatible exporters already provide 0–100, which stays unchanged.
  return scale === 'genshin-py-0-1000' || (scale === 'auto' && aliased > 100) ? aliased / 10 : aliased
}

export function normalizeExplorations(value: unknown, scale: ExplorationScale = 'auto'): ExplorationEntry[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item): ExplorationEntry[] => {
    const raw = record(item)
    if (!raw) return []
    const name = first(raw, 'name')
    if (typeof name !== 'string' || !name.trim()) return []
    const areas = first(raw, 'area_exploration_list', 'areas')
    const offerings = first(raw, 'offerings')
    const reputation = record(first(raw, 'natlan_reputation', 'natan_reputation'))
    const tribes = reputation ? first(reputation, 'tribes', 'tribal_list') : undefined
    return [{
      ...(numeric(first(raw, 'id')) !== undefined ? { id: numeric(first(raw, 'id')) } : {}),
      name,
      ...(exploredPercent(raw, scale) !== undefined ? { percentage: exploredPercent(raw, scale) } : {}),
      ...(numeric(first(raw, 'level')) !== undefined ? { level: numeric(first(raw, 'level')) } : {}),
      subregions: Array.isArray(areas) ? areas.flatMap((area) => {
        const row = record(area)
        return row && typeof row.name === 'string' ? [{ name: row.name, ...(exploredPercent(row, scale) !== undefined ? { percentage: exploredPercent(row, scale) } : {}) }] : []
      }) : [],
      offerings: Array.isArray(offerings) ? offerings.flatMap((offering) => {
        const row = record(offering)
        return row && typeof row.name === 'string' ? [{ name: row.name, ...(numeric(row.level) !== undefined ? { level: numeric(row.level) } : {}), ...(imageUrl(row.icon) ? { icon: imageUrl(row.icon) } : {}) }] : []
      }) : [],
      reputation: Array.isArray(tribes) ? tribes.flatMap((tribe) => {
        const row = record(tribe)
        return row && typeof row.name === 'string' ? [{ name: row.name, ...(numeric(row.level) !== undefined ? { level: numeric(row.level) } : {}) }] : []
      }) : [],
    }]
  })
}

export type AbyssBattle = { half?: number; characters: { id: string; name: string; icon?: string; element?: string }[] }
export type AbyssChamber = { number?: number; stars?: number; maxStars?: number; battles: AbyssBattle[] }
export type AbyssFloor = { number?: number; unlocked?: boolean; stars?: number; maxStars?: number; chambers: AbyssChamber[] }
export type AbyssSeason = {
  unlocked?: boolean
  season?: number
  startTime?: string
  endTime?: string
  maxFloor?: string
  totalStars?: number
  totalBattles?: number
  totalWins?: number
  floors: AbyssFloor[]
}

function timestamp(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim()) return value
  if (typeof value === 'number' && Number.isFinite(value)) return new Date(value < 1e12 ? value * 1000 : value).toISOString()
  return undefined
}

export function normalizeAbyssSeason(value: unknown, characters: ImportedAccountCharacter[] = []): AbyssSeason | undefined {
  const raw = record(value)
  if (!raw) return undefined
  const numericField = (...keys: string[]) => numeric(first(raw, ...keys))
  const rawFloors = first(raw, 'floors')
  const byId = new Map(characters.map((character) => [character.id, character]))
  const floors = Array.isArray(rawFloors) ? rawFloors.flatMap((floor): AbyssFloor[] => {
    const row = record(floor)
    if (!row) return []
    const rawChambers = first(row, 'chambers', 'levels')
    const chambers = Array.isArray(rawChambers) ? rawChambers.flatMap((chamber): AbyssChamber[] => {
      const chamberRow = record(chamber)
      if (!chamberRow) return []
      const rawBattles = first(chamberRow, 'battles')
      const battles = Array.isArray(rawBattles) ? rawBattles.flatMap((battle): AbyssBattle[] => {
        const battleRow = record(battle)
        if (!battleRow) return []
        const rawChars = first(battleRow, 'characters', 'avatars')
        const team = Array.isArray(rawChars) ? rawChars.flatMap((member) => {
          const person = record(member)
          const id = characterId(first(person ?? {}, 'id', 'avatar_id', 'characterId'))
          if (!id) return []
          const known = byId.get(id)
            return [{ id, name: known?.name ?? (typeof person?.name === 'string' ? person.name : `Personagem ${id}`), ...(known?.element ? { element: known.element } : normalizedElement(first(person ?? {}, 'element')) ? { element: normalizedElement(first(person ?? {}, 'element')) } : {}), ...(known?.avatarUrl ? { icon: known.avatarUrl } : imageUrl(first(person ?? {}, 'icon', 'avatar_icon')) ? { icon: imageUrl(first(person ?? {}, 'icon', 'avatar_icon')) } : {}) }]
        }) : []
        return [{ ...(numeric(first(battleRow, 'half', 'index')) !== undefined ? { half: numeric(first(battleRow, 'half', 'index')) } : {}), characters: team }]
      }) : []
      return [{
        ...(numeric(first(chamberRow, 'chamber', 'index')) !== undefined ? { number: numeric(first(chamberRow, 'chamber', 'index')) } : {}),
        ...(numeric(first(chamberRow, 'stars', 'star')) !== undefined ? { stars: numeric(first(chamberRow, 'stars', 'star')) } : {}),
        ...(numeric(first(chamberRow, 'max_stars', 'max_star')) !== undefined ? { maxStars: numeric(first(chamberRow, 'max_stars', 'max_star')) } : {}),
        battles,
      }]
    }) : []
    return [{
      ...(numeric(first(row, 'floor', 'index')) !== undefined ? { number: numeric(first(row, 'floor', 'index')) } : {}),
      ...(typeof first(row, 'unlocked', 'is_unlock') === 'boolean' ? { unlocked: first(row, 'unlocked', 'is_unlock') as boolean } : {}),
      ...(numeric(first(row, 'stars', 'star')) !== undefined ? { stars: numeric(first(row, 'stars', 'star')) } : {}),
      ...(numeric(first(row, 'max_stars', 'max_star')) !== undefined ? { maxStars: numeric(first(row, 'max_stars', 'max_star')) } : {}),
      chambers,
    }]
  }) : []
  return {
    ...(typeof first(raw, 'unlocked', 'is_unlock') === 'boolean' ? { unlocked: first(raw, 'unlocked', 'is_unlock') as boolean } : {}),
    ...(numericField('season', 'schedule_id') !== undefined ? { season: numericField('season', 'schedule_id') } : {}),
    ...(timestamp(first(raw, 'start_time', 'startTime')) ? { startTime: timestamp(first(raw, 'start_time', 'startTime')) } : {}),
    ...(timestamp(first(raw, 'end_time', 'endTime')) ? { endTime: timestamp(first(raw, 'end_time', 'endTime')) } : {}),
    ...(typeof first(raw, 'max_floor', 'maxFloor') === 'string' ? { maxFloor: first(raw, 'max_floor', 'maxFloor') as string } : {}),
    ...(numericField('total_stars', 'total_star', 'totalStars') !== undefined ? { totalStars: numericField('total_stars', 'total_star', 'totalStars') } : {}),
    ...(numericField('total_battles', 'total_battle_times', 'totalBattles') !== undefined ? { totalBattles: numericField('total_battles', 'total_battle_times', 'totalBattles') } : {}),
    ...(numericField('total_wins', 'total_win_times', 'totalWins') !== undefined ? { totalWins: numericField('total_wins', 'total_win_times', 'totalWins') } : {}),
    floors,
  }
}

export function getCurrentAbyss(value: unknown, characters: ImportedAccountCharacter[] = []): AbyssSeason | undefined {
  const raw = record(value)
  if (!raw) return undefined
  return normalizeAbyssSeason(first(raw, 'current') ?? value, characters)
}

export function formatExploration(value: number): string {
  return `${new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value)}%`
}
