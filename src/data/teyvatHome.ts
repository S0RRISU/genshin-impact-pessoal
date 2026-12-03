import type { WishRecord } from './accountData'
import type { WorkspaceHistoryEntry } from './accountWorkspace'

/** Recent imports are selected only from persisted records belonging to the active UID. */
export function recentWishRecords(records: WishRecord[], limit = 4): WishRecord[] {
  return [...records].sort((a, b) => {
    const left = Date.parse(a.time)
    const right = Date.parse(b.time)
    if (!Number.isFinite(left)) return Number.isFinite(right) ? 1 : 0
    if (!Number.isFinite(right)) return -1
    return right - left
  }).slice(0, Math.max(0, limit))
}

export function recentAccountActivity(entries: WorkspaceHistoryEntry[], activeUid?: string, limit = 4): WorkspaceHistoryEntry[] {
  if (!activeUid) return []
  return entries.filter((entry) => entry.uid === activeUid)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, Math.max(0, limit))
}
