export type ElementType =
  | 'Pyro'
  | 'Hydro'
  | 'Cryo'
  | 'Electro'
  | 'Anemo'
  | 'Geo'
  | 'Dendro';

export type SyncSource = 'uid' | 'cookies' | 'json';

export type MainTab =
  | 'overview'
  | 'showcase'
  | 'library'
  | 'goals'
  | 'rankings'
  | 'wishes'
  | 'exploration'
  | 'account';

export interface ArtifactSubstat {
  label: string;
  value: number;
  isPercent?: boolean;
}

export interface ArtifactPiece {
  slot: string;
  set: string;
  mainStat: string;
  iconUrl: string;
  rarity: 4 | 5;
  level: number;
  substats: ArtifactSubstat[];
}

export interface WeaponData {
  name: string;
  level: number;
  refinement: number;
  rarity: 1 | 2 | 3 | 4 | 5;
  baseAtk: number | null;
  subStat: string;
  iconUrl: string;
}

export interface CharacterStats {
  hp: number;
  atk: number;
  def: number;
  em: number;
  critRate: number;
  critDmg: number;
  er: number;
  dmgBonusLabel: string;
  dmgBonusValue: string;
}

export interface CharacterBuild {
  id: string;
  name: string;
  element: ElementType;
  region: string;
  rarity: 4 | 5;
  level: number;
  friendship: number;
  constellation: number;
  constellationIcons?: string[];
  constellationDetails?: Array<{ name: string; effect: string; icon?: string }>;
  talents: [number, number, number] | null;
  talentIcons?: string[];
  talentDetails?: Array<{ name: string; desc: string; icon?: string }>;
  splashUrl: string;
  avatarUrl: string;
  weapon: WeaponData;
  stats: CharacterStats | null;
  artifacts: ArtifactPiece[];
}

export interface RegionExploration {
  id: string;
  name: string;
  percentage: number;
  level: number;
  sevenStatueLevel?: number;
  parentId?: number;
  iconUrl?: string;
  coverUrl?: string;
  backgroundUrl?: string;
  areas?: Array<{ name: string; percentage: number }>;
  offerings?: Array<{ name: string; level: number; iconUrl?: string }>;
  bosses?: Array<{ name: string; killNum: number }>;
  tribalReputation?: Array<{ name: string; level: number; iconUrl?: string }>;
}

export interface PlayerProfile {
  uid: string;
  source: SyncSource;
  sourceLabel: string;
  nickname: string;
  level: number;
  worldLevel: number;
  signature: string;
  achievements: number;
  abyss: string;
  theater?: string;
  stygian?: string;
  characters: CharacterBuild[];
  explorations?: RegionExploration[];
  statsSummary?: {
    activeDays: number;
    wayPoints: number;
    domains: number;
    luxuriousChests: number;
    preciousChests: number;
    exquisiteChests: number;
    commonChests: number;
    remarkableChests: number;
    anemoculi: number;
    geoculi: number;
    electroculi: number;
    dendroculi: number;
    hydroculi: number;
    pyroculi: number;
  };
  realtimeNote?: {
    currentResin: number;
    maxResin: number;
    resinRecoverySeconds: number;
    finishedTaskNum: number;
    totalTaskNum: number;
    expeditionFinished: number;
    expeditionTotal: number;
  };
}

export interface MaterialProgress {
  id: string;
  name: string;
  have: number;
  need: number;
  category: 'chefe' | 'livro' | 'semanal' | 'gema' | 'local';
}

export interface CharacterGoal {
  id: string;
  characterId: string;
  characterName: string;
  element: ElementType;
  isUpcoming: boolean;
  bannerEta?: string;
  targetConstellation: number;
  targetWeapon: string;
  wantSignatureWeapon: boolean;
  targetTalents: [number, number, number];
  targetCritRate: number;
  targetCritDmg: number;
  targetEr: number;
  notes: string;
  materials: MaterialProgress[];
}

export interface WishEntry {
  id: string;
  name: string;
  rarity: 3 | 4 | 5;
  pity: number;
  date: string;
}

export type WishBanner = 'character' | 'weapon' | 'standard';

export interface CustomPhotoConfig {
  url: string;
  zoom: number;
  offsetX: number;
  offsetY: number;
}

export type AmbientEffect = 'snow' | 'stars' | 'element' | 'off';

export type ThemeStyleId =
  | 'celestial'
  | 'akasha'
  | 'narukami'
  | 'fontaine'
  | 'natlan'
  | 'atelier';

export interface ThemeConfig {
  presetId: string;
  styleId: ThemeStyleId;
  colorMode: 'dark' | 'light';
  accentHex: string;
  borderHex: string;
  glassOpacity: number;
  blurPx: number;
  wallpaperUrl: string;
  wallpaperDim: number;
  ambientEffect: AmbientEffect;
  animationIntensity: number;
  borderIntensity?: number;
  foregroundIntensity?: number;
  lockedElement?: ElementType | 'auto';
  enabledElements: Record<ElementType, boolean>;
  layoutDensity: 'compact' | 'comfortable' | 'expanded';
  homeSections: HomeSectionsConfig;
  customPhotos: Record<string, CustomPhotoConfig>;
  customUltimates?: Record<string, string>;
}

export interface HomeSectionsConfig {
  hero: boolean;
  roster: boolean;
  kpis: boolean;
  exploration: boolean;
  panels: boolean;
}
