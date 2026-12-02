export type AkashaStatus = 'available' | 'unranked' | 'temporarily_unavailable' | 'error'

export type AkashaRanking = {
  characterId: number
  leaderboard: string
  variant?: string
  ranking?: number
  outOf?: number
  /** Only populated from an explicit Top% property in the response. */
  topPercent?: number
}

export type AkashaSuccessSnapshot = {
  uid: string
  fetchedAt: string
  status: 'available' | 'unranked'
  rankings: AkashaRanking[]
}

/** Stored only below workspace.dataByUid[uid]. Failed attempts preserve snapshot. */
export type AkashaCacheRecord = {
  uid: string
  lastAttemptAt: string
  status: AkashaStatus
  httpStatus?: number
  message?: string
  snapshot?: AkashaSuccessSnapshot
}

export function isAkashaCacheRecord(value: unknown): value is AkashaCacheRecord {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const row = value as Record<string, unknown>
  if (typeof row.uid !== 'string' || !/^\d{6,12}$/.test(row.uid) || typeof row.lastAttemptAt !== 'string' || !Number.isFinite(Date.parse(row.lastAttemptAt))) return false
  if (!['available', 'unranked', 'temporarily_unavailable', 'error'].includes(String(row.status))) return false
  if (row.httpStatus !== undefined && (!Number.isSafeInteger(row.httpStatus) || Number(row.httpStatus) < 100 || Number(row.httpStatus) > 599)) return false
  if (row.message !== undefined && typeof row.message !== 'string') return false
  if (row.snapshot === undefined) return true
  if (typeof row.snapshot !== 'object' || row.snapshot === null || Array.isArray(row.snapshot)) return false
  const snapshot = row.snapshot as Record<string, unknown>
  if (snapshot.uid !== row.uid || typeof snapshot.fetchedAt !== 'string' || !Number.isFinite(Date.parse(snapshot.fetchedAt))) return false
  if (!['available', 'unranked'].includes(String(snapshot.status)) || !Array.isArray(snapshot.rankings)) return false
  if (snapshot.status === 'available' && snapshot.rankings.length === 0 || snapshot.status === 'unranked' && snapshot.rankings.length > 0) return false
  return snapshot.rankings.every((item) => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) return false
    const ranking = item as Record<string, unknown>
    const hasRanking = ranking.ranking !== undefined
    const hasOutOf = ranking.outOf !== undefined
    return Number.isSafeInteger(ranking.characterId) && Number(ranking.characterId) > 0
      && typeof ranking.leaderboard === 'string'
      && (ranking.variant === undefined || typeof ranking.variant === 'string')
      && (ranking.ranking === undefined || Number.isSafeInteger(ranking.ranking) && Number(ranking.ranking) > 0)
      && (ranking.outOf === undefined || Number.isSafeInteger(ranking.outOf) && Number(ranking.outOf) > 0)
      && hasRanking === hasOutOf
      && (!hasRanking || Number(ranking.ranking) <= Number(ranking.outOf))
      && (ranking.topPercent === undefined || typeof ranking.topPercent === 'number' && ranking.topPercent >= 0 && ranking.topPercent <= 100)
  })
}
