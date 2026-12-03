export type DataSource = 'hoyolab' | 'enka' | 'json' | 'uigf' | 'paimon-moe' | 'sorrisu'

export type Provenance = {
  source: DataSource
  importedAt: string
  sourceLabel: string
  uid?: string
  lastUpdated?: string
  externalId?: string
}

export type DataState<T> =
  | { status: 'disconnected' }
  | { status: 'loading' }
  | { status: 'connected'; data: T; provenance: Provenance }
  | { status: 'partial'; data: T; provenance: Provenance; missing: string[] }
  | { status: 'empty' }
  | { status: 'error'; message: string }

export type WishRecord = {
  /** Stable local key. It may be derived for local-only imports; never use it as a cloud UIGF ID unless uigfWishId is present. */
  id: string
  /** Exact external UIGF wish ID supplied by the source. Missing means the record is not eligible for cloud deduplication. */
  uigfWishId?: string
  name: string
  time: string
  gachaType: string
  rarity: number | null
  banner?: string
  itemId?: string
  itemType?: string
  pity?: number | string
  sourceMetadata?: Record<string, string | number | boolean | null>
  provenance: Provenance
}

export type WishArchive = {
  uid?: string
  records: WishRecord[]
  provenance: Provenance
  totalRecordCount?: number
  invalidRecordCount?: number
  bannerBreakdown?: Record<string, number>
  warnings?: string[]
}

export type ImportedAccountCharacter = {
  id: string
  name: string
  rarity?: number
  friendship?: number
  constellation?: number
  /** Availability flags describe source coverage; they never imply missing values. */
  hasDetailedBuild?: boolean
  /** Basic HoYoLAB equipment is preserved separately from Enka item-instance detail. */
  baseWeapon?: ImportedWeapon
  sourceProvenance?: Partial<Record<'hoyolab' | 'enka', Provenance>>
  /** Exact Enka showcase costumeId value. Unknown IDs remain stored but do not select art. */
  costumeId?: number | string
  /** Set only when the Enka costume catalog matches both this character and a safe art icon. */
  costumeArtUrl?: string
  level?: number
  element?: string
  nation?: string
  avatarUrl?: string
  splashArtUrl?: string
  stats?: Record<string, number>
  weapon?: ImportedWeapon
  artifacts?: ImportedArtifact[]
  assetSources?: { avatar?: string; splash?: string; element?: string; costume?: string }
  provenance: Provenance
}

export type ImportedWeapon = {
  id: string
  name: string
  rarity?: number
  level?: number
  refinement?: number
  iconUrl?: string
  baseAttack?: number
  provenance: Provenance
  iconSource?: string
}

export type ImportedArtifact = {
  id: string
  name: string
  level?: number
  iconUrl?: string
  slot?: string
  setName?: string
  mainStat?: { name: string; value: number }
  substats?: { name: string; value: number }[]
  provenance: Provenance
  iconSource?: string
}

export type ImportedAccount = {
  uid?: string
  nickname?: string
  adventureRank?: number
  worldLevel?: number
  finishAchievementCount?: number
  profileUnavailable?: boolean
  characters: ImportedAccountCharacter[]
  rawSourcePayload?: unknown
  unmappedCharacters?: UnmappedCharacterRecord[]
  provenance: Provenance
}

export type UnmappedCharacterRecord = {
  avatarId: string
  reason: 'missing_catalog_entry' | 'missing_name'
  rawKind: 'enka-avatar-info' | 'legacy-mapped-record'
  detectedAt: string
  raw: Record<string, unknown>
}

export type Account = ImportedAccount
export type Character = ImportedAccountCharacter
export type Weapon = ImportedWeapon
export type Artifact = ImportedArtifact
export type Wish = WishRecord

export type Build = {
  id: string
  characterId: string
  weapon?: Weapon
  artifacts: Artifact[]
  stats?: Record<string, number>
  provenance: Provenance
}

export type Ranking = {
  id: string
  characterId: string
  percentile?: number
  rankLabel?: string
  provenance: Provenance
}

export type DataSourceRecord = {
  source: DataSource
  lastUpdated: string
  uid?: string
  status: 'available' | 'unavailable'
}

export type CalculatedBuildEvaluation = {
  source: 'sorrisu'
  calculatedAt: string
  characterId: string
  personalGrade: string | null
  personalScore: number | null
  globalPercentile: number | null
}
