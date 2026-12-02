import type { AkashaCacheRecord, AkashaRanking, AkashaStatus, AkashaSuccessSnapshot } from '../data/akashaData'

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
}

const inFlight = new Map<string, Promise<AkashaCacheRecord>>()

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

/** Accepts the wrapper's `{ data: [{ characterId, calculations: { fit: {...} } }] }` shape.
 * Ranking/outOf are kept as position; topPercent is accepted only when explicitly returned.
 */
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

export function isAkashaCacheFresh(cache: AkashaCacheRecord | undefined, now = Date.now()): boolean {
  if (!cache) return false
  const timestamp = Date.parse(cache.lastAttemptAt)
  return Number.isFinite(timestamp) && now >= timestamp && now - timestamp < AKASHA_CACHE_TTL_MS
}

function attemptRecord(uid: string, lastAttemptAt: string, status: AkashaStatus, previous?: AkashaCacheRecord, extra: { httpStatus?: number; message?: string; snapshot?: AkashaSuccessSnapshot } = {}): AkashaCacheRecord {
  return {
    uid,
    lastAttemptAt,
    status,
    ...(extra.httpStatus !== undefined ? { httpStatus: extra.httpStatus } : {}),
    ...(extra.message ? { message: extra.message } : {}),
    ...(extra.snapshot ?? previous?.snapshot ? { snapshot: extra.snapshot ?? previous?.snapshot } : {}),
  }
}

async function requestOnce(uid: string, options: QueryOptions): Promise<AkashaCacheRecord> {
  const now = options.now ?? Date.now()
  const attemptedAt = new Date(now).toISOString()
  const previous = options.cached?.uid === uid ? options.cached : undefined
  if (!/^\d{9}$/.test(uid)) return attemptRecord(uid, attemptedAt, 'error', previous, { message: 'O UID Akasha deve conter nove dígitos.' })
  if (!options.force && isAkashaCacheFresh(previous, now)) return previous!

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? AKASHA_REQUEST_TIMEOUT_MS)
  try {
    const fetcher = options.fetcher ?? fetch
    const response = await fetcher(`${AKASHA_PUBLIC_API_BASE}/${encodeURIComponent(uid)}`, {
      method: 'GET', headers: { accept: 'application/json' }, signal: controller.signal,
    })
    if (!response.ok) {
      const transient = response.status === 403 || response.status === 429 || response.status === 408 || response.status >= 500
      return attemptRecord(uid, attemptedAt, transient ? 'temporarily_unavailable' : 'error', previous, {
        httpStatus: response.status,
        message: `A API Akasha retornou HTTP ${response.status}.`,
      })
    }
    let payload: unknown
    try { payload = await response.json() } catch { return attemptRecord(uid, attemptedAt, 'error', previous, { httpStatus: response.status, message: 'A API Akasha retornou JSON inválido.' }) }
    let snapshot: AkashaSuccessSnapshot
    try { snapshot = parseAkashaResponse(payload, uid, attemptedAt) } catch (error) {
      return attemptRecord(uid, attemptedAt, 'error', previous, { httpStatus: response.status, message: error instanceof Error ? error.message : 'Schema Akasha incompatível.' })
    }
    return attemptRecord(uid, attemptedAt, snapshot.status, previous, { httpStatus: response.status, snapshot })
  } catch (error) {
    const timedOut = controller.signal.aborted || (error instanceof DOMException && error.name === 'AbortError')
    return attemptRecord(uid, attemptedAt, timedOut ? 'temporarily_unavailable' : 'error', previous, { message: timedOut ? 'A consulta Akasha excedeu o tempo limite.' : 'Falha de rede ao consultar Akasha.' })
  } finally {
    clearTimeout(timer)
  }
}

/** One consolidated public GET per UID; concurrent callers share the same promise. */
export function queryAkasha(uid: string, options: QueryOptions = {}): Promise<AkashaCacheRecord> {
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

export function visibleAkashaSnapshot(cache: AkashaCacheRecord | undefined): { snapshot?: AkashaSuccessSnapshot; stale: boolean } {
  const stale = Boolean(cache?.snapshot && (cache.status === 'temporarily_unavailable' || cache.status === 'error'))
  return { snapshot: cache?.snapshot, stale }
}
