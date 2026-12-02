import type { ImportedAccount, ImportedAccountCharacter, ImportedArtifact, ImportedWeapon } from './accountData'

export type FieldPresence<T> =
  | { status: 'present'; value: T }
  | { status: 'unequipped' }
  | { status: 'unavailable' }

export type ArtifactSlot = 'flower' | 'plume' | 'sands' | 'goblet' | 'circlet'
export type BuildArtifact = Pick<ImportedArtifact, 'id' | 'name' | 'level' | 'slot' | 'setName' | 'mainStat' | 'substats'>
export type BuildWeapon = Pick<ImportedWeapon, 'id' | 'name' | 'rarity' | 'level' | 'refinement' | 'baseAttack'>

export type BuildSnapshot = {
  id: string
  uid: string
  characterId: string
  capturedAt: string
  source: 'enka'
  fingerprint: string
  weapon: FieldPresence<BuildWeapon>
  artifacts: Record<ArtifactSlot, FieldPresence<BuildArtifact>>
  stats: Record<string, number>
  talents: FieldPresence<Record<string, number>>
}

export type BuildHistoryResult =
  | { ok: true; snapshots: BuildSnapshot[]; addedCount: number }
  | { ok: false; snapshots: BuildSnapshot[]; error: 'invalid_uid' | 'invalid_snapshot' | 'retention_limit' | 'storage_error' }

export type BuildDiff = {
  weapon: { before: FieldPresence<BuildWeapon>; after: FieldPresence<BuildWeapon>; changed: boolean }
  artifacts: Record<ArtifactSlot, { before: FieldPresence<BuildArtifact>; after: FieldPresence<BuildArtifact>; changed: boolean }>
  stats: Record<string, { before: FieldPresence<number>; after: FieldPresence<number>; delta?: number }>
  talents: { before: FieldPresence<Record<string, number>>; after: FieldPresence<Record<string, number>>; changed: boolean }
}

export type StatComparison =
  | { status: 'unchanged'; before: number; after: number }
  | { status: 'changed'; before: number; after: number; delta: number }
  | { status: 'no_longer_available'; before: number; after: FieldPresence<number> }
  | { status: 'newly_available'; before: FieldPresence<number>; after: number }
  | { status: 'unavailable'; before: FieldPresence<number>; after: FieldPresence<number> }

export function compareStatFields(before: FieldPresence<number>, after: FieldPresence<number>): StatComparison {
  if (before.status === 'present' && after.status === 'present') {
    return before.value === after.value
      ? { status: 'unchanged', before: before.value, after: after.value }
      : { status: 'changed', before: before.value, after: after.value, delta: canonicalNumber(after.value - before.value) }
  }
  if (before.status === 'present') return { status: 'no_longer_available', before: before.value, after }
  if (after.status === 'present') return { status: 'newly_available', before, after: after.value }
  return { status: 'unavailable', before, after }
}

export const BUILD_HISTORY_PER_CHARACTER_LIMIT = 15
export const BUILD_HISTORY_PER_UID_LIMIT = 200
export const BUILD_HISTORY_SLOTS: readonly ArtifactSlot[] = ['flower', 'plume', 'sands', 'goblet', 'circlet']
const SLOT_BY_ENKA: Record<string, ArtifactSlot> = {
  EQUIP_BRACER: 'flower', EQUIP_NECKLACE: 'plume', EQUIP_SHOES: 'sands', EQUIP_RING: 'goblet', EQUIP_DRESS: 'circlet',
}

function sortedRecord<T>(value: Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]]))
}

function canonicalNumber(value: number): number {
  return Object.is(value, -0) ? 0 : value
}

function canonicalArtifact(artifact: ImportedArtifact): BuildArtifact {
  return {
    id: artifact.id,
    name: artifact.name,
    ...(artifact.level !== undefined ? { level: canonicalNumber(artifact.level) } : {}),
    ...(artifact.slot !== undefined ? { slot: artifact.slot } : {}),
    ...(artifact.setName !== undefined ? { setName: artifact.setName } : {}),
    ...(artifact.mainStat ? { mainStat: { name: artifact.mainStat.name, value: canonicalNumber(artifact.mainStat.value) } } : {}),
    ...(artifact.substats ? { substats: artifact.substats.map((stat) => ({ name: stat.name, value: canonicalNumber(stat.value) })).sort((a, b) => a.name.localeCompare(b.name) || a.value - b.value) } : {}),
  }
}

function canonicalWeapon(weapon: ImportedWeapon): BuildWeapon {
  return {
    id: weapon.id,
    name: weapon.name,
    ...(weapon.rarity !== undefined ? { rarity: canonicalNumber(weapon.rarity) } : {}),
    ...(weapon.level !== undefined ? { level: canonicalNumber(weapon.level) } : {}),
    ...(weapon.refinement !== undefined ? { refinement: canonicalNumber(weapon.refinement) } : {}),
    ...(weapon.baseAttack !== undefined ? { baseAttack: canonicalNumber(weapon.baseAttack) } : {}),
  }
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  if (value && typeof value === 'object') {
    const object = value as Record<string, unknown>
    return `{${Object.keys(object).sort().filter((key) => object[key] !== undefined).map((key) => `${JSON.stringify(key)}:${stableStringify(object[key])}`).join(',')}}`
  }
  if (typeof value === 'number') return JSON.stringify(canonicalNumber(value))
  return JSON.stringify(value)
}

function fingerprintValue(canonicalContent: string): string {
  // FNV-1a 64-bit keeps the persisted fingerprint compact and deterministic.
  let hash = 0xcbf29ce484222325n
  for (let index = 0; index < canonicalContent.length; index += 1) {
    hash ^= BigInt(canonicalContent.charCodeAt(index))
    hash = BigInt.asUintN(64, hash * 0x100000001b3n)
  }
  return hash.toString(16).padStart(16, '0')
}

function sameSnapshotContent(left: BuildSnapshot, right: BuildSnapshot): boolean {
  return left.uid === right.uid && left.characterId === right.characterId
    && stableStringify({ weapon: left.weapon, artifacts: left.artifacts, stats: left.stats, talents: left.talents })
      === stableStringify({ weapon: right.weapon, artifacts: right.artifacts, stats: right.stats, talents: right.talents })
}

function rawTalents(account: ImportedAccount, character: ImportedAccountCharacter): FieldPresence<Record<string, number>> {
  const rawAccount = account.rawSourcePayload
  if (!rawAccount || typeof rawAccount !== 'object' || Array.isArray(rawAccount)) return { status: 'unavailable' }
  const rows = (rawAccount as Record<string, unknown>).avatarInfoList
  if (!Array.isArray(rows)) return { status: 'unavailable' }
  const rawCharacter = rows.find((row) => row && typeof row === 'object' && !Array.isArray(row)
    && String((row as Record<string, unknown>).avatarID ?? (row as Record<string, unknown>).avatarId) === character.id)
  if (!rawCharacter || typeof rawCharacter !== 'object') return { status: 'unavailable' }
  const skillMap = (rawCharacter as Record<string, unknown>).skillLevelMap
  if (!skillMap || typeof skillMap !== 'object' || Array.isArray(skillMap)) return { status: 'unavailable' }
  const talents = Object.fromEntries(Object.entries(skillMap as Record<string, unknown>)
    .filter((entry): entry is [string, number] => typeof entry[1] === 'number' && Number.isFinite(entry[1]))
    .map(([key, value]) => [key, canonicalNumber(value)]))
  return Object.keys(talents).length ? { status: 'present', value: sortedRecord(talents) } : { status: 'unavailable' }
}

export function createBuildSnapshots(account: ImportedAccount, capturedAt: string): BuildSnapshot[] {
  if (!/^\d{6,12}$/.test(account.uid ?? '') || account.provenance.source !== 'enka' || !Number.isFinite(Date.parse(capturedAt))) return []
  const timestamp = new Date(capturedAt).toISOString()
  return account.characters.flatMap((character) => {
    const characterId = character.id.split('-')[0]
    if (!/^\d+$/.test(characterId)) return []
    const slots = Object.fromEntries(BUILD_HISTORY_SLOTS.map((slot) => [slot, { status: 'unavailable' as const }])) as Record<ArtifactSlot, FieldPresence<BuildArtifact>>
    const perSlot: Record<ArtifactSlot, ImportedArtifact[]> = { flower: [], plume: [], sands: [], goblet: [], circlet: [] }
    for (const artifact of character.artifacts ?? []) {
      const slot = artifact.slot ? SLOT_BY_ENKA[artifact.slot] : undefined
      if (slot) perSlot[slot].push(artifact)
    }
    for (const slot of BUILD_HISTORY_SLOTS) {
      const candidates = perSlot[slot]
      // Enka equipList omitting a slot does not prove that the slot is empty.
      if (candidates.length === 1) slots[slot] = { status: 'present', value: canonicalArtifact(candidates[0]) }
    }
    const weapon: FieldPresence<BuildWeapon> = character.weapon ? { status: 'present', value: canonicalWeapon(character.weapon) } : { status: 'unavailable' }
    const stats = sortedRecord(Object.fromEntries(Object.entries(character.stats ?? {})
      .filter((entry): entry is [string, number] => typeof entry[1] === 'number' && Number.isFinite(entry[1]))
      .map(([key, value]) => [key, canonicalNumber(value)])))
    const content = { uid: account.uid!, characterId, weapon, artifacts: slots, stats, talents: rawTalents(account, character) }
    const fingerprint = fingerprintValue(stableStringify(content))
    return [{ id: `${account.uid}:${characterId}:${timestamp}:${fingerprint}`, uid: account.uid!, characterId, capturedAt: timestamp, source: 'enka', fingerprint, weapon, artifacts: slots, stats, talents: content.talents }]
  })
}

function comparePresence<T>(before: FieldPresence<T>, after: FieldPresence<T>): { before: FieldPresence<T>; after: FieldPresence<T>; changed: boolean } {
  return { before, after, changed: stableStringify(before) !== stableStringify(after) }
}

export function diffBuildSnapshots(before: BuildSnapshot, after: BuildSnapshot): BuildDiff {
  const stats: BuildDiff['stats'] = {}
  for (const key of [...new Set([...Object.keys(before.stats), ...Object.keys(after.stats)])].sort()) {
    const left = before.stats[key]
    const right = after.stats[key]
    const leftField: FieldPresence<number> = left === undefined ? { status: 'unavailable' } : { status: 'present', value: left }
    const rightField: FieldPresence<number> = right === undefined ? { status: 'unavailable' } : { status: 'present', value: right }
    stats[key] = { before: leftField, after: rightField, ...(left !== undefined && right !== undefined ? { delta: canonicalNumber(right - left) } : {}) }
  }
  return {
    weapon: comparePresence(before.weapon, after.weapon),
    artifacts: Object.fromEntries(BUILD_HISTORY_SLOTS.map((slot) => [slot, comparePresence(before.artifacts[slot], after.artifacts[slot])])) as BuildDiff['artifacts'],
    stats,
    talents: comparePresence(before.talents, after.talents),
  }
}

function sortSnapshots(snapshots: BuildSnapshot[]): BuildSnapshot[] {
  return [...snapshots].sort((a, b) => a.capturedAt.localeCompare(b.capturedAt) || a.characterId.localeCompare(b.characterId) || a.id.localeCompare(b.id))
}

function retainSnapshots(input: BuildSnapshot[]): BuildSnapshot[] {
  let kept = sortSnapshots(input)
  const byCharacter = new Map<string, BuildSnapshot[]>()
  for (const snapshot of kept) {
    const key = snapshot.characterId
    byCharacter.set(key, [...(byCharacter.get(key) ?? []), snapshot])
  }
  kept = [...byCharacter.values()].flatMap((items) => items.length <= BUILD_HISTORY_PER_CHARACTER_LIMIT
    ? items
    : [items[0], ...items.slice(-(BUILD_HISTORY_PER_CHARACTER_LIMIT - 1))])
  if (kept.length <= BUILD_HISTORY_PER_UID_LIMIT) return sortSnapshots(kept)

  const firstIds = new Set([...byCharacter.values()].map((items) => sortSnapshots(items)[0]?.id).filter((id): id is string => Boolean(id)))
  const removable = sortSnapshots(kept.filter((snapshot) => !firstIds.has(snapshot.id)))
  const removeCount = kept.length - BUILD_HISTORY_PER_UID_LIMIT
  if (removable.length < removeCount) return []
  const removeIds = new Set(removable.slice(0, removeCount).map((snapshot) => snapshot.id))
  return sortSnapshots(kept.filter((snapshot) => !removeIds.has(snapshot.id)))
}

export function addBuildSnapshots(existing: BuildSnapshot[], incoming: BuildSnapshot[], uid: string): BuildHistoryResult {
  if (!/^\d{6,12}$/.test(uid)) return { ok: false, snapshots: existing, error: 'invalid_uid' }
  if (existing.some((snapshot) => snapshot.uid !== uid || !isSnapshotForUid(snapshot, uid))) return { ok: false, snapshots: existing, error: 'invalid_snapshot' }
  if (incoming.some((snapshot) => snapshot.uid !== uid || snapshot.source !== 'enka' || !/^\d+$/.test(snapshot.characterId) || !Number.isFinite(Date.parse(snapshot.capturedAt)))) {
    return { ok: false, snapshots: existing, error: 'invalid_snapshot' }
  }
  let next = [...existing]
  let addedCount = 0
  for (const snapshot of sortSnapshots(incoming)) {
    const track = sortSnapshots(next.filter((item) => item.uid === uid && item.characterId === snapshot.characterId))
    const latest = track.at(-1)
    if (latest?.fingerprint === snapshot.fingerprint && sameSnapshotContent(latest, snapshot)) continue
    const candidate = retainSnapshots([...next, snapshot])
    if (!candidate.length && next.length >= BUILD_HISTORY_PER_UID_LIMIT) return { ok: false, snapshots: existing, error: 'retention_limit' }
    next = candidate
    addedCount += 1
  }
  return { ok: true, snapshots: next, addedCount }
}

export function buildHistoryStorageKey(uid: string): string {
  return `sorrisu:build-history:${uid}`
}

function isPresence(value: unknown, validate: (payload: unknown) => boolean): value is FieldPresence<unknown> {
  if (!value || typeof value !== 'object') return false
  const field = value as Record<string, unknown>
  return field.status === 'unavailable' || field.status === 'unequipped'
    || (field.status === 'present' && validate(field.value))
}

function isSnapshotForUid(value: unknown, uid: string): value is BuildSnapshot {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const row = value as Record<string, unknown>
  if (row.uid !== uid || typeof row.characterId !== 'string' || !/^\d+$/.test(row.characterId)
    || typeof row.id !== 'string' || typeof row.fingerprint !== 'string' || row.source !== 'enka'
    || typeof row.capturedAt !== 'string' || !Number.isFinite(Date.parse(row.capturedAt))) return false
  if (!isPresence(row.weapon, (item) => Boolean(item && typeof item === 'object' && typeof (item as BuildWeapon).id === 'string'))
    || !row.artifacts || typeof row.artifacts !== 'object' || Array.isArray(row.artifacts)
    || !isPresence(row.talents, (item) => Boolean(item && typeof item === 'object' && !Array.isArray(item)))) return false
  const artifacts = row.artifacts as Record<string, unknown>
  if (BUILD_HISTORY_SLOTS.some((slot) => !isPresence(artifacts[slot], (item) => Boolean(item && typeof item === 'object' && typeof (item as BuildArtifact).id === 'string')))) return false
  return Boolean(row.stats && typeof row.stats === 'object' && !Array.isArray(row.stats)
    && Object.values(row.stats as Record<string, unknown>).every((stat) => typeof stat === 'number' && Number.isFinite(stat)))
}

export type BuildHistoryStorageResult = { ok: true; snapshots: BuildSnapshot[] } | { ok: false; error: 'invalid_uid' | 'storage_unavailable' | 'invalid_data' }

export function readBuildHistory(storage: Pick<Storage, 'getItem'>, uid: string): BuildHistoryStorageResult {
  if (!/^\d{6,12}$/.test(uid)) return { ok: false, error: 'invalid_uid' }
  try {
    const raw = storage.getItem(buildHistoryStorageKey(uid))
    if (!raw) return { ok: true, snapshots: [] }
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed) || parsed.some((item) => !isSnapshotForUid(item, uid))) return { ok: false, error: 'invalid_data' }
    return { ok: true, snapshots: sortSnapshots(retainSnapshots(parsed as BuildSnapshot[])) }
  } catch {
    return { ok: false, error: 'storage_unavailable' }
  }
}

export function writeBuildHistory(storage: Pick<Storage, 'setItem'>, uid: string, existing: BuildSnapshot[], incoming: BuildSnapshot[]): BuildHistoryResult {
  const result = addBuildSnapshots(existing, incoming, uid)
  if (!result.ok || result.addedCount === 0) return result
  try {
    storage.setItem(buildHistoryStorageKey(uid), JSON.stringify(result.snapshots))
    return result
  } catch {
    return { ok: false, snapshots: existing, error: 'storage_error' }
  }
}
