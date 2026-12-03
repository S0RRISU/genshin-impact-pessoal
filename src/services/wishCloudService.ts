import type { SupabaseClient } from '@supabase/supabase-js'
import type { Provenance, WishArchive, WishRecord } from '../data/accountData'
import { parseWishArchive } from '../data/uigf.ts'
import { mergeWishArchives } from '../data/accountWorkspace.ts'
import type { Database } from '../lib/database.types'
import { supabase } from '../lib/supabaseClient.ts'

type Client = SupabaseClient<Database>
type WishRow = Database['public']['Tables']['wish_records']['Insert']
type SavedWishRow = Database['public']['Tables']['wish_records']['Row']

function originalWishId(record: WishRecord): string | undefined {
  if (record.uigfWishId?.trim() && /^\d{1,19}$/.test(record.uigfWishId.trim())) return record.uigfWishId.trim()
  // Backward compatibility: prior parser versions stored the exact UIGF id in id.
  if ((record.provenance.source === 'uigf' || record.provenance.source === 'json') && /^\d{1,19}$/.test(record.id.trim())) return record.id.trim()
  return undefined
}

export type WishCloudSaveResult = { added: number; existing: number; skipped: number; total: number }

function sourceBoolean(record: WishRecord, key: string): boolean | null {
  const value = record.sourceMetadata?.[key]
  return typeof value === 'boolean' ? value : null
}

function validDate(value: string): string | undefined {
  return Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : undefined
}

function derivedPity(records: WishRecord[]): Map<string, number> {
  const groups = new Map<string, WishRecord[]>()
  for (const record of records) groups.set(record.gachaType, [...(groups.get(record.gachaType) ?? []), record])
  const result = new Map<string, number>()
  for (const group of groups.values()) {
    let sinceFiveStar: number | undefined
    const ordered = [...group].sort((a, b) => Date.parse(a.time) - Date.parse(b.time) || (a.uigfWishId ?? a.id).localeCompare(b.uigfWishId ?? b.id))
    for (const record of ordered) {
      const rarity = record.rarity
      const sourcePity = typeof record.pity === 'number' ? record.pity : typeof record.pity === 'string' && /^\d+$/.test(record.pity) ? Number(record.pity) : undefined
      const wishId = originalWishId(record) ?? record.id
      if (rarity === 5) {
        if (sinceFiveStar !== undefined) result.set(wishId, sourcePity && sourcePity > 0 ? sourcePity : sinceFiveStar + 1)
        else if (sourcePity && sourcePity > 0) result.set(wishId, sourcePity)
        sinceFiveStar = 0
        continue
      }
      if (sinceFiveStar !== undefined) {
        sinceFiveStar += 1
        result.set(wishId, sourcePity && sourcePity > 0 ? sourcePity : sinceFiveStar)
      }
    }
  }
  return result
}

function rowFromWish(uid: string, accountId: string, record: WishRecord, pity: Map<string, number>): WishRow | undefined {
  const wishId = originalWishId(record)
  const pulledAt = validDate(record.time)
  const itemType = record.itemType?.trim()
  const rarity = record.rarity
  if (!wishId || !pulledAt || !record.name.trim() || /^id\s+/i.test(record.name) || !record.gachaType.trim() || !itemType || !Number.isInteger(rarity)) return undefined
  if (record.provenance.uid && record.provenance.uid !== uid) return undefined
  return {
    game_account_id: accountId,
    uigf_wish_id: wishId,
    gacha_type: record.gachaType,
    item_name: record.name,
    item_type: itemType,
    rank_type: rarity as number,
    pity_count: pity.get(wishId) ?? null,
    is_50_50_won: sourceBoolean(record, 'is_50_50_won'),
    pulled_at: pulledAt,
  }
}

async function requireAccount(uid: string, client: Client): Promise<string> {
  const { data: auth, error: authError } = await client.auth.getUser()
  if (authError || !auth.user) throw new Error('Entre na conta TEYVAT NEXUS antes de sincronizar os desejos.')
  const { data, error } = await client.from('game_accounts').select('id').eq('genshin_uid', uid).maybeSingle()
  if (error) throw new Error('Não foi possível consultar a conta de jogo sob as políticas RLS.')
  if (!data) throw new Error('Este UID ainda não foi migrado para sua conta Supabase. Use a migração local em Configurações e tente novamente.')
  return data.id
}

export async function saveWishArchiveToSupabase(uid: string, archive: WishArchive, options: { client?: Client } = {}): Promise<WishCloudSaveResult> {
  const client = options.client ?? supabase
  if (!client) throw new Error('Supabase não está configurado neste ambiente.')
  if (!/^\d{9}$/.test(uid) || (archive.uid && archive.uid !== uid)) throw new Error('O arquivo de desejos não corresponde ao UID selecionado.')
  const accountId = await requireAccount(uid, client)
  const pity = derivedPity(archive.records)
  const rows = archive.records.flatMap((record) => {
    const row = rowFromWish(uid, accountId, record, pity)
    return row ? [row] : []
  })
  const skipped = archive.records.length - rows.length
  if (rows.length === 0) throw new Error('Nenhum registro contém todos os campos reais e um uigf_wish_id original; nada foi enviado à nuvem.')

  let added = 0
  for (let offset = 0; offset < rows.length; offset += 500) {
    const { data, error } = await client.from('wish_records')
      .upsert(rows.slice(offset, offset + 500), { onConflict: 'game_account_id,uigf_wish_id', ignoreDuplicates: true })
      .select('uigf_wish_id')
    if (error) throw new Error('A gravação dos desejos falhou sob RLS. Os dados locais foram preservados; tente novamente.')
    added += data.length
  }

  const at = new Date().toISOString()
  const { error: statusError } = await client.from('integration_status').upsert({
    game_account_id: accountId,
    source: 'uigf',
    status: skipped ? 'partial' : 'succeeded',
    last_attempt_at: at,
    last_success_at: at,
    last_error_code: skipped ? 'INCOMPLETE_WISH_RECORDS' : null,
    metadata: { imported_count: rows.length, skipped_count: skipped, source: archive.provenance.source },
  }, { onConflict: 'game_account_id,source' })
  if (statusError) throw new Error('Os desejos foram enviados, mas o status UIGF não pôde ser atualizado.')
  return { added, existing: rows.length - added, skipped, total: archive.records.length }
}

export async function loadWishArchiveFromSupabase(uid: string, options: { client?: Client } = {}): Promise<WishArchive | undefined> {
  const client = options.client ?? supabase
  if (!client) return undefined
  const accountId = await requireAccount(uid, client)
  const { data: integrationStatus } = await client.from('integration_status').select('last_success_at').eq('game_account_id', accountId).eq('source', 'uigf').maybeSingle()
  const records: SavedWishRow[] = []
  for (let from = 0; ; from += 500) {
    const { data, error } = await client.from('wish_records').select('*').eq('game_account_id', accountId).order('pulled_at', { ascending: true }).range(from, from + 499)
    if (error) throw new Error('Não foi possível carregar os desejos da nuvem sob RLS.')
    records.push(...data)
    if (data.length < 500) break
  }
  if (!records.length) return undefined
  const importedAt = integrationStatus?.last_success_at ?? records[0].created_at
  const provenance: Provenance = { source: 'uigf', importedAt, sourceLabel: 'Supabase · UIGF', uid, externalId: accountId }
  const wishes: WishRecord[] = records.map((row) => ({
    id: row.uigf_wish_id,
    uigfWishId: row.uigf_wish_id,
    name: row.item_name,
    itemType: row.item_type,
    time: row.pulled_at,
    gachaType: row.gacha_type,
    rarity: row.rank_type,
    ...(row.pity_count !== null ? { pity: row.pity_count } : {}),
    sourceMetadata: { is_50_50_won: row.is_50_50_won },
    provenance: { ...provenance, importedAt: row.created_at || importedAt },
  }))
  return mergeWishArchives(undefined, { uid, records: wishes, provenance, totalRecordCount: wishes.length, invalidRecordCount: 0 }, uid)
}

export function mergeCloudWishArchive(local: WishArchive | undefined, cloud: WishArchive, uid: string): WishArchive {
  return mergeWishArchives(local, cloud, uid)
}

export async function importWishUrlFromSupabaseFunction(input: { uid: string; url: string; accessToken: string }): Promise<{ archive: WishArchive; complete: boolean; fetchedCount: number; warningCode?: string }> {
  let parsed: URL
  try {
    parsed = new URL(input.url)
  } catch {
    throw new Error('Informe uma URL getGachaLog HTTPS válida do domínio oficial HoYoverse.')
  }
  if (parsed.protocol !== 'https:' || !/^hk4e-api(?:-os)?\.hoyoverse\.com$/i.test(parsed.hostname)
    || parsed.pathname !== '/event/gacha_info/api/getGachaLog' || !parsed.searchParams.has('authkey')) {
    throw new Error('Informe uma URL getGachaLog HTTPS válida do domínio oficial HoYoverse.')
  }
  const requestSignal = AbortSignal.timeout(55_000)
  let response: Response
  try {
    response = await fetch('/.netlify/functions/import-wishes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${input.accessToken}` },
      body: JSON.stringify({ uid: input.uid, url: input.url }),
      signal: requestSignal,
    })
  } catch {
    if (requestSignal.aborted) throw new Error('A consulta excedeu o tempo limite. Gere uma URL getGachaLog nova e tente novamente.')
    throw new Error('Não foi possível acessar a Function local/remota de importação. A URL temporária foi descartada.')
  }
  const payload: unknown = await response.json().catch(() => undefined)
  if (requestSignal.aborted) throw new Error('A consulta excedeu o tempo limite. Gere uma URL getGachaLog nova e tente novamente.')
  if (response.status === 504) throw new Error('A consulta excedeu o tempo limite. Gere uma URL getGachaLog nova e tente novamente.')
  if (!response.ok || !payload || typeof payload !== 'object') {
    const code = payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string' ? payload.error : 'import_failed'
    const messages: Record<string, string> = {
      unauthenticated: 'Sua sessão TEYVAT NEXUS expirou. Entre novamente.',
      invalid_origin: 'A origem desta página não está autorizada para a Function.',
      account_not_found: 'Migre primeiro este UID para a conta Supabase.',
      invalid_wish_url: 'A URL não corresponde ao endpoint oficial permitido.',
      ERR_WISH_AUTHKEY_EXPIRED: 'A URL temporária expirou ou foi recusada. Gere um link getGachaLog novo e tente novamente.',
      ERR_WISH_RATE_LIMIT: 'A HoYoverse limitou esta consulta. Aguarde antes de tentar novamente.',
      ERR_WISH_INVALID_PARAMS: 'A HoYoverse rejeitou os parâmetros da URL. Gere um link getGachaLog novo e tente novamente.',
      ERR_WISH_TIMEOUT: 'A consulta excedeu o tempo limite. Gere uma URL getGachaLog nova e tente novamente.',
      upstream_unavailable: 'HoYoverse não respondeu à consulta. Gere uma URL temporária nova e tente novamente.',
      upstream_auth: 'A URL temporária expirou ou foi recusada pela HoYoverse.',
      upstream_rate_limited: 'A HoYoverse limitou esta consulta. Aguarde antes de tentar novamente.',
      invalid_upstream: 'A resposta HoYoverse não continha registros válidos de desejos.',
      too_many_pages: 'A consulta foi interrompida no limite seguro de páginas; os registros recebidos continuam disponíveis para prévia.',
    }
    throw new Error(messages[code] ?? 'A importação temporária de desejos não foi concluída.')
  }
  const data = payload as { list?: unknown; complete?: unknown; fetchedCount?: unknown; warningCode?: unknown }
  if (!Array.isArray(data.list)) throw new Error('A Function não retornou uma lista de desejos válida.')
  const archive = parseWishArchive(JSON.stringify({
    info: { version: 'v4.0', export_app: 'TEYVAT NEXUS' },
    hk4e: [{ uid: input.uid, list: data.list }],
  }), 'HoYoverse · importação temporária')
  archive.provenance = { ...archive.provenance, sourceLabel: 'HoYoverse · URL temporária', uid: input.uid }
  return { archive, complete: data.complete === true, fetchedCount: typeof data.fetchedCount === 'number' ? data.fetchedCount : archive.records.length, ...(typeof data.warningCode === 'string' ? { warningCode: data.warningCode } : {}) }
}
