import type { Provenance, WishArchive, WishRecord } from './accountData'

type WishRow = Record<string, unknown>

type PaimonBanner = {
  key: string
  label: string
  gachaType: string
}

const PAIMON_BANNERS: Record<string, PaimonBanner> = {
  'wish-counter-character-event': { key: 'character-event', label: 'Personagem · Evento', gachaType: '301' },
  'wish-counter-standard': { key: 'standard', label: 'Padrão', gachaType: '200' },
  'wish-counter-weapon-event': { key: 'weapon-event', label: 'Armas · Evento', gachaType: '302' },
  'wish-counter-beginners': { key: 'beginners', label: 'Iniciante', gachaType: '100' },
  'wish-counter-chronicled': { key: 'chronicled', label: 'Crônica', gachaType: '500' },
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function asUid(value: unknown): string | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined
  const uid = String(value).trim()
  return uid || undefined
}

function hasIdentifier(value: unknown): boolean {
  return (typeof value === 'string' && value.trim().length > 0)
    || (typeof value === 'number' && Number.isFinite(value))
}

function officialWishId(value: unknown): string | undefined {
  if (typeof value === 'string' && /^\d{1,19}$/.test(value.trim())) return value.trim()
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return String(value)
  return undefined
}

function isWishRow(value: unknown): value is WishRow {
  if (!isRecord(value)) return false
  const hasType = ['string', 'number'].includes(typeof value.gacha_type)
    || ['string', 'number'].includes(typeof value.uigf_gacha_type)
  const hasName = typeof value.name === 'string' || hasIdentifier(value.item_id)
  return hasType && hasName && typeof value.time === 'string' && value.time.length > 0
}

function primitiveMetadata(row: WishRow): Record<string, string | number | boolean | null> {
  const metadata: Record<string, string | number | boolean | null> = {}
  for (const [key, value] of Object.entries(row)) {
    if (/(cookie|token|authorization|credential|password|secret)/i.test(key)) continue
    if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) {
      metadata[key] = value as string | number | boolean | null
    }
  }
  return metadata
}

function stableOccurrenceId(namespace: string, identity: string, occurrences: Map<string, number>): string {
  const occurrence = occurrences.get(identity) ?? 0
  occurrences.set(identity, occurrence + 1)
  return `${namespace}:${encodeURIComponent(identity)}:${occurrence}`
}

function makeUigfRecords(rows: WishRow[], uid: string | undefined, provenance: Provenance): WishRecord[] {
  const occurrences = new Map<string, number>()
  return rows.map((row) => {
    const name = typeof row.name === 'string' ? row.name : `ID ${String(row.item_id)}`
    const type = row.gacha_type ?? row.uigf_gacha_type
    const bannerType = row.uigf_gacha_type ?? type
    const externalId = typeof row.id === 'string' && row.id.trim() ? row.id.trim()
      : typeof row.id === 'number' && Number.isSafeInteger(row.id) && row.id > 0 ? String(row.id) : undefined
    const officialId = officialWishId(row.id)
    const identity = externalId ?? JSON.stringify([row.time, type, row.item_id ?? name, row.rank_type ?? null])
    return {
      id: externalId ?? stableOccurrenceId(`uigf:${uid ?? 'unassigned'}`, identity, occurrences),
      ...(officialId ? { uigfWishId: officialId } : {}),
      name,
      time: row.time as string,
      gachaType: String(type),
      ...(bannerType !== undefined ? { banner: String(bannerType) } : {}),
      rarity: typeof row.rank_type === 'string' && /^\d+$/.test(row.rank_type) ? Number(row.rank_type) : typeof row.rank_type === 'number' ? row.rank_type : null,
      ...(hasIdentifier(row.item_id) ? { itemId: String(row.item_id) } : {}),
      ...(typeof row.item_type === 'string' ? { itemType: row.item_type } : typeof row.itemType === 'string' ? { itemType: row.itemType } : {}),
      ...(typeof row.pity === 'number' || typeof row.pity === 'string' ? { pity: row.pity } : {}),
      sourceMetadata: primitiveMetadata(row),
      provenance,
    }
  })
}

function rowIsValid(row: unknown): row is WishRow {
  return isRecord(row) && hasIdentifier(row.id) && typeof row.time === 'string'
    && row.time.trim().length > 0 && Number.isFinite(Date.parse(row.time))
}

function createPaimonArchive(parsed: Record<string, unknown>, fileName: string, importedAt: string): WishArchive {
  const uidEntries = Object.entries(parsed).filter(([key]) => key.endsWith('wish-uid'))
  const profiles = uidEntries.map(([key, value]) => ({ prefix: key.slice(0, -'wish-uid'.length), uid: asUid(value) }))
  const knownUids = new Set(profiles.flatMap((profile) => profile.uid ? [profile.uid] : []))
  if (knownUids.size > 1) {
    throw new Error('O arquivo Paimon.moe contém mais de um UID. Exporte e importe cada conta separadamente para evitar misturar dados.')
  }
  const uid = knownUids.values().next().value as string | undefined
  if (uid && !/^\d{6,12}$/.test(uid)) throw new Error('O arquivo Paimon.moe contém um UID inválido.')

  const prefix = profiles[0]?.prefix ?? ''
  const banners: { banner: PaimonBanner; pulls: unknown[] }[] = []
  const warnings: string[] = []
  let invalidRecordCount = 0
  const profilePrefix = prefix

  for (const [baseKey, banner] of Object.entries(PAIMON_BANNERS)) {
    const entry = parsed[`${profilePrefix}${baseKey}`]
    if (entry === undefined) continue
    if (!isRecord(entry) || !Array.isArray(entry.pulls)) {
      warnings.push(`O contador “${banner.label}” não contém uma lista de pulls válida.`)
      invalidRecordCount += 1
      banners.push({ banner, pulls: [] })
      continue
    }
    banners.push({ banner, pulls: entry.pulls })
  }

  const knownKeys = new Set(Object.keys(PAIMON_BANNERS).map((key) => `${profilePrefix}${key}`))
  const ignoredCounterKeys = Object.keys(parsed).filter((key) => key.startsWith(profilePrefix + 'wish-counter-') && !key.endsWith('wish-counter-setting') && !knownKeys.has(key))
  for (const key of ignoredCounterKeys) {
    const value = parsed[key]
    const count = isRecord(value) && Array.isArray(value.pulls) ? value.pulls.length : 0
    if (count > 0) {
      invalidRecordCount += count
      warnings.push(`${count} registro(s) do contador não reconhecido “${key.slice(profilePrefix.length)}” não podem ser importados.`)
    }
  }

  if (banners.length === 0) throw new Error('O arquivo não contém contadores de desejos Paimon.moe reconhecidos.')

  const bannerBreakdown: Record<string, number> = Object.fromEntries(banners.map(({ banner, pulls }) => [banner.key, pulls.length]))
  const provenance: Provenance = {
    source: 'paimon-moe',
    importedAt,
    sourceLabel: `Paimon.moe · ${fileName}`,
    ...(uid ? { uid } : {}),
  }
  const occurrences = new Map<string, number>()
  const records: WishRecord[] = []

  for (const { banner, pulls } of banners) {
    for (const rawPull of pulls) {
      if (!rowIsValid(rawPull)) {
        invalidRecordCount += 1
        continue
      }
      const metadata = primitiveMetadata(rawPull)
      const identity = JSON.stringify(Object.entries(metadata).sort(([left], [right]) => left.localeCompare(right)))
      const id = stableOccurrenceId(`paimon:${uid ?? 'unassigned'}:${banner.key}`, identity, occurrences)
      const itemId = String(rawPull.id)
      const pity = typeof rawPull.pity === 'number' || typeof rawPull.pity === 'string' ? rawPull.pity : undefined
      records.push({
        id,
        name: `ID ${itemId}`,
        itemId,
        time: rawPull.time as string,
        gachaType: typeof rawPull.code === 'string' || typeof rawPull.code === 'number' ? String(rawPull.code) : banner.gachaType,
        banner: banner.key,
        rarity: typeof rawPull.rarity === 'number' && Number.isFinite(rawPull.rarity) ? rawPull.rarity : null,
        ...(typeof rawPull.type === 'string' ? { itemType: rawPull.type } : {}),
        ...(pity !== undefined ? { pity } : {}),
        sourceMetadata: metadata,
        provenance,
      })
    }
  }

  if (invalidRecordCount > 0) warnings.push(`${invalidRecordCount} registro(s) têm campos obrigatórios ausentes ou inválidos. A importação ficará bloqueada para evitar perda parcial.`)
  if (records.some((record) => record.rarity === null)) warnings.push('O arquivo não fornece raridade verificável para todos os desejos; nenhuma raridade foi estimada.')

  const totalRecordCount = records.length + invalidRecordCount
  return { uid, records, provenance, totalRecordCount, invalidRecordCount, bannerBreakdown, warnings: [...new Set(warnings)] }
}

export function parseWishArchive(jsonText: string, fileName: string, importedAt = new Date().toISOString()): WishArchive {
  let parsed: unknown
  try {
    parsed = JSON.parse(jsonText)
  } catch {
    throw new Error('O arquivo não contém um JSON válido.')
  }

  if (!isRecord(parsed)) throw new Error('O JSON precisa conter um objeto de desejos na raiz.')
  const hasPaimonMarker = Object.keys(parsed).some((key) => key.endsWith('wish-uid') || key.includes('wish-counter-'))
  if (hasPaimonMarker) return createPaimonArchive(parsed, fileName, importedAt)

  const info = isRecord(parsed.info) ? parsed.info : undefined
  const uigfV4 = Array.isArray(parsed.hk4e)
  const hasUigfMarker = Boolean(info && ('uigf_version' in info || 'export_app' in info || 'version' in info))
  const rows: WishRow[] = []
  const fileUids = new Set<string>()
  let invalidRecordCount = 0
  const warnings: string[] = []
  const bannerBreakdown: Record<string, number> = {}

  if (uigfV4) {
    if (!info || typeof info.version !== 'string' || !/^v?4(?:\.\d+)?$/.test(info.version)) {
      throw new Error('Versão UIGF v4 inválida ou ausente.')
    }
    const groups = parsed.hk4e
    if (!Array.isArray(groups)) throw new Error('Grupos hk4e inválidos no arquivo UIGF v4.')
    for (const rawGroup of groups) {
      if (!isRecord(rawGroup) || !Array.isArray(rawGroup.list)) throw new Error('Grupo hk4e inválido no arquivo UIGF v4.')
      const groupUid = asUid(rawGroup.uid)
      if (groupUid) fileUids.add(groupUid)
      const validRows = rawGroup.list.filter(isWishRow)
      invalidRecordCount += rawGroup.list.length - validRows.length
      rows.push(...validRows)
      for (const row of rawGroup.list) {
        if (isRecord(row) && (typeof row.uigf_gacha_type === 'string' || typeof row.gacha_type === 'string' || typeof row.uigf_gacha_type === 'number' || typeof row.gacha_type === 'number')) {
          const key = String(row.uigf_gacha_type ?? row.gacha_type)
          bannerBreakdown[key] = (bannerBreakdown[key] ?? 0) + 1
        }
        if (isRecord(row)) {
          const rowUid = asUid(row.uid)
          if (rowUid) fileUids.add(rowUid)
        }
      }
    }
  } else {
    if (!Array.isArray(parsed.list)) throw new Error('Formato não reconhecido. Selecione um arquivo UIGF ou exportação nativa Paimon.moe.')
    if (!hasUigfMarker && parsed.list.length === 0) throw new Error('Formato não reconhecido: a lista de desejos está vazia e não há marcador UIGF.')
    const validRows = parsed.list.filter(isWishRow)
    invalidRecordCount += parsed.list.length - validRows.length
    rows.push(...validRows)
    const infoUid = asUid(info?.uid)
    if (infoUid) fileUids.add(infoUid)
    for (const row of parsed.list) {
      if (!isRecord(row)) continue
      const rowUid = asUid(row.uid)
      if (rowUid) fileUids.add(rowUid)
      const type = row.uigf_gacha_type ?? row.gacha_type
      if (type !== undefined) {
        const key = String(type)
        bannerBreakdown[key] = (bannerBreakdown[key] ?? 0) + 1
      }
    }
  }

  for (const fileUid of fileUids) if (!/^\d{6,12}$/.test(fileUid)) throw new Error('O arquivo contém um UID inválido.')
  if (fileUids.size > 1) throw new Error('O arquivo contém mais de um UID. Exporte os desejos separadamente por conta para evitar misturar dados.')
  const uid = fileUids.values().next().value as string | undefined
  const source: Provenance['source'] = hasUigfMarker || uigfV4 ? 'uigf' : 'json'
  const version = uigfV4 ? 'UIGF v4' : 'UIGF'
  const provenance: Provenance = {
    source,
    importedAt,
    sourceLabel: hasUigfMarker || uigfV4 ? `${version} · ${fileName}` : `JSON compatível · ${fileName}`,
    ...(uid ? { uid } : {}),
  }
  if (invalidRecordCount > 0) warnings.push(`${invalidRecordCount} registro(s) não têm os campos necessários. A importação ficará bloqueada para evitar perda parcial.`)

  const records = makeUigfRecords(rows, uid, provenance)
  return { uid, records, provenance, totalRecordCount: rows.length + invalidRecordCount, invalidRecordCount, bannerBreakdown, warnings }
}
