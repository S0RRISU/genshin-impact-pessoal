import test from 'node:test'
import assert from 'node:assert/strict'
import {
  addBuildSnapshots,
  BUILD_HISTORY_PER_CHARACTER_LIMIT,
  BUILD_HISTORY_PER_UID_LIMIT,
  buildHistoryStorageKey,
  compareStatFields,
  createBuildSnapshots,
  diffBuildSnapshots,
  readBuildHistory,
  writeBuildHistory,
} from '../src/data/buildHistory.ts'

const UID_A = '900000001'
const UID_B = '900000002'
const at = (day) => `2026-04-${String(day).padStart(2, '0')}T12:00:00.000Z`

function account(uid = UID_A, changes = {}) {
  const character = {
    id: '10000060', name: 'Yelan', level: 90, stats: { maxHp: 30000, critRate: 0.72, attack: 0 },
    weapon: { id: 'weapon-1', name: 'Arco', level: 90, refinement: 1, provenance: { source: 'enka', importedAt: at(1), sourceLabel: 'Enka' } },
    artifacts: [
      { id: 'flower-1', name: 'Flor', slot: 'EQUIP_BRACER', level: 20, setName: 'Set A', mainStat: { name: 'HP', value: 4780 }, substats: [{ name: 'Taxa Crítica', value: 0.039 }, { name: 'Vida', value: 299 }], provenance: { source: 'enka', importedAt: at(1), sourceLabel: 'Enka' } },
    ],
    provenance: { source: 'enka', uid, importedAt: at(1), sourceLabel: 'Enka' },
    ...changes,
  }
  return { uid, characters: [character], provenance: { source: 'enka', uid, importedAt: at(1), sourceLabel: 'Enka' }, rawSourcePayload: { avatarInfoList: [{ avatarID: 10000060 }] } }
}

function memoryStorage() {
  const values = new Map()
  return {
    values,
    getItem(key) { return values.get(key) ?? null },
    setItem(key, value) { values.set(key, value) },
  }
}

test('canonicaliza ordem de stats e substats e deduplica capturas equivalentes', () => {
  const first = createBuildSnapshots(account(), at(1))
  const reordered = account(UID_A, {
    stats: { attack: 0, critRate: 0.72, maxHp: 30000 },
    artifacts: [{ ...account().characters[0].artifacts[0], substats: [...account().characters[0].artifacts[0].substats].reverse() }],
  })
  const second = createBuildSnapshots(reordered, at(2))
  assert.equal(first[0].fingerprint, second[0].fingerprint)
  const result = addBuildSnapshots(first, second, UID_A)
  assert.equal(result.ok, true)
  assert.equal(result.addedCount, 0)
  assert.equal(result.snapshots.length, 1)
})

test('mudança real de arma, artefato, nível ou atributo cria snapshot distinto', () => {
  const first = createBuildSnapshots(account(), at(1))
  const cases = [
    account(UID_A, { weapon: { ...account().characters[0].weapon, level: 80 } }),
    account(UID_A, { artifacts: [{ ...account().characters[0].artifacts[0], level: 19 }] }),
    account(UID_A, { stats: { ...account().characters[0].stats, maxHp: 30001 } }),
  ]
  for (const changed of cases) assert.notEqual(createBuildSnapshots(changed, at(2))[0].fingerprint, first[0].fingerprint)
})

test('identidade permanece distinta para mudanças no mesmo instante e recusa histórico de outro UID', () => {
  const first = createBuildSnapshots(account(), at(1))
  const changedAtSameTime = createBuildSnapshots(account(UID_A, { stats: { maxHp: 30001 } }), at(1))
  assert.notEqual(first[0].id, changedAtSameTime[0].id)
  assert.equal(addBuildSnapshots(first, changedAtSameTime, UID_A).snapshots.length, 2)
  const foreign = createBuildSnapshots(account(UID_B), at(1))
  assert.equal(addBuildSnapshots(foreign, first, UID_A).error, 'invalid_snapshot')
})

test('slot ausente no contrato equipList fica unavailable; zero continua present e unequipped é explícito', () => {
  const snapshot = createBuildSnapshots(account(), at(1))[0]
  assert.equal(snapshot.artifacts.flower.status, 'present')
  assert.equal(snapshot.artifacts.plume.status, 'unavailable')
  assert.equal(snapshot.stats.attack, 0)
  const empty = { ...snapshot, weapon: { status: 'unequipped' } }
  const diff = diffBuildSnapshots(snapshot, empty)
  assert.equal(diff.weapon.after.status, 'unequipped')
  assert.equal(diff.stats.attack.delta, 0)
  assert.equal(diff.stats.maxHp.delta, 0)
})

test('diff calcula delta somente para dois valores present', () => {
  const before = createBuildSnapshots(account(), at(1))[0]
  const after = createBuildSnapshots(account(UID_A, { stats: { maxHp: 31000 } }), at(2))[0]
  const diff = diffBuildSnapshots(before, after)
  assert.equal(diff.stats.maxHp.delta, 1000)
  assert.equal(diff.stats.critRate.after.status, 'unavailable')
  assert.equal(Object.hasOwn(diff.stats.critRate, 'delta'), false)
  assert.equal(diff.artifacts.plume.after.status, 'unavailable')
})

test('classifica comparação de atributos nos cinco estados sem tratar ausência como zero', () => {
  const present = (value) => ({ status: 'present', value })
  const unavailable = { status: 'unavailable' }

  const unchanged = compareStatFields(present(0), present(0))
  assert.equal(unchanged.status, 'unchanged')
  assert.equal('delta' in unchanged, false)

  const changed = compareStatFields(present(10.25), present(12.75))
  assert.equal(changed.status, 'changed')
  assert.equal(changed.delta, 2.5)

  const lost = compareStatFields(present(5), unavailable)
  assert.equal(lost.status, 'no_longer_available')
  assert.equal(lost.before, 5)
  assert.deepEqual(lost.after, unavailable)

  const gained = compareStatFields(unavailable, present(5))
  assert.equal(gained.status, 'newly_available')
  assert.deepEqual(gained.before, unavailable)
  assert.equal(gained.after, 5)

  const missing = compareStatFields(unavailable, unavailable)
  assert.equal(missing.status, 'unavailable')
  assert.equal('delta' in missing, false)
})

test('snapshots são isolados por UID e personagem removido da vitrine permanece no histórico', () => {
  const first = createBuildSnapshots(account(UID_A), at(1))
  const secondUid = createBuildSnapshots(account(UID_B), at(2))
  const saved = addBuildSnapshots(first, secondUid, UID_A)
  assert.equal(saved.ok, false)
  assert.equal(saved.error, 'invalid_snapshot')
  const retained = addBuildSnapshots(first, [], UID_A)
  assert.deepEqual(retained.snapshots, first)
})

test('mantém primeiro snapshot e 14 mais recentes por personagem', () => {
  let history = []
  for (let day = 1; day <= 20; day += 1) {
    const capture = createBuildSnapshots(account(UID_A, { stats: { maxHp: 30000 + day } }), at(day))
    const result = addBuildSnapshots(history, capture, UID_A)
    assert.equal(result.ok, true)
    history = result.snapshots
  }
  assert.equal(history.length, BUILD_HISTORY_PER_CHARACTER_LIMIT)
  assert.equal(history[0].capturedAt, at(1))
  assert.equal(history.at(-1).capturedAt, at(20))
})

test('teto global 200 preserva marcos iniciais quando dezenas de personagens têm histórico', () => {
  let history = []
  for (let character = 10000000; character < 10000030; character += 1) {
    for (let version = 0; version < 8; version += 1) {
      const row = createBuildSnapshots(account(UID_A, { id: String(character), stats: { attack: version } }), at(version + 1))[0]
      const result = addBuildSnapshots(history, [row], UID_A)
      assert.equal(result.ok, true)
      history = result.snapshots
    }
  }
  assert.equal(history.length, BUILD_HISTORY_PER_UID_LIMIT)
  for (let character = 10000000; character < 10000030; character += 1) {
    assert.ok(history.some((snapshot) => snapshot.characterId === String(character) && snapshot.capturedAt === at(1)))
  }
  for (const characterId of new Set(history.map((snapshot) => snapshot.characterId))) {
    assert.ok(history.filter((snapshot) => snapshot.characterId === characterId).length <= BUILD_HISTORY_PER_CHARACTER_LIMIT)
  }
})

test('quando 200 marcos iniciais protegem o teto, nova faixa é rejeitada sem apagar histórico', () => {
  let history = []
  for (let character = 10000000; character < 10000200; character += 1) {
    history.push(createBuildSnapshots(account(UID_A, { id: String(character) }), at(1))[0])
  }
  const newCharacter = createBuildSnapshots(account(UID_A, { id: '10000300' }), at(2))
  const result = addBuildSnapshots(history, newCharacter, UID_A)
  assert.equal(result.ok, false)
  assert.equal(result.error, 'retention_limit')
  assert.equal(result.snapshots.length, BUILD_HISTORY_PER_UID_LIMIT)
})

test('localStorage usa chave isolada e captura falha de quota sem propagar exceção', () => {
  const storage = memoryStorage()
  assert.equal(buildHistoryStorageKey(UID_A), `sorrisu:build-history:${UID_A}`)
  const written = writeBuildHistory(storage, UID_A, [], createBuildSnapshots(account(), at(1)))
  assert.equal(written.ok, true)
  assert.equal(readBuildHistory(storage, UID_A).snapshots.length, 1)
  const quota = { getItem() { return null }, setItem() { const error = new Error('quota'); error.name = 'QuotaExceededError'; throw error } }
  const failed = writeBuildHistory(quota, UID_A, [], createBuildSnapshots(account(), at(1)))
  assert.equal(failed.ok, false)
  assert.equal(failed.error, 'storage_error')
})

test('datas inválidas e snapshots de outro UID são rejeitados', () => {
  assert.deepEqual(createBuildSnapshots(account(), 'not-a-date'), [])
  const snapshot = createBuildSnapshots(account(UID_B), at(1))
  assert.equal(addBuildSnapshots([], snapshot, UID_A).error, 'invalid_snapshot')
})
