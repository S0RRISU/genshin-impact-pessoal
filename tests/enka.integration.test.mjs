import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import enkaHandler from '../netlify/functions/enka.mts'
import { mapEnkaApiData, refreshImportedAccountMetadata } from '../src/services/enkaService.ts'
import { parseImportedAccounts, upsertImportedAccount } from '../src/data/accountPersistence.ts'

const catalog = {
  characters: { '10000060': { Element: 'Water', NameTextMapHash: 60, SideIconName: 'UI_AvatarIcon_Side_Yelan', Costumes: { '206001': { avatarId: 10000060, art: 'UI_Costume_YelanCostumeSummer' } } } },
  loc: { pt: { '60': 'Yelan', 'WeaponHash': 'Arco de Teste', 'ArtifactHash': 'Flor de Teste', 'SET': 'Conjunto' }, en: {} },
  supplemental: {
    '10000060': { name: 'Yelan', element: 'Hydro', nation: 'Liyue' },
    '10000888': { name: 'Personagem de Teste', element: 'Cryo', nation: 'Mondstadt' },
  },
}

function fixture(extra = {}) {
  return {
    playerInfo: { nickname: 'Arquivo real', showAvatarInfoList: [{ avatarId: 10000060, level: 90 }] },
    avatarInfoList: [{
      avatarID: 10000060,
      fightPropMap: { '2000': 0, '20': 0.12345678 },
      equipList: [
        { itemId: 'weapon-1', weapon: { level: 90 }, flat: { icon: 'UI_Test_Weapon', nameTextHashMap: 'WeaponHash' } },
        { itemId: 'artifact-1', reliquary: { level: 20 }, flat: { nameTextHashMap: 'ArtifactHash', setNameTextHashMap: 'SET', equipType: 'EQUIP_BRACER', reliquaryMainstat: { mainPropId: 'FIGHT_PROP_HP', propValue: 0 }, reliquarySubstats: [{ appendPropId: 'FIGHT_PROP_CRITICAL', propValue: 0 }] } },
      ],
    }],
    ttl: 60,
    extra: { original: true },
    ...extra,
  }
}

test('UID válido retorna payload Enka original e TTL', async (t) => {
  globalThis.__sorrisuEnkaCache?.clear()
  const originalFetch = globalThis.fetch
  let calls = 0
  globalThis.fetch = async () => { calls++; return Response.json(fixture()) }
  t.after(() => { globalThis.fetch = originalFetch })

  const response = await enkaHandler(new Request('http://localhost/.netlify/functions/enka?uid=123456789'))
  const body = await response.json()
  assert.equal(response.status, 200)
  assert.equal(body.uid, '123456789')
  assert.equal(body.ttlSeconds, 60)
  assert.equal(body.apiData.extra.original, true)
  assert.equal(calls, 1)
})

test('UID inválido falha antes de consultar a API', async (t) => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => { throw new Error('não deveria consultar') }
  t.after(() => { globalThis.fetch = originalFetch })
  const response = await enkaHandler(new Request('http://localhost/.netlify/functions/enka?uid=123'))
  assert.equal(response.status, 400)
  assert.equal((await response.json()).code, 'wrong_uid')
})

test('TTL reutiliza resposta até expirar e busca novamente depois', async (t) => {
  globalThis.__sorrisuEnkaCache?.clear()
  const originalFetch = globalThis.fetch
  const originalNow = Date.now
  const start = originalNow()
  let calls = 0
  globalThis.fetch = async () => { calls++; return Response.json(fixture({ ttl: 30 })) }
  t.after(() => { globalThis.fetch = originalFetch; Date.now = originalNow })
  const url = 'http://localhost/.netlify/functions/enka?uid=987654321'
  await enkaHandler(new Request(url))
  const cached = await enkaHandler(new Request(url))
  assert.equal((await cached.json()).servedFromCache, true)
  assert.equal(calls, 1)
  Date.now = () => start + 31_000
  const refreshed = await enkaHandler(new Request(url))
  assert.equal((await refreshed.json()).servedFromCache, false)
  assert.equal(calls, 2)
})

test('showcase vazio é aceito sem inventar personagem', () => {
  const account = mapEnkaApiData('123456789', fixture({ avatarInfoList: [] }), '2026-12-01T00:00:00.000Z', catalog)
  assert.deepEqual(account.characters, [])
})

test('personagem sem costumeId mantém a arte padrão', () => {
  const account = mapEnkaApiData('123456789', fixture(), '2026-12-01T00:00:00.000Z', catalog)
  const character = account.characters[0]
  assert.equal(character.costumeId, undefined)
  assert.equal(character.costumeArtUrl, undefined)
  assert.equal(character.splashArtUrl, 'https://enka.network/ui/UI_Gacha_AvatarImg_Yelan.png')
})

test('costumeId conhecido só resolve quando personagem e catálogo coincidem', async () => {
  const raw = fixture({ playerInfo: { nickname: 'Arquivo real', showAvatarInfoList: [{ avatarId: 10000060, level: 90, costumeId: 206001 }] } })
  const account = mapEnkaApiData('123456789', raw, '2026-12-01T00:00:00.000Z', catalog)
  const character = account.characters[0]
  assert.equal(character.costumeId, 206001)
  assert.equal(character.costumeArtUrl, 'https://enka.network/ui/UI_Costume_YelanCostumeSummer.png')
  assert.match(character.assetSources?.costume ?? '', /Genshin UI.*arte de traje original.*CDN de assets/)

  const enkaCharacters = JSON.parse(await readFile(new URL('../public/data/enka/characters.json', import.meta.url), 'utf8'))
  assert.equal(enkaCharacters['10000060'].Costumes['206001'].avatarId, 10000060)
  assert.equal(enkaCharacters['10000060'].Costumes['206001'].art, 'UI_Costume_YelanCostumeSummer')
})

test('costumeId desconhecido é preservado sem trocar a arte padrão', () => {
  const raw = fixture({ playerInfo: { nickname: 'Arquivo real', showAvatarInfoList: [{ avatarId: 10000060, level: 90, costumeId: '299999' }] } })
  const account = mapEnkaApiData('123456789', raw, '2026-12-01T00:00:00.000Z', catalog)
  const character = account.characters[0]
  assert.equal(character.costumeId, '299999')
  assert.equal(character.costumeArtUrl, undefined)
  assert.equal(character.splashArtUrl, 'https://enka.network/ui/UI_Gacha_AvatarImg_Yelan.png')
})

test('costume sem imagem segura ou associado a outro personagem mantém splash padrão', () => {
  const raw = fixture({ playerInfo: { nickname: 'Arquivo real', showAvatarInfoList: [{ avatarId: 10000060, level: 90, costumeId: 206001 }] } })
  const invalidImageCatalog = { ...catalog, characters: { '10000060': { ...catalog.characters['10000060'], Costumes: { '206001': { avatarId: 10000060, art: 'invalid costume icon' } } } } }
  const missingImage = mapEnkaApiData('123456789', raw, '2026-12-01T00:00:00.000Z', invalidImageCatalog).characters[0]
  assert.equal(missingImage.costumeId, 206001)
  assert.equal(missingImage.costumeArtUrl, undefined)
  assert.equal(missingImage.splashArtUrl, 'https://enka.network/ui/UI_Gacha_AvatarImg_Yelan.png')

  const wrongCharacterCatalog = { ...catalog, characters: { '10000060': { ...catalog.characters['10000060'], Costumes: { '206001': { avatarId: 10000014, art: 'UI_Costume_YelanCostumeSummer' } } } } }
  const mismatchedImage = mapEnkaApiData('123456789', raw, '2026-12-01T00:00:00.000Z', wrongCharacterCatalog).characters[0]
  assert.equal(mismatchedImage.costumeArtUrl, undefined)
})

test('costumeId original e payload Enka sobrevivem à persistência local', () => {
  const raw = fixture({ playerInfo: { nickname: 'Arquivo real', showAvatarInfoList: [{ avatarId: 10000060, level: 90, costumeId: 206001 }] } })
  const account = mapEnkaApiData('123456789', raw, '2026-12-01T00:00:00.000Z', catalog)
  const persisted = parseImportedAccounts(JSON.stringify(upsertImportedAccount([], account)))[0]
  assert.equal(persisted.characters[0].costumeId, 206001)
  assert.deepEqual(persisted.rawSourcePayload, raw)
  assert.equal(persisted.characters[0].costumeArtUrl, 'https://enka.network/ui/UI_Costume_YelanCostumeSummer.png')
})

test('personagens desconhecidos não entram no carrossel e preservam o payload bruto', () => {
  const unknown = { avatarID: 10000126, equipList: [{ marker: 'raw' }] }
  const raw = fixture({ avatarInfoList: [unknown] })
  const account = mapEnkaApiData('123456789', raw, '2026-12-01T00:00:00.000Z', { ...catalog, supplemental: {} })
  assert.equal(account.characters.length, 0)
  assert.equal(account.unmappedCharacters?.[0].avatarId, '10000126')
  assert.deepEqual(account.unmappedCharacters?.[0].raw, unknown)
  assert.deepEqual(account.rawSourcePayload, raw)
})

test('ID 10000126 é reconhecido como Zibai com Geo e Liyue, sem nome inventado', async () => {
  const raw = fixture({ avatarInfoList: [{ avatarID: 10000126, equipList: [] }] })
  const account = mapEnkaApiData('123456789', raw, '2026-12-01T00:00:00.000Z', { ...catalog, supplemental: { ...catalog.supplemental, '10000126': { name: 'Zibai', element: 'Geo', nation: 'Liyue', sideIconName: 'UI_AvatarIcon_Side_Zibai', splashIconName: 'UI_Gacha_AvatarImg_Zibai' } } })
  const character = account.characters[0]
  assert.equal(character.id, '10000126')
  assert.equal(character.name, 'Zibai')
  assert.equal(character.element, 'Geo')
  assert.equal(character.nation, 'Liyue')
  const committedCatalog = JSON.parse(await readFile(new URL('../public/data/characters/catalog.json', import.meta.url), 'utf8'))
  assert.equal(committedCatalog.characters['10000126'].name, 'Zibai')
  assert.ok(committedCatalog.characters['10000126'].sourceUrl)
})

test('mapeia elementos, nação e imagem ausente sem mostrar personagem inventado', () => {
  const raw = fixture({ avatarInfoList: [{ avatarID: 10000888, fightPropMap: { '2000': 0 }, equipList: [] }] })
  const account = mapEnkaApiData('123456789', raw, '2026-12-01T00:00:00.000Z', { ...catalog, characters: {} })
  const character = account.characters[0]
  assert.equal(character.name, 'Personagem de Teste')
  assert.equal(character.element, 'Cryo')
  assert.equal(character.nation, 'Mondstadt')
  assert.equal(character.avatarUrl, undefined)
  assert.equal(character.stats?.maxHp, 0)
  assert.equal(character.stats?.attack, undefined)
})

test('arma sem texto localizado e artefato sem ícone não recebem dados falsos', () => {
  const raw = fixture({ avatarInfoList: [{ avatarID: 10000060, equipList: [
    { itemId: 'weapon-missing', weapon: { level: 1 }, flat: { icon: undefined } },
    { itemId: 'artifact-missing', reliquary: { level: 0 }, flat: { icon: undefined, equipType: 'EQUIP_BRACER', reliquaryMainstat: { mainPropId: 'FIGHT_PROP_HP' }, reliquarySubstats: [{ appendPropId: 'FIGHT_PROP_CRITICAL' }] } },
  ] }] })
  const account = mapEnkaApiData('123456789', raw, '2026-12-01T00:00:00.000Z', catalog)
  const character = account.characters[0]
  assert.equal(character.weapon?.iconUrl, undefined)
  assert.match(character.weapon?.name ?? '', /indisponível/)
  assert.equal(character.artifacts?.[0].iconUrl, undefined)
  assert.equal(character.artifacts?.[0].mainStat, undefined)
  assert.deepEqual(character.artifacts?.[0].substats, [])
})

test('nome do elemento e valores zero/precisão são preservados', () => {
  const account = mapEnkaApiData('123456789', fixture(), '2026-12-01T00:00:00.000Z', catalog)
  const character = account.characters[0]
  assert.equal(character.element, 'Hydro')
  assert.equal(character.stats?.maxHp, 0)
  assert.equal(character.stats?.critRate, 0.12345678)
  assert.equal(character.stats?.attack, undefined)
  assert.equal(character.artifacts?.[0].mainStat?.value, 0)
  assert.equal(character.artifacts?.[0].substats?.[0].value, 0)
})

test('converte nível de reliquary Enka de 1–21 para aprimoramento real de +0–+20', () => {
  const mapLevel = (rawLevel) => mapEnkaApiData('123456789', fixture({ avatarInfoList: [{ avatarID: 10000060, equipList: [
    { itemId: `artifact-${rawLevel}`, reliquary: { level: rawLevel }, flat: { equipType: 'EQUIP_BRACER' } },
  ] }] }), '2026-12-01T00:00:00.000Z', catalog).characters[0].artifacts[0].level
  assert.equal(mapLevel(1), 0)
  assert.equal(mapLevel(20), 19)
  assert.equal(mapLevel(21), 20)
  assert.equal(mapLevel(0), undefined)
})

test('resolve splash art pelo identificador oficial de UI_Gacha_AvatarImg no catálogo Enka', () => {
  const testCatalog = {
    ...catalog,
    characters: { '10000888': { Element: 'Ice', SideIconName: 'UI_AvatarIcon_Side_TestCharacter' } },
  }
  const raw = fixture({ avatarInfoList: [{ avatarID: 10000888, equipList: [] }] })
  const character = mapEnkaApiData('123456789', raw, '2026-12-01T00:00:00.000Z', testCatalog).characters[0]
  assert.equal(character.splashArtUrl, 'https://enka.network/ui/UI_Gacha_AvatarImg_TestCharacter.png')
  assert.match(character.assetSources.splash, /Genshin UI.*arte original.*CDN de assets/)
})

test('reimportação substitui a mesma fonte/UID; armazenamento recarregado mantém dados', () => {
  const account = mapEnkaApiData('123456789', fixture(), '2026-12-01T00:00:00.000Z', catalog)
  const one = upsertImportedAccount([], account)
  const two = upsertImportedAccount(one, { ...account, nickname: 'Atualizada' })
  assert.equal(two.length, 1)
  assert.equal(two[0].nickname, 'Atualizada')
  assert.equal(parseImportedAccounts(JSON.stringify(two))[0].uid, '123456789')
  assert.deepEqual(parseImportedAccounts('not-json'), [])
})

test('assets locais documentam Yelan, Zibai e os sete elementos', async () => {
  const sources = await readFile(new URL('../public/assets/ASSET_SOURCES.md', import.meta.url), 'utf8')
  assert.match(sources, /UI_Gacha_AvatarImg_Yelan/)
  assert.match(sources, /UI_Gacha_AvatarImg_Zibai/)
  for (const element of ['hydro', 'pyro', 'anemo', 'cryo', 'electro', 'geo', 'dendro']) {
    const icon = await readFile(new URL(`../public/assets/elements/${element}.png`, import.meta.url))
    assert.ok(icon.byteLength > 1000)
  }
})

test('migra metadados Enka já persistidos sem apagar outros dados da personagem', async (t) => {
  const originalFetch = globalThis.fetch
  const supplemental = JSON.parse(await readFile(new URL('../public/data/characters/catalog.json', import.meta.url), 'utf8'))
  globalThis.fetch = async (url) => {
    const path = String(url)
    if (path.endsWith('/data/enka/characters.json')) return Response.json({ '10000060': { Element: 'Water', NameTextMapHash: 60, SideIconName: 'UI_AvatarIcon_Side_Yelan' } })
    if (path.endsWith('/data/enka/loc.json')) return Response.json({ pt: { '60': 'Yelan' }, en: {} })
    return Response.json(supplemental)
  }
  t.after(() => { globalThis.fetch = originalFetch })
  const oldAccount = {
    uid: '123456789', nickname: 'Perfil', characters: [
      { id: '10000126', name: 'Personagem · 10000126', level: 80, stats: { maxHp: 1 }, provenance: { source: 'enka', sourceLabel: 'Enka', importedAt: '2026-01-01T00:00:00.000Z' } },
      { id: '99999999', name: 'Personagem · 99999999', provenance: { source: 'enka', sourceLabel: 'Enka', importedAt: '2026-01-01T00:00:00.000Z' } },
    ], provenance: { source: 'enka', sourceLabel: 'Enka', importedAt: '2026-01-01T00:00:00.000Z' },
  }
  const updated = await refreshImportedAccountMetadata(oldAccount)
  assert.equal(updated.characters.length, 1)
  assert.equal(updated.characters[0].name, 'Zibai')
  assert.equal(updated.characters[0].level, 80)
  assert.equal(updated.characters[0].stats.maxHp, 1)
  assert.equal(updated.unmappedCharacters?.[0].avatarId, '99999999')
  assert.equal(updated.unmappedCharacters?.[0].rawKind, 'legacy-mapped-record')
})
