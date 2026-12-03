import test from 'node:test'
import assert from 'node:assert/strict'
import { importWishUrlFromSupabaseFunction } from '../src/services/wishCloudService.ts'

const authKeyCanary = 'authkey-client-canary'
const validUrl = `https://hk4e-api-os.hoyoverse.com/event/gacha_info/api/getGachaLog?authkey=${authKeyCanary}&gacha_type=301`

test('traduz HTTP 504 e URL inválida sem refletir a authkey', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async (_url, options) => {
    assert.ok(options.signal instanceof AbortSignal)
    return new Response('Gateway timeout', { status: 504 })
  }
  try {
    await assert.rejects(
      importWishUrlFromSupabaseFunction({ uid: '900000001', url: validUrl, accessToken: 'test.jwt.value' }),
      (error) => {
        assert.equal(error.message, 'A consulta excedeu o tempo limite. Gere uma URL getGachaLog nova e tente novamente.')
        assert.equal(error.message.includes(authKeyCanary), false)
        return true
      },
    )
    await assert.rejects(
      importWishUrlFromSupabaseFunction({ uid: '900000001', url: `not-a-url?authkey=${authKeyCanary}`, accessToken: 'test.jwt.value' }),
      (error) => {
        assert.equal(error.message, 'Informe uma URL getGachaLog HTTPS válida do domínio oficial HoYoverse.')
        assert.equal(error.message.includes(authKeyCanary), false)
        return true
      },
    )
  } finally {
    globalThis.fetch = originalFetch
  }
})
