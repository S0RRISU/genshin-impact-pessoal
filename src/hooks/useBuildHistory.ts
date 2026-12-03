import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ImportedAccount } from '../data/accountData'
import { addBuildSnapshots, createBuildSnapshots } from '../data/buildHistory'
import type { BuildHistoryResult, BuildSnapshot } from '../data/buildHistory'
import { loadBuildHistoryFromSupabase, saveBuildHistoryToSupabase } from '../services/buildHistoryCloudService'

export type BuildHistoryState = {
  uid?: string
  userId?: string
  snapshots: BuildSnapshot[]
  loading: boolean
  storageError: boolean
}

export function useBuildHistory(uid?: string, userId?: string) {
  const [state, setState] = useState<BuildHistoryState>({ uid, userId, snapshots: [], loading: Boolean(uid && userId), storageError: false })

  useEffect(() => {
    let active = true
    if (!uid || !userId) return () => { active = false }
    void loadBuildHistoryFromSupabase(uid).then((snapshots) => {
      if (active) setState({ uid, userId, snapshots, loading: false, storageError: false })
    }).catch(() => {
      if (active) setState({ uid, userId, snapshots: [], loading: false, storageError: true })
    })
    return () => { active = false }
  }, [uid, userId])

  const capture = useCallback(async (account: ImportedAccount, capturedAt: string): Promise<BuildHistoryResult> => {
    if (!uid || !userId || account.uid !== uid || account.provenance.source !== 'enka') {
      return { ok: false, snapshots: state.uid === uid ? state.snapshots : [], error: 'invalid_uid' }
    }
    try {
      const existing = await loadBuildHistoryFromSupabase(uid)
      const incoming = createBuildSnapshots(account, capturedAt)
      const result = addBuildSnapshots(existing, incoming, uid)
      if (!result.ok || result.addedCount === 0) {
        setState((current) => current.uid === uid && current.userId === userId ? { ...current, snapshots: result.snapshots, loading: false } : current)
        return result
      }
      await saveBuildHistoryToSupabase(uid, result.snapshots)
      setState((current) => current.uid === uid && current.userId === userId ? { ...current, snapshots: result.snapshots, loading: false, storageError: false } : current)
      return result
    } catch {
      setState((current) => current.uid === uid && current.userId === userId ? { ...current, storageError: true, loading: false } : current)
      return { ok: false, snapshots: state.uid === uid && state.userId === userId ? state.snapshots : [], error: 'storage_error' }
    }
  }, [state.snapshots, state.uid, state.userId, uid, userId])

  const currentSnapshots = useMemo(() => state.uid === uid && state.userId === userId ? state.snapshots : [], [state.snapshots, state.uid, state.userId, uid, userId])
  const currentStorageError = state.uid === uid && state.userId === userId && state.storageError
  const currentLoading = Boolean(uid && userId) && (state.uid !== uid || state.userId !== userId || state.loading)
  const forCharacter = useCallback((characterId?: string) => characterId
    ? currentSnapshots.filter((snapshot) => snapshot.characterId === characterId.split('-')[0])
    : [], [currentSnapshots])
  const snapshotsByCharacter = useMemo(() => currentSnapshots.reduce<Record<string, BuildSnapshot[]>>((result, snapshot) => {
    result[snapshot.characterId] = [...(result[snapshot.characterId] ?? []), snapshot]
    return result
  }, {}), [currentSnapshots])

  return { uid, snapshots: currentSnapshots, loading: currentLoading, storageError: currentStorageError, capture, forCharacter, snapshotsByCharacter }
}
