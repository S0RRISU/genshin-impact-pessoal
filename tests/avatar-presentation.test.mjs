import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { getElementAvatarAsset, getLocalCharacterAvatar, imageSourceIsAvailable } from '../src/data/avatarPresentation.ts'

test('prioriza retrato remoto existente e oferece somente retratos locais verificados', () => {
  assert.equal(getLocalCharacterAvatar('10000060'), '/assets/characters/10000060/avatar.png')
  assert.equal(existsSync(`public${getLocalCharacterAvatar('10000060')}`), true)
  assert.equal(getLocalCharacterAvatar('99999999'), undefined)
})

test('ícones elementais existem para exibição própria, sem serem retratos substitutos', async () => {
  assert.equal(imageSourceIsAvailable('/avatar.png', undefined), true)
  assert.equal(imageSourceIsAvailable('/avatar.png', '/avatar.png'), false)
  assert.equal(getElementAvatarAsset('Water'), '/assets/elements/hydro.png')
  assert.equal(existsSync(`public${getElementAvatarAsset('Water')}`), true)
  assert.equal(getElementAvatarAsset('unknown'), undefined)
  const avatar = await import('node:fs/promises').then(({ readFile }) => readFile(new URL('../src/components/CharacterAvatar.tsx', import.meta.url), 'utf8'))
  assert.doesNotMatch(avatar, /getElementAvatarAsset/)
  assert.match(avatar, /character-avatar-neutral/)
})

