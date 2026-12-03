import test from 'node:test'
import assert from 'node:assert/strict'
import { extractData2WishUrl } from '../src/data/data2WishUrl.ts'

const goodUrl = 'https://hk4e-api-os.hoyoverse.com/event/gacha_info/api/getGachaLog?authkey=temporary-test-value&gacha_type=301'

test('extrai a última URL getGachaLog oficial do conteúdo local do data_2', () => {
  const content = `cache\n${goodUrl}\n${goodUrl}&page=2`
  const result = extractData2WishUrl(new TextEncoder().encode(content).buffer)
  assert.equal(result, `${goodUrl}&page=2`)
})

test('aceita UTF-16LE, mas rejeita hosts não oficiais e caminhos diferentes', () => {
  const utf16 = new Uint8Array(goodUrl.length * 2)
  for (let index = 0; index < goodUrl.length; index += 1) utf16[index * 2] = goodUrl.charCodeAt(index)
  assert.equal(extractData2WishUrl(utf16.buffer), goodUrl)
  assert.throws(() => extractData2WishUrl(new TextEncoder().encode(goodUrl.replace('hk4e-api-os.hoyoverse.com', 'hk4e-api-os.hoyoverse.com.evil.test')).buffer), /Nenhuma URL/)
  assert.throws(() => extractData2WishUrl(new TextEncoder().encode(goodUrl.replace('/event/gacha_info/api/getGachaLog', '/other')).buffer), /Nenhuma URL/)
})
