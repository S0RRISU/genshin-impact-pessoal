import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

export type EncryptedCredential = { ciphertext: string; nonce: string; auth_tag: string }

function encryptionKey(env: Record<string, string | undefined>): Buffer {
  const encoded = env.HOYO_CREDENTIALS_ENCRYPTION_KEY
  if (!encoded) throw new Error('encryption_key_missing')
  const key = Buffer.from(encoded, 'base64')
  if (key.length !== 32 || key.toString('base64').replace(/=+$/, '') !== encoded.trim().replace(/=+$/, '')) {
    throw new Error('encryption_key_invalid')
  }
  return key
}

export function encryptHoyolabCredentials(
  value: string,
  env: Record<string, string | undefined> = process.env,
): EncryptedCredential {
  const nonce = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(env), nonce)
  const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  return {
    ciphertext: ciphertext.toString('base64'),
    nonce: nonce.toString('base64'),
    auth_tag: cipher.getAuthTag().toString('base64'),
  }
}

export function decryptHoyolabCredentials(
  encrypted: EncryptedCredential,
  env: Record<string, string | undefined> = process.env,
): string {
  const nonce = Buffer.from(encrypted.nonce, 'base64')
  const authTag = Buffer.from(encrypted.auth_tag, 'base64')
  const ciphertext = Buffer.from(encrypted.ciphertext, 'base64')
  if (nonce.length !== 12 || authTag.length !== 16 || ciphertext.length > 12_288) {
    throw new Error('encrypted_credential_invalid')
  }
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(env), nonce)
  decipher.setAuthTag(authTag)
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8')
}
