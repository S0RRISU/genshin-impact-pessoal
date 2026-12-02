import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { formatAttribute, resolveSelectedCharacter } from '../src/data/overviewPresentation.ts'
import { getCharacterAssets, getRegionBackground, getRegionalOverlay, getTeyvatBackground } from '../src/data/themeConfig.ts'

// Unit-only fixtures. These records are never imported by the production app.
const characters = [
  { id: '10000126', name: 'Zibai', nation: 'Liyue', element: 'Geo', stats: { maxHp: 11111 }, weapon: { id: 'test-zibai-weapon' }, artifacts: [{ id: 'test-zibai-artifact' }] },
  { id: '10000106', name: 'Mavuika', nation: 'Natlan', element: 'Pyro', stats: { maxHp: 22222 }, weapon: { id: 'test-mavuika-weapon' }, artifacts: [{ id: 'test-mavuika-artifact' }] },
  { id: '10000060', name: 'Yelan', nation: 'Liyue', element: 'Hydro', stats: { maxHp: 33333 }, weapon: { id: 'test-yelan-weapon' }, artifacts: [{ id: 'test-yelan-artifact' }] },
  { id: '10000116', name: 'Ineffa', nation: 'Nod-Krai', element: 'Electro', stats: { maxHp: 44444 }, weapon: { id: 'test-ineffa-weapon' }, artifacts: [{ id: 'test-ineffa-artifact' }] },
  { id: '10000133', name: 'Sandrone', nation: 'Snezhnaya', element: 'Cryo', stats: { maxHp: 55555 }, weapon: { id: 'test-sandrone-weapon' }, artifacts: [{ id: 'test-sandrone-artifact' }] },
].map((character) => ({
  ...character,
  provenance: { source: 'enka', sourceLabel: 'test fixture', importedAt: '2026-01-01T00:00:00.000Z' },
}))

test('attribute display uses Brazilian separators and percent precision without mutating raw data', () => {
  const rawCritRate = 0.63549
  assert.equal(formatAttribute('critRate', rawCritRate), '63,5%')
  assert.equal(formatAttribute('maxHp', 39728), '39.728')
  assert.equal(formatAttribute('attack', 1209), '1.209')
  assert.equal(rawCritRate, 0.63549)
})

test('selecting the requested characters resolves each matching record and region', () => {
  for (const id of ['10000126', '10000106', '10000060', '10000116', '10000133']) {
    const selected = resolveSelectedCharacter(characters, id)
    const source = characters.find((character) => character.id === id)
    assert.equal(selected, source)
    assert.equal(selected?.weapon?.id, `test-${selected?.name.toLowerCase()}-weapon`)
    assert.equal(selected?.artifacts?.[0]?.id, `test-${selected?.name.toLowerCase()}-artifact`)
    assert.equal(selected?.stats?.maxHp, source?.stats.maxHp)
  }
  assert.equal(resolveSelectedCharacter(characters, null), null)
  assert.equal(resolveSelectedCharacter(characters, 'unknown-id'), null)
})

test('all eight region scenes and the neutral Teyvat image resolve to local assets', () => {
  for (const nation of ['Mondstadt', 'Liyue', 'Inazuma', 'Sumeru', 'Fontaine', 'Natlan', 'Nod-Krai', 'Snezhnaya']) {
    const background = getRegionBackground(nation)
    assert.ok(background?.startsWith('/assets/regions/'))
    assert.ok(existsSync(`public${background}`))
  }
  assert.ok(existsSync(`public${getTeyvatBackground()}`))
  assert.equal(getRegionBackground('Unknown Nation'), undefined)
})

test('nation selects the background while element only changes its overlay', () => {
  assert.equal(getRegionBackground(characters[0].nation), getRegionBackground(characters[2].nation))
  assert.notEqual(getRegionalOverlay('Geo')?.accent, getRegionalOverlay('Hydro')?.accent)
  assert.equal(getRegionBackground('Natlan'), '/assets/regions/natlan/background.webp')
  assert.equal(getRegionBackground(characters[3].nation), '/assets/regions/nodkrai/background.webp')
  assert.equal(getRegionBackground(characters[4].nation), '/assets/regions/snezhnaya/background.webp')
  assert.equal(getRegionalOverlay('Cryo')?.accent, '#9eeaff')
})

test('character avatar and splash art stay separate from region and element configuration', () => {
  const artwork = getCharacterAssets({ avatarUrl: '/avatar.png', splashArtUrl: '/splash.png' })
  assert.deepEqual(artwork, { characterAvatar: '/avatar.png', characterSplashArt: '/splash.png' })
})

test('the regional background is mounted globally behind the page, not inside the character card', () => {
  const app = readFileSync('src/App.tsx', 'utf8')
  const css = readFileSync('src/App.css', 'utf8')
  assert.ok(app.indexOf('<GlobalRegionBackground') < app.indexOf('<Header'))
  assert.doesNotMatch(app, /region-scene/)
  assert.match(css, /\.global-region-background\{position:fixed;inset:0/)
  assert.match(css, /background-size:cover;background-position:center;background-repeat:no-repeat/)
  assert.match(css, /\.panel\{background:linear-gradient\(142deg,rgba\(14,39,80,\.62\),rgba\(4,17,43,\.72\)\)/)
})
