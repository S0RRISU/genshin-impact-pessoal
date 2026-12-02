import { useEffect, useMemo, useRef, useState } from 'react'
import type { AnimationEvent as ReactAnimationEvent, ChangeEvent, CSSProperties, ReactNode, TransitionEvent as ReactTransitionEvent } from 'react'
import type { DataState, ImportedAccount, ImportedAccountCharacter, WishArchive } from './data/accountData'
import type { AkashaCacheRecord } from './data/akashaData'
import { parseImportedAccounts, upsertImportedAccount } from './data/accountPersistence'
import { addGameAccount, createWorkspaceBackup, emptyWorkspace, LEGACY_ACCOUNT_STORAGE_KEY, LEGACY_HISTORY_STORAGE_KEY, mergeWorkspaceBackup, migrateLegacyWorkspace, parseWorkspace, parseWorkspaceBackup, recordSourceState, removeGameAccount, saveAkashaCache, saveEnkaData, saveHoyolabData, saveWishes, selectActiveUid, updateGameAccount, WORKSPACE_STORAGE_KEY } from './data/accountWorkspace'
import type { AccountWorkspace, GameRegion, SourceName, UidAccountData } from './data/accountWorkspace'
import { getCharacterAssets, getElementColors, getRegionBackground, getRegionalOverlay, getTeyvatBackground } from './data/themeConfig'
import { formatAttribute, resolveSelectedCharacter } from './data/overviewPresentation'
import { formatExploration, getCurrentAbyss, mergeAccountCharacters, normalizeExplorations } from './data/accountPresentation'
import type { AbyssSeason, CharacterCatalogEntry, ExplorationEntry } from './data/accountPresentation'
import { parseWishArchive } from './data/uigf'
import { analyzeWishTracks, formatWishDate, formatWishType, resolveWishItem, sortWishHistory } from './data/wishAnalytics'
import { getElementAvatarAsset, getLocalCharacterAvatar, imageSourceIsAvailable } from './data/avatarPresentation'
import { fetchEnkaPreview, refreshImportedAccountMetadata } from './services/enkaService'
import type { EnkaPreview } from './services/enkaService'
import { connectBridge, syncHoyolabAccount } from './services/bridgeService'
import type { BridgeAccount, HoyolabSyncResult } from './services/bridgeService'
import { AccountWorkspaceManager } from './components/AccountWorkspaceManager'
import { WishImportPreviewDialog } from './components/WishImportPreviewDialog'
import { BuildHistory } from './components/BuildHistory'
import { useBuildHistory } from './hooks/useBuildHistory'
import { buildWishImportPreview } from './data/wishImportPreview'
import type { WishImportPreview } from './data/wishImportPreview'
import { getWishSectionMessage } from './data/wishPresentation'
import { findCharacterRankings, queryAkasha, visibleAkashaSnapshot } from './services/akashaService'
import type { BridgeUiState } from './components/AccountWorkspaceManager'
import './App.css'

type Section = 'Visão Geral' | 'Personagens' | 'Artefatos' | 'Armas' | 'Rankings' | 'Desejos' | 'Histórico' | 'Configurações'
const navigation: { label: Section; icon: string }[] = [
  { label: 'Visão Geral', icon: '✧' }, { label: 'Personagens', icon: '♙' },
  { label: 'Artefatos', icon: '❖' }, { label: 'Armas', icon: '⚔' },
  { label: 'Rankings', icon: '♜' }, { label: 'Desejos', icon: '✦' },
  { label: 'Histórico', icon: '◷' }, { label: 'Configurações', icon: '⚙' },
]

const statLabels: Record<string, string> = {
  maxHp: 'Vida Máxima', attack: 'ATQ', defense: 'DEF', elementalMastery: 'Proficiência Elemental',
  critRate: 'Taxa Crítica', critDmg: 'Dano Crítico', energyRecharge: 'Recarga de Energia',
  hydroBonus: 'Bônus Hydro', pyroBonus: 'Bônus Pyro', electroBonus: 'Bônus Electro',
  cryoBonus: 'Bônus Cryo', anemoBonus: 'Bônus Anemo', geoBonus: 'Bônus Geo', dendroBonus: 'Bônus Dendro',
}

type SyncHistoryEntry = { uid: string; at: string; outcome: 'consulted' | 'imported' | 'error'; characters?: number; message?: string }
const ACCOUNT_STORAGE_KEY = 'sorrisu:imported-accounts:v1'
const SYNC_STORAGE_KEY = 'sorrisu:sync-history:v1'

function readImportedAccounts(): ImportedAccount[] {
  try { return parseImportedAccounts(localStorage.getItem(ACCOUNT_STORAGE_KEY)) } catch { return [] }
}

function readSyncHistory(): SyncHistoryEntry[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(SYNC_STORAGE_KEY) ?? '[]')
    return Array.isArray(value) ? value.filter((item): item is SyncHistoryEntry => isRecord(item) && typeof item.uid === 'string' && typeof item.at === 'string') : []
  } catch { return [] }
}

function readWorkspace(): AccountWorkspace {
  try {
    const existing = parseWorkspace(localStorage.getItem(WORKSPACE_STORAGE_KEY))
    if (existing) return existing
    return migrateLegacyWorkspace(localStorage.getItem(LEGACY_ACCOUNT_STORAGE_KEY), localStorage.getItem(LEGACY_HISTORY_STORAGE_KEY))
  } catch { return emptyWorkspace() }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isAccountAvailable(state: DataState<ImportedAccount>): state is Extract<DataState<ImportedAccount>, { data: ImportedAccount }> {
  return state.status === 'connected' || state.status === 'partial'
}

function App() {
  const [section, setSection] = useState<Section>('Visão Geral')
  const [routePhase, setRoutePhase] = useState<'idle' | 'exiting' | 'entering'>('idle')
  const [importedAccounts, setImportedAccounts] = useState<ImportedAccount[]>(readImportedAccounts)
  const [workspace, setWorkspace] = useState<AccountWorkspace>(readWorkspace)
  const [characterCatalog, setCharacterCatalog] = useState<Record<string, CharacterCatalogEntry>>({})
  const [enkaQueryState, setEnkaQueryState] = useState<DataState<EnkaPreview>>({ status: 'disconnected' })
  const [uid, setUid] = useState(() => readWorkspace().activeUid ?? [...readImportedAccounts()].reverse().find((account) => account.provenance.source === 'enka')?.uid ?? '')
  const [syncHistory, setSyncHistory] = useState<SyncHistoryEntry[]>(readSyncHistory)
  const [wishState, setWishState] = useState<DataState<WishArchive>>({ status: 'disconnected' })
  const [wishImportPreview, setWishImportPreview] = useState<WishImportPreview | null>(null)
  const [search, setSearch] = useState('')
  const [selectedCharacterId, setSelectedCharacterId] = useState<string | null>(null)
  const [toast, setToast] = useState('')
  const [bridgeState, setBridgeState] = useState<BridgeUiState>({ status: 'disconnected' })
  const [updatingSources, setUpdatingSources] = useState(false)
  const [akashaBusyUid, setAkashaBusyUid] = useState<string>()
  const updateLock = useRef(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const pendingSection = useRef<Section | null>(null)
  const results = useMemo(() => navigation.filter(({ label }) => label.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR'))), [search])
  const activeUid = workspace.activeUid
  const buildHistory = useBuildHistory(activeUid)
  const activeData: UidAccountData | undefined = activeUid ? workspace.dataByUid[activeUid] : undefined
  const akashaCache = activeData?.akasha
  const enkaAccount = activeData?.enka ?? [...importedAccounts].reverse().find((account) => account.provenance.source === 'enka' && account.uid === activeUid)
  const hoyolabSnapshot = activeData?.hoyolab
  const accountRecord = workspace.accounts.find((account) => account.uid === activeUid)
  const characters = useMemo(() => activeUid ? mergeAccountCharacters(hoyolabSnapshot?.data.characters, enkaAccount?.characters, activeUid, hoyolabSnapshot?.provenance, characterCatalog) : [], [activeUid, hoyolabSnapshot?.data.characters, hoyolabSnapshot?.provenance, enkaAccount?.characters, characterCatalog])
  const importedAccount = enkaAccount ?? (hoyolabSnapshot ? {
    uid: activeUid,
    nickname: accountRecord?.nickname,
    characters: [],
    provenance: hoyolabSnapshot.provenance,
  } satisfies ImportedAccount : undefined)
  const accountState: DataState<ImportedAccount> = importedAccount
    ? { status: 'partial', data: { ...importedAccount, characters }, provenance: importedAccount.provenance, missing: ['Equipamentos e atributos detalhados dependem do showcase Enka'] }
    : enkaQueryState.status === 'loading' || enkaQueryState.status === 'error' || enkaQueryState.status === 'empty'
      ? enkaQueryState
      : { status: 'disconnected' }
  const selectedCharacter = resolveSelectedCharacter(characters, selectedCharacterId)

  useEffect(() => {
    const archive = activeData?.wishes
    setWishState(archive ? archive.records.length ? { status: 'connected', data: archive, provenance: archive.provenance } : { status: 'empty' } : { status: 'disconnected' })
  }, [activeUid, activeData?.wishes])

  function navigateToSection(target: Section) {
    if (target === section && routePhase === 'idle') return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      pendingSection.current = null
      setSection(target)
      setRoutePhase('idle')
      return
    }
    pendingSection.current = target
    setRoutePhase('exiting')
  }

  function finishRouteExit(event: ReactTransitionEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || event.propertyName !== 'opacity' || routePhase !== 'exiting') return
    const nextSection = pendingSection.current
    pendingSection.current = null
    if (nextSection) {
      setSection(nextSection)
      setRoutePhase('entering')
    }
  }

  function finishRouteEntry(event: ReactAnimationEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget && event.animationName === 'sorrisu-route-enter') setRoutePhase('idle')
  }

  useEffect(() => {
    try { localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(workspace)) } catch { /* preserve memory state when browser storage is unavailable */ }
  }, [workspace])

  useEffect(() => {
    let active = true
    void fetch('/data/characters/catalog.json').then((response) => response.ok ? response.json() as Promise<unknown> : undefined).then((value) => {
      if (!active || !isRecord(value) || !isRecord(value.characters)) return
      setCharacterCatalog(value.characters as Record<string, CharacterCatalogEntry>)
    }).catch(() => { /* keep source-provided names and element values if local metadata is unavailable */ })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!workspace.activeUid) return
    setUid(workspace.activeUid)
    setSelectedCharacterId(null)
  }, [workspace.activeUid])

  useEffect(() => {
    let active = true
    void Promise.resolve().then(async () => {
      const savedAccounts = parseImportedAccounts(localStorage.getItem(ACCOUNT_STORAGE_KEY))
      const updated = await Promise.all(savedAccounts.map((account) => account.provenance.source === 'enka' ? refreshImportedAccountMetadata(account) : account))
      if (!active) return
      setImportedAccounts((current) => {
        const refreshedByUid = new Map(updated.filter((account) => account.uid).map((account) => [account.uid!, account]))
        const next = current.map((account) => account.uid && refreshedByUid.has(account.uid) ? refreshedByUid.get(account.uid)! : account)
        try { localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(next)) } catch { /* local storage can be disabled */ }
        return next
      })
    }).catch(() => { /* keep the last locally saved view if static catalogs cannot be loaded */ })
    return () => { active = false }
  }, [])

  function notify(message: string) {
    setToast(message)
    window.setTimeout(() => setToast(''), 3200)
  }

  function openImport() { fileInput.current?.click() }

  function addSyncEntry(entry: SyncHistoryEntry) {
    setSyncHistory((current) => {
      const next = [entry, ...current].slice(0, 20)
      try { localStorage.setItem(SYNC_STORAGE_KEY, JSON.stringify(next)) } catch { /* local storage can be disabled */ }
      return next
    })
  }

  async function queryEnka() {
    const requestedUid = uid.trim()
    setEnkaQueryState({ status: 'loading' })
    try {
      const preview = await fetchEnkaPreview(requestedUid)
      setEnkaQueryState({ status: 'connected', data: preview, provenance: preview.account.provenance })
      addSyncEntry({ uid: requestedUid, at: new Date().toISOString(), outcome: 'consulted', characters: preview.account.characters.length })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Falha ao consultar o Enka.Network.'
      setEnkaQueryState({ status: 'error', message })
      addSyncEntry({ uid: requestedUid, at: new Date().toISOString(), outcome: 'error', message })
    }
  }

  function importEnkaPreview() {
    if (enkaQueryState.status !== 'connected' && enkaQueryState.status !== 'partial') return
    const account = enkaQueryState.data.account
    const currentUid = account.uid ?? uid
    if (!workspace.accounts.some((item) => item.uid === currentUid)) {
      notify('Cadastre primeiro este UID e sua região em Configurações → Contas de jogo. A prévia continua disponível para importar depois.')
      return
    }
    setWorkspace((current) => {
      return saveEnkaData(current, currentUid, account)
    })
    setImportedAccounts((current) => {
      const next = upsertImportedAccount(current, account)
      try { localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(next)) } catch { /* local storage can be disabled */ }
      return next
    })
    addSyncEntry({ uid: account.uid ?? uid, at: new Date().toISOString(), outcome: 'imported', characters: account.characters.length })
    setSelectedCharacterId(null)
    navigateToSection('Visão Geral')
    notify('Dados do showcase Enka importados para este navegador.')
  }

  async function importWishFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setWishState({ status: 'loading' })
    try {
      const archive = parseWishArchive(await file.text(), file.name)
      const targetData = archive.uid ? workspace.dataByUid[archive.uid] : activeUid ? workspace.dataByUid[activeUid] : undefined
      const preview = buildWishImportPreview(archive, {
        activeUid,
        registeredUids: workspace.accounts.map((account) => account.uid),
        existing: targetData?.wishes,
      })
      setWishImportPreview(preview)
      const currentArchive = activeUid ? workspace.dataByUid[activeUid]?.wishes : undefined
      setWishState(currentArchive ? currentArchive.records.length ? { status: 'connected', data: currentArchive, provenance: currentArchive.provenance } : { status: 'empty' } : { status: 'disconnected' })
    } catch (error) {
      setWishState({ status: 'error', message: error instanceof Error ? error.message : 'Não foi possível ler este arquivo.' })
    }
  }

  function cancelWishImport() {
    setWishImportPreview(null)
    const archive = activeUid ? workspace.dataByUid[activeUid]?.wishes : undefined
    setWishState(archive ? archive.records.length ? { status: 'connected', data: archive, provenance: archive.provenance } : { status: 'empty' } : { status: 'disconnected' })
  }

  function confirmWishImport() {
    const preview = wishImportPreview
    if (!preview) return
    if (!workspace.accounts.some((account) => account.uid === preview.uid)) {
      setWishImportPreview(null)
      setWishState({ status: 'error', message: 'A conta associada à prévia não está mais cadastrada. Nenhum registro foi salvo.' })
      return
    }
    try {
      const next = saveWishes(workspace, preview.uid, preview.archive)
      setWorkspace(next)
      const saved = next.dataByUid[preview.uid]?.wishes
      if (preview.uid === activeUid && saved) setWishState(saved.records.length ? { status: 'connected', data: saved, provenance: saved.provenance } : { status: 'empty' })
      setWishImportPreview(null)
      notify(`${preview.addCount.toLocaleString('pt-BR')} novos desejos importados; ${preview.existingCount.toLocaleString('pt-BR')} já existiam.`)
    } catch (error) {
      setWishState({ status: 'error', message: error instanceof Error ? error.message : 'Não foi possível salvar os desejos.' })
    }
  }

  function addGameProfile(input: { uid: string; region: GameRegion; nickname: string }) {
    try {
      setWorkspace((current) => addGameAccount(current, input))
      setUid(input.uid)
      notify(`UID ${input.uid} adicionado ao arquivo local.`)
    } catch (error) { notify(error instanceof Error ? error.message : 'Não foi possível adicionar o UID.') }
  }

  function selectGameProfile(selectedUid: string) {
    setWorkspace((current) => selectActiveUid(current, selectedUid))
    setSelectedCharacterId(null)
  }

  function removeGameProfile(targetUid: string) {
    const account = workspace.accounts.find((item) => item.uid === targetUid)
    if (!account || !window.confirm(`Remover ${account.nickname} (UID ${targetUid}) da lista? Os dados importados serão mantidos no navegador como arquivo local recuperável.`)) return
    setWorkspace((current) => removeGameAccount(current, targetUid))
    setSelectedCharacterId(null)
  }

  async function checkBridge() {
    setBridgeState({ status: 'loading' })
    try {
      const { accounts: bridgeAccounts } = await connectBridge()
      setBridgeState({ status: 'connected', accounts: bridgeAccounts })
    } catch (error) {
      setBridgeState({ status: 'error', message: error instanceof Error ? error.message : 'Bridge indisponível.' })
    }
  }

  function associateHoyolab(targetUid: string, accountKey: string) {
    if (bridgeState.status !== 'connected') return
    const bridgeAccount = bridgeState.accounts.find((account) => account.accountKey === accountKey)
    const confirmed = bridgeAccount?.uids.some((item) => item.uid === targetUid)
    if (!confirmed) { notify('O Bridge não confirmou essa associação de UID.'); return }
    setWorkspace((current) => updateGameAccount(current, targetUid, { hoyolabAccountKey: accountKey }))
    notify('Associação HoYoLAB confirmada pelo Local Bridge.')
  }

  function exportWorkspace() {
    const backup = createWorkspaceBackup(workspace)
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `sorrisu-backup-${new Date().toISOString().slice(0, 10)}.json`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  function updateAkasha() {
    const targetUid = activeUid
    if (!targetUid || akashaBusyUid === targetUid) return
    setAkashaBusyUid(targetUid)
    void queryAkasha(targetUid, { cached: workspace.dataByUid[targetUid]?.akasha, force: true })
      .then((result) => setWorkspace((current) => saveAkashaCache(current, targetUid, result)))
      .catch(() => { /* Akasha errors stay isolated from other data sources. */ })
      .finally(() => setAkashaBusyUid((current) => current === targetUid ? undefined : current))
  }

  async function importWorkspaceBackup(file: File) {
    try {
      const backup = parseWorkspaceBackup(await file.text())
      if (!window.confirm(`Mesclar ${backup.accounts.length} conta(s) do backup ao arquivo atual? Dados existentes e dados manuais serão preservados.`)) return
      setWorkspace((current) => mergeWorkspaceBackup(current, backup))
      notify('Backup mesclado sem substituir dados existentes.')
    } catch (error) { notify(error instanceof Error ? error.message : 'Backup inválido.') }
  }

  async function updateAll() {
    if (updateLock.current) return
    if (!activeUid) { notify('Adicione e selecione uma conta de jogo antes de atualizar.'); return }
    updateLock.current = true
    setUpdatingSources(true)
    const jobs: Promise<unknown>[] = []
    const hasEnka = /^\d{9}$/.test(activeUid)
    if (hasEnka) jobs.push(updateEnkaForUid(activeUid))
    else setWorkspace((current) => recordSourceState(current, activeUid, 'enka', 'unavailable', new Date().toISOString(), 'Enka requer UID de 9 dígitos.'))
    const associationKey = workspace.accounts.find((account) => account.uid === activeUid)?.hoyolabAccountKey
    if (associationKey) jobs.push(updateHoyolabForUid(activeUid, associationKey))
    else setWorkspace((current) => recordSourceState(current, activeUid, 'hoyolab', 'unavailable', new Date().toISOString(), 'Nenhuma conta HoYoLAB foi associada pelo Bridge.'))
    const results = await Promise.allSettled(jobs)
    const failed = results.filter((result) => result.status === 'rejected').length
    setUpdatingSources(false)
    updateLock.current = false
    notify(failed ? `Atualização concluída com ${failed} fonte(s) que precisam de atenção.` : 'Fontes disponíveis atualizadas. Desejos permanecem manuais.')
  }

  async function updateEnkaForUid(targetUid: string) {
    try {
      const preview = await fetchEnkaPreview(targetUid)
      setWorkspace((current) => {
        if (!current.accounts.some((account) => account.uid === targetUid)) {
          return { ...current, legacyUnassigned: [...current.legacyUnassigned, preview.account] }
        }
        return saveEnkaData(current, targetUid, preview.account, preview.fetchedAt)
      })
      setImportedAccounts((current) => upsertImportedAccount(current, preview.account))
      setEnkaQueryState({ status: 'connected', data: preview, provenance: preview.account.provenance })
      buildHistory.capture(preview.account, preview.fetchedAt)
      return { status: 'success', uid: targetUid }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Consulta Enka falhou.'
      setWorkspace((current) => recordSourceState(current, targetUid, 'enka', 'error', new Date().toISOString(), message))
      throw error
    }
  }

  async function updateHoyolabForUid(targetUid: string, accountKey: string) {
    let matched: BridgeAccount | undefined
    if (bridgeState.status === 'connected') matched = bridgeState.accounts.find((account) => account.accountKey === accountKey)
    if (!matched) {
      const { accounts } = await connectBridge()
      setBridgeState({ status: 'connected', accounts })
      matched = accounts.find((account) => account.accountKey === accountKey)
    }
    if (!matched?.uids.some((association) => association.uid === targetUid)) {
      const error = new Error('O Bridge não confirmou a associação deste UID à conta HoYoLAB selecionada.')
      setWorkspace((current) => recordSourceState(current, targetUid, 'hoyolab', 'error', new Date().toISOString(), error.message))
      throw error
    }
    try {
      const result: HoyolabSyncResult = await syncHoyolabAccount(accountKey, targetUid)
      if (result.status === 'auth_expired' || result.status === 'account_mismatch' || result.status === 'error' || !result.data) {
        const outcome = result.status === 'auth_expired' ? 'auth_expired' : 'error'
        setWorkspace((current) => recordSourceState(current, targetUid, 'hoyolab', outcome, result.updatedAt ?? new Date().toISOString(), result.message ?? result.errorCode))
        throw new Error(result.message ?? result.errorCode ?? 'Sincronização HoYoLAB falhou.')
      }
      const importedAt = result.updatedAt ?? new Date().toISOString()
      const provenance = { source: 'hoyolab' as const, sourceLabel: 'HoYoLAB · Local Bridge', importedAt, lastUpdated: importedAt, uid: targetUid, externalId: accountKey }
      setWorkspace((current) => saveHoyolabData(current, targetUid, result.data!, provenance, importedAt, result.status === 'partial_data' ? 'partial' : 'success'))
      return result
    } catch (error) {
      if (!(error instanceof Error && error.message.includes('Sincronização HoYoLAB falhou'))) {
        setWorkspace((current) => recordSourceState(current, targetUid, 'hoyolab', 'error', new Date().toISOString(), error instanceof Error ? error.message : 'Bridge indisponível.'))
      }
      throw error
    }
  }

  function retrySource(source: SourceName) {
    if (!activeUid || updateLock.current) return
    updateLock.current = true
    setUpdatingSources(true)
    const accountKey = workspace.accounts.find((account) => account.uid === activeUid)?.hoyolabAccountKey
    const task = source === 'enka' ? updateEnkaForUid(activeUid) : source === 'hoyolab' && accountKey ? updateHoyolabForUid(activeUid, accountKey) : Promise.reject(new Error('Fonte ainda não associada.'))
    void task.catch((error: unknown) => notify(error instanceof Error ? error.message : 'Atualização falhou.')).finally(() => { updateLock.current = false; setUpdatingSources(false) })
  }

  return (
    <main className="app-shell">
      <GlobalRegionBackground character={selectedCharacter} />
      <div className="ambient ambient-one" aria-hidden="true" /><div className="ambient ambient-two" aria-hidden="true" />
      <Header section={section} onNavigate={navigateToSection} search={search} onSearch={setSearch} results={results} onSelectResult={(target) => { navigateToSection(target); setSearch('') }} accountState={accountState} />
      <input ref={fileInput} className="visually-hidden" type="file" accept=".json,application/json" onChange={importWishFile} aria-label="Importar arquivo UIGF ou Paimon.moe de desejos" />
      <div className={`app-view${routePhase === 'exiting' ? ' is-exiting' : routePhase === 'entering' ? ' is-entering' : ''}`} onTransitionEnd={finishRouteExit} onAnimationEnd={finishRouteEntry}>
        {section === 'Visão Geral' ? (
          <Overview accountState={accountState} characters={characters} selectedCharacter={selectedCharacter} onSelectCharacter={setSelectedCharacterId} wishState={wishState} onImport={openImport} onUpdateAll={updateAll} updating={updatingSources} workspace={workspace} onRetrySource={retrySource} hoyolab={activeData?.hoyolab} akashaCache={akashaCache} />
        ) : section === 'Personagens' ? (
          <CharacterSheet accountState={accountState} characters={characters} selectedCharacter={selectedCharacter} onSelectCharacter={setSelectedCharacterId} akashaCache={akashaCache} buildHistory={buildHistory.forCharacter(selectedCharacter?.id)} buildHistoryError={buildHistory.storageError} />
        ) : section === 'Configurações' ? (
          <ConnectionsSettings uid={uid} onUidChange={setUid} queryState={enkaQueryState} onQuery={queryEnka} onImportPreview={importEnkaPreview} syncHistory={syncHistory.filter((entry) => !activeUid || entry.uid === activeUid)} importedAccounts={importedAccounts} wishState={wishState}
            workspace={workspace} bridgeState={bridgeState} updating={updatingSources} onAddGameAccount={addGameProfile} onSelectGameAccount={selectGameProfile} onUpdateGameAccount={(targetUid, patch) => setWorkspace((current) => updateGameAccount(current, targetUid, patch))} onRemoveGameAccount={removeGameProfile} onConnectBridge={checkBridge} onAssociateHoyolab={associateHoyolab} onExportWorkspace={exportWorkspace} onImportWorkspace={importWorkspaceBackup} />
        ) : (
          <SectionPage section={section} accountState={accountState} wishState={wishState} onImport={openImport} akashaCache={akashaCache} activeUid={activeUid} characters={characters} onUpdateAkasha={updateAkasha} akashaLoading={akashaBusyUid === activeUid} />
        )}
      </div>
      {toast && <div className="toast" role="status">{toast}</div>}
      {wishImportPreview && <WishImportPreviewDialog preview={wishImportPreview} onCancel={cancelWishImport} onConfirm={confirmWishImport} />}
    </main>
  )
}

function GlobalRegionBackground({ character }: { character: ImportedAccountCharacter | null }) {
  const background = character ? getRegionBackground(character.nation) : getTeyvatBackground()
  const overlay = getRegionalOverlay(character?.element)
  const style = overlay ? { '--element-accent': overlay.accent, '--element-glow': overlay.glow } as CSSProperties : undefined
  return <div className="global-region-background" data-region={character?.nation ?? (character ? 'unmapped' : 'teyvat')} style={style} aria-hidden="true">
    {background && <div key={background} className="global-region-image entering" style={{ backgroundImage: `url("${background}")` }} />}
    <div className="global-region-shade" />
    <div className="global-region-tint" />
  </div>
}

function Brand() {
  return <div className="brand-lockup" aria-label="SORRISU — Genshin Archive"><div className="brand-mark" aria-hidden="true">✧</div><div className="brand-word">SORRISU<span>Genshin Archive</span></div></div>
}

function Header({ section, onNavigate, search, onSearch, results, onSelectResult, accountState }: {
  section: Section; onNavigate: (section: Section) => void; search: string; onSearch: (value: string) => void
  results: typeof navigation; onSelectResult: (section: Section) => void; accountState: DataState<ImportedAccount>
}) {
  const accountLabel = accountState.status === 'connected' || accountState.status === 'partial'
    ? accountState.data.provenance.source === 'enka' ? 'SHOWCASE ENKA IMPORTADO' : accountState.data.provenance.sourceLabel.toUpperCase()
    : accountState.status === 'loading' ? 'CONSULTA EM ANDAMENTO' : accountState.status === 'error' ? 'ERRO NA CONSULTA' : accountState.status === 'empty' ? 'SEM DADOS' : 'ENKA NÃO IMPORTADO'
  const localProfile = accountState.status === 'connected' || accountState.status === 'partial'
    ? `Enka · UID ${accountState.data.uid ?? 'indisponível'}`
    : 'Nenhum showcase importado'
  return (
    <header className="topbar">
      <Brand />
      <nav className="top-navigation" aria-label="Navegação principal">
        {navigation.map((item) => <button type="button" key={item.label} className={section === item.label ? 'top-nav-item active' : 'top-nav-item'} onClick={() => onNavigate(item.label)}>{item.label}</button>)}
      </nav>
      <div className="search-wrap"><label className="search-box"><span aria-hidden="true">⌕</span><input value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Buscar no seu arquivo..." aria-label="Buscar seção" /><kbd>⌘ K</kbd></label>
        {search && <div className="search-results">{results.length ? results.map((item) => <button key={item.label} type="button" onClick={() => onSelectResult(item.label)}><span>{item.icon}</span>{item.label}<small>Abrir seção</small></button>) : <div className="no-results">Nenhuma seção encontrada.</div>}</div>}
      </div>
      <div className="topbar-actions"><span className="connection-status"><i />{accountLabel}</span><span className="profile-avatar" aria-label="Perfil local" /><span className="profile-copy"><b>Perfil local</b><small>{localProfile}</small></span></div>
    </header>
  )
}

function Overview({ accountState, characters, selectedCharacter, onSelectCharacter, wishState, onImport, onUpdateAll, updating, workspace, onRetrySource, hoyolab, akashaCache }: {
  accountState: DataState<ImportedAccount>; characters: ImportedAccountCharacter[]; selectedCharacter: ImportedAccountCharacter | null
  onSelectCharacter: (id: string) => void; wishState: DataState<WishArchive>; onImport: () => void
  onUpdateAll: () => void; updating: boolean; workspace: AccountWorkspace; onRetrySource: (source: SourceName) => void; hoyolab?: UidAccountData['hoyolab']; akashaCache?: AkashaCacheRecord
}) {
  return (
    <div className="page-content">
      <div className="page-heading"><div><div className="eyebrow gold-text">ARQUIVO PESSOAL · TEYVAT</div><h1>Visão <em>Geral</em></h1><p>Seu progresso, personagens e jornadas em um só lugar.</p></div><button className="primary-button" type="button" onClick={onImport}><span>＋</span> Importar desejos</button></div>
      <div className="overview-sync-actions"><button className="primary-button update-all-button" type="button" onClick={onUpdateAll} disabled={updating || !workspace.activeUid}>{updating ? 'Atualizando fontes…' : 'ATUALIZAR TUDO'}</button></div>
      <CharacterCarousel characters={characters} selected={selectedCharacter} onSelect={onSelectCharacter} />
      <section className="hero-grid">
        <CharacterShowcase state={accountState} character={selectedCharacter} />
        <AttributesPanel character={selectedCharacter} />
        <BuildPanel cache={akashaCache} character={selectedCharacter} />
      </section>
      <section className="middle-grid">
        <EquipmentPanel character={selectedCharacter} />
        <PerformancePanel />
        <AccountPanel state={accountState} />
      </section>
      <section className="journey-grid" aria-label="Progresso de explora??o e Abismo Espiral">
        <ExplorationPanel data={hoyolab} />
        <AbyssPanel data={hoyolab} characters={characters} />
      </section>
      <section className="bottom-grid"><WishesPanel state={wishState} onImport={onImport} /></section>
      <SourceUpdateStatus workspace={workspace} onRetry={onRetrySource} busy={updating} />
      <div className="data-provenance-note"><span>✧</span> Os dados só aparecem após uma importação ou consulta válida. Desejos importados não conectam seu perfil.</div>
    </div>
  )
}

function SourceUpdateStatus({ workspace, onRetry, busy }: { workspace: AccountWorkspace; onRetry: (source: SourceName) => void; busy: boolean }) {
  const uid = workspace.activeUid
  const account = workspace.accounts.find((item) => item.uid === uid)
  if (!uid || !account) return <section className="source-update-status"><b>Selecione uma conta de jogo para ver o estado das fontes.</b></section>
  const entries: { source: SourceName; label: string; status?: string; message?: string; at?: string }[] = [
    { source: 'enka', label: 'Enka.Network', status: account.sourceStatus?.enka?.outcome, message: account.sourceStatus?.enka?.message, at: account.sourceStatus?.enka?.at },
    { source: 'hoyolab', label: 'HoYoLAB · Local Bridge', status: account.sourceStatus?.hoyolab?.outcome, message: account.sourceStatus?.hoyolab?.message, at: account.sourceStatus?.hoyolab?.at },
    { source: 'wishes', label: 'Desejos UIGF', status: account.sourceStatus?.wishes?.outcome, message: account.sourceStatus?.wishes?.message, at: account.sourceStatus?.wishes?.at },
  ]
  return <section className="source-update-status" aria-label="Estado atualizado das fontes">
    <div><span className="eyebrow">FONTES · UID {uid}</span><h2>Estado das atualizações</h2></div>
    <div className="source-update-list">{entries.map((entry) => <article className="source-update-row" key={entry.source}>
      <span className={`source-status-dot ${entry.status ?? 'unavailable'}`} aria-hidden="true" />
      <div><b>{entry.label}</b><small>{entry.message ?? sourceOutcomeLabel(entry.status, entry.source)}</small>{entry.at && <small>{new Date(entry.at).toLocaleString('pt-BR')}</small>}</div>
      {(entry.status === 'error' || entry.status === 'auth_expired' || entry.status === 'unavailable') && entry.source !== 'wishes' && <button className="mini-link" type="button" disabled={busy} onClick={() => onRetry(entry.source)}>Tentar novamente</button>}
    </article>)}</div>
  </section>
}

function sourceOutcomeLabel(status: string | undefined, source: SourceName): string {
  if (status === 'success') return 'Sincronizado'
  if (status === 'partial') return 'Dados parciais recebidos'
  if (status === 'imported') return 'Importação registrada'
  if (status === 'error') return 'Falha · tente novamente'
  if (status === 'auth_expired') return 'Autenticação expirada · atualize pela CLI local'
  if (source === 'hoyolab') return 'Bridge não associado ou ainda não consultado'
  if (source === 'wishes') return 'Aguardando importação manual'
  return 'Ainda não consultado'
}

function ExplorationPanel({ data }: { data?: UidAccountData['hoyolab'] }) {
  const scale = data?.provenance.sourceLabel === 'HoYoLAB · Local Bridge' ? 'genshin-py-0-1000' : 'auto'
  const rows: ExplorationEntry[] = normalizeExplorations(data?.data.explorations, scale)
  return <article className="panel journey-panel exploration-panel"><PanelTitle icon="⌖">Exploração de Teyvat</PanelTitle>
    {rows.length ? <div className="exploration-list">{rows.map((region, index) => <section className="exploration-region" key={`${region.id ?? 'region'}-${region.name}-${index}`}>
      <div className="exploration-region-heading"><b>{region.name}</b><strong>{region.percentage !== undefined ? formatExploration(region.percentage) : 'Não fornecido'}</strong></div>
      {region.percentage !== undefined && <div className="exploration-meter" role="meter" aria-label={`Exploração ${region.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.max(0, region.percentage))}><span style={{ width: `${Math.min(100, Math.max(0, region.percentage))}%` }} /></div>}
      {region.subregions.length > 0 && <div className="exploration-subregions">{region.subregions.map((area) => <span key={area.name}>{area.name}<b>{area.percentage !== undefined ? formatExploration(area.percentage) : '—'}</b></span>)}</div>}
      {(region.offerings.length > 0 || region.reputation.length > 0 || region.level !== undefined) && <div className="exploration-extra">{region.level !== undefined && <span>Nível {region.level}</span>}{region.offerings.map((offering) => <span key={offering.name}>{offering.name}{offering.level !== undefined ? ` · Nv. ${offering.level}` : ''}</span>)}{region.reputation.map((entry) => <span key={entry.name}>{entry.name}{entry.level !== undefined ? ` · Nv. ${entry.level}` : ''}</span>)}</div>}
    </section>)}</div> : <EmptyPanelState title="Exploração indisponível" detail={data ? 'A sincronização não forneceu registros de exploração.' : 'Sincronize os dados HoYoLAB para exibir o progresso real por região.'} />}
    {data && <small className="journey-provenance">Fonte · {data.provenance.sourceLabel} · {new Date(data.provenance.lastUpdated ?? data.provenance.importedAt).toLocaleString('pt-BR')}</small>}
  </article>
}

function AbyssPanel({ data, characters }: { data?: UidAccountData['hoyolab']; characters: ImportedAccountCharacter[] }) {
  const abyss: AbyssSeason | undefined = getCurrentAbyss(data?.data.abyss, characters)
  const metric = (label: string, value: number | string | undefined) => value === undefined ? null : <div key={label}><span>{label}</span><b>{value}</b></div>
  return <article className="panel journey-panel abyss-panel"><PanelTitle icon="⚔">Abismo Espiral</PanelTitle>
    {!data ? <EmptyPanelState title="Aguardando HoYoLAB" detail="Sincronize a conta para consultar a temporada real do Abismo." /> : !abyss ? <EmptyPanelState title="Temporada não fornecida" detail="A sincronização não trouxe dados de temporada do Abismo." /> : <>
      {abyss.unlocked === false && <p className="journey-note">A fonte informa que esta temporada não foi desbloqueada.</p>}
      <div className="abyss-metrics">{[
        metric('Temporada', abyss.season), metric('Andar mais profundo', abyss.maxFloor), metric('Estrelas', abyss.totalStars), metric('Batalhas', abyss.totalBattles), metric('Vitórias', abyss.totalWins),
      ].filter(Boolean)}</div>
      {abyss.floors.length ? <div className="abyss-floors">{abyss.floors.map((floor, floorIndex) => <section className="abyss-floor" key={`${floor.number ?? 'floor'}-${floorIndex}`}>
        <header><b>{floor.number !== undefined ? `Andar ${floor.number}` : 'Andar'}</b><span>{floor.stars !== undefined ? `${floor.stars}${floor.maxStars !== undefined ? `/${floor.maxStars}` : ''} estrelas` : 'Estrelas não fornecidas'}</span></header>
        {floor.chambers.map((chamber, chamberIndex) => <div className="abyss-chamber" key={`${chamber.number ?? 'chamber'}-${chamberIndex}`}><b>{chamber.number !== undefined ? `Câmara ${chamber.number}` : 'Câmara'}{chamber.stars !== undefined ? ` · ${chamber.stars}${chamber.maxStars !== undefined ? `/${chamber.maxStars}` : ''}★` : ''}</b>{chamber.battles.map((battle, battleIndex) => <div className="abyss-team" key={battleIndex}><span>{battle.half !== undefined ? `Parte ${battle.half}` : 'Equipe'}</span>{battle.characters.map((member) => <span className="abyss-member" key={member.id} title={member.name}><CharacterAvatar src={member.icon} characterId={member.id} element={member.element} name={member.name} />{member.name}</span>)}</div>)}</div>)}
      </section>)}</div> : <p className="journey-note">A temporada foi recebida, mas não trouxe detalhes de andares.</p>}
    </>}
    {data && <small className="journey-provenance">Fonte · {data.provenance.sourceLabel} · {new Date(data.provenance.lastUpdated ?? data.provenance.importedAt).toLocaleString('pt-BR')}</small>}
  </article>
}

function CharacterSheet({ accountState, characters, selectedCharacter, onSelectCharacter, akashaCache, buildHistory, buildHistoryError }: {
  accountState: DataState<ImportedAccount>; characters: ImportedAccountCharacter[]; selectedCharacter: ImportedAccountCharacter | null
  onSelectCharacter: (id: string) => void; akashaCache?: AkashaCacheRecord; buildHistory: import('./data/buildHistory').BuildSnapshot[]; buildHistoryError: boolean
}) {
  const weapon = selectedCharacter?.weapon
  const artifacts = [...(selectedCharacter?.artifacts ?? [])].sort((a, b) => artifactSlotOrder(a.slot) - artifactSlotOrder(b.slot)).slice(0, 5)
  const sets = new Map<string, number>()
  artifacts.forEach((artifact) => { if (artifact.setName) sets.set(artifact.setName, (sets.get(artifact.setName) ?? 0) + 1) })
  const activeSets = [...sets].filter(([, count]) => count >= 2)
  const personalStats = selectedCharacter?.stats ? Object.entries(selectedCharacter.stats).filter(([key, value]) => key in statLabels && Number.isFinite(value)) : []

  return <div className="page-content character-sheet character-sheet-page">
    <div className="page-heading"><div><div className="eyebrow gold-text">ARQUIVO PESSOAL · TEYVAT</div><h1>Ficha de <em>Personagem</em></h1><p>Equipamentos e atributos preservam os valores recebidos da fonte.</p></div></div>
    <CharacterCarousel characters={characters} selected={selectedCharacter} onSelect={onSelectCharacter} />
    {selectedCharacter ? <div className="character-sheet-grid" key={selectedCharacter.id}>
      <section className="sheet-stage-zone" aria-label={`Personagem ${selectedCharacter.name}`}>
        <CharacterShowcase state={accountState} character={selectedCharacter} className="sheet-character-stage" />
        <div className="sheet-progression-status">
          <span><b>Constelações</b><small>Indisponíveis nesta fonte</small></span>
          <span><b>Talentos</b><small>Níveis não fornecidos</small></span>
          {selectedCharacter.provenance.sourceLabel && <span><b>Origem</b><small>{selectedCharacter.provenance.sourceLabel}</small></span>}
        </div>
      </section>

      <section className="sheet-equipment-zone" aria-label="Arma e atributos">
        <div className="sheet-weapon-block">
          <div className="sheet-section-label">ARMA EQUIPADA</div>
          {weapon ? <div className="sheet-weapon">
            <div className="sheet-weapon-icon"><AssetImage src={weapon.iconUrl} alt={weapon.name} title={weapon.iconSource} fallback={<span>Ícone pendente</span>} /></div>
            <div className="sheet-weapon-copy"><h2>{weapon.name}</h2><DataTooltip label={`Dados importados da arma ${weapon.name}`}><span>Arma: {weapon.name}</span>{weapon.level != null && <span>Nível recebido: {String(weapon.level)}</span>}{weapon.refinement != null && <span>Refino recebido: {String(weapon.refinement)}</span>}{weapon.baseAttack != null && <span>ATQ Básico recebido: {String(weapon.baseAttack)}</span>}<span>Origem: {weapon.provenance.sourceLabel}</span>{weapon.provenance.importedAt && <span>Importado em: {weapon.provenance.importedAt}</span>}{weapon.provenance.externalId && <span>ID externo: {weapon.provenance.externalId}</span>}</DataTooltip>
              <div className="sheet-weapon-meta">{weapon.level != null && <span>Nv. {weapon.level}</span>}{weapon.refinement != null && <span>R{weapon.refinement}</span>}{weapon.baseAttack != null && <span>ATQ Básico {formatAttribute('attack', weapon.baseAttack)}</span>}</div>
              {weapon.level == null && weapon.refinement == null && weapon.baseAttack == null && <small>Dados adicionais não fornecidos</small>}
            </div>
          </div> : <div className="sheet-muted-state">Arma não importada</div>}
        </div>
        <div className="sheet-stats-block"><div className="sheet-section-heading"><span className="sheet-section-label">ATRIBUTOS PRINCIPAIS</span><span>FONTE · {selectedCharacter.provenance.sourceLabel}</span></div>
          {personalStats.length ? <div className="sheet-stat-list">{personalStats.map(([key, value]) => <div className="sheet-stat-row" key={key}><span className="sheet-stat-mark" aria-hidden="true" /><span>{statLabels[key]}</span><b>{formatAttribute(key, value)}</b><DataTooltip label={`Detalhes de ${statLabels[key]}`}><span>Valor importado: {String(value)}</span><span>Origem: {selectedCharacter.provenance.sourceLabel}</span>{selectedCharacter.provenance.importedAt && <span>Importado em: {selectedCharacter.provenance.importedAt}</span>}</DataTooltip></div>)}</div> : <div className="sheet-muted-state">Atributos não fornecidos</div>}
        </div>
      </section>

      <section className="sheet-artifacts-zone" aria-label="Artefatos e análise">
        <div className="sheet-artifacts-heading"><div><div className="sheet-section-label">BUILD EQUIPADA</div><h2>Artefatos <span>{artifacts.length}/5</span></h2></div><span className="sheet-analytics-pill">Nota pessoal · Não calculada</span></div>
        {artifacts.length ? <div className="sheet-artifact-list">{artifacts.map((artifact) => {
          const rate = artifact.substats?.find((stat) => isCritRateName(stat.name))?.value
          const damage = artifact.substats?.find((stat) => isCritDamageName(stat.name))?.value
          const cv = rate !== undefined && damage !== undefined ? rate * 2 + damage : undefined
          return <article className="sheet-artifact" key={artifact.id}>
            <div className="sheet-artifact-top"><div className="sheet-artifact-icon"><AssetImage src={artifact.iconUrl} alt={artifact.name} title={artifact.iconSource} fallback={<span>Asset pendente</span>} /></div><div className="sheet-artifact-main"><b>{artifact.slot ? artifactSlotName(artifact.slot) : artifact.name}</b><strong>{artifact.mainStat ? `${artifact.mainStat.name} · ${formatArtifactStat(artifact.mainStat.name, artifact.mainStat.value)}` : 'Atributo principal indisponível'}</strong></div><span className="sheet-artifact-level">{artifact.level != null ? `+${artifact.level}` : 'Nv. —'}</span></div>
            <div className="sheet-artifact-substats">{(artifact.substats ?? []).slice(0, 4).map((stat, index) => <span key={`${stat.name}-${index}`}>{stat.name}<b>{formatArtifactStat(stat.name, stat.value)}</b></span>)}{!(artifact.substats?.length) && <small>Subatributos não fornecidos</small>}</div>
            <div className="sheet-artifact-footer"><span>{artifact.setName ?? 'Conjunto não identificado'}</span><b>CV {cv !== undefined ? formatCV(cv) : '—'}</b><DataTooltip label={`Dados importados de ${artifact.name}`}><span>Peça: {artifact.name}</span>{artifact.mainStat && <span>Atributo principal recebido: {artifact.mainStat.name} · {String(artifact.mainStat.value)}</span>}{(artifact.substats ?? []).map((stat, index) => <span key={`${stat.name}-${index}`}>Subatributo recebido: {stat.name} · {String(stat.value)}</span>)}<span>CV: {cv !== undefined ? `2 × ${String(rate)} + ${String(damage)} = ${String(cv)}` : 'Indisponível · Taxa Crítica e Dano Crítico precisam estar presentes'}</span><span>Origem: {artifact.provenance.sourceLabel}</span>{artifact.provenance.importedAt && <span>Importado em: {artifact.provenance.importedAt}</span>}{artifact.provenance.externalId && <span>ID externo: {artifact.provenance.externalId}</span>}</DataTooltip></div>
          </article>
        })}</div> : <div className="sheet-muted-state">Nenhum artefato importado</div>}
        <div className="sheet-set-summary"><span>CONJUNTOS</span>{activeSets.length ? activeSets.map(([name, count]) => <b key={name}>{count >= 4 ? '4p' : '2p'} · {name}</b>) : <small>{artifacts.length ? 'Nenhum bônus de conjunto confirmado' : 'Aguardando artefatos'}</small>}</div>
        <AkashaCharacterSummary cache={akashaCache} character={selectedCharacter} />
      </section>
      <BuildHistory snapshots={buildHistory} storageError={buildHistoryError} />
    </div> : <div className="sheet-empty-state"><span>◇</span><h2>{accountState.status === 'loading' ? 'Buscando personagens' : 'Nenhum personagem selecionado'}</h2><p>{accountState.status === 'error' ? accountState.message : characters.length ? 'Selecione um personagem no carrossel.' : 'Importe um showcase Enka para exibir uma ficha com dados reais.'}</p></div>}
  </div>
}

function artifactSlotOrder(slot?: string): number {
  return ({ EQUIP_BRACER: 0, EQUIP_NECKLACE: 1, EQUIP_SHOES: 2, EQUIP_RING: 3, EQUIP_DRESS: 4 } as Record<string, number>)[slot ?? ''] ?? 99
}

function artifactSlotName(slot: string): string {
  return ({ EQUIP_BRACER: 'Flor da Vida', EQUIP_NECKLACE: 'Pluma da Morte', EQUIP_SHOES: 'Areias do Tempo', EQUIP_RING: 'Cálice de Eonothem', EQUIP_DRESS: 'Tiara de Logos' } as Record<string, string>)[slot] ?? 'Artefato'
}

function isCritRateName(name: string): boolean { return /taxa cr[ií]tica|critical rate|FIGHT_PROP_CRITICAL(?:$|_)/i.test(name) && !/HURT/i.test(name) }
function isCritDamageName(name: string): boolean { return /dano cr[ií]tico|critical damage|FIGHT_PROP_CRITICAL_HURT/i.test(name) }

function DataTooltip({ label, children }: { label: string; children: ReactNode }) {
  return <details className="data-tooltip"><summary aria-label={label} title={label}>i</summary><div className="data-tooltip-content" role="tooltip">{children}</div></details>
}

function formatArtifactStat(name: string, value: number): string {
  const percent = /%|taxa cr[ií]tica|dano cr[ií]tico|recarga de energia|b[oô]nus (hydro|pyro|electro|cryo|anemo|geo|dendro)|FIGHT_PROP_(CRITICAL|CRITICAL_HURT|CHARGE|.*_ADD_HURT)/i.test(name)
  const formatted = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: percent ? 1 : Number.isInteger(value) ? 0 : 2 }).format(value)
  return percent && !name.includes('%') ? `${formatted}%` : formatted
}

function formatCV(value: number): string { return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value) }

function CharacterCarousel({ characters, selected, onSelect }: { characters: ImportedAccountCharacter[]; selected: ImportedAccountCharacter | null; onSelect: (id: string) => void }) {
  return <div className="character-strip" aria-label="Carrossel de personagens">
    {characters.length ? <><div className="carousel-items">{characters.map((character) => <button key={character.id} className={`character-token ${selected?.id === character.id ? 'selected' : ''}`} type="button" onClick={() => onSelect(character.id)} aria-pressed={selected?.id === character.id}><span className="token-art"><CharacterAvatar src={getCharacterAssets(character).characterAvatar} characterId={character.id} element={character.element} name={character.name} title={character.assetSources?.avatar} /></span><span className="token-name">{character.name}</span><small>{Number.isFinite(character.level) ? `NV. ${character.level}` : 'NÍVEL INDISPONÍVEL'}</small><small className={character.hasDetailedBuild ? 'character-source-enka' : 'character-source-hoyolab'}>{character.hasDetailedBuild ? 'BUILD ENKA' : 'BASE HOYOLAB'}</small></button>)}</div><span className="strip-caption">{characters.length} PERSONAGENS DA CONTA</span></> : <div className="carousel-empty"><span className="empty-orbit" aria-hidden="true">◇</span><div><b>Nenhum personagem disponível</b><small>Conecte uma fonte de conta para preencher o carrossel.</small></div></div>}
  </div>
}

function AssetImage({ src, alt, title, className, fallback, onLoad, onError }: { src?: string; alt: string; title?: string; className?: string; fallback: ReactNode; onLoad?: () => void; onError?: () => void }) {
  const [failedSource, setFailedSource] = useState<string>()
  return imageSourceIsAvailable(src, failedSource) ? <img src={src} alt={alt} title={title} className={className} onLoad={onLoad} onError={() => { setFailedSource(src); onError?.() }} /> : <>{fallback}</>
}

function CharacterAvatar({ src, characterId, element, name, title }: { src?: string; characterId?: string; element?: string; name: string; title?: string }) {
  const localAvatar = getLocalCharacterAvatar(characterId)
  const fallback = <span className="character-avatar-fallback" aria-label={`Retrato de ${name} indisponível`}>
    {localAvatar ? <AssetImage src={localAvatar} alt={`Ícone local de ${name}`} fallback={<AvatarElementFallback element={element} />} /> : <AvatarElementFallback element={element} />}
  </span>
  return <AssetImage src={src} alt={`Ícone de ${name}`} title={title} fallback={fallback} />
}

function AvatarElementFallback({ element }: { element?: string }) {
  const source = getElementAvatarAsset(element)
  return source ? <AssetImage src={source} alt={`${element} · fallback elemental`} fallback={<span className="avatar-neutral" aria-hidden="true">◇</span>} /> : <span className="avatar-neutral" aria-label="Elemento indisponível">◇</span>
}

function ElementIcon({ element }: { element?: string }) {
  const key = element?.toLowerCase()
  const source = key ? `/assets/elements/${key}.png` : undefined
  return source ? <AssetImage src={source} alt={`${element} · ícone original`} className="element-icon" fallback={<span className="element-icon-pending" aria-label="Ícone elemental pendente" />} /> : <span className="element-icon-pending" aria-label="Elemento não informado" />
}

function CharacterShowcase({ state, character, className = '' }: { state: DataState<ImportedAccount>; character: ImportedAccountCharacter | null; className?: string }) {
  const title = character?.name ?? (state.status === 'loading' ? 'Buscando conta' : state.status === 'error' ? 'Falha na consulta' : state.status === 'empty' ? 'Nenhum dado encontrado' : 'Personagem em destaque')
  const { characterSplashArt } = getCharacterAssets(character)
  const [failedCostumeArt, setFailedCostumeArt] = useState<string>()
  const [loadedCostumeArt, setLoadedCostumeArt] = useState<string>()
  const costumeCandidate = character?.costumeArtUrl && failedCostumeArt !== character.costumeArtUrl ? character.costumeArtUrl : undefined
  const artworkUrl = costumeCandidate ?? characterSplashArt
  const costumeArtIsVisible = Boolean(costumeCandidate && loadedCostumeArt === costumeCandidate)
  const elementColors = getElementColors(character?.element)
  const elementStyle = elementColors ? { '--element-accent': elementColors.accent, '--element-glow': elementColors.glow } as CSSProperties : undefined
  return <article className={`character-showcase panel ${className}`} data-nation={character?.nation ?? 'unknown'} data-element={character?.element?.toLowerCase() ?? 'unknown'} style={elementStyle}>
    <div className="scene-glow" aria-hidden="true" /><div className="showcase-particles" aria-hidden="true"><i /><i /><i /><i /><i /><i /></div><div className="showcase-ornament ornament-a" aria-hidden="true">❖</div><div className="showcase-ornament ornament-b" aria-hidden="true">✧</div>
    <div className="character-art-frame" data-character-id={character?.id}>{character ? <AssetImage src={artworkUrl} alt={costumeArtIsVisible ? `Visual de roupa alternativa de ${character.name}` : `Arte original de ${character.name}`} title={costumeCandidate ? character.assetSources?.costume : character.assetSources?.splash} className="splash-image" onLoad={() => { if (costumeCandidate) setLoadedCostumeArt(costumeCandidate) }} onError={() => { if (costumeCandidate) setFailedCostumeArt(costumeCandidate) }} fallback={costumeCandidate && characterSplashArt ? <img src={characterSplashArt} alt={`Arte original de ${character.name}`} className="splash-image" /> : <div className="asset-empty"><span className="empty-rune">◇</span><b>Arte oficial indisponível</b><small>Splash art pendente no catálogo</small></div>} /> : <div className="asset-empty"><span className="empty-rune">◇</span><b>Aguardando dados da conta</b><small>Nenhum personagem foi selecionado</small></div>}</div>
    <div className="character-info"><div className="character-kicker">{character ? character.hasDetailedBuild === false ? 'DADOS BASE · HOYOLAB' : 'PERSONAGEM IMPORTADO' : 'ARQUIVO DE PERSONAGEM'}</div><h2>{title}</h2>{character ? <><div className="element-line"><ElementIcon element={character.element} />{character.element ?? 'Elemento indisponível'}</div><div className="level-line">NV. <b>{Number.isFinite(character.level) ? character.level : '—'}</b></div><div className="character-tags">{character.nation && <span>{character.nation}</span>}{character.element && <span>{character.element}</span>}{character.hasDetailedBuild === false && <span>Build detalhada indisponível · fora do showcase Enka</span>}{costumeArtIsVisible && <span className="costume-status">Roupa exibida · Enka</span>}</div></> : <p className="empty-copy">{state.status === 'error' ? state.message : state.status === 'loading' ? 'Consultando a fonte selecionada…' : state.status === 'empty' ? 'A fonte consultada não retornou personagens.' : state.status === 'partial' && state.data.characters.length > 0 ? 'Selecione um personagem no carrossel para visualizar seus dados.' : state.status === 'partial' ? 'A fonte não incluiu personagens para esta conta.' : 'Nenhuma fonte de conta conectada. A consulta HoYoLAB/Enka ainda não está integrada.'}</p>}</div>
    <div className="scene-label"><span>{character?.nation ?? 'Região indisponível'}</span><small>{character ? `${character.element ?? 'ELEMENTO INDISPONÍVEL'}${getRegionBackground(character.nation) ? ' · CENÁRIO GLOBAL' : ' · CENÁRIO PENDENTE'}` : 'CENÁRIO PENDENTE'}</small></div>
  </article>
}

function PanelTitle({ icon, children, action }: { icon: string; children: string; action?: string }) {
  return <div className="panel-title"><span className="title-icon" aria-hidden="true">{icon}</span><h3>{children}</h3>{action && <span className="panel-action-label">{action}</span>}</div>
}

function AttributesPanel({ character }: { character: ImportedAccountCharacter | null }) {
  const available = character?.stats ? Object.entries(character.stats).filter(([key, value]) => key in statLabels && Number.isFinite(value)) : []
  return <article className="panel attributes-panel"><PanelTitle icon="✥">Atributos principais</PanelTitle>
    {available.length ? <div className="stat-list">{available.map(([key, value]) => <div className="stat-row" key={key}><span className="stat-bullet" /><span>{statLabels[key]}</span><b>{formatAttribute(key, value)}</b></div>)}</div> : <EmptyPanelState title="Aguardando dados" detail="Os atributos serão exibidos quando uma fonte de personagem os fornecer." />}
  </article>
}

function BuildPanel({ cache, character }: { cache?: AkashaCacheRecord; character: ImportedAccountCharacter | null }) {
  return <article className="panel build-panel"><PanelTitle icon="✧">Análise da build</PanelTitle>
    <AkashaCharacterSummary cache={cache} character={character} />
    <div className="build-empty-emblem"><span>—</span><small>NOTA PESSOAL</small></div>
    <div className="build-score"><span>Pontuação pessoal</span><b>Não calculada</b></div>
    <div className="build-score"><span>Percentil global</span><b>Indisponível</b></div>
    <p className="build-requirement">Importe personagem, arma e artefatos. A avaliação pessoal ainda não está implementada.</p>
    <button className="outline-button centered" type="button" disabled>Comparar builds <span>›</span></button>
  </article>
}

function EmptyPanelState({ title, detail }: { title: string; detail: string }) {
  return <div className="empty-panel-state"><span aria-hidden="true">◇</span><b>{title}</b><p>{detail}</p></div>
}

function EquipmentPanel({ character }: { character: ImportedAccountCharacter | null }) {
  return <article className="panel equipment-panel"><PanelTitle icon="⚒">Equipamento</PanelTitle>
    {character?.weapon ? <div className="equipment-content"><div className="weapon-placeholder"><AssetImage src={character.weapon.iconUrl} alt={character.weapon.name} title={character.weapon.iconSource} fallback={<small>Ícone oficial pendente</small>} /></div><div className="weapon-copy"><b>{character.weapon.name}</b><span>{character.weapon.level != null ? `Nv. ${character.weapon.level}` : 'Nível indisponível'}{character.weapon.refinement != null ? ` · Ref. ${character.weapon.refinement}` : ''}</span></div><div className="artifact-slots">{(character.artifacts ?? []).slice(0, 5).map((artifact) => <div className="artifact-slot" key={artifact.id}><AssetImage src={artifact.iconUrl} alt={artifact.name} title={artifact.iconSource} fallback={<small>Ícone pendente</small>} /><b>{artifact.level != null ? `+${artifact.level}` : '—'}</b></div>)}</div></div> : <EmptyPanelState title="Nenhum equipamento importado" detail="Arma e artefatos dependem de dados reais do personagem." />}
  </article>
}

function PerformancePanel() {
  return <article className="panel performance-panel"><PanelTitle icon="✧">Desempenho</PanelTitle><div className="radar-preparation"><span aria-hidden="true">◇</span><b>Radar indisponível</b><p>Faltam contexto de build e referências transparentes para normalizar eixos comparáveis.</p><small>Sem gráfico, nota, ranking ou percentil.</small></div></article>
}

function AccountPanel({ state }: { state: DataState<ImportedAccount> }) {
  const data = isAccountAvailable(state) ? state.data : null
  return <article className="panel account-panel"><PanelTitle icon="♙">Resumo da conta</PanelTitle>
    {data ? <div className="account-data"><div><span>UID da conta</span><b>{data.uid ?? 'Indisponível'}</b></div><div><span>Nível de Mundo</span><b>{data.worldLevel ?? 'Indisponível'}</b></div><div><span>Conquistas</span><b>{data.finishAchievementCount ?? 'Indisponível'}</b></div><div><span>Personagens disponíveis</span><b>{data.characters.length}</b></div><small>FONTE · {data.provenance.sourceLabel}</small><small>Fontes HoYoLAB e Enka</small>{Boolean(data.unmappedCharacters?.length) && <details className="unmapped-diagnostics"><summary>{data.unmappedCharacters?.length} ID(s) fora do catálogo</summary><pre>{JSON.stringify(data.unmappedCharacters, null, 2)}</pre></details>}</div> : <EmptyPanelState title={state.status === 'loading' ? 'Buscando personagens' : state.status === 'error' ? 'Falha na consulta' : state.status === 'empty' ? 'Nenhum dado encontrado' : 'Conta não importada'} detail={state.status === 'error' ? state.message : state.status === 'loading' ? 'Aguardando resposta da fonte selecionada.' : state.status === 'empty' ? 'A fonte consultada não retornou dados para a conta.' : 'Consulte o showcase público Enka ou sincronize a conta HoYoLAB nas Configurações.'} />}
  </article>
}


function WishesPanel({ state, onImport }: { state: DataState<WishArchive>; onImport: () => void }) {
  const archive = isWishArchive(state) ? state.data : null
  const recentRecords = archive ? [...archive.records].sort((a, b) => Date.parse(b.time) - Date.parse(a.time)).slice(0, 3) : []
  return <article className="panel wishes-panel"><PanelTitle icon="✦">Histórico de desejos</PanelTitle>
    {archive ? <><div className="wish-import-summary"><div><span>REGISTROS IMPORTADOS</span><b>{archive.records.length.toLocaleString('pt-BR')}</b></div><div className="source-badge">FONTE · {archive.provenance.sourceLabel}</div></div><div className="wish-records">{recentRecords.map((record) => <div className="wish-record" key={record.id}><b>{record.name}</b><span>{record.time}</span><small>TIPO {record.gachaType}{record.rarity ? ` · ${record.rarity}★` : ''}</small></div>)}</div><button className="mini-link" type="button" onClick={onImport}>Importar outro arquivo <span>↗</span></button></> : <div className="wishes-empty"><div><b>{state.status === 'loading' ? 'Importando arquivo…' : state.status === 'error' ? 'Falha na importação' : state.status === 'empty' ? 'Nenhum desejo no arquivo' : 'Histórico não importado'}</b><p>{state.status === 'error' ? state.message : 'Importe um arquivo UIGF ou Paimon.moe para visualizar os registros presentes nele.'}</p></div><button className="outline-button" type="button" onClick={onImport} disabled={state.status === 'loading'}>Importar histórico <span>›</span></button></div>}
  </article>
}

function isWishArchive(state: DataState<WishArchive>): state is Extract<DataState<WishArchive>, { data: WishArchive }> {
  return state.status === 'connected' || state.status === 'partial'
}

function formatAkashaTime(value?: string): string {
  if (!value || !Number.isFinite(Date.parse(value))) return 'Horário indisponível'
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value))
}

function akashaFailureLabel(cache: AkashaCacheRecord): string {
  if (cache.status === 'temporarily_unavailable') return cache.httpStatus ? `Akasha temporariamente indisponível · HTTP ${cache.httpStatus}` : 'Akasha temporariamente indisponível · tempo limite'
  if (cache.status === 'error') return cache.httpStatus ? `Falha na consulta Akasha · HTTP ${cache.httpStatus}` : 'Falha na consulta Akasha'
  return ''
}

function AkashaCharacterSummary({ cache, character }: { cache?: AkashaCacheRecord; character: ImportedAccountCharacter | null }) {
  const { snapshot, stale } = visibleAkashaSnapshot(cache)
  const rankings = findCharacterRankings(cache, character?.id)
  return <div className="akasha-character-summary" aria-label="Classificação Akasha">
    <div className="akasha-summary-heading"><b>Akasha System</b>{stale && <span className="akasha-stale-badge">ÚLTIMO SNAPSHOT</span>}</div>
    {cache && (cache.status === 'temporarily_unavailable' || cache.status === 'error') && <p className="akasha-source-message" role="status">{akashaFailureLabel(cache)}{cache.message && !cache.httpStatus ? ` · ${cache.message}` : ''}</p>}
    {!snapshot ? <p className="akasha-muted">{cache ? akashaFailureLabel(cache) || 'Nenhum cálculo validado nesta consulta.' : 'Consulta ainda não realizada. Consulte manualmente na aba Rankings.'}</p> : rankings.length ? rankings.map((ranking) => <div className="akasha-character-result" key={`${ranking.characterId}-${ranking.leaderboard}-${ranking.variant ?? ''}`}>
      <span>{ranking.leaderboard}{ranking.variant ? ` · ${ranking.variant}` : ''}</span>
      {ranking.ranking !== undefined && ranking.outOf !== undefined && <b>Posição {ranking.ranking.toLocaleString('pt-BR')} / {ranking.outOf.toLocaleString('pt-BR')}</b>}
      {ranking.topPercent !== undefined && <b>Top {new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(ranking.topPercent)}%</b>}
    </div>) : <p className="akasha-muted">{stale ? 'O último snapshot válido não contém ranking para este personagem.' : 'Sem classificação registrada para este personagem nesta consulta válida.'}</p>}
    {snapshot && <small className="akasha-timestamp">{stale ? 'Última resposta válida' : 'Consultado'} · {formatAkashaTime(snapshot.fetchedAt)}</small>}
  </div>
}

function AkashaRankingsPage({ cache, activeUid, characters, onRefresh, loading }: { cache?: AkashaCacheRecord; activeUid?: string; characters: ImportedAccountCharacter[]; onRefresh: () => void; loading: boolean }) {
  const { snapshot, stale } = visibleAkashaSnapshot(cache)
  const characterById = new Map(characters.filter((character) => /^\d+$/.test(character.id)).map((character) => [Number(character.id), character]))
  return <div className="page-content rankings-page">
    <div className="page-heading"><div><div className="eyebrow gold-text">SORRISU · FONTE EXTERNA OPCIONAL</div><h1>Rankings <em>Akasha</em></h1><p>Consulta pública independente; não altera dados Enka, HoYoLAB ou desejos.</p></div><button className="primary-button" type="button" onClick={onRefresh} disabled={!activeUid || loading}>{loading ? 'Consultando Akasha…' : 'Atualizar Akasha'}</button></div>
    {!activeUid && <article className="panel akasha-state-panel"><b>Selecione uma conta</b><p>O ranking é consultado por UID e armazenado separado para cada conta.</p></article>}
    {activeUid && <div className="akasha-query-meta"><span>UID ativo · {activeUid}</span>{cache?.lastAttemptAt && <span>Última tentativa · {formatAkashaTime(cache.lastAttemptAt)}</span>}{snapshot && <span>Última resposta válida · {formatAkashaTime(snapshot.fetchedAt)}</span>}</div>}
    {loading && <article className="panel akasha-state-panel" role="status"><b>Consultando a API pública do Akasha…</b><p>Esta consulta independente não participa do botão Atualizar Tudo.</p></article>}
    {cache && (cache.status === 'temporarily_unavailable' || cache.status === 'error') && <article className="panel akasha-state-panel akasha-warning" role="status"><b>{akashaFailureLabel(cache)}</b><p>{cache.message ?? 'Os dados Enka, HoYoLAB e o histórico de desejos permanecem disponíveis.'}{snapshot ? ' O último snapshot válido foi preservado e aparece marcado como desatualizado.' : ' Nenhum resultado real está disponível para exibir.'}</p></article>}
    {!cache && activeUid && !loading && <article className="panel akasha-state-panel"><b>Consulta ainda não realizada</b><p>Atualize manualmente para consultar a API pública. Rankings só serão exibidos após validar uma resposta real.</p></article>}
    {snapshot?.status === 'unranked' && !stale && <article className="panel akasha-state-panel"><b>Consulta válida · sem classificações</b><p>O Akasha respondeu sem cálculos classificados para este perfil.</p></article>}
    {snapshot?.rankings.length ? <div className="akasha-ranking-list">{snapshot.rankings.map((ranking) => {
      const character = characterById.get(ranking.characterId)
      const key = `${ranking.characterId}-${ranking.leaderboard}-${ranking.variant ?? ''}`
      return <article className="panel akasha-ranking-card" key={key}>
        <div className="akasha-ranking-avatar"><CharacterAvatar src={character?.avatarUrl} characterId={String(ranking.characterId)} element={character?.element} name={character?.name ?? `Personagem ${ranking.characterId}`} /></div>
        <div className="akasha-ranking-character"><b>{character?.name ?? `Personagem ${ranking.characterId}`}</b><small>ID {ranking.characterId} · {ranking.leaderboard}{ranking.variant ? ` · ${ranking.variant}` : ''}</small></div>
        {ranking.ranking !== undefined && ranking.outOf !== undefined && <div className="akasha-ranking-position"><span>POSIÇÃO</span><b>{ranking.ranking.toLocaleString('pt-BR')} / {ranking.outOf.toLocaleString('pt-BR')}</b></div>}
        {ranking.topPercent !== undefined ? <div className="akasha-ranking-top"><span>TOP % · API</span><b>{new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(ranking.topPercent)}%</b></div> : <div className="akasha-ranking-top"><span>TOP %</span><b>Não fornecido</b></div>}
      </article>
    })}</div> : null}
    {snapshot && <small className="akasha-attribution">Fonte · Akasha.cv · consulta pública GET · {formatAkashaTime(snapshot.fetchedAt)}</small>}
  </div>
}

function SectionPage({ section, accountState, wishState, onImport, akashaCache, activeUid, characters, onUpdateAkasha, akashaLoading }: { section: Section; accountState: DataState<ImportedAccount>; wishState: DataState<WishArchive>; onImport: () => void; akashaCache?: AkashaCacheRecord; activeUid?: string; characters: ImportedAccountCharacter[]; onUpdateAkasha: () => void; akashaLoading: boolean }) {
  if (section === 'Desejos' || section === 'Histórico') return <WishesSectionPage state={wishState} onImport={onImport} title={section} />
  if (section === 'Rankings') return <AkashaRankingsPage cache={akashaCache} activeUid={activeUid} characters={characters} onRefresh={onUpdateAkasha} loading={akashaLoading} />
  const hasAccount = isAccountAvailable(accountState)
  const message = hasAccount ? 'Os dados desta área dependem dos campos disponíveis na fonte importada.' : 'A conexão de conta HoYoLAB/Enka ainda não está configurada. Nenhum dado de perfil é presumido.'
  return <div className="section-empty-wrap"><article className="panel section-empty"><div className="empty-symbol" aria-hidden="true">◇</div><div className="eyebrow gold-text">SORRISU · ARQUIVO PESSOAL</div><h1>{section}</h1><p>{message}</p></article></div>
}

function WishesSectionPage({ state, onImport, title }: { state: DataState<WishArchive>; onImport: () => void; title: string }) {
  const [selectedCategory, setSelectedCategory] = useState('all')
  const archive = isWishArchive(state) ? state.data : undefined
  const bannerLabels: Record<string, string> = {
    'character-event': 'Personagem · Evento', standard: 'Padrão', 'weapon-event': 'Armas · Evento', beginners: 'Iniciante', chronicled: 'Crônica',
  }
  const tracks = archive ? analyzeWishTracks(archive.records) : []
  const categories = [...new Set(tracks.map((track) => track.category))]
  const records = archive ? sortWishHistory(archive.records).filter((record) => selectedCategory === 'all' || (record.banner || 'unclassified') === selectedCategory) : []
  const shownTracks = tracks.filter((track) => selectedCategory === 'all' || track.category === selectedCategory)
  const rarityTotals = shownTracks.reduce((totals, track) => {
    for (const [rarity, count] of Object.entries(track.rarityCounts)) totals[rarity] = (totals[rarity] ?? 0) + count
    return totals
  }, {} as Record<string, number>)
  return <div className="page-content wishes-page">
    <div className="page-heading"><div><div className="eyebrow gold-text">SORRISU · ARQUIVO PESSOAL</div><h1>{title}</h1><p>Histórico local importado de UIGF ou Paimon.moe, separado por UID.</p></div>
      <button className="primary-button" type="button" onClick={onImport} disabled={state.status === 'loading'}>＋ Importar arquivo</button></div>
    {state.status === 'loading' && <article className="panel wish-page-state" role="status"><b>{getWishSectionMessage(state)}</b><p>Ainda não houve gravação. A prévia será exibida antes da confirmação.</p></article>}
    {state.status === 'error' && <article className="panel wish-page-state wish-page-error" role="alert"><b>Não foi possível importar</b><p>{getWishSectionMessage(state)}</p></article>}
    {state.status === 'empty' && <article className="panel wish-page-state"><b>Nenhum desejo disponível</b><p>{getWishSectionMessage(state)}</p></article>}
    {state.status === 'disconnected' && <article className="panel wish-page-state"><b>Histórico ainda não importado</b><p>{getWishSectionMessage(state)}</p></article>}
    {archive && <>
      <div className="wish-page-summary">
        <article className="panel"><span>REGISTROS IMPORTADOS</span><b>{archive.records.length.toLocaleString('pt-BR')}</b></article>
        <article className="panel"><span>UID ASSOCIADO</span><b>{archive.uid ?? 'Indisponível'}</b></article>
        <article className="panel"><span>ORIGEM</span><b>{archive.provenance.sourceLabel}</b></article>
      </div>
      <p className="wish-page-source-line">{getWishSectionMessage(state)}</p>
      <section className="wish-analytics" aria-label="Estatísticas do histórico">
        <div className="wish-filter-row" role="group" aria-label="Filtrar desejos por categoria">
          <button type="button" className={selectedCategory === 'all' ? 'active' : ''} aria-pressed={selectedCategory === 'all'} onClick={() => setSelectedCategory('all')}>Todos</button>
          {categories.map((category) => <button type="button" key={category} className={selectedCategory === category ? 'active' : ''} aria-pressed={selectedCategory === category} onClick={() => setSelectedCategory(category)}>{bannerLabels[category] ?? `Categoria ${category}`}</button>)}
        </div>
        <div className="wish-track-grid">{shownTracks.map((track) => <article className="panel wish-track-card" key={track.key}>
          <h2>{bannerLabels[track.category] ?? `Categoria ${track.category}`} <small>código {track.code}</small></h2>
          <div className="wish-track-metrics"><span>Total<b>{track.total.toLocaleString('pt-BR')}</b></span><span>Pity 5★<b>{track.currentFiveStarPity ?? 'Indisponível'}</b></span><span>Pity 4★<b>{track.currentFourStarPity ?? 'Indisponível'}</b></span></div>
          <p className="wish-track-rarity">Raridades confirmadas: {Object.entries(track.rarityCounts).sort(([a], [b]) => Number(b) - Number(a)).map(([rarity, count]) => `${rarity}★ ${count}`).join(' · ') || 'Indisponível'}</p>
        </article>)}</div>
        <article className="panel wish-star-history"><h2>Itens 5★ e 4★ confirmados</h2><p>Raridade obtida do registro ou de correspondência exata no catálogo local. Desconhecidos permanecem sem classificação.</p>
          <div className="wish-star-columns">{([5, 4] as const).map((rarity) => {
            const matches = shownTracks.flatMap((track) => (rarity === 5 ? track.fiveStars : track.fourStars).map((record) => ({ record, track })))
            return <section key={rarity}><h3>{rarity} estrelas <span>{(rarityTotals[String(rarity)] ?? 0).toLocaleString('pt-BR')}</span></h3>{matches.slice(0, 12).map(({ record, track }) => <div className="wish-star-record" key={record.id}><b>{resolveWishItem(record).name}</b><span>{formatWishDate(record.time)}</span><small>{bannerLabels[track.category] ?? track.category} · código {track.code}</small></div>)}{matches.length > 12 && <small className="wish-more-note">Exibindo 12 de {matches.length}; todos estão no histórico abaixo.</small>}{matches.length === 0 && <small className="wish-more-note">Nenhuma raridade confirmada nesta categoria.</small>}</section>
          })}</div>
        </article>
      </section>
      <article className="panel wish-page-records wish-full-history"><h2>Histórico cronológico <small>{records.length.toLocaleString('pt-BR')} registros</small></h2>
        {records.length ? records.map((record) => {
          const item = resolveWishItem(record)
          return <div className={`wish-page-record ${item.rarity ? `rarity-${item.rarity}` : ''}`} key={record.id}><span className="wish-item-rarity" aria-label={item.rarity ? `${item.rarity} estrelas` : 'Raridade indisponível'}>{item.rarity ? `${item.rarity}★` : '—'}</span><b>{item.name}</b><time dateTime={record.time}>{formatWishDate(record.time)}</time><small>{record.banner ? bannerLabels[record.banner] ?? record.banner : 'Categoria indisponível'} · código {record.gachaType || 'indisponível'}{formatWishType(item.itemType) ? ` · ${formatWishType(item.itemType)}` : ''}</small></div>
        }) : <p className="wish-more-note">Nenhum registro nesta categoria.</p>}
      </article>
      <p className="wish-calculation-note">Pity: quantidade de desejos ordenados cronologicamente após o último item da raridade confirmada, separado por categoria e código bruto do banner. IDs e raridades sem fonte exata não são inferidos; sem dados suficientes, o resultado fica indisponível. Os códigos originais (inclusive 400) permanecem separados.</p>
    </>}
  </div>
}

function ConnectionsSettings({ uid, onUidChange, queryState, onQuery, onImportPreview, syncHistory, importedAccounts, wishState, workspace, bridgeState, updating, onAddGameAccount, onSelectGameAccount, onUpdateGameAccount, onRemoveGameAccount, onConnectBridge, onAssociateHoyolab, onExportWorkspace, onImportWorkspace }: {
  uid: string; onUidChange: (value: string) => void; queryState: DataState<EnkaPreview>; onQuery: () => void
  onImportPreview: () => void; syncHistory: SyncHistoryEntry[]; importedAccounts: ImportedAccount[]; wishState: DataState<WishArchive>
  workspace: AccountWorkspace; bridgeState: BridgeUiState; updating: boolean
  onAddGameAccount: (input: { uid: string; region: GameRegion; nickname: string }) => void
  onSelectGameAccount: (uid: string) => void
  onUpdateGameAccount: (uid: string, patch: { nickname?: string; region?: GameRegion }) => void
  onRemoveGameAccount: (uid: string) => void
  onConnectBridge: () => void
  onAssociateHoyolab: (uid: string, accountKey: string) => void
  onExportWorkspace: () => void
  onImportWorkspace: (file: File) => void
}) {
  const preview = queryState.status === 'connected' || queryState.status === 'partial' ? queryState.data : undefined
  const importedEnkaCount = importedAccounts.filter((account) => account.provenance.source === 'enka').length
  const activeImportedEnka = [...importedAccounts].reverse().find((account) => account.provenance.source === 'enka' && account.uid === workspace.activeUid)
  const activeGameAccount = workspace.accounts.find((account) => account.uid === workspace.activeUid)
  const hoyolabAssociation = bridgeState.status === 'connected' && activeGameAccount?.hoyolabAccountKey
    ? bridgeState.accounts.find((account) => account.accountKey === activeGameAccount.hoyolabAccountKey)
    : undefined
  return <div className="page-content settings-page">
    <div className="page-heading"><div><div className="eyebrow gold-text">FONTES DE DADOS · PRIVACIDADE LOCAL</div><h1>Configurações <em>/ Conexões</em></h1><p>Consulte uma fonte, revise a prévia e confirme antes de importar.</p></div></div>
    <AccountWorkspaceManager accounts={workspace.accounts} activeUid={workspace.activeUid} bridgeState={bridgeState} busy={updating} onSelect={onSelectGameAccount} onAdd={onAddGameAccount} onUpdate={onUpdateGameAccount} onRemove={onRemoveGameAccount} onConnectBridge={onConnectBridge} onAssociateBridge={onAssociateHoyolab} onExport={onExportWorkspace} onImportBackup={onImportWorkspace} />
    <section className="source-status-grid" aria-label="Estado das fontes de dados">
      <div className="panel source-status-card"><span>PERFIL LOCAL</span><b>Ativo neste navegador</b><small>Dados importados ficam no armazenamento local.</small></div>
      <div className="panel source-status-card"><span>SHOWCASE ENKA</span><b>{activeImportedEnka ? `Importado · UID ${activeImportedEnka.uid ?? 'indisponível'}` : 'Não importado'}</b><small>{activeImportedEnka ? 'Dados públicos parciais do showcase.' : 'A consulta não autentica a conta HoYoverse.'}</small></div>
      <div className="panel source-status-card"><span>HOYOLAB / LOCAL BRIDGE</span><b>{activeGameAccount?.hoyolabAccountKey ? hoyolabAssociation?.credentialExists ? 'Associada · sessão local disponível' : 'Associação local não verificada' : 'Não associado'}</b><small>Consulta autenticada ocorre somente no Bridge local após ação explícita.</small></div>
      <div className="panel source-status-card"><span>HISTÓRICO DE DESEJOS</span><b>{isWishArchive(wishState) ? `${wishState.data.records.length.toLocaleString('pt-BR')} registros` : 'Não importado'}</b><small>{isWishArchive(wishState) ? `Fonte separada · ${wishState.provenance.sourceLabel}` : 'Importação UIGF ou Paimon.moe independente do showcase.'}</small></div>
    </section>
    <section className="connection-layout">
      <article className="panel integration-card">
        <PanelTitle icon="◉">Enka.Network · Showcase público</PanelTitle>
        <div className="integration-body">
          <p>Use o UID público do jogo. O SORRISU não pede senha HoYoverse nem cookies.</p>
          <form className="uid-form" onSubmit={(event) => { event.preventDefault(); onQuery() }}>
            <label htmlFor="enka-uid">UID Genshin Impact</label>
            <div><input id="enka-uid" value={uid} onChange={(event) => onUidChange(event.target.value.replace(/\D/g, '').slice(0, 9))} placeholder="9 dígitos" inputMode="numeric" autoComplete="off" maxLength={9} /><button className="primary-button" type="submit" disabled={queryState.status === 'loading' || uid.length !== 9}>{queryState.status === 'loading' ? 'Consultando…' : 'Consultar'}</button></div>
          </form>
          {queryState.status === 'error' && <div className="connection-message error-message" role="alert">{queryState.message}</div>}
          {queryState.status === 'loading' && <div className="connection-message" role="status">Consultando o showcase público no Enka.Network…</div>}
          {preview && <div className="enka-preview">
            <div className="preview-heading"><div><span className="eyebrow">PRÉVIA · NÃO IMPORTADA AINDA</span><h2>{preview.account.nickname ?? (preview.account.profileUnavailable ? 'Perfil parcialmente indisponível' : `Conta ${preview.account.uid}`)}</h2><small>UID {preview.account.uid} · {preview.account.characters.length} personagem(ns) no showcase</small></div><span className="preview-origin">FONTE · ENKA.NETWORK</span></div>
            {Boolean(preview.account.unmappedCharacters?.length) && <details className="unmapped-diagnostics"><summary>{preview.account.unmappedCharacters?.length} ID(s) do showcase não reconhecidos · payload preservado</summary><pre>{JSON.stringify(preview.account.unmappedCharacters, null, 2)}</pre></details>}
            {preview.account.characters.length ? <div className="preview-characters">{preview.account.characters.map((character) => <div className="preview-character" key={character.id}><div className="preview-character-art"><CharacterAvatar src={character.avatarUrl} characterId={character.id} element={character.element} name={character.name} title={character.assetSources?.avatar} /></div><div><b>{character.name}</b><span>{character.level !== undefined ? `Nv. ${character.level}` : 'Nível não fornecido'}{character.element ? ` · ${character.element}` : ''}</span><small>{character.weapon ? character.weapon.name : 'Arma não identificada'} · {character.artifacts?.length ?? 0} artefato(s)</small></div></div>)}</div> : <div className="connection-message">A consulta retornou perfil, mas nenhum personagem detalhado no showcase.</div>}
            <div className="preview-footer"><span>{preview.servedFromCache ? 'Resposta em cache local' : 'Resposta consultada agora'} · TTL restante: {preview.ttlSeconds}s</span><button className="primary-button" type="button" onClick={onImportPreview}>Importar estes dados</button></div>
          </div>}
          {queryState.status === 'disconnected' && <div className="connection-empty">A prévia só aparecerá depois de uma consulta válida. Nenhum personagem é carregado por padrão.</div>}
        </div>
      </article>
      <aside className="panel sync-card"><PanelTitle icon="◷">Histórico de sincronização</PanelTitle>
        {syncHistory.length ? <div className="sync-list">{syncHistory.map((entry, index) => <div className="sync-entry" key={`${entry.uid}-${entry.at}-${index}`}><span className={`sync-state ${entry.outcome}`} /><div><b>UID {entry.uid}</b><small>{new Date(entry.at).toLocaleString('pt-BR')} · {entry.outcome === 'imported' ? 'Importado' : entry.outcome === 'consulted' ? 'Consultado' : 'Falha'}</small>{entry.message && <small className="sync-error-text">{entry.message}</small>}</div>{entry.characters !== undefined && <strong>{entry.characters} personagens</strong>}</div>)}</div> : <EmptyPanelState title="Nenhuma sincronização" detail="Consultas e importações confirmadas neste navegador aparecerão aqui." />}
        <div className="sync-local-note">HISTÓRICO LOCAL · {importedEnkaCount} UID(s) Enka importado(s)</div>
      </aside>
    </section>
    <div className="connection-catalog-note">Metadados base: Enka e suplemento comunitário Genshin-DB. Ícones de equipamento vêm dos IDs presentes no payload Enka. Arte de personagem indisponível no catálogo aparece como pendente. Nenhuma imagem é gerada por IA.</div>
  </div>
}

export default App
