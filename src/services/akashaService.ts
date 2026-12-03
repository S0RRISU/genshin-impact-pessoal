import type { AkashaCacheRecord, AkashaDataState, AkashaFetchStatus, AkashaRanking, AkashaSuccessSnapshot } from '../data/akashaData'

export const AKASHA_PUBLIC_API_BASE = 'https://akasha.cv/api/getCalculationsForUser'
/** Conservative six-hour TTL for success and failure attempts. Manual refresh bypasses it. */
export const AKASHA_CACHE_TTL_MS = 6 * 60 * 60 * 1000
export const AKASHA_REQUEST_TIMEOUT_MS = 12_000

type RecordValue = Record<string, unknown>
type QueryOptions = {
  cached?: AkashaCacheRecord
  force?: boolean
  now?: number
  timeoutMs?: number
  fetcher?: typeof fetch
  signal?: AbortSignal
}

const inFlight = new Map<string, Promise<AkashaCacheRecord | undefined>>()

function isRecord(value: unknown): value is RecordValue {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function numeric(value: unknown): number | undefined {
  if (typeof value !== 'number' && typeof value !== 'string') return undefined
  if (typeof value === 'string' && !/^\d+(?:\.\d+)?$/.test(value.trim())) return undefined
  const result = Number(value)
  return Number.isFinite(result) ? result : undefined
}

function characterId(value: unknown): number | undefined {
  const id = numeric(value)
  return id !== undefined && Number.isSafeInteger(id) && id > 0 ? id : undefined
}

function boundedPercent(value: unknown): number | undefined {
  const percent = numeric(value)
  return percent !== undefined && percent >= 0 && percent <= 100 ? percent : undefined
}

function optionalText(...values: unknown[]): string | undefined {
  return values.find((value): value is string => typeof value === 'string' && value.trim().length > 0)?.trim()
}

/** Accepts the observed wrapper shape without deriving missing rankings or percentiles. */
export function parseAkashaResponse(payload: unknown, uid: string, fetchedAt: string): AkashaSuccessSnapshot {
  const rows = Array.isArray(payload) ? payload : isRecord(payload) && Array.isArray(payload.data) ? payload.data : undefined
  if (!rows) throw new Error('Resposta Akasha incompatível: era esperado um array data.')
  const rankings: AkashaRanking[] = []
  let identifiedRows = 0
  for (const value of rows) {
    if (!isRecord(value)) continue
    const id = characterId(value.characterId ?? value.avatarId)
    if (id === undefined) continue
    identifiedRows += 1
    if (value.calculations === undefined || value.calculations === null) continue
    if (!isRecord(value.calculations)) throw new Error('Resposta Akasha incompatível: calculations não é um objeto.')
    for (const [calculationKey, calculationValue] of Object.entries(value.calculations)) {
      if (!isRecord(calculationValue)) throw new Error('Resposta Akasha incompatível: cálculo não é um objeto.')
      const hasRank = calculationValue.ranking !== undefined || calculationValue.outOf !== undefined
      const ranking = numeric(calculationValue.ranking)
      const outOf = numeric(calculationValue.outOf)
      if (hasRank && (ranking === undefined || outOf === undefined || !Number.isSafeInteger(ranking) || !Number.isSafeInteger(outOf) || ranking < 1 || outOf < ranking)) {
        throw new Error('Resposta Akasha incompatível: posição de ranking inválida.')
      }
      const topValue = calculationValue.topPercent ?? calculationValue.top_percent
      const topPercent = topValue === undefined ? undefined : boundedPercent(topValue)
      if (topValue !== undefined && topPercent === undefined) throw new Error('Resposta Akasha incompatível: Top % fora do intervalo válido.')
      if (!hasRank && topPercent === undefined) continue
      const leaderboard = optionalText(calculationValue.leaderboardName, calculationValue.leaderboard, calculationValue.category, calculationKey)
      if (!leaderboard) throw new Error('Resposta Akasha incompatível: variante sem identificador.')
      const variant = optionalText(calculationValue.variant, calculationValue.leaderboardVariant)
      rankings.push({ characterId: id, leaderboard, ...(variant ? { variant } : {}), ...(ranking !== undefined ? { ranking } : {}), ...(outOf !== undefined ? { outOf } : {}), ...(topPercent !== undefined ? { topPercent } : {}) })
    }
  }
  if (rows.length > 0 && identifiedRows === 0) throw new Error('Resposta Akasha incompatível: nenhum characterId numérico foi reconhecido.')
  return { uid, fetchedAt, status: rankings.length ? 'available' : 'unranked', rankings }
}

/** Attempt TTL prevents repeated fetches; it is separate from whether a snapshot is fresh. */
export function isAkashaCacheFresh(cache: AkashaCacheRecord | undefined, now = Date.now()): boolean {
  if (!cache) return false
  const timestamp = Date.parse(cache.lastAttemptAt)
  return Number.isFinite(timestamp) && now >= timestamp && now - timestamp < AKASHA_CACHE_TTL_MS
}

export function akashaDataState(cache: AkashaCacheRecord | undefined, now = Date.now()): AkashaDataState {
  const snapshot = cache?.snapshot
  if (!snapshot) return 'none'
  if (cache.fetchStatus !== 'success') return 'stale_with_error'
  const fetchedAt = Date.parse(snapshot.fetchedAt)
  if (!Number.isFinite(fetchedAt) || now < fetchedAt || now - fetchedAt >= AKASHA_CACHE_TTL_MS) return 'stale'
  return snapshot.status === 'unranked' ? 'empty_confirmed' : 'fresh'
}

export function akashaFetchStatusLabel(status: AkashaFetchStatus, httpStatus?: number): string {
  switch (status) {
    case 'idle': return 'Não consultado'
    case 'loading': return 'Consultando Akasha…'
    case 'success': return 'Consulta concluída'
    case 'blocked_403': return 'Acesso recusado pelo serviço (HTTP 403)'
    case 'rate_limited_429': return 'Limite de requisições (HTTP 429)'
    case 'service_unavailable_5xx': return `Serviço indisponível${httpStatus ? ` (HTTP ${httpStatus})` : ''}`
    case 'network_error': return 'Falha de rede ao consultar Akasha'
    case 'timeout': return 'Tempo limite da consulta Akasha excedido'
    case 'invalid_payload': return 'Resposta inválida do Akasha'
    case 'http_error': return `Falha HTTP na consulta Akasha${httpStatus ? ` (HTTP ${httpStatus})` : ''}`
  }
}

export function akashaProfileUrl(uid: string | undefined): string | undefined {
  return uid && /^\d{9}$/.test(uid) ? `https://akasha.cv/profile/${encodeURIComponent(uid)}` : undefined
}

function attemptRecord(uid: string, lastAttemptAt: string, fetchStatus: AkashaCacheRecord['fetchStatus'], previous?: AkashaCacheRecord, extra: { httpStatus?: number; message?: string; snapshot?: AkashaSuccessSnapshot } = {}): AkashaCacheRecord {
  return {
    uid,
    lastAttemptAt,
    fetchStatus,
    ...(extra.httpStatus !== undefined ? { httpStatus: extra.httpStatus } : {}),
    ...(extra.message ? { message: extra.message } : {}),
    ...(extra.snapshot ?? previous?.snapshot ? { snapshot: extra.snapshot ?? previous?.snapshot } : {}),
  }
}

function statusForHttp(status: number): AkashaCacheRecord['fetchStatus'] {
  if (status === 403) return 'blocked_403'
  if (status === 429) return 'rate_limited_429'
  if (status === 408) return 'timeout'
  if (status >= 500 && status <= 599) return 'service_unavailable_5xx'
  return 'http_error'
}

function hasJsonContentType(response: Response): boolean {
  const contentType = response.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() ?? ''
  return contentType.endsWith('/json') || contentType.endsWith('+json')
}

async function requestOnce(uid: string, options: QueryOptions): Promise<AkashaCacheRecord | undefined> {
  const now = options.now ?? Date.now()
  const attemptedAt = new Date(now).toISOString()
  const previous = options.cached?.uid === uid ? options.cached : undefined
  if (!/^\d{9}$/.test(uid)) return attemptRecord(uid, attemptedAt, 'invalid_payload', previous, { message: 'O UID Akasha deve conter nove dígitos.' })
  if (options.signal?.aborted) return undefined
  if (!options.force && isAkashaCacheFresh(previous, now)) return previous

  const controller = new AbortController()
  let timedOut = false
  const abortFromCaller = () => controller.abort()
  options.signal?.addEventListener('abort', abortFromCaller, { once: true })
  const timer = setTimeout(() => { timedOut = true; controller.abort() }, options.timeoutMs ?? AKASHA_REQUEST_TIMEOUT_MS)
  try {
    const fetcher = options.fetcher ?? fetch
    const response = await fetcher(`${AKASHA_PUBLIC_API_BASE}/${encodeURIComponent(uid)}`, {
      method: 'GET', headers: { accept: 'application/json' }, signal: controller.signal,
    })
    if (options.signal?.aborted) return undefined
    if (!response.ok) {
      const status = statusForHttp(response.status)
      return attemptRecord(uid, attemptedAt, status, previous, {
        httpStatus: response.status,
        message: `A API Akasha retornou HTTP ${response.status}.`,
      })
    }
    if (!hasJsonContentType(response)) {
      return attemptRecord(uid, attemptedAt, 'invalid_payload', previous, { httpStatus: response.status, message: 'A API Akasha não retornou Content-Type JSON.' })
    }
    let payload: unknown
    try { payload = await response.json() } catch {
      return attemptRecord(uid, attemptedAt, 'invalid_payload', previous, { httpStatus: response.status, message: 'A API Akasha retornou JSON inválido.' })
    }
    let snapshot: AkashaSuccessSnapshot
    try { snapshot = parseAkashaResponse(payload, uid, attemptedAt) } catch (error) {
      return attemptRecord(uid, attemptedAt, 'invalid_payload', previous, { httpStatus: response.status, message: error instanceof Error ? error.message : 'Schema Akasha incompatível.' })
    }
    return attemptRecord(uid, attemptedAt, 'success', previous, { httpStatus: response.status, snapshot })
  } catch {
    if (options.signal?.aborted) return undefined
    const timedOutByController = timedOut || controller.signal.aborted
    return attemptRecord(uid, attemptedAt, timedOutByController ? 'timeout' : 'network_error', previous, { message: timedOutByController ? 'A consulta Akasha excedeu o tempo limite.' : 'Falha de rede ao consultar Akasha.' })
  } finally {
    clearTimeout(timer)
    options.signal?.removeEventListener('abort', abortFromCaller)
  }
}

/** One consolidated public GET per UID; concurrent callers share the same promise. */
export function queryAkasha(uid: string, options: QueryOptions = {}): Promise<AkashaCacheRecord | undefined> {
  const existing = inFlight.get(uid)
  if (existing) return existing
  const promise = requestOnce(uid, options).finally(() => {
    if (inFlight.get(uid) === promise) inFlight.delete(uid)
  })
  inFlight.set(uid, promise)
  return promise
}

export function findCharacterRankings(cache: AkashaCacheRecord | undefined, characterIdValue?: string): AkashaRanking[] {
  const id = characterIdValue && /^\d+$/.test(characterIdValue) ? Number(characterIdValue) : undefined
  if (id === undefined || !cache?.snapshot) return []
  return cache.snapshot.rankings.filter((ranking) => ranking.characterId === id)
}

export function visibleAkashaSnapshot(cache: AkashaCacheRecord | undefined, now = Date.now()): { snapshot?: AkashaSuccessSnapshot; stale: boolean; dataState: AkashaDataState } {
  const dataState = akashaDataState(cache, now)
  return { snapshot: cache?.snapshot, stale: dataState === 'stale' || dataState === 'stale_with_error', dataState }
}
