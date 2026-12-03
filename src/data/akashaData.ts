export type AkashaFetchStatus =
  | 'idle'
  | 'loading'
  | 'success'
  | 'blocked_403'
  | 'rate_limited_429'
  | 'service_unavailable_5xx'
  | 'network_error'
  | 'timeout'
  | 'invalid_payload'
  | 'http_error'

export type AkashaDataState = 'none' | 'empty_confirmed' | 'fresh' | 'stale' | 'stale_with_error'

export type AkashaRanking = {
  characterId: number
  leaderboard: string
  variant?: string
  /** Optional equipment name when the Akasha calculation payload provides it. */
  weaponName?: string
  ranking?: number
  outOf?: number
  /** Derived only from the real ranking/outOf pair or preserved from an explicit API field. */
  topPercent?: number
  /** Akasha simulation score/result, included only when supplied as a finite number. */
  result?: number
}

export type AkashaSuccessSnapshot = {
  uid: string
  fetchedAt: string
  status: 'available' | 'unranked'
  rankings: AkashaRanking[]
}

/** Stored only below workspace.dataByUid[uid]; failed attempts retain the last valid snapshot. */
export type AkashaCacheRecord = {
  uid: string
  lastAttemptAt: string
  fetchStatus: Exclude<AkashaFetchStatus, 'idle' | 'loading'>
  httpStatus?: number
  message?: string
  snapshot?: AkashaSuccessSnapshot
}

const FETCH_STATUSES: AkashaFetchStatus[] = [
  'idle', 'loading', 'success', 'blocked_403', 'rate_limited_429', 'service_unavailable_5xx',
  'network_error', 'timeout', 'invalid_payload', 'http_error',
]

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function validSnapshot(value: unknown, uid: string): value is AkashaSuccessSnapshot {
  if (!isRecord(value)) return false
  const snapshot = value
  if (snapshot.uid !== uid || typeof snapshot.fetchedAt !== 'string' || !Number.isFinite(Date.parse(snapshot.fetchedAt))) return false
  if (!['available', 'unranked'].includes(String(snapshot.status)) || !Array.isArray(snapshot.rankings)) return false
  if (snapshot.status === 'available' && snapshot.rankings.length === 0 || snapshot.status === 'unranked' && snapshot.rankings.length > 0) return false
  return snapshot.rankings.every((item) => {
    if (!isRecord(item)) return false
    const hasRanking = item.ranking !== undefined
    const hasOutOf = item.outOf !== undefined
    return Number.isSafeInteger(item.characterId) && Number(item.characterId) > 0
      && typeof item.leaderboard === 'string'
      && (item.variant === undefined || typeof item.variant === 'string')
      && (item.weaponName === undefined || typeof item.weaponName === 'string')
      && (item.ranking === undefined || Number.isSafeInteger(item.ranking) && Number(item.ranking) > 0)
      && (item.outOf === undefined || Number.isSafeInteger(item.outOf) && Number(item.outOf) > 0)
      && hasRanking === hasOutOf
      && (!hasRanking || Number(item.ranking) <= Number(item.outOf))
      && (item.topPercent === undefined || typeof item.topPercent === 'number' && Number.isFinite(item.topPercent) && item.topPercent >= 0 && item.topPercent <= 100)
      && (item.result === undefined || typeof item.result === 'number' && Number.isFinite(item.result))
  })
}

function legacyFetchStatus(row: Record<string, unknown>): AkashaCacheRecord['fetchStatus'] {
  const statusCode = typeof row.httpStatus === 'number' ? row.httpStatus : undefined
  if (statusCode === 403) return 'blocked_403'
  if (statusCode === 429) return 'rate_limited_429'
  if (statusCode === 408) return 'timeout'
  if (statusCode !== undefined && statusCode >= 500) return 'service_unavailable_5xx'
  if (statusCode !== undefined) return 'http_error'
  const message = typeof row.message === 'string' ? row.message.toLocaleLowerCase('pt-BR') : ''
  if (message.includes('tempo limite') || message.includes('timeout')) return 'timeout'
  if (message.includes('json') || message.includes('schema') || message.includes('incompat')) return 'invalid_payload'
  return row.status === 'available' || row.status === 'unranked' ? 'success' : 'network_error'
}

/** Converts both current cache records and the previous status schema without dropping snapshots. */
export function normalizeAkashaCacheRecord(value: unknown): AkashaCacheRecord | undefined {
  if (!isRecord(value) || typeof value.uid !== 'string' || !/^\d{6,12}$/.test(value.uid)
    || typeof value.lastAttemptAt !== 'string' || !Number.isFinite(Date.parse(value.lastAttemptAt))) return undefined

  const snapshot = value.snapshot
  if (snapshot !== undefined && !validSnapshot(snapshot, value.uid)) return undefined
  const isCurrent = typeof value.fetchStatus === 'string' && FETCH_STATUSES.includes(value.fetchStatus as AkashaFetchStatus)
  const fetchStatus: AkashaFetchStatus | undefined = isCurrent
    ? value.fetchStatus as AkashaFetchStatus
    : ['available', 'unranked', 'temporarily_unavailable', 'error'].includes(String(value.status))
      ? legacyFetchStatus(value)
      : undefined
  if (!fetchStatus || fetchStatus === 'idle' || fetchStatus === 'loading') return undefined
  if (value.httpStatus !== undefined && (!Number.isSafeInteger(value.httpStatus) || Number(value.httpStatus) < 100 || Number(value.httpStatus) > 599)) return undefined
  if (value.message !== undefined && typeof value.message !== 'string') return undefined
  if (fetchStatus === 'success' && snapshot === undefined) return undefined
  return {
    uid: value.uid,
    lastAttemptAt: value.lastAttemptAt,
    fetchStatus,
    ...(value.httpStatus !== undefined ? { httpStatus: Number(value.httpStatus) } : {}),
    ...(typeof value.message === 'string' ? { message: value.message } : {}),
    ...(snapshot !== undefined ? { snapshot: snapshot as AkashaSuccessSnapshot } : {}),
  }
}

export function isAkashaCacheRecord(value: unknown): value is AkashaCacheRecord {
  return normalizeAkashaCacheRecord(value) !== undefined
}
