import test from 'node:test'
import assert from 'node:assert/strict'
import { saveWishArchiveToSupabase } from '../src/services/wishCloudService.ts'

function fakeClient() {
  const storedIds = new Set()
  const chunkLengths = []
  const rows = new Map()
  return {
    storedIds, chunkLengths, rows,
    auth: { getUser: async () => ({ data: { user: { id: 'user-1' } }, error: null }) },
    from(table) {
      if (table === 'game_accounts') return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: 'account-uid-a' }, error: null }) }) }) }
      if (table === 'wish_records') return { upsert: (batch, options) => {
        chunkLengths.push(batch.length)
        assert.equal(options.onConflict, 'game_account_id,uigf_wish_id')
        assert.equal(options.ignoreDuplicates, true)
        const inserted = batch.filter((row) => {
          if (storedIds.has(row.uigf_wish_id)) return false
          storedIds.add(row.uigf_wish_id); rows.set(row.uigf_wish_id, row); return true
        })
        return { select: async () => ({ data: inserted.map((row) => ({ uigf_wish_id: row.uigf_wish_id })), error: null }) }
      } }
      if (table === 'integration_status') return { upsert: async (row, options) => { assert.equal(row.source, 'uigf'); assert.equal(options.onConflict, 'game_account_id,source'); return { error: null } } }
      throw new Error(`unexpected table: ${table}`)
    },
  }
}

function archive(count) {
  const records = Array.from({ length: count }, (_, index) => ({
    id: `local-${index}`, uigfWishId: `1823456789012${String(index).padStart(6, '0')}`,
    name: 'Same item', itemId: '1001', itemType: 'Weapon', time: `2026-01-${String(index % 28 + 1).padStart(2, '0')} 00:00:00`,
    gachaType: '301', rarity: 4, provenance: { source: 'uigf', importedAt: '2026-01-01T00:00:00.000Z', sourceLabel: 'test', uid: '900000001' },
  }))
  return { uid: '900000001', records, provenance: records[0].provenance }
}

test('upsert em chunks de 500 deduplica pelo uigf_wish_id e preserva IDs de itens iguais', async () => {
  const client = fakeClient()
  const input = archive(501)
  const first = await saveWishArchiveToSupabase(input.uid, input, { client })
  assert.deepEqual(client.chunkLengths, [500, 1])
  assert.equal(first.added, 501)
  assert.equal(first.skipped, 0)
  assert.equal(new Set([...client.rows.values()].map((row) => row.uigf_wish_id)).size, 501)
  assert.equal(new Set([...client.rows.values()].map((row) => row.item_name)).size, 1)
  const second = await saveWishArchiveToSupabase(input.uid, input, { client })
  assert.equal(second.added, 0)
  assert.equal(second.existing, 501)
})

test('não grava registros sem um ID UIGF original em wish_records', async () => {
  const client = fakeClient()
  const input = archive(1)
  input.records[0].uigfWishId = undefined
  await assert.rejects(saveWishArchiveToSupabase(input.uid, input, { client }), /Nenhum registro contém/)
  assert.equal(client.storedIds.size, 0)
})

test('calcula pity somente depois de uma captura confirmada e mantém 50/50 indisponível sem dado de origem', async () => {
  const client = fakeClient()
  const base = archive(1)
  const provenance = base.provenance
  base.records = [
    { id: 'w1', uigfWishId: '1823456789012345701', name: 'Cinco estrelas inicial', itemType: 'Character', time: '2026-01-01 00:00:00', gachaType: '301', rarity: 5, provenance },
    { id: 'w2', uigfWishId: '1823456789012345702', name: 'Quatro estrelas', itemType: 'Weapon', time: '2026-01-01 00:01:00', gachaType: '301', rarity: 4, provenance },
    { id: 'w3', uigfWishId: '1823456789012345703', name: 'Cinco estrelas seguinte', itemType: 'Character', time: '2026-01-01 00:02:00', gachaType: '301', rarity: 5, provenance },
  ]
  await saveWishArchiveToSupabase(base.uid, base, { client })
  assert.equal(client.rows.get('1823456789012345701').pity_count, null)
  assert.equal(client.rows.get('1823456789012345702').pity_count, 1)
  assert.equal(client.rows.get('1823456789012345703').pity_count, 2)
  assert.equal(client.rows.get('1823456789012345703').is_50_50_won, null)
})
