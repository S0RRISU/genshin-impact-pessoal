import type { WishArchive } from './accountData'

export type WishImportPreview = {
  archive: WishArchive
  uid: string
  totalCount: number
  validCount: number
  invalidCount: number
  addCount: number
  existingCount: number
  cloudEligibleCount: number
  cloudIncompleteCount: number
  bannerBreakdown: Record<string, number>
  warnings: string[]
}

export function buildWishImportPreview(
  archive: WishArchive,
  options: { activeUid?: string; registeredUids: string[]; existing?: WishArchive },
): WishImportPreview {
  const warnings = [...(archive.warnings ?? [])]
  let uid = archive.uid

  if (uid && !options.registeredUids.includes(uid)) {
    throw new Error(`O UID ${uid} do arquivo não está cadastrado. Adicione a conta antes de importar.`)
  }
  if (!uid) {
    if (!options.activeUid) throw new Error('Este arquivo não informa UID. Cadastre e selecione uma conta para associá-lo.')
    uid = options.activeUid
    warnings.push(`O arquivo não informa UID; a prévia será associada ao UID ativo ${uid}.`)
  }

  const existingIds = new Set((options.existing?.records ?? []).map((record) => record.uigfWishId ?? record.id))
  const existingCount = archive.records.filter((record) => existingIds.has(record.uigfWishId ?? record.id)).length
  const validCount = archive.records.length
  const invalidCount = archive.invalidRecordCount ?? 0
  const totalCount = archive.totalRecordCount ?? validCount + invalidCount

  return {
    archive: uid === archive.uid ? archive : { ...archive, uid, provenance: { ...archive.provenance, uid } },
    uid,
    totalCount,
    validCount,
    invalidCount,
    addCount: Math.max(0, validCount - existingCount),
    existingCount,
    cloudEligibleCount: archive.records.filter((record) => Boolean(/^\d{1,19}$/.test(record.uigfWishId?.trim() ?? '') || ((record.provenance.source === 'uigf' || record.provenance.source === 'json') && /^\d{1,19}$/.test(record.id.trim())))).length,
    cloudIncompleteCount: archive.records.filter((record) => !( /^\d{1,19}$/.test(record.uigfWishId?.trim() ?? '') || ((record.provenance.source === 'uigf' || record.provenance.source === 'json') && /^\d{1,19}$/.test(record.id.trim())))).length,
    bannerBreakdown: archive.bannerBreakdown ?? {},
    warnings: [...new Set(warnings)],
  }
}
