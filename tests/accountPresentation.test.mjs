import test from 'node:test'
import assert from 'node:assert/strict'
import {
  formatExploration,
  getCurrentAbyss,
  mergeAccountCharacters,
  normalizeAbyssSeason,
  normalizeExplorations,
} from '../src/data/accountPresentation.ts'

const uid = '900000001'
const source = (origin, id = uid) => ({ source: origin, sourceLabel: origin, uid: id, importedAt: '2026-12-02T12:00:00.000Z', lastUpdated: '2026-12-02T12:00:00.000Z' })
const enkaIds = ['10000126', '10000096', '10000106', '10000122', '10000060', '10000103', '10000119', '10000058', '10000052', '10000114', '10000003', '10000079']
const roster = [
  ...enkaIds,
  ...Array.from({ length: 77 }, (_, index) => String(20000000 + index)),
].map((id, index) => ({
  id: Number(id), name: `Character ${id}`, element: 'Geo', rarity: index % 2 ? 4 : 5,
  level: 70 + index % 21, fetter: index % 11, actived_constellation_num: index % 7,
  icon: `https://assets.example.test/${id}.png`,
  weapon: { id: 1000 + index, name: `Weapon ${index}`, rarity: 4, level: 80, refinement: 2, icon: `https://assets.example.test/weapon-${index}.png` },
}))
const enka = enkaIds.map((id, index) => ({
  id, name: `Showcase ${id}`, level: 90, stats: { attack: 1000 + index },
  weapon: { id: `weapon-${id}`, name: `Detailed weapon ${id}`, level: 90, refinement: 1, provenance: source('enka') },
  artifacts: [{ id: `artifact-${id}`, name: `Artifact ${id}`, provenance: source('enka') }],
  provenance: source('enka'),
}))

test('unifica o elenco HoYoLAB com os detalhes Enka exclusivamente por ID numérico', () => {
  const result = mergeAccountCharacters(roster, enka, uid, source('hoyolab'))
  assert.equal(result.length, 89)
  assert.equal(new Set(result.map((character) => character.id)).size, 89)
  assert.equal(result.filter((character) => character.hasDetailedBuild).length, 12)
  assert.equal(result.filter((character) => !character.hasDetailedBuild).length, 77)
  const detailed = result.find((character) => character.id === '10000126')
  assert.equal(detailed.name, 'Showcase 10000126')
  assert.equal(detailed.level, 90)
  assert.equal(detailed.friendship, roster[0].fetter)
  assert.equal(detailed.constellation, roster[0].actived_constellation_num)
  assert.equal(detailed.weapon.name, 'Detailed weapon 10000126')
  assert.equal(detailed.weapon.rarity, undefined)
  assert.equal(detailed.baseWeapon.rarity, roster[0].weapon.rarity)
  assert.equal(detailed.artifacts[0].id, 'artifact-10000126')
  assert.equal(detailed.sourceProvenance.hoyolab.uid, uid)
  assert.equal(detailed.sourceProvenance.enka.uid, uid)
  const baseOnly = result.find((character) => character.id === '20000000')
  assert.equal(baseOnly.hasDetailedBuild, false)
  assert.equal(baseOnly.level, roster[12].level)
  assert.equal(baseOnly.friendship, roster[12].fetter)
  assert.equal(baseOnly.weapon.name, roster[12].weapon.name)
  assert.equal(baseOnly.artifacts, undefined)
})

test('mantém elenco e metadados separados por UID e não associa por nome', () => {
  const wrongUid = [{ ...enka[0], provenance: source('enka', '800000001') }]
  const result = mergeAccountCharacters([roster[0], { ...roster[1], name: roster[0].name, id: 99999999 }], wrongUid, uid, source('hoyolab'))
  assert.equal(result.length, 2)
  assert.equal(result[0].hasDetailedBuild, false)
  assert.equal(result[0].sourceProvenance.enka, undefined)
  assert.equal(result[1].id, '99999999')
})

test('completa elemento e nação pelo catálogo local usando somente o ID numérico', () => {
  const row = { id: 10000126, name: 'Zibai', element: 'Rock' }
  const [character] = mergeAccountCharacters([row], [], uid, source('hoyolab'), {
    '10000126': { element: 'Geo', nation: 'Liyue' },
  })
  assert.equal(character.id, '10000126')
  assert.equal(character.element, 'Geo')
  assert.equal(character.nation, 'Liyue')
  assert.equal(character.name, 'Zibai')
})

test('normaliza exploração raw 0–1000 e aliases percentuais 0–100 sem alterar valores de origem', () => {
  const input = [{
    id: 1, name: 'Liyue', raw_explored: 785,
    area_exploration_list: [{ name: 'Vale', raw_explored: 1000 }],
    offerings: [{ name: 'Árvore', level: 8, icon: 'https://assets.example.test/tree.png' }],
    natlan_reputation: { tribes: [{ name: 'Povo das Fontes', level: 4 }] },
  }, { name: 'Fontaine', exploration_percentage: 65 }]
  const normalized = normalizeExplorations(input)
  assert.equal(normalized[0].percentage, 78.5)
  assert.equal(normalized[0].subregions[0].percentage, 100)
  assert.equal(normalized[0].offerings[0].level, 8)
  assert.equal(normalized[0].reputation[0].level, 4)
  assert.equal(normalized[1].percentage, 65)
  assert.equal(normalizeExplorations([{ name: 'Liyue', exploration_percentage: 100 }], 'genshin-py-0-1000')[0].percentage, 10)
  assert.equal(normalizeExplorations([{ name: 'Liyue', exploration_percentage: 100 }], 'percent-0-100')[0].percentage, 100)
  assert.equal(input[0].raw_explored, 785)
  assert.equal(formatExploration(normalized[0].percentage), '78,5%')
  assert.deepEqual(normalizeExplorations(undefined), [])
})

test('normaliza estrutura do Abismo, resolve equipes por ID e preserva valores zero', () => {
  const characters = [{ id: '10000126', name: 'Zibai', avatarUrl: '/zibai.png', provenance: source('hoyolab') }]
  const result = normalizeAbyssSeason({
    is_unlock: true, schedule_id: 17, max_floor: '12-3', total_star: 0,
    total_battle_times: 0, total_win_times: 0,
    floors: [{ index: 12, is_unlock: true, star: 0, max_star: 9, levels: [{ index: 3, star: 0, max_star: 3, battles: [{ index: 1, avatars: [{ id: 10000126, level: 90 }] }] }] }],
  }, characters)
  assert.equal(result.totalStars, 0)
  assert.equal(result.totalBattles, 0)
  assert.equal(result.floors[0].stars, 0)
  assert.equal(result.floors[0].chambers[0].stars, 0)
  assert.equal(result.floors[0].chambers[0].battles[0].characters[0].name, 'Zibai')
  assert.equal(result.floors[0].chambers[0].battles[0].characters[0].icon, '/zibai.png')
  assert.equal(normalizeAbyssSeason({ floors: [{}] }).totalStars, undefined)
  assert.equal(getCurrentAbyss(undefined, characters), undefined)
})

test('a temporada explicitamente bloqueada continua mostrando zero apenas quando a fonte forneceu zero', () => {
  const result = getCurrentAbyss({ current: { is_unlock: false, total_star: 0, floors: [] } })
  assert.equal(result.unlocked, false)
  assert.equal(result.totalStars, 0)
  assert.equal(getCurrentAbyss({ current: {} }).totalStars, undefined)
})

