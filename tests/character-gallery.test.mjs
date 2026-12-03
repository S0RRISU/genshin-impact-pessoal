import test from 'node:test'
import assert from 'node:assert/strict'
import { characterGalleryOrigin, filterAndSortCharacters } from '../src/data/characterGallery.ts'
import { readFile } from 'node:fs/promises'

const provenance = { source: 'hoyolab', sourceLabel: 'fixture de teste', importedAt: '2025-01-01T00:00:00.000Z', uid: '900000001' }
const enkaProvenance = { source: 'enka', sourceLabel: 'fixture Enka', importedAt: '2025-01-01T00:00:00.000Z', uid: '900000001' }
const characters = [
  { id: '1', name: 'Amber', level: 40, rarity: 4, constellation: 2, element: 'Pyro', hasDetailedBuild: false, sourceProvenance: { hoyolab: provenance }, provenance },
  { id: '2', name: 'Yelan', level: 90, rarity: 5, constellation: 0, element: 'Hydro', hasDetailedBuild: true, sourceProvenance: { hoyolab: provenance, enka: enkaProvenance }, provenance: enkaProvenance },
  { id: '3', name: 'Mavuika', rarity: 5, element: 'Pyro', hasDetailedBuild: false, sourceProvenance: { enka: enkaProvenance }, provenance: enkaProvenance },
]

const defaultFilters = { search: '', element: '', rarity: '', origin: 'all', sort: 'level' }

test('gallery separates Enka builds from base HoYoLAB and does not mislabel an Enka-only showcase', () => {
  assert.equal(characterGalleryOrigin(characters[0]), 'hoyolab-base')
  assert.equal(characterGalleryOrigin(characters[1]), 'enka-build')
  assert.equal(characterGalleryOrigin(characters[2]), 'enka-showcase')
})

test('gallery combines search, element, rarity and source filters and sorts by selected field', () => {
  assert.deepEqual(filterAndSortCharacters(characters, { ...defaultFilters, search: 'a', element: 'Pyro', rarity: '4', origin: 'hoyolab-base' }).map((item) => item.name), ['Amber'])
  assert.deepEqual(filterAndSortCharacters(characters, { ...defaultFilters, origin: 'enka-build', sort: 'name' }).map((item) => item.name), ['Yelan'])
  assert.deepEqual(filterAndSortCharacters(characters, { ...defaultFilters, sort: 'level' }).map((item) => item.name), ['Yelan', 'Amber', 'Mavuika'])
  assert.deepEqual(filterAndSortCharacters(characters, { ...defaultFilters, sort: 'rarity' }).map((item) => item.name), ['Mavuika', 'Yelan', 'Amber'])
  assert.deepEqual(filterAndSortCharacters(characters, { ...defaultFilters, sort: 'constellation' }).map((item) => item.name), ['Amber', 'Yelan', 'Mavuika'])
  assert.deepEqual(filterAndSortCharacters(characters, { ...defaultFilters, search: 'ningguang' }), [])
})

test('gallery/detail components keep the UID-scoped roster and the active character context', async () => {
  const gallery = await readFile(new URL('../src/components/CharactersGallery.tsx', import.meta.url), 'utf8')
  const detail = await readFile(new URL('../src/components/CharacterDetailSheet.tsx', import.meta.url), 'utf8')
  const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8')
  assert.match(gallery, /characters: ImportedAccountCharacter\[\]/)
  assert.match(gallery, /onOpenCharacter\(character\.id\)/)
  assert.match(detail, /akashaCache\?\.uid === uid/)
  assert.match(detail, /snapshots: BuildSnapshot\[\]/)
  assert.match(app, /buildHistory\.forCharacter\(selectedCharacter\.id\)/)
  assert.match(app, /setCharacterPageOrigin\('Visão Geral'\)/)
  assert.match(app, /setCharacterPageOrigin\('Personagens'\)/)
})
