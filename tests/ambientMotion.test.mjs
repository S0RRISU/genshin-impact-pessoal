import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const appCss = await readFile(new URL('../src/App.css', import.meta.url), 'utf8')
const appTsx = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8')

test('ambient particles and lighting have a CSS-only variant for all seven elements', () => {
  for (const element of ['hydro', 'pyro', 'cryo', 'electro', 'anemo', 'geo', 'dendro']) {
    assert.ok(appCss.includes(`.character-showcase[data-element="${element}"]`), `missing ${element} particle style`)
  }
  assert.ok(appTsx.includes('data-element={character?.element?.toLowerCase() ?? \'unknown\'}'))
  assert.ok(appCss.includes('@keyframes sorrisu-element-glow'))
  assert.ok(appCss.includes('@keyframes sorrisu-reflection'))
  assert.doesNotMatch(appTsx, /requestAnimationFrame|setInterval/)
})

test('character transitions keep the existing layered art, costumes, regional scenes, and element tint', () => {
  assert.ok(appTsx.includes('data-character-id={character?.id}'))
  assert.ok(appTsx.includes('costumeArtIsVisible'))
  assert.ok(appTsx.includes('characterSplashArt ? <img'))
  assert.ok(appCss.includes('.character-art-frame>.splash-image{transition:transform .42s ease,filter .42s ease;}'))
  assert.ok(appCss.includes('.global-region-image.entering{animation:region-background-enter .85s ease both}'))
  assert.ok(appCss.includes('.global-region-tint{'))
})

test('route panels enter and exit smoothly and reduced motion disables the movement', () => {
  assert.ok(appTsx.includes("setRoutePhase('exiting')"))
  assert.ok(appTsx.includes("setRoutePhase('entering')"))
  assert.ok(appTsx.includes("matchMedia('(prefers-reduced-motion: reduce)')"))
  assert.ok(appCss.includes('.app-view.is-exiting{opacity:0;transform:translateY(5px);pointer-events:none;}'))
  assert.ok(appCss.includes('@keyframes sorrisu-route-enter'))
  assert.ok(appCss.includes('.showcase-particles>i,.showcase-particles::before,.scene-glow{animation:none'))
})

test('mobile layouts reduce the number and opacity of active particles', () => {
  assert.ok(appTsx.includes('<div className="showcase-particles" aria-hidden="true"><i /><i /><i /><i /><i /><i /></div>'))
  assert.ok(appCss.includes('@media(max-width:650px){.showcase-particles>i:nth-child(5),.showcase-particles>i:nth-child(6){display:none}.showcase-particles{opacity:.4}'))
})
