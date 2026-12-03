import test from 'node:test'
import assert from 'node:assert/strict'
import { createAkashaHandler } from '../netlify/functions/akasha.mts'

const allowedOrigin = 'http://127.0.0.1:5173'

test('Akasha proxy rejects invalid UIDs before upstream access', async () => {
  let calls = 0
  const handler = createAkashaHandler({ fetch: async () => { calls += 1; return Response.json({ data: [] }) } })
  const response = await handler(new Request('http://localhost:8888/.netlify/functions/akasha?uid=123', { headers: { Origin: allowedOrigin } }))
  assert.equal(response.status, 400)
  assert.equal((await response.json()).error, 'invalid_uid')
  assert.equal(calls, 0)
})

test('Akasha proxy restricts CORS and allows configured deployment origin', async () => {
  const handler = createAkashaHandler({ env: { SORRISU_ALLOWED_ORIGIN: 'https://sorrisu.example' }, fetch: async () => Response.json({ data: [] }) })
  const preflight = await handler(new Request('http://localhost:8888/.netlify/functions/akasha', { method: 'OPTIONS', headers: { Origin: allowedOrigin } }))
  assert.equal(preflight.status, 204)
  assert.equal(preflight.headers.get('access-control-allow-origin'), allowedOrigin)
  const configured = await handler(new Request('https://sorrisu.example/.netlify/functions/akasha?uid=600000001', { headers: { Origin: 'https://sorrisu.example' } }))
  assert.equal(configured.status, 200)
  assert.equal(configured.headers.get('access-control-allow-origin'), 'https://sorrisu.example')
  const rejected = await handler(new Request('http://localhost:8888/.netlify/functions/akasha?uid=600000001', { headers: { Origin: 'https://attacker.example' } }))
  assert.equal(rejected.status, 403)
})

test('Akasha proxy sends only the public GET and JSON-identifying headers upstream', async () => {
  let observed
  const upstreamPayload = { data: [{ characterId: 10000060, calculations: {} }] }
  const handler = createAkashaHandler({ fetch: async (input, init) => {
    observed = { url: String(input), init }
    return Response.json(upstreamPayload)
  } })
  const response = await handler(new Request('http://127.0.0.1:8888/.netlify/functions/akasha?uid=600000001', { headers: { Origin: allowedOrigin } }))
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), upstreamPayload)
  assert.equal(observed.url, 'https://akasha.cv/api/getCalculationsForUser/600000001')
  assert.equal(observed.init.method, 'GET')
  assert.equal(observed.init.headers.Accept, 'application/json')
  assert.match(observed.init.headers['User-Agent'], /TEYVAT-NEXUS/)
  assert.equal(observed.init.headers.Cookie, undefined)
})

test('Akasha proxy preserves upstream 403 and 404 without exposing response content', async () => {
  for (const status of [403, 404]) {
    const handler = createAkashaHandler({ fetch: async () => new Response('private upstream detail', { status }) })
    const response = await handler(new Request('http://localhost:8888/.netlify/functions/akasha?uid=600000001'))
    assert.equal(response.status, status)
    assert.doesNotMatch(await response.text(), /private upstream detail/)
  }
})
