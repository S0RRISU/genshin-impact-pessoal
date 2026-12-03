const WISH_PATH = '/event/gacha_info/api/getGachaLog'

function candidateStrings(buffer: ArrayBuffer): string[] {
  const bytes = new Uint8Array(buffer)
  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(bytes)
  const utf16 = new TextDecoder('utf-16le', { fatal: false }).decode(bytes)
  return [utf8, utf16].map((text) => text.split(String.fromCharCode(0)).join(' ')
    .replace(/\\u003[dD]/g, '=')
    .replace(/\\u002[6]/gi, '&')
    .replace(/\\x3[dD]/g, '=')
    .replace(/\\x26/gi, '&')
    .replace(/\\\//g, '/')
    .replace(/&amp;/gi, '&'))
}

function isOfficialWishUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'https:'
      && /^hk4e-api(?:-os)?\.hoyoverse\.com$/i.test(url.hostname)
      && url.pathname === WISH_PATH
      && url.searchParams.has('authkey')
      && url.searchParams.has('gacha_type')
  } catch {
    return false
  }
}

/** Reads only the local browser-selected cache file and returns a validated official wish URL. */
export function extractData2WishUrl(buffer: ArrayBuffer): string {
  const matches = new Set<string>()
  const pattern = /https:\/\/hk4e-api(?:-os)?\.hoyoverse\.com\/event\/gacha_info\/api\/getGachaLog\?[^\s"'<>]+/gi
  for (const text of candidateStrings(buffer)) {
    for (const match of text.matchAll(pattern)) {
      const candidate = match[0].replace(/[),;\]}]+$/, '')
      if (isOfficialWishUrl(candidate)) matches.add(candidate)
    }
  }
  const result = [...matches].at(-1)
  if (!result) throw new Error('Nenhuma URL getGachaLog válida foi encontrada no arquivo data_2 selecionado.')
  return result
}
