import type { ImportedAccountCharacter } from './accountData'

export type CharacterGalleryOrigin = 'enka-build' | 'hoyolab-base' | 'enka-showcase' | 'unknown'
export type CharacterSort = 'level' | 'rarity' | 'constellation' | 'name'
export type CharacterGalleryFilters = {
  search: string
  element: string
  rarity: string
  origin: 'all' | 'enka-build' | 'hoyolab-base'
  sort: CharacterSort
}

export function characterGalleryOrigin(character: ImportedAccountCharacter): CharacterGalleryOrigin {
  if (character.hasDetailedBuild) return 'enka-build'
  if (character.sourceProvenance?.hoyolab || character.provenance.source === 'hoyolab') return 'hoyolab-base'
  if (character.sourceProvenance?.enka || character.provenance.source === 'enka') return 'enka-showcase'
  return 'unknown'
}

/** Applies all gallery filters together and sorts without mutating the UID-scoped source roster. */
export function filterAndSortCharacters(characters: ImportedAccountCharacter[], filters: CharacterGalleryFilters): ImportedAccountCharacter[] {
  const query = filters.search.trim().toLocaleLowerCase('pt-BR')
  return characters.filter((character) => {
    if (query && !character.name.toLocaleLowerCase('pt-BR').includes(query)) return false
    if (filters.element && character.element?.toLocaleLowerCase('pt-BR') !== filters.element.toLocaleLowerCase('pt-BR')) return false
    if (filters.rarity && character.rarity !== Number(filters.rarity)) return false
    if (filters.origin !== 'all' && characterGalleryOrigin(character) !== filters.origin) return false
    return true
  }).sort((left, right) => {
    if (filters.sort === 'name') return left.name.localeCompare(right.name, 'pt-BR')
    const leftValue = filters.sort === 'level' ? left.level : filters.sort === 'rarity' ? left.rarity : left.constellation
    const rightValue = filters.sort === 'level' ? right.level : filters.sort === 'rarity' ? right.rarity : right.constellation
    return (rightValue ?? -1) - (leftValue ?? -1) || left.name.localeCompare(right.name, 'pt-BR')
  })
}
