import type { CharacterCatalogEntry } from '../data/accountPresentation'

const CHARACTER_DATA_API = 'https://genshin-db-api.vercel.app/api/v5/characters'
const ICON_NAME = /^UI_[A-Za-z0-9_]+$/

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Resolves official in-game asset identifiers for a character missing from the
 * bundled catalog. The returned numeric ID must match exactly; names alone
 * never decide which character art is shown.
 */
export async function fetchCharacterAssetMetadata(
  characterId: string,
  characterName: string,
  signal?: AbortSignal,
): Promise<Partial<CharacterCatalogEntry> | undefined> {
  if (!/^\d+$/.test(characterId) || !characterName.trim() || /^Personagem\s+\d+$/i.test(characterName)) return undefined

  const url = new URL(CHARACTER_DATA_API)
  url.searchParams.set('query', characterName.trim())
  url.searchParams.set('resultLanguage', 'english')
  const response = await fetch(url, { headers: { Accept: 'application/json' }, signal })
  if (!response.ok) return undefined

  const payload: unknown = await response.json()
  if (!isRecord(payload) || String(payload.id) !== characterId || !isRecord(payload.images)) return undefined

  const images = payload.images
  const portrait = images.filename_icon
  const side = images.filename_sideIcon
  const splash = images.filename_gachaSplash
  const element = payload.elementText
  const nation = payload.region
  const metadata: Partial<CharacterCatalogEntry> = {
    ...(typeof portrait === 'string' && ICON_NAME.test(portrait) ? { portraitIconName: portrait } : {}),
    ...(typeof side === 'string' && ICON_NAME.test(side) ? { sideIconName: side } : {}),
    ...(typeof splash === 'string' && ICON_NAME.test(splash) ? { splashIconName: splash } : {}),
    ...(typeof element === 'string' && ['Anemo', 'Cryo', 'Dendro', 'Electro', 'Geo', 'Hydro', 'Pyro'].includes(element) ? { element } : {}),
    ...(typeof nation === 'string' && nation.trim() ? { nation: nation.trim() } : {}),
  }
  return Object.keys(metadata).length ? metadata : undefined
}
