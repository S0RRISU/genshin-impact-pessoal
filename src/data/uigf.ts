import type { Provenance, WishArchive, WishRecord } from './accountData'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isWishRow(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false
  const hasType = ['string', 'number'].includes(typeof value.gacha_type) || ['string', 'number'].includes(typeof value.uigf_gacha_type)
  return hasType && typeof value.name === 'string' && typeof value.time === 'string'
}

export function parseWishArchive(jsonText: string, fileName: string, importedAt = new Date().toISOString()): WishArchive {
  let parsed: unknown
  try {
    parsed = JSON.parse(jsonText)
  } catch {
    throw new Error('O arquivo não contém um JSON válido.')
  }

  if (!isRecord(parsed)) throw new Error('O JSON precisa conter um objeto UIGF na raiz.')

  const info = isRecord(parsed.info) ? parsed.info : undefined
  const rawRows = Array.isArray(parsed.list) ? parsed.list : undefined
  const hasUigfMarker = Boolean(info && ('uigf_version' in info || 'export_app' in info))

  if (!rawRows || (!hasUigfMarker && (rawRows.length === 0 || !rawRows.every(isWishRow)))) {
    throw new Error('Formato não reconhecido. Selecione um JSON UIGF com registros de desejos.')
  }
  if (!rawRows.every(isWishRow)) throw new Error('Há registros de desejo sem os campos necessários (nome, horário ou tipo).')

  const provenance: Provenance = {
    source: hasUigfMarker ? 'uigf' : 'json',
    importedAt,
    sourceLabel: hasUigfMarker ? `UIGF · ${fileName}` : `JSON compatível · ${fileName}`,
  }

  const records: WishRecord[] = rawRows.map((row, index) => ({
    id: typeof row.id === 'string' ? row.id : `${row.time}-${row.name}-${index}`,
    name: row.name as string,
    time: row.time as string,
    gachaType: String(row.uigf_gacha_type ?? row.gacha_type),
    rarity: typeof row.rank_type === 'string' && /^\d+$/.test(row.rank_type) ? Number(row.rank_type) : null,
    provenance,
  }))

  return { records, provenance }
}
