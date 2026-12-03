import type { WishRecord } from './accountData'

type VerifiedWishItem = { name: string; rarity: 3; itemType: 'weapon' }

// Exact item-ID catalog. Names are cross-checked against the local Enka pt locale catalog.
const verifiedItems: Record<string, VerifiedWishItem> = {
  debate_club: { name: 'Pacifista', rarity: 3, itemType: 'weapon' },
  debateclub: { name: 'Pacifista', rarity: 3, itemType: 'weapon' },
  '12305': { name: 'Pacifista', rarity: 3, itemType: 'weapon' },
  harbinger_of_dawn: { name: 'Prenúncio do Alvorecer', rarity: 3, itemType: 'weapon' },
  harbingerofdawn: { name: 'Prenúncio do Alvorecer', rarity: 3, itemType: 'weapon' },
  '11302': { name: 'Prenúncio do Alvorecer', rarity: 3, itemType: 'weapon' },
  slingshot: { name: 'Estilingue', rarity: 3, itemType: 'weapon' },
  '15304': { name: 'Estilingue', rarity: 3, itemType: 'weapon' },
}

export function resolveWishItem(record: WishRecord): { name: string; rarity: number | null; itemType?: string } {
  const key = record.itemId?.trim().toLowerCase().replace(/[\s-]+/g, '_')
  const catalog = key ? verifiedItems[key] ?? verifiedItems[key.replaceAll('_', '')] : undefined
  const recordName = record.name && !/^id\s+/i.test(record.name) ? record.name : undefined
  const recordRarity = Number.isInteger(record.rarity) && record.rarity !== null ? record.rarity : undefined
  const technicalName = !recordName || /^\d+$/.test(recordName) || /^id\s+/i.test(record.name)
  return {
    name: catalog?.name ?? (technicalName ? record.itemId ?? record.name : recordName) ?? 'Item não identificado',
    rarity: recordRarity ?? catalog?.rarity ?? null,
    ...(record.itemType ? { itemType: record.itemType } : catalog ? { itemType: catalog.itemType } : {}),
  }
}

export type WishTrackStats = {
  key: string
  category: string
  code: string
  total: number
  rarityCounts: Record<number, number>
  fiveStars: WishRecord[]
  fourStars: WishRecord[]
  currentFiveStarPity: number | null
  currentFourStarPity: number | null
}

function validTime(value: string): number | undefined {
  const parsed = Date.parse(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

/** Pity is count of fully recorded pulls after the last confirmed rarity of that star tier.
 * Missing rarity, invalid timestamps, or unknown outcomes after that pull make it unavailable.
 * Tracks stay separate by source category AND raw banner code; no shared pity is presumed.
 */
export function analyzeWishTracks(records: WishRecord[]): WishTrackStats[] {
  const groups = new Map<string, { category: string; code: string; records: WishRecord[] }>()
  for (const record of records) {
    const category = record.banner || 'unclassified'
    const code = record.gachaType || 'unknown'
    const key = `${category}::${code}`
    const group = groups.get(key) ?? { category, code, records: [] }
    group.records.push(record)
    groups.set(key, group)
  }
  return [...groups.entries()].map(([key, group]) => {
    const chronological = [...group.records].sort((a, b) => (validTime(a.time) ?? Infinity) - (validTime(b.time) ?? Infinity))
    const rarityCounts: Record<number, number> = {}
    const fiveStars: WishRecord[] = []
    const fourStars: WishRecord[] = []
    let unknownAfterFive = false
    let unknownAfterFour = false
    let fiveCount = 0
    let fourCount = 0
    let hasFive = false
    let hasFour = false
    let hasInvalidTimestamp = false
    for (const record of chronological) {
      const resolved = resolveWishItem(record)
      const rarity = resolved.rarity
      if (validTime(record.time) === undefined) hasInvalidTimestamp = true
      if (rarity === undefined || rarity === null) {
        if (hasFive) unknownAfterFive = true
        if (hasFour) unknownAfterFour = true
        continue
      }
      rarityCounts[rarity] = (rarityCounts[rarity] ?? 0) + 1
      if (rarity === 5) {
        fiveStars.push(record)
        hasFive = true
        fiveCount = 0
        unknownAfterFive = false
      } else if (hasFive) {
        fiveCount += 1
      }
      if (rarity === 4) {
        fourStars.push(record)
        hasFour = true
        fourCount = 0
        unknownAfterFour = false
      } else if (hasFour) {
        fourCount += 1
      }
    }
    return {
      key, category: group.category, code: group.code, total: group.records.length,
      rarityCounts, fiveStars: fiveStars.reverse(), fourStars: fourStars.reverse(),
      currentFiveStarPity: hasFive && !unknownAfterFive && !hasInvalidTimestamp ? fiveCount : null,
      currentFourStarPity: hasFour && !unknownAfterFour && !hasInvalidTimestamp ? fourCount : null,
    }
  }).sort((a, b) => a.category.localeCompare(b.category) || a.code.localeCompare(b.code))
}

export function sortWishHistory(records: WishRecord[]): WishRecord[] {
  return [...records].sort((a, b) => {
    const left = validTime(a.time)
    const right = validTime(b.time)
    if (left === undefined) return right === undefined ? 0 : 1
    if (right === undefined) return -1
    return right - left
  })
}

export function formatWishType(value?: string): string | undefined {
  if (!value) return undefined
  const key = value.trim().toLowerCase()
  if (key === 'character') return 'Personagem'
  if (key === 'weapon') return 'Arma'
  return value
}

export function formatWishDate(value: string): string {
  const time = validTime(value)
  return time === undefined ? 'Data indisponível' : new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(time)
}
