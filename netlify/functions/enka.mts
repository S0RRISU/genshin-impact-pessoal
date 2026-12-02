type ApiRecord = Record<string, unknown>
type CachedApiData = {
  apiData: unknown
  fetchedAt: string
  expiresAt: string
  ttlSeconds: number
}

const ENKA_ENDPOINT = 'https://enka.network/api/uid/'
const USER_AGENT = 'SORRISU-Genshin-Archive/0.1'
const cacheGlobal = globalThis as typeof globalThis & { __sorrisuEnkaCache?: Map<string, CachedApiData> }
const responseCache = cacheGlobal.__sorrisuEnkaCache ??= new Map<string, CachedApiData>()

function isRecord(value: unknown): value is ApiRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function jsonResponse(body: ApiRecord, status = 200, headers: HeadersInit = {}): Response {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', ...headers },
  })
}

export default async (request: Request): Promise<Response> => {
  if (request.method !== 'GET') return jsonResponse({ code: 'method_not_allowed', message: 'Use uma consulta GET.' }, 405, { Allow: 'GET' })

  const uid = new URL(request.url).searchParams.get('uid')?.trim() ?? ''
  if (!/^\d{9}$/.test(uid)) return jsonResponse({ code: 'wrong_uid', message: 'O UID deve conter exatamente 9 dígitos.' }, 400)

  const now = Date.now()
  const cached = responseCache.get(uid)
  if (cached && Date.parse(cached.expiresAt) > now) {
    const ttlSeconds = Math.max(0, Math.ceil((Date.parse(cached.expiresAt) - now) / 1000))
    return jsonResponse({ uid, ...cached, ttlSeconds, servedFromCache: true })
  }
  if (cached) responseCache.delete(uid)

  let upstream: Response
  try {
    upstream = await fetch(`${ENKA_ENDPOINT}${encodeURIComponent(uid)}/`, {
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(15_000),
    })
  } catch (error) {
    const timedOut = error instanceof DOMException && error.name === 'TimeoutError'
    return jsonResponse({ code: timedOut ? 'upstream_timeout' : 'upstream_unreachable', message: timedOut ? 'A API Enka demorou demais para responder.' : 'Não foi possível alcançar a API Enka.' }, timedOut ? 504 : 502)
  }

  const body: unknown = await upstream.json().catch(() => undefined)
  if (!upstream.ok) {
    const apiError = isRecord(body) ? body : {}
    const code = typeof apiError.code === 'string' ? apiError.code : upstream.status === 429 ? 'rate_limited' : `enka_${upstream.status}`
    const message = typeof apiError.message === 'string' ? apiError.message : upstream.status === 429 ? 'A API Enka limitou as consultas. Aguarde antes de tentar novamente.' : 'A API Enka não retornou um perfil disponível.'
    return jsonResponse({ code, message }, upstream.status)
  }

  if (!isRecord(body) || !isRecord(body.playerInfo) || (body.avatarInfoList !== undefined && !Array.isArray(body.avatarInfoList))) {
    return jsonResponse({ code: 'invalid_upstream_payload', message: 'A resposta Enka não contém a estrutura esperada de perfil e showcase.' }, 502)
  }
  const ttlSeconds = typeof body.ttl === 'number' && Number.isFinite(body.ttl) && body.ttl >= 0 ? Math.floor(body.ttl) : undefined
  if (ttlSeconds === undefined) return jsonResponse({ code: 'missing_ttl', message: 'A resposta Enka não trouxe um TTL válido; o resultado não foi armazenado.' }, 502)

  const fetchedAt = new Date().toISOString()
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString()
  // Keep the upstream payload intact for local diagnostics and lossless re-import.
  const apiData = body
  const result: CachedApiData = { apiData, fetchedAt, expiresAt, ttlSeconds }

  if (ttlSeconds > 0) {
    responseCache.set(uid, result)
    if (responseCache.size > 100) {
      const oldestUid = responseCache.keys().next().value
      if (oldestUid) responseCache.delete(oldestUid)
    }
  }

  return jsonResponse({ uid, ...result, servedFromCache: false }, 200, { 'X-Enka-TTL': String(ttlSeconds) })
}
