import test from 'node:test'
import assert from 'node:assert/strict'
import { createImportWishesHandler } from '../netlify/functions/import-wishes.mts'

const authKeyCanary = 'authkey-canary-never-log'
const allowedOrigin = 'http://localhost:5173'
const upstreamUrl = `https://hk4e-api-os.hoyoverse.com/event/gacha_info/api/getGachaLog?authkey=${authKeyCanary}&gacha_type=301`

function fakeClient() {
  return {
    auth: { getUser: async () => ({ data: { user: { id: 'authenticated-user' } }, error: null }) },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: 'owned-account' }, error: null }) }) }) }),
  }
}

function request(url) {
  return new Request('http://localhost:5173/.netlify/functions/import-wishes', {
    method: 'POST', headers: { Origin: allowedOrigin, Authorization: 'Bearer test.jwt.value', 'Content-Type': 'application/json' },
    body: JSON.stringify({ uid: '900000001', url }),
  })
}

test('valida a URL contra SSRF antes de qualquer fetch externo', async () => {
  let fetchCount = 0
  const handler = createImportWishesHandler({ env: { SUPABASE_URL: 'https://project.supabase.co', SUPABASE_ANON_KEY: 'public-test-key' }, createSupabaseClient: fakeClient, fetch: async () => { fetchCount += 1; return Response.json({}) } })
  const response = await handler(request(upstreamUrl.replace('hk4e-api-os.hoyoverse.com', 'hk4e-api-os.hoyoverse.com.attacker.test')))
  assert.equal(response.status, 400)
  assert.deepEqual(await response.json(), { error: 'invalid_wish_url' })
  assert.equal(fetchCount, 0)
})

test('importa registros autenticados sem refletir nem registrar o authkey-canary', async () => {
  const originalLog = console.log
  const originalError = console.error
  const emitted = []
  const requestedTypes = []
  console.log = (...values) => emitted.push(values.join(' '))
  console.error = (...values) => emitted.push(values.join(' '))
  try {
    const handler = createImportWishesHandler({
      env: { SUPABASE_URL: 'https://project.supabase.co', SUPABASE_ANON_KEY: 'public-test-key' },
      createSupabaseClient: fakeClient,
      fetch: async (url) => {
        assert.match(String(url), new RegExp(authKeyCanary))
        const type = new URL(String(url)).searchParams.get('gacha_type')
        requestedTypes.push(type)
        const list = type === '301' ? [{ id: '1823456789012345678', uid: '900000001', name: 'Item de teste', item_id: '1001', item_type: 'Weapon', rank_type: '4', gacha_type: '301', time: '2026-01-01 00:00:00' }] : []
        return Response.json({ retcode: 0, data: { list } }, { headers: { 'Content-Type': 'application/json' } })
      },
    })
    const response = await handler(request(upstreamUrl))
    const text = await response.text()
    assert.equal(response.status, 200)
    assert.equal(text.includes(authKeyCanary), false)
    assert.equal(text.includes('1823456789012345678'), true)
    assert.deepEqual(requestedTypes, ['100', '200', '301', '302', '400', '500'])
    assert.equal(emitted.join('\n').includes(authKeyCanary), false)
  } finally {
    console.log = originalLog
    console.error = originalError
  }
})
