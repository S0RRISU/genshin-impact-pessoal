import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, Json } from '../lib/database.types'
import { supabase } from '../lib/supabaseClient'

export type HoyolabCloudCookies = { ltuid_v2: string; ltoken_v2: string; ltmid_v2?: string }
export type HoyolabCloudDomain = {
  domain: string
  status: 'connected' | 'unavailable'
  fetchedAt?: string
  retcode?: number
  count?: number
  errorCode?: string
}
export type HoyolabCloudSyncSummary = {
  status: 'connected' | 'partial' | 'auth_expired' | 'antibot_blocked' | 'unavailable'
  uid: string
  domains: HoyolabCloudDomain[]
  counts: Record<string, number>
  startedAt: string
  completedAt: string
  errorCode?: string
}
export type HoyolabCloudSyncData = { data?: Record<string, unknown>; at: string; outcome: 'success' | 'partial'; summary: HoyolabCloudSyncSummary }

type SyncResponse = { result?: unknown; error?: string }
type SupabaseDb = SupabaseClient<Database>
type Row = Record<string, unknown>

export class HoyolabCloudSyncError extends Error {
  readonly code: string
  readonly httpStatus?: number

  constructor(code: string, message: string, httpStatus?: number) {
    super(message)
    this.code = code
    this.httpStatus = httpStatus
    this.name = 'HoyolabCloudSyncError'
  }
}

const errorMessages: Record<string, string> = {
  ERR_HOYO_FUNCTION_NETWORK: 'Falha de rede ou CORS ao acessar a Function de sincronização. Verifique se o Netlify Dev está ativo e se a origem local está autorizada.',
  ERR_SUPABASE_JWT_INVALID: 'A sessão do usuário foi recusada pelo Supabase. Entre novamente. A chave sb_publishable é uma chave pública do projeto e não substitui o JWT da sessão.',
  ERR_HOYO_ACCOUNT_NOT_MIGRATED: 'Esta conta de jogo ainda não foi vinculada à sua conta Supabase. Faça a migração consentida antes da sincronização.',
  ERR_HOYO_COOLDOWN: 'A sincronização está em intervalo de segurança (HTTP 429). Aguarde antes de tentar novamente.',
  ERR_HOYO_ALREADY_RUNNING: 'Já existe uma sincronização em andamento para esta conta (HTTP 409).',
  ERR_HOYO_LOCK: 'Não foi possível adquirir o bloqueio de sincronização. Tente novamente mais tarde.',
  ERR_HOYO_ORIGIN: 'A origem desta página não está autorizada pela Function. Confira a origem permitida para o ambiente local.',
  ERR_HOYO_CLOUD_CONFIG: 'A Function está sem a configuração pública necessária do Supabase. Confira as variáveis do ambiente local sem compartilhar seus valores.',
  ERR_HOYO_REQUEST: 'A Function recusou o formato da requisição. Atualize a página e tente novamente.',
  ERR_HOYO_SYNC: 'A Function não concluiu a sincronização. Consulte o código HTTP e os registros sanitizados do servidor.',
  ERR_HOYO_AUTH: 'A HoYoLAB recusou a sessão (retcode -100 ou equivalente). Revise a sessão na própria HoYoLAB; não compartilhe cookies.',
  ERR_HOYO_PRIVATE: 'A HoYoLAB não disponibilizou este perfil ou domínio (retcode 10102).',
  ERR_HOYO_ANTIBOT: 'A HoYoLAB solicitou uma verificação adicional (retcode 1034). A consulta foi interrompida sem contornar a proteção.',
  ERR_HOYO_RATE_LIMIT: 'A HoYoLAB limitou a consulta. Aguarde antes de tentar novamente.',
  ERR_HOYO_DS: 'A HoYoLAB recusou a assinatura da requisição (retcode -10001).',
  ERR_HOYO_TIMEOUT: 'A consulta à HoYoLAB excedeu o tempo limite.',
  ERR_HOYO_NETWORK: 'Falha de rede ao consultar a HoYoLAB.',
  ERR_HOYO_INVALID_RESPONSE: 'A HoYoLAB retornou uma resposta inválida ou incompatível.',
  ERR_HOYO_UPSTREAM: 'A HoYoLAB não concluiu esta consulta.',
  ERR_HOYO_CREDENTIAL_SAVE: 'Não foi possível salvar a sessão HoYoLAB criptografada. Verifique a configuração do servidor e tente novamente.',
  ERR_HOYO_CREDENTIAL_MISSING: 'A sessão HoYoLAB salva não está disponível. Vincule novamente a conta para continuar.',
}

export function describeHoyolabSyncError(code: string): string {
  return errorMessages[code] ?? 'A sincronização não foi concluída. Nenhuma credencial foi salva.'
}

function isRecord(value: unknown): value is Row {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function safeErrorCode(value: unknown): string {
  if (!isRecord(value) || typeof value.error !== 'string') return 'ERR_HOYO_SYNC'
  const known: Record<string, string> = {
    authentication_required: 'ERR_SUPABASE_JWT_INVALID',
    account_not_available: 'ERR_HOYO_ACCOUNT_NOT_MIGRATED',
    credentials_not_available: 'ERR_HOYO_CREDENTIAL_MISSING',
    saved_sync_not_configured: 'ERR_HOYO_CLOUD_CONFIG',
    saved_sync_failed: 'ERR_HOYO_SYNC',
    lock_unavailable: 'ERR_HOYO_LOCK',
    already_running: 'ERR_HOYO_ALREADY_RUNNING',
    cooldown: 'ERR_HOYO_COOLDOWN',
    cloud_not_configured: 'ERR_HOYO_CLOUD_CONFIG',
    origin_not_allowed: 'ERR_HOYO_ORIGIN',
    method_not_allowed: 'ERR_HOYO_REQUEST', content_type_required: 'ERR_HOYO_REQUEST', invalid_json: 'ERR_HOYO_REQUEST', invalid_request: 'ERR_HOYO_REQUEST', payload_too_large: 'ERR_HOYO_REQUEST', sync_failed: 'ERR_HOYO_SYNC',
  }
  return known[value.error] ?? 'ERR_HOYO_SYNC'
}

function parseSummary(value: unknown): HoyolabCloudSyncSummary | undefined {
  if (!isRecord(value) || !['connected', 'partial', 'auth_expired', 'antibot_blocked', 'unavailable'].includes(String(value.status))) return undefined
  if (typeof value.uid !== 'string' || !Array.isArray(value.domains) || !isRecord(value.counts) || typeof value.startedAt !== 'string' || typeof value.completedAt !== 'string') return undefined
  const domains = value.domains.filter((domain): domain is Row => isRecord(domain) && typeof domain.domain === 'string' && ['connected', 'unavailable'].includes(String(domain.status))).map((domain) => ({
    domain: String(domain.domain), status: domain.status as 'connected' | 'unavailable',
    ...(typeof domain.fetchedAt === 'string' ? { fetchedAt: domain.fetchedAt } : {}),
    ...(typeof domain.retcode === 'number' ? { retcode: domain.retcode } : {}),
    ...(typeof domain.count === 'number' ? { count: domain.count } : {}),
    ...(typeof domain.errorCode === 'string' ? { errorCode: domain.errorCode } : {}),
  }))
  const counts = Object.fromEntries(Object.entries(value.counts).filter((entry): entry is [string, number] => typeof entry[1] === 'number' && Number.isFinite(entry[1])))
  return { status: value.status as HoyolabCloudSyncSummary['status'], uid: value.uid, domains, counts, startedAt: value.startedAt, completedAt: value.completedAt, ...(typeof value.errorCode === 'string' ? { errorCode: value.errorCode } : {}) }
}

function rows(value: unknown): Row[] {
  if (!Array.isArray(value)) return []
  return value.filter(isRecord)
}

export async function hasSavedHoyolabCredentials(gameAccountId: string, client: SupabaseDb | null = supabase): Promise<boolean> {
  if (!client) throw new Error('A nuvem Supabase não está configurada neste ambiente.')
  if (!/^[0-9a-f-]{36}$/i.test(gameAccountId)) throw new Error('Conta de jogo inválida.')
  const { data: auth, error: authError } = await client.auth.getUser()
  if (authError || !auth.user) throw new HoyolabCloudSyncError('ERR_SUPABASE_JWT_INVALID', describeHoyolabSyncError('ERR_SUPABASE_JWT_INVALID'))
  const { data, error } = await client.rpc('has_hoyolab_credentials', { p_game_account_id: gameAccountId })
  if (error) throw new HoyolabCloudSyncError('ERR_HOYO_CREDENTIAL_SAVE', describeHoyolabSyncError('ERR_HOYO_CREDENTIAL_SAVE'))
  return data === true
}

export async function deleteSavedHoyolabCredentials(gameAccountId: string, client: SupabaseDb | null = supabase): Promise<void> {
  if (!client) throw new Error('A nuvem Supabase não está configurada neste ambiente.')
  const { data, error } = await client.rpc('delete_hoyolab_credentials', { p_game_account_id: gameAccountId })
  if (error || data !== true) throw new HoyolabCloudSyncError('ERR_HOYO_CREDENTIAL_SAVE', describeHoyolabSyncError('ERR_HOYO_CREDENTIAL_SAVE'))
}

export async function saveHoyolabCredentials(input: {
  gameAccountId: string
  cookies: HoyolabCloudCookies
  accessToken: string
  request?: typeof fetch
}): Promise<void> {
  if (!/^[0-9a-f-]{36}$/i.test(input.gameAccountId) || !input.accessToken) {
    throw new HoyolabCloudSyncError('ERR_HOYO_CREDENTIAL_SAVE', describeHoyolabSyncError('ERR_HOYO_CREDENTIAL_SAVE'))
  }
  const signal = AbortSignal.timeout(15_000)
  let response: Response
  try {
    response = await (input.request ?? fetch)('/.netlify/functions/save-hoyolab-credentials', {
      method: 'POST',
      headers: { Authorization: `Bearer ${input.accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameAccountId: input.gameAccountId, cookies: input.cookies }),
      cache: 'no-store',
      signal,
    })
  } catch {
    throw new HoyolabCloudSyncError('ERR_HOYO_CREDENTIAL_SAVE', signal.aborted
      ? 'O envio seguro excedeu o tempo limite. Tente novamente.'
      : describeHoyolabSyncError('ERR_HOYO_CREDENTIAL_SAVE'))
  }
  const payload: unknown = await response.json().catch(() => undefined)
  if (!response.ok || !isRecord(payload) || payload.saved !== true) {
    const error = isRecord(payload) && typeof payload.error === 'string' ? payload.error : ''
    const message = error === 'encryption_not_configured'
      ? 'A criptografia de credenciais ainda não foi configurada no ambiente Netlify.'
      : describeHoyolabSyncError('ERR_HOYO_CREDENTIAL_SAVE')
    throw new HoyolabCloudSyncError('ERR_HOYO_CREDENTIAL_SAVE', message, response.status)
  }
}

function objectOrUndefined(value: Json | null | undefined): unknown {
  return value === null || value === undefined ? undefined : value
}

export async function readPersistedHoyolab(client: SupabaseDb, uid: string, gameAccountId: string): Promise<Record<string, unknown>> {
  const [recordsResult, charactersResult, statesResult] = await Promise.all([
    client.from('account_records').select('record_type,period_key,payload_jsonb,source_updated_at').eq('game_account_id', gameAccountId),
    client.from('characters').select('id,genshin_character_id,name,element,rarity').eq('game_account_id', gameAccountId),
    client.from('character_source_states').select('character_id,level,constellation,friendship_level,equipment_jsonb,attributes_jsonb,extra_data_jsonb,source_updated_at').eq('game_account_id', gameAccountId).eq('source', 'hoyolab'),
  ])
  if (recordsResult.error || charactersResult.error || statesResult.error) throw new Error('Não foi possível atualizar a visualização local com os dados persistidos no Supabase.')
  const records = rows(recordsResult.data)
  const getRecord = (type: string, period: string) => records.find((record) => record.record_type === type && record.period_key === period)
  const statistics = getRecord('statistics', 'current')
  const exploration = getRecord('exploration', 'current')
  const activities = getRecord('exploration', 'activities')
  const abyssCurrent = getRecord('abyss', 'current')
  const abyssPrevious = getRecord('abyss', 'previous')
  const stateByCharacter = new Map(rows(statesResult.data).map((state) => [String(state.character_id), state]))
  const mappedCharacters = rows(charactersResult.data).flatMap((character) => {
    const state = stateByCharacter.get(String(character.id))
    const extra = isRecord(state?.extra_data_jsonb) ? state.extra_data_jsonb : {}
    const raw = isRecord(extra.raw) ? extra.raw : {}
    const equipment = isRecord(state?.equipment_jsonb) ? state.equipment_jsonb : {}
    const attrs = objectOrUndefined(state?.attributes_jsonb as Json | null | undefined)
    return [{
      ...raw,
      id: String(character.genshin_character_id),
      name: character.name,
      ...(typeof character.element === 'string' ? { element: character.element } : {}),
      ...(typeof character.rarity === 'number' ? { rarity: character.rarity } : {}),
      ...(typeof state?.level === 'number' ? { level: state.level } : {}),
      ...(typeof state?.constellation === 'number' ? { constellation: state.constellation } : {}),
      ...(typeof state?.friendship_level === 'number' ? { friendship: state.friendship_level } : {}),
      ...(Object.keys(equipment).length ? equipment : {}),
      ...(isRecord(attrs) ? { stats: attrs } : {}),
      provenance: { source: 'hoyolab', uid, ...(typeof state?.source_updated_at === 'string' ? { importedAt: state.source_updated_at } : {}) },
    }]
  })
  const data: Record<string, unknown> = {
    characters: mappedCharacters,
    ...(statistics ? { stats: statistics.payload_jsonb, statistics: statistics.payload_jsonb } : {}),
    ...(exploration ? { explorations: exploration.payload_jsonb } : {}),
    ...(activities ? { activities: activities.payload_jsonb } : {}),
    ...(abyssCurrent || abyssPrevious ? { abyss: { ...(abyssCurrent ? { current: abyssCurrent.payload_jsonb } : {}), ...(abyssPrevious ? { previous: abyssPrevious.payload_jsonb } : {}) } } : {}),
  }
  return data
}

export async function syncHoyolabCloudAccount(input: {
  uid: string
  cookies: HoyolabCloudCookies
  accessToken: string
  client?: SupabaseDb
  request?: typeof fetch
}): Promise<HoyolabCloudSyncData> {
  const client = input.client ?? supabase
  if (!client) throw new Error('A nuvem Supabase não está configurada neste ambiente.')
  if (!/^\d{9}$/.test(input.uid)) throw new Error('UID inválido para consulta HoYoLAB.')
  if (!input.accessToken) throw new Error('Entre na sua conta Supabase antes de sincronizar.')
  const { data: authData, error: authError } = await client.auth.getUser(input.accessToken)
  if (authError || !authData.user) throw new HoyolabCloudSyncError('ERR_SUPABASE_JWT_INVALID', describeHoyolabSyncError('ERR_SUPABASE_JWT_INVALID'))
  const { data: account, error: accountError } = await client.from('game_accounts').select('id,genshin_uid,server_region').eq('user_id', authData.user.id).eq('genshin_uid', input.uid).maybeSingle()
  if (accountError || !account) throw new HoyolabCloudSyncError('ERR_HOYO_ACCOUNT_NOT_MIGRATED', describeHoyolabSyncError('ERR_HOYO_ACCOUNT_NOT_MIGRATED'))

  let response: Response
  try {
    response = await (input.request ?? fetch)('/.netlify/functions/sync-hoyolab', {
      method: 'POST',
      headers: { Authorization: `Bearer ${input.accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ uid: input.uid, target_uid: input.uid, server_region: account.server_region, gameAccountId: account.id, cookies: input.cookies }),
      cache: 'no-store',
    })
  } catch {
    throw new HoyolabCloudSyncError('ERR_HOYO_FUNCTION_NETWORK', describeHoyolabSyncError('ERR_HOYO_FUNCTION_NETWORK'))
  }
  const payload: SyncResponse = await response.json().catch(() => ({}))
  return completeSyncResponse(response, payload, input.uid, client, account.id)
}

export async function syncSavedHoyolabCloudAccount(input: {
  uid: string
  gameAccountId: string
  accessToken: string
  client?: SupabaseDb
  request?: typeof fetch
}): Promise<HoyolabCloudSyncData> {
  const client = input.client ?? supabase
  if (!client) throw new Error('A nuvem Supabase não está configurada neste ambiente.')
  if (!/^\d{9}$/.test(input.uid) || !/^[0-9a-f-]{36}$/i.test(input.gameAccountId)) throw new Error('Conta inválida para consulta HoYoLAB.')
  if (!input.accessToken) throw new Error('Entre na sua conta Supabase antes de sincronizar.')
  const { data: authData, error: authError } = await client.auth.getUser(input.accessToken)
  if (authError || !authData.user) throw new HoyolabCloudSyncError('ERR_SUPABASE_JWT_INVALID', describeHoyolabSyncError('ERR_SUPABASE_JWT_INVALID'))
  const { data: account, error: accountError } = await client.from('game_accounts')
    .select('id,genshin_uid,server_region')
    .eq('user_id', authData.user.id)
    .eq('id', input.gameAccountId)
    .eq('genshin_uid', input.uid)
    .maybeSingle()
  if (accountError || !account) throw new HoyolabCloudSyncError('ERR_HOYO_ACCOUNT_NOT_MIGRATED', describeHoyolabSyncError('ERR_HOYO_ACCOUNT_NOT_MIGRATED'))

  let response: Response
  try {
    response = await (input.request ?? fetch)('/.netlify/functions/sync-saved-hoyolab', {
      method: 'POST',
      headers: { Authorization: `Bearer ${input.accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameAccountId: account.id }),
      cache: 'no-store',
    })
  } catch {
    throw new HoyolabCloudSyncError('ERR_HOYO_FUNCTION_NETWORK', describeHoyolabSyncError('ERR_HOYO_FUNCTION_NETWORK'))
  }
  const payload: SyncResponse = await response.json().catch(() => ({}))
  return completeSyncResponse(response, payload, input.uid, client, account.id)
}

async function completeSyncResponse(
  response: Response,
  payload: SyncResponse,
  uid: string,
  client: SupabaseDb,
  gameAccountId: string,
): Promise<HoyolabCloudSyncData> {
  const summary = isRecord(payload) ? parseSummary(payload.result) : undefined
  if (!summary) {
    const code = safeErrorCode(payload)
    const httpStatus = response.status
    const normalizedCode = httpStatus === 429 ? 'ERR_HOYO_COOLDOWN' : httpStatus === 409 ? 'ERR_HOYO_ALREADY_RUNNING' : httpStatus === 403 && code === 'ERR_HOYO_ORIGIN' ? 'ERR_HOYO_ORIGIN' : code
    throw new HoyolabCloudSyncError(normalizedCode, describeHoyolabSyncError(normalizedCode), httpStatus)
  }
  if (summary.uid !== uid) throw new Error('A resposta HoYoLAB não corresponde ao UID selecionado.')
  if (summary.status !== 'connected' && summary.status !== 'partial') return { at: summary.completedAt, outcome: 'partial', summary }
  const persisted = await readPersistedHoyolab(client, uid, gameAccountId)
  return { data: persisted, at: summary.completedAt, outcome: summary.status === 'connected' ? 'success' : 'partial', summary }
}

export function hasPersistedHoyolabData(summary: HoyolabCloudSyncSummary): boolean {
  return summary.domains.some((domain) => domain.domain !== 'character_detail' && domain.status === 'connected')
}
