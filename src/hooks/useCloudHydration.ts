import { useEffect, useState } from 'react'
import type { AccountWorkspace } from '../data/accountWorkspace'
import { supabase } from '../lib/supabaseClient'
import { loadCloudWorkspace } from '../services/cloudHydrationService'

type HydrationResult = { userId: string; error: string }
type HydrationCallback = (userId: string, workspace: AccountWorkspace) => void

export function useCloudHydration(userId: string | undefined, onHydrateComplete: HydrationCallback): { loading: boolean; error: string } {
  const [result, setResult] = useState<HydrationResult>()

  useEffect(() => {
    if (!userId || !supabase) return

    let active = true
    void (async () => {
      const workspace = await loadCloudWorkspace(userId)
      if (!active) return
      onHydrateComplete(userId, workspace)
    })().then(() => {
      if (active) setResult({ userId, error: '' })
    }).catch((error: unknown) => {
      if (active) setResult({
        userId,
        error: error instanceof Error ? error.message : 'Não foi possível carregar o perfil do Supabase. Tente novamente mais tarde.',
      })
    })

    return () => { active = false }
  }, [userId, onHydrateComplete])

  return {
    loading: Boolean(userId && supabase && result?.userId !== userId),
    error: result && result.userId === userId ? result.error : '',
  }
}
