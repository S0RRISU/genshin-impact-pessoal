import test from 'node:test'
import assert from 'node:assert/strict'
import { recentAccountActivity, recentWishRecords } from '../src/data/teyvatHome.ts'

const provenance = { source: 'uigf', sourceLabel: 'fixture de teste', importedAt: '2025-01-01T00:00:00.000Z' }

test('home recent-wish list sorts actual imported records and respects the requested limit', () => {
  const records = [
    { id: 'wish-a', name: 'Item A', time: '2025-01-01T00:00:00Z', gachaType: '301', rarity: 4, provenance },
    { id: 'wish-b', name: 'Item B', time: '2025-02-01T00:00:00Z', gachaType: '301', rarity: 5, provenance },
  ]
  assert.deepEqual(recentWishRecords(records).map((record) => record.id), ['wish-b', 'wish-a'])
  assert.deepEqual(recentWishRecords(records, 1).map((record) => record.id), ['wish-b'])
  assert.deepEqual(recentWishRecords([]), [])
})

test('home activity is isolated to the active UID and never fabricates entries', () => {
  const entries = [
    { uid: '900000001', source: 'enka', at: '2025-01-01T00:00:00Z', outcome: 'success' },
    { uid: '900000002', source: 'hoyolab', at: '2025-03-01T00:00:00Z', outcome: 'partial' },
    { uid: '900000001', source: 'wishes', at: '2025-02-01T00:00:00Z', outcome: 'imported' },
  ]
  assert.deepEqual(recentAccountActivity(entries, '900000001').map((entry) => entry.source), ['wishes', 'enka'])
  assert.deepEqual(recentAccountActivity(entries, undefined), [])
  assert.deepEqual(recentAccountActivity([], '900000001'), [])
})
