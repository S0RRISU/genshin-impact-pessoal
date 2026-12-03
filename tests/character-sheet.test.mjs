import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolveSelectedCharacter } from '../src/data/overviewPresentation.ts'
import { getCharacterAssets, getRegionBackground, getRegionalOverlay } from '../src/data/themeConfig.ts'

const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8')
const css = await readFile(new URL('../src/App.css', import.meta.url), 'utf8')
const nexusCss = await readFile(new URL('../src/components/Nexus.css', import.meta.url), 'utf8')
const home = await readFile(new URL('../src/components/TeyvatNexusHome.tsx', import.meta.url), 'utf8')
const detail = await readFile(new URL('../src/components/CharacterDetailSheet.tsx', import.meta.url), 'utf8')
const gallery = await readFile(new URL('../src/components/CharactersGallery.tsx', import.meta.url), 'utf8')
const avatar = await readFile(new URL('../src/components/CharacterAvatar.tsx', import.meta.url), 'utf8')
const characterCard = await readFile(new URL('../src/components/CharacterCard.tsx', import.meta.url), 'utf8')
const akashaBuildCard = await readFile(new URL('../src/components/AkashaBuildCard.tsx', import.meta.url), 'utf8')

test('character gallery and detail are separate from Overview and retain their navigation context', () => {
  assert.match(app, /section === 'Personagens'[\s\S]*?<CharacterDetailSheet[\s\S]*?<CharactersGallery/)
  assert.match(app, /characterPageOrigin/)
  assert.match(app, /onBack=\{closeCharacterDetail\}/)
  assert.match(app, /<TeyvatNexusHome accountState=/)
  assert.match(home, /workspace\.activeUid/)
  assert.match(home, /recentWishRecords\(archive\.records\)/)
  assert.match(home, /recentAccountActivity\(workspace\.history, workspace\.activeUid\)/)
  assert.match(home, /aria-label="Personagem anterior"/)
  assert.match(home, /aria-label="Próximo personagem"/)
  assert.match(home, /onSelectCharacter\(characters\[nextIndex\]\.id\)/)
  assert.doesNotMatch(home, /\b(?:39[,.]728|1[,.]209|63[,.]5|98\.7)\b/)
  assert.match(nexusCss, /\.nexus-sidebar/)
  assert.match(nexusCss, /@media\(max-width:820px\)/)
  assert.match(nexusCss, /@media\(prefers-reduced-motion:reduce\)/)
  assert.match(nexusCss, /\.character-detail-columns\{display:grid/)
  assert.match(nexusCss, /@media\(max-width:600px\)\{\.character-gallery-heading/)
})

test('detail shows only fields available in imported models and keeps truthful empty states', () => {
  assert.match(detail, /character\.weapon \?\? character\.baseWeapon/)
  assert.match(detail, /weapon\.level !== undefined/)
  assert.match(detail, /weapon\.refinement !== undefined/)
  assert.match(detail, /weapon\.baseAttack !== undefined/)
  assert.match(detail, /artifact\.mainStat \?/)
  assert.match(detail, /artifact\.substats \?\? \[\]/)
  assert.match(detail, /Talentos[\s\S]*?Indisponível no modelo importado/)
  assert.match(detail, /character\.friendship !== undefined/)
  assert.match(detail, /character\.constellation !== undefined/)
  assert.match(detail, /character\.costumeArtUrl/)
  assert.match(detail, /setFailedCostume\(costume\)/)
  assert.match(detail, /Nenhum artefato equipado foi recebido/)
  assert.match(detail, /Nota pessoal|não calculada/i)
  assert.match(detail, /Akasha System/)
  assert.match(detail, /BuildHistory snapshots=\{snapshots\}/)
})

test('artifact CV uses only imported critical values and formats only for display', () => {
  assert.match(detail, /rate !== undefined && damage !== undefined \? rate \* 2 \+ damage : undefined/)
  assert.match(detail, /displayNumber\(cv, true\)/)
  assert.match(detail, /maximumFractionDigits: percent \? 1/)
  assert.match(detail, /FIGHT_PROP_CRITICAL/)
  assert.match(detail, /FIGHT_PROP_CRITICAL_HURT/)
})

test('tooltips expose original model values and provenance through native disclosures', () => {
  assert.match(detail, /<details className="character-detail-tooltip"><summary aria-label=\{label\}/)
  assert.match(detail, /Valor importado: \$\{String\(value\)\}/)
  assert.match(detail, /Origem: \$\{character\.provenance\.sourceLabel\}/)
  assert.match(detail, /Subatributo: \$\{stat\.name\} · \$\{String\(stat\.value\)\}/)
  assert.match(detail, /Origem: \$\{artifact\.provenance\.sourceLabel\}/)
  assert.match(nexusCss, /\.character-detail-tooltip:focus-within/)
  assert.match(nexusCss, /\.character-detail-tooltip>div\{position:absolute/)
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
  assert.match(nexusCss, /\.character-detail-columns\{display:grid;grid-template-columns:minmax\(0,\.9fr\)/)
  assert.match(nexusCss, /@media\(max-width:600px\)\{\.character-gallery-heading[\s\S]*?\.character-detail-columns\{grid-template-columns:minmax\(0,1fr\)/)
  assert.match(detail, /BuildHistory snapshots=\{snapshots\}/)
})

test('character portraits never replace missing character art with elemental icons', () => {
  assert.match(home, /<CharacterAvatar key=\{selectedCharacter\.id\} src=\{selectedCharacter\.splashArtUrl\}[^>]*altKind="artwork"/)
  assert.match(home, /resolveWishItem\(wish\)\.name/)
  assert.doesNotMatch(avatar, /getElementAvatarAsset/)
  assert.match(avatar, /character-avatar-neutral/)
  assert.match(avatar, /setFailedSource\(image\)/)
  assert.match(nexusCss, /\.nexus-sidebar nav\{gap:8px;overflow:visible\}/)
  assert.match(nexusCss, /\.nexus-nav-link\{min-height:32px/)
  assert.match(gallery, /filterAndSortCharacters\(characters, filters\)/)
  assert.match(characterCard, /<CharacterAvatar src=\{character\.avatarUrl\}/)
  assert.doesNotMatch(characterCard, /splashArtUrl|costumeArtUrl/)
  assert.match(app, /costumeCandidate \?\? characterSplashArt/)
  assert.match(app, /if \(costumeCandidate\) setFailedCostumeArt/)
  assert.match(detail, /const artwork = costume \?\? splash/)
  assert.match(detail, /setFailedCostume\(costume\)/)
  assert.doesNotMatch(app, /AvatarElementFallback/)
})
test('Akasha build card expands with imported build fields and CORS-safe user-triggered PNG export', () => {
  assert.match(app, /aria-expanded=\{expanded\}/)
  assert.match(app, /<AkashaBuildCard character=\{character\} ranking=\{ranking\}/)
  assert.match(akashaBuildCard, /image\.crossOrigin = 'anonymous'/)
  assert.match(akashaBuildCard, /character\?\.stats/)
  assert.match(akashaBuildCard, /character\.weapon/)
  assert.match(akashaBuildCard, /character\.artifacts/)
  assert.match(akashaBuildCard, /ranking\.ranking !== undefined && ranking\.outOf !== undefined/)
  assert.match(akashaBuildCard, /canvas\.toBlob/)
  assert.match(akashaBuildCard, /CORS/)
})

test('Overview shows only the top three real Akasha character rankings for the active UID', () => {
  assert.match(home, /workspace\.dataByUid\[workspace\.activeUid\]\?\.akasha/)
  assert.match(home, /visibleAkashaSnapshot\(akashaCache\)/)
  assert.match(home, /onClick=\{onOpenRankings\}/)
  assert.match(home, /sortAkashaRankings\(akashaSnapshot\?\.rankings \?\? \[\]\)/)
  assert.match(home, /slice\(0, 3\)/)
  assert.match(home, /Nenhum ranking importado para esta conta/)
  assert.doesNotMatch(home, /akashaCache\.message/)
})
