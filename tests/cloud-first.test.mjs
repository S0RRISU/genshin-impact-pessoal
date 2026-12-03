import test from 'node:test'
import assert from 'node:assert/strict'
import { decryptHoyolabCredentials, encryptHoyolabCredentials } from '../netlify/functions/_shared/hoyolabCredentialCrypto.mts'

const encryptionKey = Buffer.alloc(32, 7).toString('base64')

test('credenciais HoYoLAB são cifradas autenticadamente e rejeitam adulteração', () => {
  const credentials = JSON.stringify({ ltuid_v2: 'SYNTHETIC_UID', ltoken_v2: 'SYNTHETIC_TOKEN' })
  const encrypted = encryptHoyolabCredentials(credentials, { HOYO_CREDENTIALS_ENCRYPTION_KEY: encryptionKey })

  assert.notEqual(encrypted.ciphertext, Buffer.from(credentials).toString('base64'))
  assert.equal(decryptHoyolabCredentials(encrypted, { HOYO_CREDENTIALS_ENCRYPTION_KEY: encryptionKey }), credentials)
  assert.throws(() => decryptHoyolabCredentials({
    ...encrypted,
    ciphertext: `${encrypted.ciphertext.slice(0, -4)}AAAA`,
  }, { HOYO_CREDENTIALS_ENCRYPTION_KEY: encryptionKey }))
})
