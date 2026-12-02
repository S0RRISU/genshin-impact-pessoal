import test from 'node:test'
import assert from 'node:assert/strict'
import { assertSecureContext, getBridgeAccounts, getBridgeHealth, syncHoyolabAccount } from '../src/services/bridgeService.ts'

function createFetch(responses) {
  const requests = []
  const fetcher = async (url, init) => {
    requests.push({ url: String(url), init })
    const next = responses.shift()
    if (next instanceof Error) throw next
    return Response.json(next.body, { status: next.status ?? 200 })
  }
  fetcher.requests = requests
  return fetcher
}

test('HTTPS para loopback marca address space e trata permissao LNA negada antes de rede', async () => {
  assert.doesNotThrow(() => assertSecureContext(true, 'sorrisu.example'))
  assert.doesNotThrow(() => assertSecureContext(false, 'localhost'))
  assert.throws(() => assertSecureContext(false, 'sorrisu.example'), { code: 'secure_context_required' })
  const fetcher = createFetch([{ body: { status: 'ok', version: '1.1.0', keyringBackend: 'WinVaultKeyring', windowsCredentialManagerVerified: true, persistence: 'LOCAL_MACHINE' } }, { body: { accounts: [] } }])
  await getBridgeHealth(fetcher)
  assert.equal(fetcher.requests[0].init.targetAddressSpace, 'loopback')
  assert.equal(fetcher.requests[0].init.mode, 'cors')
})

test('Bridge offline e health/cofre invÃ¡lido nunca simulam conexao', async () => {
  await assert.rejects(getBridgeHealth(createFetch([new TypeError('offline')])), { code: 'bridge_offline' })
  const badHealth = createFetch([{ body: { status: 'ok', version: '1.1.0', keyringBackend: 'Other', windowsCredentialManagerVerified: false, persistence: 'LOCAL_MACHINE' } }])
  await assert.rejects(getBridgeHealth(badHealth), { code: 'vault_unverified' })
})

test('lista de contas rejeita estrutura nao reconhecida e nao precisa de cookies', async () => {
  const fetcher = createFetch([{ body: { accounts: [{ accountKey: 'acc_id', label: 'Main', uids: [{ uid: '900000001', region: 'America' }], credentialExists: true, cookie: 'must not be consumed' }] } }])
  const accounts = await getBridgeAccounts(fetcher)
  assert.equal(accounts.length, 1)
  assert.equal('cookie' in accounts[0], false)
})

test('conexao envia somente UID e headers obrigatorios ao endpoint permitido', async () => {
  const fetcher = createFetch([{ body: { status: 'ok', uid: '900000001', version: '1.1.0', keyringBackend: 'WinVaultKeyring', windowsCredentialManagerVerified: true, persistence: 'LOCAL_MACHINE' } }])
  const result = await syncHoyolabAccount('acc_test', '900000001', fetcher)
  assert.equal(result.status, 'ok')
  const request = fetcher.requests[0]
  assert.match(request.url, /\/v1\/accounts\/acc_test\/sync$/)
  assert.equal(request.init.headers['Content-Type'], 'application/json')
  assert.equal(request.init.headers['X-Sorrisu-Bridge'], '1')
  assert.deepEqual(JSON.parse(request.init.body), { uid: '900000001' })
  assert.equal('credentials' in request.init, false)
})

test('sync mapeia estados parciais, sessao expirada e mismatch sem esconder resultado', async () => {
  for (const status of ['partial_data', 'auth_expired', 'account_mismatch', 'error']) {
    const fetcher = createFetch([{ status: status === 'auth_expired' ? 401 : status === 'account_mismatch' ? 409 : status === 'error' ? 502 : 200, body: { status, uid: '900000001', ...(status === 'partial_data' ? { data: { stats: {} } } : {}) } }])
    const result = await syncHoyolabAccount('acc_test', '900000001', fetcher)
    assert.equal(result.status, status)
  }
})
