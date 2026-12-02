import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolveSelectedCharacter } from '../src/data/overviewPresentation.ts'
import { getCharacterAssets, getRegionBackground, getRegionalOverlay } from '../src/data/themeConfig.ts'

const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8')
const css = await readFile(new URL('../src/App.css', import.meta.url), 'utf8')

test('character section uses its own three-zone sheet and leaves Overview as a separate route', () => {
  assert.match(app, /section === 'Personagens'[\s\S]*?<CharacterSheet/)
  assert.match(app, /function CharacterSheet[\s\S]*?sheet-stage-zone[\s\S]*?sheet-equipment-zone[\s\S]*?sheet-artifacts-zone/)
  assert.match(app, /<Overview accountState=/)
  assert.match(css, /\.character-sheet-grid\{display:grid;grid-template-columns:minmax\(310px/)
})

test('sheet displays only imported weapon, artifact, stat, and progression data', () => {
  assert.match(app, /weapon\.level != null/)
  assert.match(app, /weapon\.refinement != null/)
  assert.match(app, /weapon\.baseAttack != null/)
  assert.match(app, /artifact\.mainStat \?/)
  assert.match(app, /artifact\.substats \?\? \[\]/)
  assert.match(app, /Constelações[\s\S]*?Indisponíveis nesta fonte/)
  assert.match(app, /Talentos[\s\S]*?Níveis não fornecidos/)
  assert.match(app, /Nota pessoal · Não calculada/)
  assert.match(app, /Percentil global[\s\S]*?Indisponível/)
})

test('artifact CV uses only imported critical values and formats only for display', () => {
  assert.match(app, /rate !== undefined && damage !== undefined \? rate \* 2 \+ damage : undefined/)
  assert.match(app, /formatCV\(cv\)/)
  assert.match(app, /maximumFractionDigits: 1/)
  assert.match(app, /isCritRateName/)
  assert.match(app, /isCritDamageName/)
})

test('tooltips expose original model values and provenance through native disclosures', () => {
  assert.match(app, /<details className="data-tooltip"><summary aria-label=\{label\}/)
  assert.match(app, /Valor importado: \{String\(value\)\}/)
  assert.match(app, /Origem: \{selectedCharacter\.provenance\.sourceLabel\}/)
  assert.match(app, /Subatributo recebido: \{stat\.name\} · \{String\(stat\.value\)\}/)
  assert.match(app, /Origem: \{artifact\.provenance\.sourceLabel\}/)
  assert.match(css, /\.data-tooltip>summary:focus-visible/)
  assert.match(css, /\.data-tooltip-content\{position:absolute/)
})

test('radar remains unavailable until its axes and normalization references are supported', () => {
  assert.match(app, /Radar indisponível/)
  assert.match(app, /referências transparentes para normalizar eixos comparáveis/)
  assert.match(app, /Sem gráfico, nota, ranking ou percentil/)
  assert.doesNotMatch(app, /<RadarChart/)
  assert.match(css, /\.radar-preparation/)
})

test('character selection feeds the regional scene and click targets stay interactive', () => {
  assert.match(app, /<GlobalRegionBackground character=\{selectedCharacter\}/)
  assert.match(app, /onSelectCharacter=\{setSelectedCharacterId\}/)
  assert.match(app, /onClick=\{\(\) => onSelect\(character\.id\)\}/)
  assert.match(css, /\.global-region-background\{[^}]*pointer-events:none/)
  assert.match(css, /\.showcase-particles\{[^}]*pointer-events:none/)
  assert.match(css, /\.character-token\{[^}]*cursor:pointer/)
  assert.doesNotMatch(css, /\.character-strip\{[^}]*pointer-events:none/)
})

test('scaled transparent splash art cannot cover character selection controls', () => {
  assert.match(css, /\.character-art-frame\[data-character-id="10000060"\][^{]*\{[^}]*--splash-scale:2\.05/)
  assert.match(css, /\.character-art-frame\[data-character-id="10000126"\][^{]*\{[^}]*--splash-scale:1\.95/)
  assert.match(css, /\.character-sheet \.sheet-character-stage \.character-art-frame>\.splash-image\{[^}]*pointer-events:none/)
  assert.match(css, /\.character-token\{[^}]*cursor:pointer/)
  assert.doesNotMatch(css, /\.character-token\{[^}]*pointer-events:none/)
})

test('sequential character changes update art, attributes, equipment, region, and element light', () => {
  const fixtures = [
    { id: 'zibai', name: 'Zibai', nation: 'Liyue', element: 'Geo', splashArtUrl: '/zibai.png', stats: { defense: 1 }, weapon: { id: 'zibai-weapon' }, artifacts: [{ id: 'zibai-artifact' }] },
    { id: 'mavuika', name: 'Mavuika', nation: 'Natlan', element: 'Pyro', splashArtUrl: '/mavuika.png', stats: { attack: 2 }, weapon: { id: 'mavuika-weapon' }, artifacts: [{ id: 'mavuika-artifact' }] },
    { id: 'yelan', name: 'Yelan', nation: 'Liyue', element: 'Hydro', splashArtUrl: '/yelan.png', stats: { maxHp: 3 }, weapon: { id: 'yelan-weapon' }, artifacts: [{ id: 'yelan-artifact' }] },
  ]
  let selectedId
  for (const expected of fixtures) {
    selectedId = expected.id
    const selected = resolveSelectedCharacter(fixtures, selectedId)
    assert.equal(selected, expected)
    assert.equal(getCharacterAssets(selected).characterSplashArt, expected.splashArtUrl)
    assert.equal(selected.stats && Object.keys(selected.stats)[0], Object.keys(expected.stats)[0])
    assert.equal(selected.weapon.id, `${expected.id}-weapon`)
    assert.equal(selected.artifacts[0].id, `${expected.id}-artifact`)
    assert.ok(getRegionBackground(selected.nation))
    assert.ok(getRegionalOverlay(selected.element)?.accent)
  }
})

test('the character sheet stacks all three zones at tablet/mobile sizes', () => {
  assert.match(css, /@media\(max-width:1150px\)\{\.character-sheet-grid\{grid-template-columns:minmax\(280px/)
  assert.match(css, /@media\(max-width:760px\)\{\.character-sheet-grid\{grid-template-columns:minmax\(0,1fr\)/)
})
