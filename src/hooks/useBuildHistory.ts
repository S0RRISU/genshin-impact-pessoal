import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ImportedAccount } from '../data/accountData'
import { createBuildSnapshots, readBuildHistory, writeBuildHistory } from '../data/buildHistory'
import type { BuildHistoryResult, BuildSnapshot } from '../data/buildHistory'

export type BuildHistoryState = {
  uid?: string
  snapshots: BuildSnapshot[]
  loading: boolean
  storageError: boolean
}

export function useBuildHistory(uid?: string) {
  const [state, setState] = useState<BuildHistoryState>({ uid, snapshots: [], loading: Boolean(uid), storageError: false })

  useEffect(() => {
    let active = true
    void Promise.resolve().then(() => {
      if (!uid) {
        if (active) setState({ uid: undefined, snapshots: [], loading: false, storageError: false })
        return
      }
      let result
      try { result = readBuildHistory(window.localStorage, uid) }
      catch { result = { ok: false as const, error: 'storage_unavailable' as const } }
      if (active) setState({ uid, snapshots: result.ok ? result.snapshots : [], loading: false, storageError: !result.ok })
    })
    return () => { active = false }
  }, [uid])

  const capture = useCallback((account: ImportedAccount, capturedAt: string): BuildHistoryResult => {
    if (!uid || account.uid !== uid || account.provenance.source !== 'enka') {
      return { ok: false, snapshots: state.uid === uid ? state.snapshots : [], error: 'invalid_uid' }
    }
    let result: BuildHistoryResult
    try {
      const stored = readBuildHistory(window.localStorage, uid)
      if (!stored.ok) {
        setState((current) => current.uid === uid ? { ...current, storageError: true } : current)
        return { ok: false, snapshots: state.uid === uid ? state.snapshots : [], error: 'storage_error' }
      }
      result = writeBuildHistory(window.localStorage, uid, stored.snapshots, createBuildSnapshots(account, capturedAt))
    } catch {
      result = { ok: false, snapshots: state.uid === uid ? state.snapshots : [], error: 'storage_error' }
    }
    if (result.ok) setState((current) => current.uid === uid ? { ...current, snapshots: result.snapshots, loading: false } : current)
    else if (result.error === 'storage_error') setState((current) => current.uid === uid ? { ...current, storageError: true } : current)
    return result
  }, [state.snapshots, state.uid, uid])

  const currentSnapshots = useMemo(() => state.uid === uid ? state.snapshots : [], [state.snapshots, state.uid, uid])
  const currentStorageError = state.uid === uid && state.storageError
  const currentLoading = Boolean(uid) && state.uid !== uid ? true : state.loading

  const forCharacter = useCallback((characterId?: string) => characterId
    ? currentSnapshots.filter((snapshot) => snapshot.characterId === characterId.split('-')[0])
    : [], [currentSnapshots])

  const snapshotsByCharacter = useMemo(() => currentSnapshots.reduce<Record<string, BuildSnapshot[]>>((result, snapshot) => {
    result[snapshot.characterId] = [...(result[snapshot.characterId] ?? []), snapshot]
    return result
  }, {}), [currentSnapshots])

  return { uid, snapshots: currentSnapshots, loading: currentLoading, storageError: currentStorageError, capture, forCharacter, snapshotsByCharacter }
}
