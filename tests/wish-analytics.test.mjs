import test from 'node:test'
import assert from 'node:assert/strict'
import { analyzeWishTracks, resolveWishItem, sortWishHistory } from '../src/data/wishAnalytics.ts'

function wish(id, { rarity = null, time = '2025-01-01 00:00:00', banner = 'character-event', code = '301', itemId = id, name = `ID ${id}` } = {}) {
  return { id: String(id), itemId, name, time, banner, gachaType: code, rarity, provenance: { source: 'paimon-moe', importedAt: 'now', sourceLabel: 'fixture' } }
}

test('traduz somente ID verificado e mantém IDs desconhecidos sem inferência', () => {
  assert.deepEqual(resolveWishItem(wish('weapon', { itemId: 'debate_club' })), { name: 'Pacifista', rarity: 3, itemType: 'weapon' })
  assert.equal(resolveWishItem(wish('weapon', { itemId: '11302', name: 'Harbinger of Dawn' })).name, 'Prenúncio do Alvorecer')
  assert.equal(resolveWishItem(wish('weapon', { itemId: '15304', name: 'Slingshot' })).name, 'Estilingue')
  assert.equal(resolveWishItem(wish('weapon', { itemId: 'slingshot' })).name, 'Estilingue')
  assert.deepEqual(resolveWishItem(wish('weapon', { itemId: 'mystery_123' })), { name: 'mystery_123', rarity: null })
  assert.equal(resolveWishItem(wish('weapon', { itemId: '12305', rarity: 4 })).rarity, 4, 'raridade do registro prevalece sobre catálogo')
})

test('calcula pity por categoria e código original sem juntar 301 e 400', () => {
  const rows = [
    wish('1', { rarity: 5, time: '2025-01-01 00:00:00' }),
    wish('2', { rarity: 3, time: '2025-01-01 00:01:00' }),
    wish('3', { rarity: 4, time: '2025-01-01 00:02:00' }),
    wish('4', { rarity: 5, time: '2025-01-01 00:03:00', code: '400' }),
  ]
  const tracks = analyzeWishTracks(rows)
  assert.equal(tracks.length, 2)
  assert.equal(tracks.find((track) => track.code === '301').currentFiveStarPity, 2)
  assert.equal(tracks.find((track) => track.code === '301').currentFourStarPity, 0)
  assert.equal(tracks.find((track) => track.code === '400').currentFiveStarPity, 0)
  assert.equal(tracks.find((track) => track.code === '301').fiveStars[0].id, '1')
})

test('pity fica indisponível quando falta raridade ou timestamp necessário', () => {
  assert.equal(analyzeWishTracks([wish('1', { rarity: 5 }), wish('2')])[0].currentFiveStarPity, null)
  assert.equal(analyzeWishTracks([wish('1', { rarity: 5 }), wish('2', { rarity: 3, time: 'sem data' })])[0].currentFiveStarPity, null)
  assert.equal(analyzeWishTracks([wish('1')])[0].currentFiveStarPity, null)
})

test('apresentação cronológica não altera registros nem identificadores', () => {
  const rows = [wish('later', { rarity: 4, time: '2025-01-02 00:00:00' }), wish('earlier', { rarity: 5, time: '2025-01-01 00:00:00' })]
  const before = structuredClone(rows)
  assert.deepEqual(sortWishHistory(rows).map((row) => row.id), ['later', 'earlier'])
  assert.deepEqual(rows, before)
  assert.deepEqual(analyzeWishTracks(rows)[0].fiveStars.map((row) => row.id), ['earlier'])
})

