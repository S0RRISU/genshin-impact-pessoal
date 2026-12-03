import test from 'node:test'
import assert from 'node:assert/strict'
import { parseWishArchive } from '../src/data/uigf.ts'

test('UIGF identifica UID no info e nos registros', () => {
  const archive = parseWishArchive(JSON.stringify({ info: { uigf_version: 'v4.0', uid: '900000001' }, list: [{ id: 'wish-1', name: 'Item', time: '2026-01-01 00:00:00', gacha_type: '301' }] }), 'wishes.json')
  assert.equal(archive.uid, '900000001')
  assert.equal(archive.provenance.uid, '900000001')
  assert.equal(archive.records[0].provenance.uid, '900000001')
})

test('UIGF preserva o ID oficial separado da chave local e não promove IDs ausentes', () => {
  const archive = parseWishArchive(JSON.stringify({ info: { uigf_version: 'v3.0', uid: '900000001' }, list: [
    { id: '1823456789012345678', name: 'Item real', item_id: '1001', item_type: 'Weapon', time: '2026-01-01 00:00:00', gacha_type: '301', rank_type: '4' },
    { name: 'Registro legado', item_id: '1002', item_type: 'Weapon', time: '2026-01-02 00:00:00', gacha_type: '301', rank_type: '3' },
  ] }), 'ids.json')
  assert.equal(archive.records[0].uigfWishId, '1823456789012345678')
  assert.equal(archive.records[1].uigfWishId, undefined)
  assert.notEqual(archive.records[1].id, archive.records[0].uigfWishId)
})

test('UIGF rejeita UID conflitante e UID malformado para impedir mistura entre contas', () => {
  const base = { info: { uigf_version: 'v4.0', uid: '900000001' }, list: [{ name: 'A', time: '2026-01-01', gacha_type: '301', uid: '800000001' }] }
  assert.throws(() => parseWishArchive(JSON.stringify(base), 'mixed.json'), /mais de um UID/)
  assert.throws(() => parseWishArchive(JSON.stringify({ info: { uigf_version: 'v4.0', uid: 'abc' }, list: [] }), 'bad.json'), /UID inválido/)
})

test('deduplicacao permanece deterministica para linhas UIGF sem id', () => {
  const json = JSON.stringify({ info: { uigf_version: 'v4.0', uid: 900000001 }, list: [{ name: 'Item', time: '2026-01-01 00:00:00', gacha_type: 301, rank_type: '4' }] })
  const first = parseWishArchive(json, 'one.json')
  const second = parseWishArchive(json, 'two.json')
  assert.equal(first.records[0].id, second.records[0].id)
})

test('UIGF v4 organiza desejos em grupos hk4e e importa uma conta sem misturar grupos', () => {
  const archive = parseWishArchive(JSON.stringify({
    info: { version: 'v4.0', export_app: 'Paimon.moe' },
    hk4e: [{ uid: '900000001', timezone: 8, list: [
      { id: 'v4-wish-1', name: 'Item importado', time: '2026-01-01 00:00:00', gacha_type: 301, rank_type: '5', item_id: '1001' },
    ] }],
  }), 'paimon.json')
  assert.equal(archive.uid, '900000001')
  assert.equal(archive.provenance.source, 'uigf')
  assert.match(archive.provenance.sourceLabel, /UIGF v4/)
  assert.equal(archive.records[0].id, 'v4-wish-1')
})

test('UIGF v4 aceita vários grupos do mesmo UID e rejeita UIDs misturados', () => {
  const row = (id) => ({ id, name: 'Item', time: `2026-01-0${id} 00:00:00`, gacha_type: 301 })
  const sameUid = { info: { version: 'v4.0' }, hk4e: [
    { uid: '900000001', list: [row('1')] }, { uid: 900000001, list: [row('2')] },
  ] }
  assert.equal(parseWishArchive(JSON.stringify(sameUid), 'same.json').records.length, 2)
  const mixed = { ...sameUid, hk4e: [...sameUid.hk4e, { uid: '800000001', list: [row('3')] }] }
  assert.throws(() => parseWishArchive(JSON.stringify(mixed), 'mixed.json'), /mais de um UID/)
})

test('UIGF aceita linha identificada apenas por item_id sem inventar nome', () => {
  const archive = parseWishArchive(JSON.stringify({ info: { version: 'v4.0' }, hk4e: [{ uid: '900000001', list: [
    { item_id: 1001, time: '2026-01-01 00:00:00', uigf_gacha_type: 301 },
  ] }] }), 'id-only.json')
  assert.equal(archive.records[0].name, 'ID 1001')
})
