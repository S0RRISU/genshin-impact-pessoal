import test from 'node:test'
import assert from 'node:assert/strict'
import { decryptHoyolabCredentials, encryptHoyolabCredentials } from '../netlify/functions/_shared/hoyolabCredentialCrypto.mts'
import { createSavedHoyolabSyncHandler } from '../netlify/functions/sync-saved-hoyolab.mts'

const encryptionKey = Buffer.alloc(32, 7).toString('base64')
const env = {
  SUPABASE_URL: 'https://project.example',
  SUPABASE_ANON_KEY: 'public-key',
  SUPABASE_SERVICE_ROLE_KEY: 'service-key',
  SCHEDULED_SYNC_SECRET: 'scheduled-secret',
  HOYO_CREDENTIALS_ENCRYPTION_KEY: encryptionKey,
}

function request(body = { gameAccountId: '00000000-0000-4000-8000-000000000001' }) {
  return new Request('http://localhost:8888/.netlify/functions/sync-saved-hoyolab', {
    method: 'POST',
    headers: { Origin: 'http://localhost:5173', Authorization: 'Bearer user-token', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

test('manual sync requires an authenticated user before looking up credentials', async () => {
  let credentialLookup = false
  const handler = createSavedHoyolabSyncHandler({
    env,
    createClient: (_url, key) => key === 'public-key'
      ? { auth: { getUser: async () => ({ data: { user: null }, error: new Error('invalid') }) } }
      : { from: () => { credentialLookup = true; throw new Error('should not query') } },
  })
  const response = await handler(request())
  assert.equal(response.status, 401)
  assert.equal(credentialLookup, false)
})

test('manual sync decrypts saved credentials server-side and never returns them', async () => {
  const cookies = { ltuid_v2: 'SYNTHETIC_UID', ltoken_v2: 'SYNTHETIC_TOKEN' }
  const encrypted = encryptHoyolabCredentials(JSON.stringify(cookies), env)
  let internalRequest
  const handler = createSavedHoyolabSyncHandler({
    env,
    decrypt: decryptHoyolabCredentials,
    createClient: (_url, key) => key === 'public-key'
      ? { auth: { getUser: async () => ({ data: { user: { id: 'user-1' } }, error: null }) } }
      : {
          from(table) {
            const query = {
              select() { return this },
              eq() { return this },
              async maybeSingle() {
                return table === 'game_accounts'
                  ? { data: { id: '00000000-0000-4000-8000-000000000001', user_id: 'user-1', genshin_uid: '600000001', server_region: 'os_usa' }, error: null }
                  : { data: encrypted, error: null }
              },
            }
            return query
          },
        },
    sync: async (request) => {
      internalRequest = request
      return Response.json({ result: { status: 'connected', uid: '600000001', domains: [], counts: {}, startedAt: '2026-01-01', completedAt: '2026-01-01' } })
    },
  })

  const response = await handler(request())
  const internalBody = await internalRequest.json()
  const responseText = await response.text()
  assert.equal(response.status, 200)
  assert.deepEqual(internalBody.cookies, cookies)
  assert.equal(internalBody.scheduler_user_id, 'user-1')
  assert.equal(responseText.includes('SYNTHETIC_TOKEN'), false)
  assert.equal(response.headers.get('access-control-allow-origin'), 'http://localhost:5173')
})
