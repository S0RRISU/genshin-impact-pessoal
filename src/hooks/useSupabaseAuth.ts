import { useCallback, useEffect, useState } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase, supabaseConfigurationStatus } from '../lib/supabaseClient'

type AuthState = {
  session: Session | null
  user: User | null
  loading: boolean
  busy: boolean
  error: string
  notice: string
}

function authMessage(error: unknown): string {
  const message = error instanceof Error ? error.message.toLocaleLowerCase('pt-BR') : ''
  if (message.includes('invalid login credentials')) return 'E-mail ou senha incorretos.'
  if (message.includes('email not confirmed')) return 'Confirme seu e-mail antes de entrar.'
  if (message.includes('user already registered')) return 'Este e-mail já possui uma conta. Tente entrar.'
  if (message.includes('password')) return 'A senha não atende aos requisitos do Supabase.'
  if (message.includes('rate limit')) return 'Muitas tentativas. Aguarde um pouco e tente novamente.'
  return error instanceof Error ? error.message : 'Não foi possível concluir a autenticação.'
}

export function useSupabaseAuth() {
  const [state, setState] = useState<AuthState>({ session: null, user: null, loading: Boolean(supabase), busy: false, error: '', notice: '' })

  useEffect(() => {
    if (!supabase) {
      setState({ session: null, user: null, loading: false, busy: false, error: '', notice: '' })
      return
    }

    let active = true
    let unsubscribe: () => void = () => {}
    try {
      const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
        setState((current) => ({ ...current, session, user: session?.user ?? null, loading: false, error: '' }))
      })
      unsubscribe = () => subscription.unsubscribe()
    } catch (error) {
      setState((current) => ({ ...current, loading: false, error: authMessage(error) }))
    }

    void (async () => {
      try {
        const { data, error } = await supabase.auth.getSession()
        if (!active) return
        setState((current) => ({ ...current, session: data.session, user: data.session?.user ?? null, loading: false, error: error ? authMessage(error) : '' }))
      } catch (error) {
        if (active) setState((current) => ({ ...current, loading: false, error: authMessage(error) }))
      }
    })()

    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) return
    setState((current) => ({ ...current, busy: true, error: '', notice: '' }))
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
    } catch (error) {
      setState((current) => ({ ...current, error: authMessage(error) }))
    } finally {
      setState((current) => ({ ...current, busy: false }))
    }
  }, [])

  const signUp = useCallback(async (email: string, password: string) => {
    if (!supabase) return
    setState((current) => ({ ...current, busy: true, error: '', notice: '' }))
    try {
      const { data, error } = await supabase.auth.signUp({ email, password })
      if (error) throw error
      if (!data.session) setState((current) => ({ ...current, notice: 'Cadastro recebido. Verifique seu e-mail se a confirmação estiver habilitada.' }))
    } catch (error) {
      setState((current) => ({ ...current, error: authMessage(error) }))
    } finally {
      setState((current) => ({ ...current, busy: false }))
    }
  }, [])

  const signOut = useCallback(async () => {
    if (!supabase) return
    setState((current) => ({ ...current, busy: true, error: '' }))
    try {
      const { error } = await supabase.auth.signOut()
      if (error) throw error
    } catch (error) {
      setState((current) => ({ ...current, error: authMessage(error) }))
    } finally {
      setState((current) => ({ ...current, busy: false }))
    }
  }, [])

  return { ...state, configurationStatus: supabaseConfigurationStatus, signIn, signUp, signOut }
}
