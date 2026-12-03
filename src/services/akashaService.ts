import type { AkashaCacheRecord, AkashaDataState, AkashaFetchStatus, AkashaRanking, AkashaSuccessSnapshot } from '../data/akashaData'

export const AKASHA_PUBLIC_API_BASE = '/.netlify/functions/akasha?uid='
export const AKASHA_PUBLIC_CALCULATIONS_URL = 'https://akasha.cv/api/getCalculationsForUser/'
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
      const suppliedTopPercent = topValue === undefined ? undefined : boundedPercent(topValue)
      const topPercent = ranking !== undefined && outOf !== undefined ? ranking / outOf * 100 : suppliedTopPercent
      if (topValue !== undefined && suppliedTopPercent === undefined) throw new Error('Resposta Akasha incompatível: Top % fora do intervalo válido.')
      if (!hasRank && topPercent === undefined) continue
      const calculationName = optionalText(calculationValue.name)
      const leaderboard = calculationName ?? optionalText(calculationValue.leaderboardName, calculationValue.leaderboard, calculationValue.category, calculationKey)
      if (!leaderboard) throw new Error('Resposta Akasha incompatível: variante sem identificador.')
      const variant = optionalText(calculationValue.variant, calculationValue.leaderboardVariant)
      const weaponValue = calculationValue.weaponName ?? calculationValue.weapon
      const weaponName = optionalText(weaponValue, isRecord(weaponValue) ? weaponValue.name : undefined)
      const resultValue = calculationValue.result
      const result = resultValue === undefined || resultValue === null ? undefined : numeric(resultValue)
      if (resultValue !== undefined && resultValue !== null && result === undefined) throw new Error('Invalid Akasha simulation result.')
      rankings.push({ characterId: id, leaderboard, ...(variant ? { variant } : {}), ...(weaponName ? { weaponName } : {}), ...(ranking !== undefined ? { ranking } : {}), ...(outOf !== undefined ? { outOf } : {}), ...(topPercent !== undefined ? { topPercent } : {}), ...(result !== undefined ? { result } : {}) })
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

export function akashaCalculationsUrl(uid: string | undefined): string | undefined {
  return uid && /^\d{9}$/.test(uid) ? `${AKASHA_PUBLIC_CALCULATIONS_URL}${encodeURIComponent(uid)}` : undefined
}

/** A validated snapshot that can be placed in the UID-scoped Akasha cache. */
export type ImportedAkashaSnapshot = Pick<AkashaSuccessSnapshot, 'uid' | 'status' | 'rankings'> & { fetchedAt?: string }

function snapshotFromNormalized(value: unknown, uid: string): ImportedAkashaSnapshot | undefined {
  if (!isRecord(value)) return undefined
  const candidate = isRecord(value.snapshot) ? value.snapshot : value
  if (candidate.uid !== undefined && candidate.uid !== uid) throw new Error('O snapshot pertence a outro UID.')
  if (!Array.isArray(candidate.rankings)) return undefined
  const rankings: AkashaRanking[] = candidate.rankings.map((row) => {
    if (!isRecord(row)) throw new Error('O snapshot contém um ranking inválido.')
    const id = characterId(row.characterId ?? row.avatarId)
    const leaderboard = optionalText(row.leaderboard, row.leaderboardName, row.category)
    if (id === undefined || !leaderboard) throw new Error('Cada ranking precisa de ID numérico do personagem e categoria/leaderboard.')
    const hasRank = row.ranking !== undefined || row.outOf !== undefined
    const ranking = row.ranking === undefined ? undefined : numeric(row.ranking)
    const outOf = row.outOf === undefined ? undefined : numeric(row.outOf)
    if (hasRank && (ranking === undefined || outOf === undefined || !Number.isSafeInteger(ranking) || !Number.isSafeInteger(outOf) || ranking < 1 || outOf < ranking)) {
      throw new Error('O snapshot contém posição ou total de ranking inválido.')
    }
    const topValue = row.topPercent ?? row.top_percent
    const suppliedTopPercent = topValue === undefined ? undefined : boundedPercent(topValue)
    const topPercent = ranking !== undefined && outOf !== undefined ? ranking / outOf * 100 : suppliedTopPercent
    if (topValue !== undefined && suppliedTopPercent === undefined) throw new Error('O snapshot contém Top % inválido.')
    if (!hasRank && topPercent === undefined) throw new Error('O ranking não contém posição nem Top % válidos.')
    const variant = optionalText(row.variant, row.leaderboardVariant)
    const weaponName = optionalText(row.weaponName)
    const resultValue = row.result
    const result = resultValue === undefined || resultValue === null ? undefined : numeric(resultValue)
    if (resultValue !== undefined && resultValue !== null && result === undefined) throw new Error('Invalid normalized simulation result.')
    return { characterId: id, leaderboard, ...(variant ? { variant } : {}), ...(weaponName ? { weaponName } : {}), ...(ranking !== undefined ? { ranking } : {}), ...(outOf !== undefined ? { outOf } : {}), ...(topPercent !== undefined ? { topPercent } : {}), ...(result !== undefined ? { result } : {}) }
  })
  const status = rankings.length ? 'available' : 'unranked'
  if (candidate.status !== undefined && candidate.status !== status) throw new Error('O status do snapshot não corresponde aos rankings fornecidos.')
  const fetchedAt = typeof candidate.fetchedAt === 'string' && Number.isFinite(Date.parse(candidate.fetchedAt)) ? candidate.fetchedAt : undefined
  return { uid, status, rankings, ...(fetchedAt ? { fetchedAt } : {}) }
}

/**
 * Parses an Akasha API response or a TEYVAT NEXUS normalized snapshot without
 * touching storage. Callers must only save the returned value after validation,
 * which leaves the previous valid cache intact on every thrown error.
 */
export function importAkashaSnapshotFromJson(uid: string, rawInput: string): ImportedAkashaSnapshot {
  if (!/^\d{9}$/.test(uid)) throw new Error('O UID deve conter exatamente nove dígitos.')
  if (typeof rawInput !== 'string' || !rawInput.trim()) throw new Error('Cole ou selecione um JSON do Akasha.')
  let payload: unknown
  try { payload = JSON.parse(rawInput) as unknown } catch { throw new Error('O conteúdo não é um JSON válido.') }
  if (isRecord(payload) && payload.uid !== undefined && payload.uid !== uid) throw new Error('A resposta pertence a outro UID.')
  const normalized = snapshotFromNormalized(payload, uid)
  if (normalized) return normalized
  const wrapper = isRecord(payload) && isRecord(payload.data) ? payload.data : payload
  if (isRecord(wrapper) && wrapper.uid !== undefined && wrapper.uid !== uid) throw new Error('A resposta pertence a outro UID.')
  const rows = Array.isArray(payload) ? payload : isRecord(payload) && Array.isArray(payload.data) ? payload.data : undefined
  if (!rows) throw new Error('Formato não reconhecido: esperado snapshot normalizado ou resposta de cálculos Akasha.')
  if (!rows.length) return { uid, status: 'unranked', rankings: [] }
  if (!rows.some((row) => isRecord(row) && characterId(row.characterId ?? row.avatarId) !== undefined)) {
    throw new Error('A resposta não contém IDs numéricos de personagens.')
  }
  for (const row of rows) {
    if (!isRecord(row)) throw new Error('A resposta contém um personagem em formato inválido.')
    if (characterId(row.characterId ?? row.avatarId) === undefined) throw new Error('A resposta contém um ID de personagem inválido.')
    if (row.calculations !== undefined && row.calculations !== null) {
      if (!isRecord(row.calculations)) throw new Error('Calculations deve ser um objeto.')
      for (const calculation of Object.values(row.calculations)) if (!isRecord(calculation)) throw new Error('Um cálculo Akasha está em formato inválido.')
    }
  }
  const parsed = parseAkashaResponse(rows, uid, '')
  return { uid, status: parsed.status, rankings: parsed.rankings }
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
    const response = await fetcher(`${AKASHA_PUBLIC_API_BASE}${encodeURIComponent(uid)}`, {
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

export type AkashaCompetitiveTier = 'elite' | 'high' | 'competitive' | 'standard' | 'unranked'

/** Percentile is mathematical rank/outOf; explicit percent is used only when rank fields are absent. */
export function akashaTopPercent(ranking: AkashaRanking): number | undefined {
  if (ranking.ranking !== undefined && ranking.outOf !== undefined && Number.isSafeInteger(ranking.ranking) && Number.isSafeInteger(ranking.outOf) && ranking.outOf > 0 && ranking.ranking > 0 && ranking.ranking <= ranking.outOf) {
    return ranking.ranking / ranking.outOf * 100
  }
  return ranking.topPercent
}

export function akashaCompetitiveTier(percent: number | undefined): AkashaCompetitiveTier {
  if (percent === undefined || !Number.isFinite(percent) || percent < 0 || percent > 100) return 'unranked'
  if (percent <= 1) return 'elite'
  if (percent <= 5) return 'high'
  if (percent <= 10) return 'competitive'
  return 'standard'
}

export function sortAkashaRankings(rankings: AkashaRanking[]): AkashaRanking[] {
  return [...rankings].sort((a, b) => {
    const aPercent = akashaTopPercent(a)
    const bPercent = akashaTopPercent(b)
    if (aPercent === undefined && bPercent !== undefined) return 1
    if (aPercent !== undefined && bPercent === undefined) return -1
    if (aPercent !== undefined && bPercent !== undefined && aPercent !== bPercent) return aPercent - bPercent
    return a.characterId - b.characterId || a.leaderboard.localeCompare(b.leaderboard, 'pt-BR')
  })
}

/** Linear display scale across the real percentile range: Top 100% = 0, Top 1% = 100. */
export function akashaTopOneProgress(percent: number | undefined): number | undefined {
  if (percent === undefined || !Number.isFinite(percent) || percent < 0 || percent > 100) return undefined
  return Math.max(0, Math.min(100, (100 - percent) / 99 * 100))
}

export function visibleAkashaSnapshot(cache: AkashaCacheRecord | undefined, now = Date.now()): { snapshot?: AkashaSuccessSnapshot; stale: boolean; dataState: AkashaDataState } {
  const dataState = akashaDataState(cache, now)
  return { snapshot: cache?.snapshot, stale: dataState === 'stale' || dataState === 'stale_with_error', dataState }
}
