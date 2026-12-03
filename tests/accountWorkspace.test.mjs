import test from 'node:test'
import assert from 'node:assert/strict'
import {
  addGameAccount,
  createWorkspaceBackup,
  emptyWorkspace,
  mergeEnkaAccount,
  mergeWishArchives,
  migrateLegacyWorkspace,
  parseWorkspace,
  removeGameAccount,
  saveEnkaData,
  saveHoyolabData,
  saveWishes,
  selectActiveUid,
} from '../src/data/accountWorkspace.ts'

const provenance = (source, uid, importedAt = '2026-12-01T00:00:00.000Z') => ({ source, uid, sourceLabel: source, importedAt })
const enka = (uid, characters) => ({ uid, characters, provenance: provenance('enka', uid), rawSourcePayload: { playerInfo: { uid } } })
const wish = (uid, records) => ({ uid, records, provenance: provenance('uigf', uid) })

test('novo UID sem resposta Enka mantem nickname vazio e estado pendente', () => {
  const workspace = addGameAccount(emptyWorkspace(), { uid: '900000001', region: 'TW_HK_MO' }, '2026-01-01T00:00:00.000Z', 'pending')
  assert.equal(workspace.accounts[0].nickname, '')
  assert.equal(workspace.accounts[0].sourceStatus.enka.outcome, 'pending')
})

test('multi-conta ativa troca UID sem compartilhar dados hoYoLAB ou personagens', () => {
  let workspace = emptyWorkspace()
  workspace = addGameAccount(workspace, { uid: '900000001', region: 'America', nickname: 'SORRISU' }, '2026-01-01T00:00:00.000Z', 'main')
  workspace = addGameAccount(workspace, { uid: '800000001', region: 'Europe', nickname: 'Alt' }, '2026-01-02T00:00:00.000Z', 'alt')
  workspace = saveEnkaData(workspace, '900000001', enka('900000001', [{ id: 'yelan' }]))
  workspace = saveHoyolabData(workspace, '900000001', { stats: { achievements: 10 } }, { ...provenance('hoyolab', '900000001'), externalId: 'bridge-account' }, '2026-01-03T00:00:00.000Z', 'success')
  workspace = saveEnkaData(workspace, '800000001', enka('800000001', [{ id: 'mavuika' }]))
  workspace = selectActiveUid(workspace, '800000001')
  assert.equal(workspace.dataByUid[workspace.activeUid].enka.characters[0].id, 'mavuika')
  assert.equal(workspace.dataByUid[workspace.activeUid].hoyolab, undefined)
  assert.equal(workspace.dataByUid['900000001'].enka.characters[0].id, 'yelan')
})

test('Enka atualiza personagem correspondente sem remover personagens fora do showcase', () => {
  const previous = enka('900000001', [{ id: 'yelan', stats: { hp: 1 } }, { id: 'mavuika' }])
  const incoming = enka('900000001', [{ id: 'yelan', stats: { hp: 2 } }])
  const merged = mergeEnkaAccount(previous, incoming)
  assert.deepEqual(merged.characters.map((character) => character.id), ['yelan', 'mavuika'])
  assert.deepEqual(merged.characters[0].stats, { hp: 2 })
})

test('migração copia dados legados por UID e não muda o valor serializado legado', () => {
  const legacyAccount = enka('900000001', [{ id: 'yelan' }])
  const serialized = JSON.stringify([legacyAccount])
  const workspace = migrateLegacyWorkspace(serialized, JSON.stringify([{ uid: '900000001', at: '2026-01-01T00:00:00.000Z', outcome: 'imported' }]))
  assert.equal(workspace.accounts[0].uid, '900000001')
  assert.equal(workspace.dataByUid['900000001'].enka.characters[0].id, 'yelan')
  assert.equal(workspace.accounts[0].nickname, '')
  assert.equal(workspace.accounts[0].sourceStatus.enka.outcome, 'pending')
  assert.equal(workspace.history[0].uid, '900000001')
  assert.equal(JSON.stringify([legacyAccount]), serialized)
})

test('dados legados sem UID ficam recuperáveis, sem atribuição automática', () => {
  const legacy = [{ characters: [], provenance: provenance('enka', undefined) }]
  const workspace = migrateLegacyWorkspace(JSON.stringify(legacy), null)
  assert.equal(workspace.accounts.length, 0)
  assert.equal(workspace.legacyUnassigned.length, 1)
})

test('desejos deduplicam por identificador e permanecem isolados por UID', () => {
  const existing = wish('900000001', [{ id: 'g1', name: 'A', time: '2026-01-01', gachaType: '301', rarity: 5 }])
  const incoming = wish('900000001', [{ id: 'g1', name: 'A', time: '2026-01-01', gachaType: '301', rarity: 5 }, { id: 'g2', name: 'B', time: '2026-01-02', gachaType: '301', rarity: 4 }])
  const merged = mergeWishArchives(existing, incoming, '900000001')
  assert.equal(merged.records.length, 2)
  let workspace = emptyWorkspace()
  workspace = addGameAccount(workspace, { uid: '900000001', region: 'America', nickname: 'A' }, undefined, 'a')
  workspace = addGameAccount(workspace, { uid: '800000001', region: 'Asia', nickname: 'B' }, undefined, 'b')
  workspace = saveWishes(workspace, '900000001', incoming)
  assert.equal(workspace.dataByUid['800000001']?.wishes, undefined)
})

test('remover conta da lista preserva os dados armazenados do UID', () => {
  let workspace = addGameAccount(emptyWorkspace(), { uid: '900000001', region: 'America', nickname: 'Main' }, undefined, 'a')
  workspace = saveEnkaData(workspace, '900000001', enka('900000001', [{ id: 'yelan' }]))
  const updated = removeGameAccount(workspace, '900000001')
  assert.equal(updated.accounts.length, 0)
  assert.equal(updated.dataByUid['900000001'].enka.characters[0].id, 'yelan')
})

test('backup redige chaves privadas e workspace recarrega do JSON versionado', () => {
  const workspace = addGameAccount(emptyWorkspace(), { uid: '900000001', region: 'America', nickname: 'Main' }, undefined, 'a')
  const unsafe = { ...workspace, dataByUid: { '900000001': { manual: { cookie: 'never export', note: 'keep' } } } }
  const backup = createWorkspaceBackup(unsafe)
  const serialized = JSON.stringify(backup)
  assert.doesNotMatch(serialized, /never export|cookie/i)
  assert.equal(parseWorkspace(serialized).accounts[0].uid, '900000001')
  assert.equal(parseWorkspace('{broken'), undefined)
})

test('parser de persistencia recusa dados cruzados entre UIDs ou campos secretos', () => {
  const base = addGameAccount(emptyWorkspace(), { uid: '900000001', region: 'America', nickname: 'Main' }, undefined, 'a')
  const crossed = { ...base, dataByUid: { '900000001': { enka: enka('800000001', []) } } }
  const secret = { ...base, dataByUid: { '900000001': { manual: { ltuid_v2: 'must-not-persist' } } } }
  assert.equal(parseWorkspace(JSON.stringify(crossed)), undefined)
  assert.equal(parseWorkspace(JSON.stringify(secret)), undefined)
  assert.throws(() => saveWishes(base, '900000001', wish('800000001', [])), /outro UID/)
})
