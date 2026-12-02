import test from 'node:test'
import assert from 'node:assert/strict'
import { parseWishArchive } from '../src/data/uigf.ts'
import { buildWishImportPreview } from '../src/data/wishImportPreview.ts'
import { addGameAccount, emptyWorkspace, saveWishes } from '../src/data/accountWorkspace.ts'
import { getWishSectionMessage } from '../src/data/wishPresentation.ts'
import { analyzeWishTracks } from '../src/data/wishAnalytics.ts'

const makePaimonData = () => {
  const row = (id, time, pity, code) => ({ id, time, pity, type: id % 2 ? 'weapon' : 'character', code })
  const character = Array.from({ length: 693 }, (_, i) => row(i % 20, `2025-01-${String(i % 28 + 1).padStart(2, '0')} 12:00:00`, i % 90 + 1, i < 424 ? '301' : '400'))
  character[1] = { ...character[0] }
  const standard = Array.from({ length: 183 }, (_, i) => row(i % 9, `2024-04-${String(i % 28 + 1).padStart(2, '0')} 12:00:00`, i % 90 + 1, '200'))
  const weapon = Array.from({ length: 212 }, (_, i) => ({ ...row(i % 13, `2023-09-${String(i % 28 + 1).padStart(2, '0')} 12:00:00`, i % 80 + 1, '302'), rate: 1 }))
  return {
    'wish-uid': '900000001',
    'wish-counter-character-event': { pulls: character },
    'wish-counter-standard': { pulls: standard },
    'wish-counter-weapon-event': { pulls: weapon },
  }
}

test('reconhece formato nativo Paimon.moe e conta os 1.088 registros por banner', () => {
  const archive = parseWishArchive(JSON.stringify(makePaimonData()), 'paimon.json', '2026-12-02T00:00:00.000Z')
  assert.equal(archive.provenance.source, 'paimon-moe')
  assert.equal(archive.uid, '900000001')
  assert.equal(archive.records.length, 1088)
  assert.equal(archive.totalRecordCount, 1088)
  assert.equal(archive.invalidRecordCount, 0)
  assert.deepEqual(archive.bannerBreakdown, { 'character-event': 693, standard: 183, 'weapon-event': 212 })
  assert.equal(analyzeWishTracks(archive.records).reduce((sum, track) => sum + track.total, 0), 1088)
  assert.equal(analyzeWishTracks(archive.records).find((track) => track.code === '400')?.total, 269, 'código 400 segue separado no conjunto de desejos de personagem')
  assert.equal(archive.records.filter((record) => record.gachaType === '400').length, 269)
})

test('preserva pull rows com campos repetidos e gera identidade determinística por ocorrência', () => {
  const data = makePaimonData()
  const first = parseWishArchive(JSON.stringify(data), 'one.json', '2026-12-02T00:00:00.000Z')
  const second = parseWishArchive(JSON.stringify(data), 'two.json', '2026-12-03T00:00:00.000Z')
  assert.equal(new Set(first.records.map((record) => record.id)).size, 1088)
  assert.notEqual(first.records[0].id, first.records[1].id, 'duas linhas Paimon idênticas permanecem como ocorrências distintas')
  assert.deepEqual(first.records.map((record) => record.id), second.records.map((record) => record.id))
  assert.equal(first.records[0].itemId, '0')
  assert.equal(first.records[0].pity, 1)
  assert.equal(first.records[0].sourceMetadata.code, '301')
  assert.equal(first.records[0].gachaType, '301')
  assert.equal(first.records[0].rarity, null)
})

test('primeira importação e reimportação são idempotentes, sem persistir no parser', () => {
  const data = JSON.stringify(makePaimonData())
  const archive = parseWishArchive(data, 'real-shaped.json')
  let workspace = addGameAccount(emptyWorkspace(), { uid: '900000001', region: 'America', nickname: 'SORRISU' }, undefined, 'main')
  const preview = buildWishImportPreview(archive, { registeredUids: ['900000001'], activeUid: '900000001' })
  assert.equal(preview.addCount, 1088)
  assert.equal(preview.existingCount, 0)
  assert.equal(workspace.dataByUid['900000001']?.wishes, undefined, 'a prévia não persiste registros antes da confirmação')
  workspace = saveWishes(workspace, preview.uid, preview.archive)
  assert.equal(workspace.dataByUid['900000001'].wishes.records.length, 1088)
  assert.equal(workspace.accounts[0].sourceStatus.wishes.outcome, 'imported')
  assert.equal(workspace.history[0].count, 1088)

  const repeat = parseWishArchive(data, 'real-shaped.json')
  const repeatPreview = buildWishImportPreview(repeat, { registeredUids: ['900000001'], activeUid: '900000001', existing: workspace.dataByUid['900000001'].wishes })
  assert.equal(repeatPreview.addCount, 0)
  assert.equal(repeatPreview.existingCount, 1088)
  workspace = saveWishes(workspace, repeatPreview.uid, repeatPreview.archive)
  assert.equal(workspace.dataByUid['900000001'].wishes.records.length, 1088)
})

test('rejeita UID nativo não cadastrado e associa UID ausente somente via preview', () => {
  const archive = parseWishArchive(JSON.stringify(makePaimonData()), 'paimon.json')
  assert.throws(() => buildWishImportPreview(archive, { registeredUids: [], activeUid: '800000001' }), /não está cadastrado/)
  const withoutUid = { ...makePaimonData() }
  delete withoutUid['wish-uid']
  const pending = parseWishArchive(JSON.stringify(withoutUid), 'no-uid.json')
  assert.equal(pending.uid, undefined)
  const preview = buildWishImportPreview(pending, { registeredUids: ['800000001'], activeUid: '800000001' })
  assert.equal(preview.uid, '800000001')
  assert.match(preview.warnings.join(' '), /não informa UID/)
})

test('JSON inválido e registros incompletos ficam claramente identificados', () => {
  assert.throws(() => parseWishArchive('{broken', 'broken.json'), /JSON válido/)
  const archive = parseWishArchive(JSON.stringify({ 'wish-uid': '900000001', 'wish-counter-standard': { pulls: [{ id: 101, time: 'not-a-date', pity: 2 }] } }), 'partial.json')
  assert.equal(archive.records.length, 0)
  assert.equal(archive.totalRecordCount, 1)
  assert.equal(archive.invalidRecordCount, 1)
  assert.ok(archive.warnings.length > 0)
})

test('UIGF legado e v4 continuam reconhecidos', () => {
  const legacy = parseWishArchive(JSON.stringify({ info: { uigf_version: 'v4.0', uid: '900000001' }, list: [{ id: 'legacy-1', name: 'Item', time: '2026-01-01 00:00:00', gacha_type: '301' }] }), 'legacy.json')
  const v4 = parseWishArchive(JSON.stringify({ info: { version: 'v4.0' }, hk4e: [{ uid: '900000001', list: [{ id: 'v4-1', name: 'Item', time: '2026-01-01 00:00:00', gacha_type: 301 }] }] }), 'v4.json')
  assert.equal(legacy.records[0].id, 'legacy-1')
  assert.equal(v4.records[0].id, 'v4-1')
})

test('seção Desejos apresenta loading, sucesso, erro e estado vazio', () => {
  assert.match(getWishSectionMessage({ status: 'loading' }), /Lendo e validando/)
  assert.match(getWishSectionMessage({ status: 'error', message: 'Arquivo inválido' }), /Arquivo inválido/)
  assert.match(getWishSectionMessage({ status: 'empty' }), /não contém desejos/)
  assert.match(getWishSectionMessage({ status: 'connected', data: { records: [{ id: '1' }], provenance: { source: 'paimon-moe', sourceLabel: 'Paimon.moe', importedAt: 'now' } }, provenance: { source: 'paimon-moe', sourceLabel: 'Paimon.moe', importedAt: 'now' } }), /1 registro importado/)
})
