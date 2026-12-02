import type { ImportedAccount } from './accountData'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function parseImportedAccounts(serialized: string | null): ImportedAccount[] {
  if (!serialized) return []
  try {
    const value: unknown = JSON.parse(serialized)
    return Array.isArray(value) ? value.filter((item): item is ImportedAccount => isRecord(item) && isRecord(item.provenance) && Array.isArray(item.characters)) : []
  } catch { return [] }
}

export function upsertImportedAccount(current: ImportedAccount[], account: ImportedAccount): ImportedAccount[] {
  return [...current.filter((item) => !(item.provenance.source === account.provenance.source && item.uid === account.uid)), account]
}
