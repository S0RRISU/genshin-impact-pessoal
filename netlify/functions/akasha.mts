type HandlerDependencies = {
  env?: Record<string, string | undefined>
  fetch?: typeof fetch
  timeoutMs?: number
}

const USER_AGENT = 'TEYVAT-NEXUS-Akasha-Integration/1.0 (+public-profile-read-only)'
const UPSTREAM = 'https://akasha.cv/api/getCalculationsForUser/'
const LOCAL_ORIGINS = new Set([
  'http://127.0.0.1:5173',
  'http://localhost:5173',
  'http://127.0.0.1:8888',
  'http://localhost:8888',
])

function allowedOrigins(env: Record<string, string | undefined>): Set<string> {
  const configured = (env.SORRISU_ALLOWED_ORIGIN ?? '').split(',').map((value) => value.trim()).filter(Boolean)
  return new Set([...LOCAL_ORIGINS, ...configured])
}

function responseHeaders(origin: string, allowed: Set<string>): Headers {
  const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Origin' })
  if (origin && allowed.has(origin)) {
    headers.set('Access-Control-Allow-Origin', origin)
    headers.set('Access-Control-Allow-Methods', 'GET, OPTIONS')
    headers.set('Access-Control-Allow-Headers', 'Accept, Content-Type')
    headers.set('Access-Control-Max-Age', '600')
  }
  return headers
}

function json(body: Record<string, unknown>, status: number, headers: Headers): Response {
  headers.set('Content-Type', 'application/json; charset=utf-8')
  return new Response(JSON.stringify(body), { status, headers })
}

export function createAkashaHandler(dependencies: HandlerDependencies = {}) {
  const env = dependencies.env ?? process.env
  const fetcher = dependencies.fetch ?? fetch
  const timeoutMs = dependencies.timeoutMs ?? 12_000
  const allowed = allowedOrigins(env)

  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get('origin') ?? ''
    const headers = responseHeaders(origin, allowed)
    if (origin && !allowed.has(origin)) return json({ error: 'origin_not_allowed' }, 403, headers)
    if (request.method === 'OPTIONS') {
      if (!origin) return json({ error: 'origin_required' }, 403, headers)
      return new Response(null, { status: 204, headers })
    }
    if (request.method !== 'GET') {
      headers.set('Allow', 'GET, OPTIONS')
      return json({ error: 'method_not_allowed' }, 405, headers)
    }

    const uid = new URL(request.url).searchParams.get('uid')?.trim() ?? ''
    if (!/^\d{9}$/.test(uid)) return json({ error: 'invalid_uid' }, 400, headers)

    let upstream: Response
    try {
      upstream = await fetcher(`${UPSTREAM}${encodeURIComponent(uid)}`, {
        method: 'GET',
        headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch (error) {
      const timedOut = error instanceof DOMException && error.name === 'TimeoutError'
      return json({ error: timedOut ? 'upstream_timeout' : 'upstream_unreachable' }, timedOut ? 504 : 502, headers)
    }

    if (!upstream.ok) {
      const status = upstream.status
      const code = status === 403 ? 'upstream_forbidden' : status === 404 ? 'profile_not_found' : status === 429 ? 'upstream_rate_limited' : status >= 500 ? 'upstream_unavailable' : 'upstream_http_error'
      return json({ error: code }, status, headers)
    }
    const contentType = upstream.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() ?? ''
    if (!contentType.endsWith('/json') && !contentType.endsWith('+json')) return json({ error: 'invalid_upstream_content_type' }, 502, headers)
    let payload: unknown
    try { payload = await upstream.json() } catch { return json({ error: 'invalid_upstream_json' }, 502, headers) }
    headers.set('Content-Type', 'application/json; charset=utf-8')
    return new Response(JSON.stringify(payload), { status: 200, headers })
  }
}

export default createAkashaHandler()
