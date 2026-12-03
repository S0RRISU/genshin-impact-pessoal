import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

function isAllowedSupabaseUrl(value: string): boolean {
  try {
    const url = new URL(value)
    const secure = url.protocol === 'https:'
    const local = url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    return (secure || local) && Boolean(url.host) && !url.username && !url.password
  } catch {
    return false
  }
}

// Vite replaces import.meta.env at build time. The optional fallback also keeps
// tests, preview shells, and non-Vite module loaders from crashing at import.
const runtimeEnv = import.meta.env ?? {}
const configuredUrl = typeof runtimeEnv.VITE_SUPABASE_URL === 'string' ? runtimeEnv.VITE_SUPABASE_URL.trim() : ''
const configuredAnonKey = typeof runtimeEnv.VITE_SUPABASE_ANON_KEY === 'string' ? runtimeEnv.VITE_SUPABASE_ANON_KEY.trim() : ''

let configurationStatus: 'missing' | 'ready' | 'invalid' = !configuredUrl || !configuredAnonKey
  ? 'missing'
  : isAllowedSupabaseUrl(configuredUrl) ? 'ready' : 'invalid'

/** Null until public Supabase settings are valid; visitor/local mode keeps working offline. */
let client: SupabaseClient<Database> | null = null
if (configurationStatus === 'ready') {
  try {
    client = createClient<Database>(configuredUrl, configuredAnonKey, {
    auth: {
      autoRefreshToken: true,
      detectSessionInUrl: true,
      persistSession: true,
    },
  })
  } catch {
    // Invalid runtime configuration must degrade to local-only mode.
    configurationStatus = 'invalid'
  }
}

export const supabaseConfigurationStatus = configurationStatus
export const supabase = client
