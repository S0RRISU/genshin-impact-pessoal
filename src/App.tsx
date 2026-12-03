import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AnimationEvent as ReactAnimationEvent, ChangeEvent, CSSProperties, ReactNode, SetStateAction, TransitionEvent as ReactTransitionEvent } from 'react'
import type { DataState, ImportedAccount, ImportedAccountCharacter, WishArchive } from './data/accountData'
import type { AkashaCacheRecord } from './data/akashaData'
import { addGameAccount, emptyWorkspace, MAX_GAME_ACCOUNTS, recordSourceState, removeGameAccount, saveAkashaCache, saveAkashaCacheForActiveUid, saveEnkaData, saveHoyolabData, saveWishes, selectActiveUid, updateGameAccount } from './data/accountWorkspace'
import type { AccountWorkspace, GameRegion, SourceName, UidAccountData } from './data/accountWorkspace'
import { getCharacterAssets, getElementColors, getRegionBackground, getRegionalOverlay, getTeyvatBackground } from './data/themeConfig'
import { formatAttribute, resolveSelectedCharacter } from './data/overviewPresentation'
import { characterGalleryOrigin } from './data/characterGallery'
import { formatExploration, getCurrentAbyss, mergeAccountCharacters, normalizeExplorations } from './data/accountPresentation'
import type { AbyssSeason, CharacterCatalogEntry, ExplorationEntry } from './data/accountPresentation'
import { parseWishArchive } from './data/uigf'
import { analyzeWishTracks, formatWishDate, formatWishType, resolveWishItem, sortWishHistory } from './data/wishAnalytics'
import { imageSourceIsAvailable } from './data/avatarPresentation'
import { fetchEnkaPreview } from './services/enkaService'
import type { EnkaPreview } from './services/enkaService'
import { AccountWorkspaceManager } from './components/AccountWorkspaceManager'
import { WishImportPreviewDialog } from './components/WishImportPreviewDialog'
import { CloudAccountPanel } from './components/CloudAccountPanel'
import { supabase } from './lib/supabaseClient'
import { AppShell } from './components/AppShell'
import type { AppSection } from './components/AppShell'
import { TeyvatNexusHome } from './components/TeyvatNexusHome'
import { AkashaBuildCard } from './components/AkashaBuildCard'
import { CharactersGallery } from './components/CharactersGallery'
import { CharacterDetailSheet } from './components/CharacterDetailSheet'
import { ContextualToolLauncher } from './components/ContextualToolLauncher'
import { useBuildHistory } from './hooks/useBuildHistory'
import { useCloudHydration } from './hooks/useCloudHydration'
import { persistEnkaSnapshotToSupabase } from './services/enkaCloudSyncService'
import { buildWishImportPreview } from './data/wishImportPreview'
import type { WishImportPreview } from './data/wishImportPreview'
import { getWishSectionMessage } from './data/wishPresentation'
import { akashaCalculationsUrl, akashaCompetitiveTier, akashaFetchStatusLabel, akashaProfileUrl, akashaTopOneProgress, akashaTopPercent, findCharacterRankings, importAkashaSnapshotFromJson, queryAkasha, sortAkashaRankings, visibleAkashaSnapshot } from './services/akashaService'
import { persistAkashaSnapshotToSupabase } from './services/akashaImportPersistence'
import { persistAkashaCacheRecord } from './services/akashaImportPersistence'
import { fetchCharacterAssetMetadata } from './services/characterAssetCatalog'
import { extractData2WishUrl } from './data/data2WishUrl'
import { parseUigfSpreadsheet } from './data/uigfSpreadsheet'
import { importWishUrlFromSupabaseFunction, loadWishArchiveFromSupabase, mergeCloudWishArchive, saveWishArchiveToSupabase } from './services/wishCloudService'
import { WishImportSources } from './components/WishImportSources'
import { useSupabaseAuth } from './hooks/useSupabaseAuth'
import './App.css'

type Section = AppSection
const navigation: { label: Section; icon: string }[] = [
  { label: 'Visão Geral', icon: '⌂' }, { label: 'Personagens', icon: '♙' },
  { label: 'Armas', icon: '⚔' }, { label: 'Artefatos', icon: '❖' }, { label: 'Rankings', icon: '♜' },
  { label: 'Desejos', icon: '✧' }, { label: 'Histórico', icon: '◷' }, { label: 'Exploração', icon: '⌖' },
  { label: 'Equipe', icon: '♧' }, { label: 'Central de Ferramentas', icon: '✣' }, { label: 'Minha Jornada', icon: '➤' }, { label: 'Configurações', icon: '⚙' },
]


const sectionSlugs = ['inicio', 'personagens', 'armas', 'artefatos', 'rankings', 'desejos', 'historico', 'exploracao', 'equipe', 'central-de-ferramentas', 'minha-jornada', 'configuracoes']

function sectionSlug(section: Section): string {
  const index = navigation.findIndex((item) => item.label === section)
  return sectionSlugs[index] ?? sectionSlugs[0]
}

function sectionFromHash(hash: string): Section {
  let slug = hash.replace(/^#/, '').toLocaleLowerCase('pt-BR')
  try { slug = decodeURIComponent(slug) } catch { /* malformed fragment falls back to overview */ }
  const index = sectionSlugs.indexOf(slug)
  return navigation[index]?.label ?? navigation[0].label
}

const statLabels: Record<string, string> = {
  maxHp: 'Vida Máxima', attack: 'ATQ', defense: 'DEF', elementalMastery: 'Proficiência Elemental',
  critRate: 'Taxa Crítica', critDmg: 'Dano Crítico', energyRecharge: 'Recarga de Energia',
  hydroBonus: 'Bônus Hydro', pyroBonus: 'Bônus Pyro', electroBonus: 'Bônus Electro',
  cryoBonus: 'Bônus Cryo', anemoBonus: 'Bônus Anemo', geoBonus: 'Bônus Geo', dendroBonus: 'Bônus Dendro',
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isAccountAvailable(state: DataState<ImportedAccount>): state is Extract<DataState<ImportedAccount>, { data: ImportedAccount }> {
  return state.status === 'connected' || state.status === 'partial'
}

function App() {
  const [section, setSection] = useState<Section>(() => sectionFromHash(window.location.hash))
  const [routePhase, setRoutePhase] = useState<'idle' | 'exiting' | 'entering'>('idle')
  const cloudAuth = useSupabaseAuth()
  const cloudUserId = cloudAuth.user?.id
  const [workspaceEntry, setWorkspaceEntry] = useState<{ userId?: string; workspace: AccountWorkspace }>({ workspace: emptyWorkspace() })
  const workspaceUserId = workspaceEntry.userId
  const emptyUserWorkspace = useMemo(() => emptyWorkspace(), [])
  const workspace = workspaceUserId === cloudUserId ? workspaceEntry.workspace : emptyUserWorkspace
  const setWorkspace = useCallback((update: SetStateAction<AccountWorkspace>) => {
    if (!cloudUserId) return
    setWorkspaceEntry((current) => {
      const base = current.userId === cloudUserId ? current.workspace : emptyWorkspace()
      return { userId: cloudUserId, workspace: typeof update === 'function' ? update(base) : update }
    })
  }, [cloudUserId])
  const workspaceRef = useRef(workspace)
  useEffect(() => {
    workspaceRef.current = workspace
  }, [workspace])
  const [characterCatalog, setCharacterCatalog] = useState<Record<string, CharacterCatalogEntry>>({})
  const [enkaQueryEntry, setEnkaQueryEntry] = useState<{ userId?: string; state: DataState<EnkaPreview> }>({ state: { status: 'disconnected' } })
  const enkaQueryState = enkaQueryEntry.userId === cloudUserId ? enkaQueryEntry.state : { status: 'disconnected' as const }
  const setEnkaQueryState = (state: DataState<EnkaPreview>) => setEnkaQueryEntry({ userId: cloudUserId, state })
  const [wishStateEntry, setWishStateEntry] = useState<{ context: string; state: DataState<WishArchive> }>({ context: '', state: { status: 'disconnected' } })
  const wishContext = `${cloudUserId ?? ''}:${workspace.activeUid ?? ''}`
  const activeWishArchive = workspace.activeUid ? workspace.dataByUid[workspace.activeUid]?.wishes : undefined
  const persistedWishState = useMemo<DataState<WishArchive>>(() => activeWishArchive
    ? activeWishArchive.records.length ? { status: 'connected', data: activeWishArchive, provenance: activeWishArchive.provenance } : { status: 'empty' }
    : { status: 'disconnected' }, [activeWishArchive])
  const wishState = wishStateEntry.context === wishContext
    && (wishStateEntry.state.status === 'loading' || wishStateEntry.state.status === 'error')
    ? wishStateEntry.state
    : persistedWishState
  const setWishState = useCallback((update: SetStateAction<DataState<WishArchive>>) => {
    setWishStateEntry((current) => {
      const base = current.context === wishContext ? current.state : persistedWishState
      return { context: wishContext, state: typeof update === 'function' ? update(base) : update }
    })
  }, [wishContext, persistedWishState])
  const [wishImportPreview, setWishImportPreview] = useState<WishImportPreview | null>(null)
  const [wishCloudNotice, setWishCloudNotice] = useState('')
  const [search, setSearch] = useState('')
  const characterContext = `${cloudUserId ?? ''}:${workspace.activeUid ?? ''}`
  const [characterSelection, setCharacterSelection] = useState<{ context: string; characterId: string | null; mode: 'gallery' | 'detail' }>({ context: '', characterId: null, mode: 'gallery' })
  const selectedCharacterId = characterSelection.context === characterContext ? characterSelection.characterId : null
  const characterPageMode = characterSelection.context === characterContext ? characterSelection.mode : 'gallery'
  const setSelectedCharacterId = useCallback((characterId: string | null) => setCharacterSelection((current) => ({
    context: characterContext,
    characterId,
    mode: current.context === characterContext ? current.mode : 'gallery',
  })), [characterContext])
  const setCharacterPageMode = useCallback((mode: 'gallery' | 'detail') => setCharacterSelection((current) => ({
    context: characterContext,
    characterId: current.context === characterContext ? current.characterId : null,
    mode,
  })), [characterContext])
  const [characterPageOrigin, setCharacterPageOrigin] = useState<'Visão Geral' | 'Personagens'>('Personagens')
  const [toast, setToast] = useState('')
  const [akashaBusyUid, setAkashaBusyUid] = useState<string>()
  const akashaRequest = useRef<{ uid: string; controller: AbortController } | undefined>(undefined)
  const enkaAutoSync = useRef('')
  const akashaAutoSync = useRef('')
  const fileInput = useRef<HTMLInputElement>(null)
  const requestedCharacterAssets = useRef(new Set<string>())
  const pendingSection = useRef<Section | null>(null)
  const results = useMemo(() => navigation.filter(({ label }) => label.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR'))), [search])
  const activeUid = workspace.activeUid
  const handleCloudHydration = useCallback((userId: string, cloudWorkspace: AccountWorkspace) => {
    if (userId !== cloudUserId) return
    setWorkspace(cloudWorkspace)
  }, [cloudUserId, setWorkspace])
  const cloudHydration = useCloudHydration(cloudUserId, handleCloudHydration)
  const buildHistory = useBuildHistory(activeUid, cloudUserId)
  const captureBuildHistory = buildHistory.capture
  const activeData: UidAccountData | undefined = activeUid ? workspace.dataByUid[activeUid] : undefined
  const akashaCache = activeData?.akasha
  const enkaAccount = activeData?.enka
  const hoyolabSnapshot = activeData?.hoyolab
  const accountRecord = workspace.accounts.find((account) => account.uid === activeUid)
  const characters = useMemo(() => activeUid ? mergeAccountCharacters(hoyolabSnapshot?.data.characters, enkaAccount?.characters, activeUid, hoyolabSnapshot?.provenance, characterCatalog) : [], [activeUid, hoyolabSnapshot?.data, hoyolabSnapshot?.provenance, enkaAccount, characterCatalog])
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
    enkaAutoSync.current = ''
    akashaAutoSync.current = ''
  }, [cloudUserId])

  useEffect(() => {
    const request = akashaRequest.current
    if (request && request.uid !== activeUid) request.controller.abort()
    return () => {
      const pending = akashaRequest.current
      if (pending && pending.uid === activeUid) pending.controller.abort()
    }
  }, [activeUid, cloudUserId])

  useEffect(() => {
    if (!activeUid || !cloudUserId || workspaceUserId !== cloudUserId || !supabase) return
    let active = true
    const localArchive = workspaceRef.current.dataByUid[activeUid]?.wishes
    if (!localArchive?.records.length) setWishState({ status: 'loading' })
    void loadWishArchiveFromSupabase(activeUid).then((cloudArchive) => {
      if (!active || !cloudArchive) return
      setWorkspace((current) => saveWishes(current, activeUid, mergeCloudWishArchive(current.dataByUid[activeUid]?.wishes, cloudArchive, activeUid)))
      setWishCloudNotice('Histórico Supabase carregado sob RLS e combinado com os registros desta sessão.')
    }).catch((error: unknown) => {
      if (!active) return
      if (!localArchive?.records.length) setWishState({ status: 'disconnected' })
      setWishCloudNotice(error instanceof Error ? error.message : 'Não foi possível consultar os desejos da nuvem.')
    }).finally(() => {
      if (!active) return
      setWishState((current) => current.status === 'loading' ? { status: 'disconnected' } : current)
    })
    return () => { active = false }
  // Key the read only to auth identity and active UID; local workspace writes must not trigger another cloud read.
  }, [activeUid, cloudUserId, setWishState, setWorkspace, workspaceUserId])


  useEffect(() => {
    const syncSectionFromUrl = () => {
      setSection(sectionFromHash(window.location.hash))
      setRoutePhase('idle')
      pendingSection.current = null
      setCharacterPageMode('gallery')
    }
    window.addEventListener('popstate', syncSectionFromUrl)
    window.addEventListener('hashchange', syncSectionFromUrl)
    return () => {
      window.removeEventListener('popstate', syncSectionFromUrl)
      window.removeEventListener('hashchange', syncSectionFromUrl)
    }
  }, [setCharacterPageMode])

  function navigateToSection(target: Section, preserveCharacterPage = false) {
    if (!preserveCharacterPage) {
      setCharacterPageMode('gallery')
      if (target === 'Personagens') setCharacterPageOrigin('Personagens')
    }
    const nextHash = `#${sectionSlug(target)}`
    if (window.location.hash !== nextHash) window.history.pushState(null, '', nextHash)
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

  function openSelectedCharacter(id?: string) {
    const characterId = id ?? selectedCharacter?.id
    if (!characterId) return navigateToSection('Personagens')
    setSelectedCharacterId(characterId)
    setCharacterPageOrigin('Visão Geral')
    setCharacterPageMode('detail')
    navigateToSection('Personagens', true)
  }

  function openCharacterFromGallery(id: string) {
    setSelectedCharacterId(id)
    setCharacterPageOrigin('Personagens')
    setCharacterPageMode('detail')
  }

  function closeCharacterDetail() {
    setCharacterPageMode('gallery')
    if (characterPageOrigin === 'Visão Geral') navigateToSection('Visão Geral')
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
    let active = true
    void Promise.all([
      fetch('/data/characters/catalog.json'),
      fetch('/data/enka/characters.json'),
    ]).then(async ([supplementalResponse, gameResponse]) => {
      if (!supplementalResponse.ok || !gameResponse.ok) return undefined
      return Promise.all([supplementalResponse.json() as Promise<unknown>, gameResponse.json() as Promise<unknown>])
    }).then((catalogs) => {
      if (!active || !catalogs || !isRecord(catalogs[0]) || !isRecord(catalogs[0].characters) || !isRecord(catalogs[1])) return
      const supplemental = catalogs[0].characters
      const gameCatalog = catalogs[1]
      const merged: Record<string, CharacterCatalogEntry> = {}
      for (const id of new Set([...Object.keys(gameCatalog), ...Object.keys(supplemental)])) {
        const game = isRecord(gameCatalog[id]) ? gameCatalog[id] : {}
        const extra = isRecord(supplemental[id]) ? supplemental[id] : {}
        const sideIconName = typeof extra.sideIconName === 'string' ? extra.sideIconName : typeof game.SideIconName === 'string' ? game.SideIconName : undefined
        merged[id] = {
          ...extra,
          ...(typeof game.Element === 'string' ? { element: game.Element } : {}),
          ...(sideIconName ? { sideIconName } : {}),
        } as CharacterCatalogEntry
      }
      setCharacterCatalog(merged)
    }).catch(() => { /* keep source-provided names and element values if local metadata is unavailable */ })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!Object.keys(characterCatalog).length || characters.length === 0) return
    let active = true
    const missing = characters.filter((character) => {
      const entry = characterCatalog[character.id]
      const hasPortrait = Boolean(entry?.portraitIconName || entry?.sideIconName || entry?.SideIconName)
      const hasSplash = Boolean(entry?.splashIconName || entry?.sideIconName || entry?.SideIconName)
      return (!hasPortrait || !hasSplash) && !requestedCharacterAssets.current.has(character.id)
    })
    if (missing.length === 0) return
    const controller = new AbortController()
    for (const character of missing) requestedCharacterAssets.current.add(character.id)
    void Promise.all(missing.map(async (character) => {
      try {
        const assets = await fetchCharacterAssetMetadata(character.id, character.name, controller.signal)
        return assets ? { id: character.id, assets } : undefined
      } catch { /* Optional public metadata: keep the existing catalog or pending-asset state. */ }
      return undefined
    })).then((resolved) => {
      if (!active) return
      const matches = resolved.filter((entry): entry is { id: string; assets: Partial<CharacterCatalogEntry> } => entry !== undefined)
      if (!matches.length) return
      setCharacterCatalog((current) => matches.reduce((next, entry) => ({ ...next, [entry.id]: { ...next[entry.id], ...entry.assets } }), current))
    })
    return () => { active = false; controller.abort() }
  }, [characterCatalog, characters])

  const notify = useCallback((message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(''), 3200)
  }, [])

  function openImport() { setWishCloudNotice(''); fileInput.current?.click() }

  async function queryEnka(requestedUid: string): Promise<EnkaPreview | undefined> {
    if (!/^\d{9}$/.test(requestedUid)) return undefined
    setEnkaQueryState({ status: 'loading' })
    try {
      const preview = await fetchEnkaPreview(requestedUid)
      setEnkaQueryState({ status: 'connected', data: preview, provenance: preview.account.provenance })
      return preview
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Falha ao consultar o Enka.Network.'
      setEnkaQueryState({ status: 'error', message })
      return undefined
    }
  }

  async function addGameProfile(input: { uid: string; region: GameRegion }) {
    if (!supabase || !cloudUserId || workspaceUserId !== cloudUserId || !cloudAuth.session?.access_token) {
      throw new Error('Entre na conta TEYVAT NEXUS antes de conectar um UID.')
    }
    const { data: authData, error: authError } = await supabase.auth.getUser()
    if (authError || authData.user?.id !== cloudUserId) throw new Error('A sessão Supabase mudou. Entre novamente antes de conectar o UID.')
    const [savedResult, accountsResult] = await Promise.all([
      supabase.from('game_accounts').select('nickname,adventure_rank').eq('user_id', cloudUserId).eq('genshin_uid', input.uid).maybeSingle(),
      supabase.from('game_accounts').select('genshin_uid,is_primary').eq('user_id', cloudUserId),
    ])
    if (savedResult.error || accountsResult.error || !accountsResult.data) throw new Error('Não foi possível verificar as contas de jogo na nuvem.')
    const saved = savedResult.data
    const existingAccounts = accountsResult.data
    const existingAccount = existingAccounts.find((account) => account.genshin_uid === input.uid)
    if (!existingAccount && existingAccounts.length >= MAX_GAME_ACCOUNTS) throw new Error(`O limite de ${MAX_GAME_ACCOUNTS} contas por login foi atingido.`)
    const primaryUid = existingAccounts.find((account) => account.is_primary)?.genshin_uid
    const preview = await queryEnka(input.uid)
    const at = new Date().toISOString()
    const nickname = preview?.account.nickname?.trim()
    const rank = preview?.account.adventureRank
    const serverRegion = ({ America: 'os_usa', Europe: 'os_euro', Asia: 'os_asia', China: 'os_cht', TW_HK_MO: 'os_cht' } as Record<GameRegion, string>)[input.region]
    const { data: savedAccount, error: accountError } = await supabase.from('game_accounts').upsert({
      user_id: cloudUserId,
      genshin_uid: input.uid,
      server_region: serverRegion,
      nickname: nickname || saved?.nickname || null,
      adventure_rank: rank ?? saved?.adventure_rank ?? null,
      is_primary: existingAccount?.is_primary ?? false,
    }, { onConflict: 'user_id,genshin_uid' }).select('id').single()
    if (accountError || !savedAccount) {
      if (accountError?.message.includes('game_account_limit_reached')) throw new Error(`O limite de ${MAX_GAME_ACCOUNTS} contas por login foi atingido.`)
      throw new Error('A conta de jogo não pôde ser salva no Supabase.')
    }

    if (!primaryUid) {
      try {
        const { data: primarySaved, error: primaryError } = await supabase.rpc('set_primary_game_account', { p_game_account_id: savedAccount.id })
        if (primaryError || !primarySaved) throw new Error('A conta principal não foi atualizada.')
      } catch {
        notify('UID salvo na nuvem, mas não foi possível definir a conta principal. Selecione-o novamente nas configurações.')
      }
    }

    setWorkspace((current) => {
      let next = current
      if (!next.accounts.some((item) => item.uid === input.uid)) {
        next = addGameAccount(next, { uid: input.uid, region: input.region, ...(nickname ? { nickname } : {}), ...(rank !== undefined ? { adventureRank: rank } : {}) }, at, savedAccount.id)
      } else {
        next = updateGameAccount(next, input.uid, { region: input.region, ...(nickname ? { nickname } : {}), ...(rank !== undefined ? { adventureRank: rank } : {}) })
        next = { ...next, accounts: next.accounts.map((account) => account.uid === input.uid ? { ...account, id: savedAccount.id } : account) }
      }
      const targetPrimaryUid = primaryUid ?? input.uid
      if (next.accounts.some((item) => item.uid === targetPrimaryUid)) next = selectActiveUid(next, targetPrimaryUid)
      setSelectedCharacterId(null)
      setCharacterPageMode('gallery')
      return recordSourceState(next, input.uid, 'enka', preview ? 'success' : 'pending', preview?.fetchedAt ?? at, preview ? undefined : 'Aguardando disponibilidade do perfil público Enka.')
    })
    setSelectedCharacterId(null)
    if (preview) {
      try {
        if (!await persistEnkaSnapshotToSupabase(input.uid, preview)) throw new Error('Conta não encontrada no Supabase para salvar o showcase.')
        setWorkspace((current) => saveEnkaData(current, input.uid, preview.account, preview.fetchedAt))
      } catch {
        notify('UID conectado e salvo na nuvem, mas o showcase Enka não pôde ser sincronizado nesta tentativa.')
        return
      }
    }
    notify(`UID conectado${nickname ? `: ${nickname}` : ''}${rank !== undefined ? ` - AR ${rank}` : ''}. Dados salvos no Supabase.`)
  }

  function prepareWishArchive(archive: WishArchive) {
    const targetData = archive.uid ? workspace.dataByUid[archive.uid] : activeUid ? workspace.dataByUid[activeUid] : undefined
    const preview = buildWishImportPreview(archive, {
      activeUid,
      registeredUids: workspace.accounts.map((account) => account.uid),
      existing: targetData?.wishes,
    })
    setWishImportPreview(preview)
    const currentArchive = activeUid ? workspace.dataByUid[activeUid]?.wishes : undefined
    setWishState(currentArchive ? currentArchive.records.length ? { status: 'connected', data: currentArchive, provenance: currentArchive.provenance } : { status: 'empty' } : { status: 'disconnected' })
  }

  function finishWishLoading() {
    setWishState((current) => {
      if (current.status !== 'loading') return current
      const currentUid = workspaceRef.current.activeUid
      const archive = currentUid ? workspaceRef.current.dataByUid[currentUid]?.wishes : undefined
      return archive ? archive.records.length ? { status: 'connected', data: archive, provenance: archive.provenance } : { status: 'empty' } : { status: 'disconnected' }
    })
  }

  async function importWishFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setWishState({ status: 'loading' })
    try {
      const archive = file.name.toLowerCase().endsWith('.xlsx')
        ? parseWishArchive(JSON.stringify(await parseUigfSpreadsheet(await file.arrayBuffer())), file.name)
        : parseWishArchive(await file.text(), file.name)
      prepareWishArchive(archive)
    } catch (error) {
      setWishState({ status: 'error', message: error instanceof Error ? error.message : 'Não foi possível ler este arquivo.' })
    } finally {
      finishWishLoading()
    }
  }

  async function importTemporaryWishUrl(url: string) {
    if (!activeUid || !cloudAuth.session?.access_token) {
      setWishState({ status: 'error', message: 'Entre na conta TEYVAT NEXUS e selecione um UID para consultar uma URL temporária.' })
      return
    }
    setWishState({ status: 'loading' }); setWishCloudNotice('')
    try {
      const result = await importWishUrlFromSupabaseFunction({ uid: activeUid, url, accessToken: cloudAuth.session.access_token })
      if (!result.complete) {
        const partialReasons: Record<string, string> = {
          ERR_WISH_AUTHKEY_EXPIRED: 'A URL temporária expirou durante a paginação. Gere um link novo.',
          ERR_WISH_RATE_LIMIT: 'A HoYoverse limitou a paginação. Aguarde antes de tentar novamente.',
          ERR_WISH_INVALID_PARAMS: 'A HoYoverse rejeitou os parâmetros durante a paginação. Gere um link novo.',
          ERR_WISH_TIMEOUT: 'A consulta excedeu o tempo limite durante a paginação.',
          upstream_auth: 'A sessão temporária expirou durante a paginação.',
          upstream_rate_limited: 'A HoYoverse limitou a paginação.',
          upstream_unavailable: 'A HoYoverse ficou indisponível durante a paginação.',
          too_many_pages: 'O limite seguro de páginas foi alcançado.',
        }
        const reason = partialReasons[result.warningCode ?? ''] ?? 'A consulta foi interrompida antes da conclusão.'
        result.archive.warnings = [...(result.archive.warnings ?? []), `A consulta retornou ${result.fetchedCount} registro(s), mas não completou: ${reason} Confira a prévia e consulte novamente para completar o histórico.`]
      }
      prepareWishArchive(result.archive)
    } catch (error) {
      setWishState({ status: 'error', message: error instanceof Error ? error.message : 'A consulta temporária não foi concluída.' })
    } finally {
      finishWishLoading()
    }
  }

  async function importWishData2(file: File) {
    setWishState({ status: 'loading' }); setWishCloudNotice('')
    try {
      const temporaryUrl = extractData2WishUrl(await file.arrayBuffer())
      await importTemporaryWishUrl(temporaryUrl)
    } catch (error) {
      setWishState({ status: 'error', message: error instanceof Error ? error.message : 'Não foi possível ler o cache local.' })
    } finally {
      finishWishLoading()
    }
  }

  function cancelWishImport() {
    setWishImportPreview(null)
    const archive = activeUid ? workspace.dataByUid[activeUid]?.wishes : undefined
    setWishState(archive ? archive.records.length ? { status: 'connected', data: archive, provenance: archive.provenance } : { status: 'empty' } : { status: 'disconnected' })
  }

  async function confirmWishImport() {
    const preview = wishImportPreview
    if (!preview) return
    setWishImportPreview(null)
    if (!supabase || !cloudAuth.session?.access_token || !cloudUserId || workspaceUserId !== cloudUserId) {
      setWishState({ status: 'error', message: 'Entre na conta TEYVAT NEXUS para salvar desejos no Supabase. Nenhum registro foi alterado.' })
      return
    }
    if (!workspace.accounts.some((account) => account.uid === preview.uid)) {
      setWishState({ status: 'error', message: 'A conta associada à prévia não está mais cadastrada. Nenhum registro foi salvo.' })
      return
    }
    try {
      const result = await saveWishArchiveToSupabase(preview.uid, preview.archive)
      const next = saveWishes(workspace, preview.uid, preview.archive)
      const saved = next.dataByUid[preview.uid]?.wishes
      setWorkspace(next)
      if (preview.uid === activeUid && saved) setWishState(saved.records.length ? { status: 'connected', data: saved, provenance: saved.provenance } : { status: 'empty' })
      const skippedMessage = result.skipped ? ` ${result.skipped} registro(s) sem ID UIGF original não foram enviados.` : ''
      setWishCloudNotice(`${result.added} novo(s) desejo(s) enviados à nuvem; ${result.existing} já existiam.${skippedMessage}`)
      notify(`Importação sincronizada com o Supabase: ${result.added} desejos novos.`)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Não foi possível salvar os desejos.'
      setWishCloudNotice(message)
      setWishState({ status: 'error', message })
    }
  }

  function selectGameProfile(selectedUid: string) {
    if (!supabase || !cloudUserId || workspaceUserId !== cloudUserId) {
      notify('Entre na conta TEYVAT NEXUS para selecionar um perfil sincronizado.')
      return
    }
    const account = workspace.accounts.find((item) => item.uid === selectedUid)
    if (!account) return
    void (async () => {
      try {
        const { data, error } = await supabase.rpc('set_primary_game_account', { p_game_account_id: account.id })
        if (error || !data) {
          notify('Não foi possível salvar o perfil principal no Supabase.')
          return
        }
        setWorkspace((current) => selectActiveUid(current, selectedUid))
        setSelectedCharacterId(null)
        setCharacterPageMode('gallery')
      } catch {
        notify('Não foi possível salvar o perfil principal no Supabase.')
      }
    })()
  }

  async function removeGameProfile(targetUid: string) {
    const account = workspace.accounts.find((item) => item.uid === targetUid)
    if (!account || !window.confirm(`Excluir ${account.nickname || 'Nickname pendente'} (UID ${targetUid}) e os dados desta conta do Supabase? Esta ação não pode ser desfeita.`)) return
    if (!supabase || !cloudUserId || workspaceUserId !== cloudUserId) {
      notify('Entre na conta TEYVAT NEXUS para remover um perfil da nuvem.')
      return
    }
    try {
      const { error } = await supabase.from('game_accounts').delete().eq('id', account.id).eq('user_id', cloudUserId)
      if (error) throw error
    } catch {
      notify('Não foi possível remover a conta do Supabase; nenhum dado da sessão foi alterado.')
      return
    }
    const nextPrimary = workspace.activeUid === targetUid ? workspace.accounts.find((item) => item.uid !== targetUid) : undefined
    if (nextPrimary) {
      const { data, error } = await supabase.rpc('set_primary_game_account', { p_game_account_id: nextPrimary.id })
      if (error || !data) notify('A conta foi removida, mas o próximo perfil não pôde ser marcado como principal.')
    }
    setWorkspace((current) => removeGameAccount(current, targetUid))
    setSelectedCharacterId(null)
  }

  const updateAkashaForUid = useCallback((targetUid: string, force = true) => {
    if (!targetUid || akashaBusyUid === targetUid) return
    akashaRequest.current?.controller.abort()
    const controller = new AbortController()
    akashaRequest.current = { uid: targetUid, controller }
    setAkashaBusyUid(targetUid)
    void queryAkasha(targetUid, { cached: workspace.dataByUid[targetUid]?.akasha, force, signal: controller.signal })
      .then(async (result) => {
        if (!result || controller.signal.aborted) return
        if (!cloudAuth.user || !supabase) return
        await persistAkashaCacheRecord(targetUid, result)
        setWorkspace((current) => force
          ? saveAkashaCacheForActiveUid(current, current.activeUid, targetUid, result)
          : saveAkashaCache(current, targetUid, result))
      })
      .catch((error: unknown) => notify(error instanceof Error ? error.message : 'A consulta Akasha não pôde ser sincronizada.'))
      .finally(() => {
        if (akashaRequest.current?.controller === controller) akashaRequest.current = undefined
        setAkashaBusyUid((current) => current === targetUid ? undefined : current)
      })
  }, [akashaBusyUid, cloudAuth.user, notify, setWorkspace, workspace.dataByUid])

  async function importAkashaJson(rawInput: string) {
    if (!activeUid) throw new Error('Selecione uma conta de jogo antes de importar rankings.')
    if (!cloudAuth.user || !supabase) throw new Error('Entre na conta TEYVAT NEXUS para salvar rankings na nuvem.')
    const parsed = importAkashaSnapshotFromJson(activeUid, rawInput)
    const importedAt = new Date().toISOString()
    const snapshot = { uid: activeUid, fetchedAt: parsed.fetchedAt ?? importedAt, status: parsed.status, rankings: parsed.rankings }
    const cache: AkashaCacheRecord = { uid: activeUid, lastAttemptAt: importedAt, fetchStatus: 'success', snapshot }
    const result = await persistAkashaSnapshotToSupabase(activeUid, snapshot, characters)
    if (!result.synced) throw new Error(result.reason ?? 'O snapshot Akasha não pôde ser salvo na nuvem.')
    setWorkspace((current) => saveAkashaCache(current, activeUid, cache))
    return { rankingCount: parsed.rankings.length, cloudSynced: true, message: `Snapshot Akasha salvo na nuvem (${result.sourceStates} personagem(ns)).` }
  }

  const updateEnkaForUid = useCallback(async (targetUid: string) => {
    try {
      if (!supabase || !cloudUserId || workspaceUserId !== cloudUserId) throw new Error('Entre na conta TEYVAT NEXUS para sincronizar o showcase na nuvem.')
      const account = workspaceRef.current.accounts.find((item) => item.uid === targetUid)
      if (!account) throw new Error('A conta Enka não está carregada na sessão autenticada.')
      const preview = await fetchEnkaPreview(targetUid)
      const { data: authData, error: authError } = await supabase.auth.getUser()
      if (authError || authData.user?.id !== cloudUserId || workspaceUserId !== cloudUserId) {
        throw new Error('A sessão mudou durante a consulta Enka. Entre novamente para sincronizar.')
      }
      const { error: accountError } = await supabase.from('game_accounts').update({
        ...(preview.account.nickname?.trim() ? { nickname: preview.account.nickname.trim() } : {}),
        ...(preview.account.adventureRank !== undefined ? { adventure_rank: preview.account.adventureRank } : {}),
      }).eq('id', account.id).eq('user_id', cloudUserId)
      if (accountError) throw new Error('O perfil Enka foi consultado, mas os dados da conta não puderam ser atualizados na nuvem.')
      if (!await persistEnkaSnapshotToSupabase(targetUid, preview)) throw new Error('O showcase Enka não pôde ser salvo na nuvem.')
      setWorkspace((current) => {
        if (!current.accounts.some((item) => item.id === account.id)) return current
        let next = saveEnkaData(current, targetUid, preview.account, preview.fetchedAt)
        next = updateGameAccount(next, targetUid, {
          ...(preview.account.nickname?.trim() ? { nickname: preview.account.nickname.trim() } : {}),
          ...(preview.account.adventureRank !== undefined ? { adventureRank: preview.account.adventureRank } : {}),
        })
        return next
      })
      setEnkaQueryEntry({ userId: cloudUserId, state: { status: 'connected', data: preview, provenance: preview.account.provenance } })
      void captureBuildHistory(preview.account, preview.fetchedAt)
      return { status: 'success', uid: targetUid }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Consulta Enka falhou.'
      setWorkspace((current) => current.accounts.some((account) => account.uid === targetUid)
        ? recordSourceState(current, targetUid, 'enka', 'error', new Date().toISOString(), message)
        : current)
      throw error
    }
  }, [captureBuildHistory, cloudUserId, setWorkspace, workspaceUserId])

  useEffect(() => {
    if (!cloudUserId || workspaceUserId !== cloudUserId || !activeUid || !accountRecord) return
    const key = `${cloudUserId}:${activeUid}`
    if (enkaAutoSync.current === key) return
    const lastUpdated = activeData?.enka?.provenance.lastUpdated ?? activeData?.enka?.provenance.importedAt
    const stale = !lastUpdated || !Number.isFinite(Date.parse(lastUpdated)) || Date.now() - Date.parse(lastUpdated) >= 6 * 60 * 60 * 1000
    if (!stale) return
    enkaAutoSync.current = key
    void updateEnkaForUid(activeUid).catch((error: unknown) => notify(error instanceof Error ? error.message : 'A sincronização Enka automática falhou.'))
  }, [activeData?.enka?.provenance.importedAt, activeData?.enka?.provenance.lastUpdated, accountRecord, activeUid, cloudUserId, notify, updateEnkaForUid, workspaceUserId])

  useEffect(() => {
    if (!cloudUserId || workspaceUserId !== cloudUserId || !activeUid) return
    const key = `${cloudUserId}:${activeUid}`
    if (akashaAutoSync.current === key) return
    const cache = workspace.dataByUid[activeUid]?.akasha
    if (cache && !visibleAkashaSnapshot(cache).stale) return
    akashaAutoSync.current = key
    let active = true
    queueMicrotask(() => {
      if (active) updateAkashaForUid(activeUid, false)
    })
    return () => { active = false }
  }, [activeUid, cloudUserId, updateAkashaForUid, workspace.dataByUid, workspaceUserId])

  return (
    <main className="app-shell">
      <GlobalRegionBackground character={selectedCharacter} />
      <div className="ambient ambient-one" aria-hidden="true" /><div className="ambient ambient-two" aria-hidden="true" />
      <AppShell section={section} onNavigate={navigateToSection} header={<Header section={section} onNavigate={navigateToSection} search={search} onSearch={setSearch} results={results} onSelectResult={(target) => { navigateToSection(target); setSearch('') }} accountState={accountState} accounts={workspace.accounts} activeUid={activeUid} onSelectUid={selectGameProfile} />}>
      <input ref={fileInput} className="visually-hidden" type="file" accept=".json,.xlsx,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={importWishFile} aria-label="Importar arquivo UIGF ou Paimon.moe de desejos" />
      <div className={`app-view${routePhase === 'exiting' ? ' is-exiting' : routePhase === 'entering' ? ' is-entering' : ''}`} onTransitionEnd={finishRouteExit} onAnimationEnd={finishRouteEntry}>
        {section === 'Visão Geral' ? (
          <><TeyvatNexusHome accountState={accountState} characters={characters} selectedCharacter={selectedCharacter} onSelectCharacter={setSelectedCharacterId} onOpenCharacter={openSelectedCharacter} onOpenWishes={() => navigateToSection('Desejos')} onOpenExploration={() => navigateToSection('Exploração')} onOpenRankings={() => navigateToSection('Rankings')} onImportWishes={openImport} workspace={workspace} hoyolab={activeData?.hoyolab} wishState={wishState} /><SourceUpdateStatus workspace={workspace} /></>
        ) : section === 'Personagens' ? (
          characterPageMode === 'detail' && selectedCharacter ? <CharacterDetailSheet characters={characters} character={selectedCharacter} uid={activeUid} onSelectCharacter={setSelectedCharacterId} onBack={closeCharacterDetail} backLabel={characterPageOrigin === 'Visão Geral' ? 'Visão Geral' : 'Galeria de personagens'} snapshots={buildHistory.forCharacter(selectedCharacter.id)} historyError={buildHistory.storageError} akashaCache={akashaCache} /> : <CharactersGallery characters={characters} accountState={accountState} selectedId={selectedCharacter?.id} onOpenCharacter={openCharacterFromGallery} />
        ) : section === 'Configurações' ? (
          <ConnectionsSettings workspace={workspace} onAddGameAccount={addGameProfile} onSelectGameAccount={selectGameProfile} onRemoveGameAccount={removeGameProfile} akashaBusy={akashaBusyUid === activeUid} onOpenWishImport={() => navigateToSection('Desejos')} onCloudSyncComplete={(targetUid, data, at, outcome) => {
              const provenance = { source: 'hoyolab' as const, sourceLabel: 'HoYoLAB · Nuvem', importedAt: at, lastUpdated: at, uid: targetUid }
              setWorkspace((current) => saveHoyolabData(current, targetUid, data, provenance, at, outcome))
            }} />
        ) : (
          <SectionPage section={section} accountState={accountState} wishState={wishState} onImport={openImport} onImportData2={importWishData2} onImportTemporaryWishUrl={importTemporaryWishUrl} wishCloudNotice={wishCloudNotice} activeUid={activeUid} akashaCache={akashaCache} accountNickname={accountRecord?.nickname} characters={characters} onImportAkasha={importAkashaJson} akashaLoading={akashaBusyUid === activeUid} cloudReady={Boolean(cloudUserId && workspaceUserId === cloudUserId && activeUid)} hoyolab={activeData?.hoyolab} />
        )}
      </div>
      {(toast || cloudHydration.error) && <div className="toast" role={cloudHydration.error && !toast ? 'alert' : 'status'}>{toast || cloudHydration.error}</div>}
      {wishImportPreview && <WishImportPreviewDialog preview={wishImportPreview} onCancel={cancelWishImport} onConfirm={confirmWishImport} />}
      </AppShell>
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

function Header({ section, search, onSearch, results, onSelectResult, accountState, accounts, activeUid, onSelectUid, onNavigate }: {
  section: Section; onNavigate: (section: Section) => void; search: string; onSearch: (value: string) => void
  results: typeof navigation; onSelectResult: (section: Section) => void; accountState: DataState<ImportedAccount>
  accounts: AccountWorkspace['accounts']; activeUid?: string; onSelectUid: (uid: string) => void
}) {
  const accountLabel = accountState.status === 'connected' || accountState.status === 'partial'
    ? accountState.data.provenance.source === 'enka' ? 'SHOWCASE ENKA IMPORTADO' : accountState.data.provenance.sourceLabel.toUpperCase()
    : accountState.status === 'loading' ? 'CONSULTA EM ANDAMENTO' : accountState.status === 'error' ? 'ERRO NA CONSULTA' : accountState.status === 'empty' ? 'SEM DADOS' : 'ENKA NÃO IMPORTADO'
  return (
    <header className="topbar">
      <div className="nexus-header-context"><span className="nexus-header-eyebrow">TEYVAT NEXUS <i>·</i> GENSHIN ACCOUNT CENTER</span><b>{section}</b></div>
      <div className="search-wrap"><label className="search-box"><span aria-hidden="true">⌕</span><input value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Buscar no seu arquivo..." aria-label="Buscar seção" /></label>
        {search && <div className="search-results">{results.length ? results.map((item) => <button key={item.label} type="button" onClick={() => onSelectResult(item.label)}><span>{item.icon}</span>{item.label}<small>Abrir seção</small></button>) : <div className="no-results">Nenhuma seção encontrada.</div>}</div>}
      </div>
      <div className="topbar-actions"><span className="connection-status"><i />{accountLabel}</span><label className="nexus-account-picker"><span className="visually-hidden">Conta ativa</span><select value={activeUid ?? ''} onChange={(event) => event.target.value && onSelectUid(event.target.value)} aria-label="Selecionar conta ativa"><option value="">Minha Conta</option>{accounts.map((account) => <option value={account.uid} key={account.uid}>{account.nickname || 'Nickname pendente'} · {account.region ?? 'Região indisponível'}{account.adventureRank !== undefined ? ` - AR ${account.adventureRank}` : ''}</option>)}</select></label><button type="button" className="nexus-header-settings" onClick={() => onNavigate('Configurações')} aria-label="Abrir configurações">⚙</button></div>
    </header>
  )
}

export function LegacyOverview({ accountState, characters, selectedCharacter, onSelectCharacter, wishState, onImport, workspace, hoyolab, akashaCache }: {
  accountState: DataState<ImportedAccount>; characters: ImportedAccountCharacter[]; selectedCharacter: ImportedAccountCharacter | null
  onSelectCharacter: (id: string) => void; wishState: DataState<WishArchive>; onImport: () => void
  workspace: AccountWorkspace; hoyolab?: UidAccountData['hoyolab']; akashaCache?: AkashaCacheRecord
}) {
  return (
    <div className="page-content">
      <div className="page-heading"><div><div className="eyebrow gold-text">ARQUIVO PESSOAL · TEYVAT</div><h1>Visão <em>Geral</em></h1><p>Seu progresso, personagens e jornadas em um só lugar.</p></div><button className="primary-button" type="button" onClick={onImport}><span>＋</span> Importar desejos</button></div>
      <div className="overview-sync-actions"><span className="nexus-sync-indicator" role="status">{workspace.activeUid ? 'Sincronizado na Nuvem' : 'Conecte uma conta'}</span></div>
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
      <SourceUpdateStatus workspace={workspace} />
      <div className="data-provenance-note"><span>✧</span> Os dados só aparecem após uma importação ou consulta válida. Desejos importados não conectam seu perfil.</div>
    </div>
  )
}

function SourceUpdateStatus({ workspace }: { workspace: AccountWorkspace }) {
  const uid = workspace.activeUid
  const account = workspace.accounts.find((item) => item.uid === uid)
  if (!uid || !account) return <section className="source-update-status"><b>Selecione uma conta de jogo para ver o estado das fontes.</b></section>
  const entries: { source: SourceName; label: string; status?: string; message?: string; at?: string }[] = [
    { source: 'enka', label: 'Enka.Network', status: account.sourceStatus?.enka?.outcome, message: account.sourceStatus?.enka?.message, at: account.sourceStatus?.enka?.at },
    { source: 'hoyolab', label: 'HoYoLAB · Nuvem', status: account.sourceStatus?.hoyolab?.outcome, message: account.sourceStatus?.hoyolab?.message, at: account.sourceStatus?.hoyolab?.at },
    { source: 'wishes', label: 'Desejos UIGF', status: account.sourceStatus?.wishes?.outcome, message: account.sourceStatus?.wishes?.message, at: account.sourceStatus?.wishes?.at },
  ]
  return <section className="source-update-status" aria-label="Estado atualizado das fontes">
    <div><span className="eyebrow">FONTES · UID {uid}</span><h2>Estado das atualizações</h2></div>
    <div className="source-update-list">{entries.map((entry) => <article className="source-update-row" key={entry.source}>
      <span className={`source-status-dot ${entry.status ?? 'unavailable'}`} aria-hidden="true" />
      <div><b>{entry.label}</b><small>{entry.message ?? sourceOutcomeLabel(entry.status, entry.source)}</small>{entry.at && <small>{new Date(entry.at).toLocaleString('pt-BR')}</small>}</div>
    </article>)}</div>
  </section>
}

function sourceOutcomeLabel(status: string | undefined, source: SourceName): string {
  if (status === 'success') return 'Sincronizado'
  if (status === 'partial') return 'Dados parciais recebidos'
  if (status === 'imported') return 'Importação registrada'
  if (status === 'error') return 'Falha · tente novamente'
  if (status === 'auth_expired') return source === 'hoyolab' ? 'Sessão HoYoLAB expirada · refaça o vínculo' : 'Autenticação expirada'
  if (source === 'hoyolab') return 'Aguardando sincronização automática'
  if (source === 'wishes') return 'Importação sob demanda'
  return 'Ainda não consultado'
}

function ExplorationPanel({ data }: { data?: UidAccountData['hoyolab'] }) {
  const rows: ExplorationEntry[] = normalizeExplorations(data?.data.explorations, 'auto')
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

function CharacterCarousel({ characters, selected, onSelect }: { characters: ImportedAccountCharacter[]; selected: ImportedAccountCharacter | null; onSelect: (id: string) => void }) {
  return <div className="character-strip" aria-label="Carrossel de personagens">
    {characters.length ? <><div className="carousel-items">{characters.map((character) => { const origin = characterGalleryOrigin(character); return <button key={character.id} className={`character-token ${selected?.id === character.id ? 'selected' : ''}`} type="button" onClick={() => onSelect(character.id)} aria-pressed={selected?.id === character.id}><span className="token-art"><CharacterAvatar src={getCharacterAssets(character).characterAvatar} characterId={character.id} element={character.element} name={character.name} title={character.assetSources?.avatar} /></span><span className="token-name">{character.name}</span><small>{Number.isFinite(character.level) ? `NV. ${character.level}` : 'NÍVEL INDISPONÍVEL'}</small><small className={origin === 'enka-build' ? 'character-source-enka' : 'character-source-hoyolab'}>{origin === 'enka-build' ? 'BUILD ENKA' : origin === 'hoyolab-base' ? 'BASE HOYOLAB' : origin === 'enka-showcase' ? 'SHOWCASE ENKA' : 'ORIGEM INDISPONÍVEL'}</small></button>})}</div><span className="strip-caption">{characters.length} PERSONAGENS DA CONTA</span></> : <div className="carousel-empty"><span className="empty-orbit" aria-hidden="true">◇</span><div><b>Nenhum personagem disponível</b><small>Conecte uma fonte de conta para preencher o carrossel.</small></div></div>}
  </div>
}

function AssetImage({ src, alt, title, className, fallback, onLoad, onError }: { src?: string; alt: string; title?: string; className?: string; fallback: ReactNode; onLoad?: () => void; onError?: () => void }) {
  const [failedSource, setFailedSource] = useState<string>()
  return imageSourceIsAvailable(src, failedSource) ? <img src={src} alt={alt} title={title} className={className} onLoad={onLoad} onError={() => { setFailedSource(src); onError?.() }} /> : <>{fallback}</>
}

function CharacterAvatar({ src, fallbackSrc, name, title }: { src?: string; fallbackSrc?: string; characterId?: string; element?: string; name: string; title?: string }) {
  const [failedSources, setFailedSources] = useState<string[]>([])
  const image = [src, fallbackSrc].find((source) => source && !failedSources.includes(source))
  return <AssetImage src={image} alt={`Retrato de ${name}`} title={title} fallback={<span className="avatar-neutral" aria-label={`Imagem indisponível para ${name}`}>◇</span>} onError={() => { if (image) setFailedSources((current) => current.includes(image) ? current : [...current, image]) }} />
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
  return akashaFetchStatusLabel(cache.fetchStatus, cache.httpStatus)
}

function AkashaCharacterSummary({ cache, character }: { cache?: AkashaCacheRecord; character: ImportedAccountCharacter | null }) {
  const { snapshot, stale } = visibleAkashaSnapshot(cache)
  const rankings = findCharacterRankings(cache, character?.id)
  const failed = cache && cache.fetchStatus !== 'success'
  return <div className="akasha-character-summary" aria-label="Classificação Akasha">
    <div className="akasha-summary-heading"><b>Akasha System</b>{stale && <span className="akasha-stale-badge">DADOS ANTERIORES</span>}</div>
    {failed && <p className="akasha-source-message" role="status">{akashaFailureLabel(cache)}{cache.message ? ` · ${cache.message}` : ''}</p>}
    {!snapshot ? <p className="akasha-muted">{cache ? failed ? akashaFailureLabel(cache) : 'Nenhum resultado válido foi retornado.' : 'Consulta ainda não realizada. Consulte manualmente na aba Rankings.'}</p> : rankings.length ? rankings.map((ranking) => <div className="akasha-character-result" key={`${ranking.characterId}-${ranking.leaderboard}-${ranking.variant ?? ''}`}>
      <span>{ranking.leaderboard}{ranking.variant ? ` · ${ranking.variant}` : ''}</span>
      {ranking.ranking !== undefined && ranking.outOf !== undefined && <b>Posição {ranking.ranking.toLocaleString('pt-BR')} / {ranking.outOf.toLocaleString('pt-BR')}</b>}
      {ranking.topPercent !== undefined && <b>Top {new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(ranking.topPercent)}%</b>}
    </div>) : <p className="akasha-muted">{stale ? snapshot.status === 'unranked' ? 'O último resultado válido confirmou ausência de rankings; está desatualizado.' : 'O último snapshot válido não contém ranking para este personagem.' : 'Sem classificação registrada para este personagem nesta consulta válida.'}</p>}
    {snapshot && <small className="akasha-timestamp">{stale ? 'Última resposta válida' : 'Consultado'} · {formatAkashaTime(snapshot.fetchedAt)}</small>}
  </div>
}

function akashaAttemptSummary(cache: AkashaCacheRecord): string {
  switch (cache.fetchStatus) {
    case 'success': return 'Consulta concluída'
    case 'blocked_403': return 'Acesso recusado · HTTP 403'
    case 'rate_limited_429': return 'Limite de requisições · HTTP 429'
    case 'service_unavailable_5xx': return `Serviço indisponível${cache.httpStatus ? ` · HTTP ${cache.httpStatus}` : ''}`
    case 'network_error': return 'Falha de rede'
    case 'timeout': return 'Tempo limite'
    case 'invalid_payload': return 'Resposta inválida'
    case 'http_error': return `Erro HTTP${cache.httpStatus ? ` · ${cache.httpStatus}` : ''}`
  }
}

function AkashaRankingsPage({ cache, activeUid, accountNickname, characters, onImportSnapshot, loading, cloudReady }: { cache?: AkashaCacheRecord; activeUid?: string; accountNickname?: string; characters: ImportedAccountCharacter[]; onImportSnapshot: (raw: string) => Promise<{ rankingCount: number; cloudSynced: boolean; message: string }>; loading: boolean; cloudReady: boolean }) {
  const [rawSnapshot, setRawSnapshot] = useState('')
  const [importBusy, setImportBusy] = useState(false)
  const [importMessage, setImportMessage] = useState('')
  const [importError, setImportError] = useState('')
  const [expandedRankingKey, setExpandedRankingKey] = useState<string>()
  const { snapshot, stale, dataState } = visibleAkashaSnapshot(cache)
  const statusLabel = akashaFetchStatusLabel(loading ? 'loading' : cache?.fetchStatus ?? 'idle', cache?.httpStatus)
  const profileUrl = akashaProfileUrl(activeUid)
  const calculationsUrl = akashaCalculationsUrl(activeUid)
  const characterById = new Map(characters.filter((character) => /^\d+$/.test(character.id)).map((character) => [Number(character.id), character]))
  async function handleSnapshotImport() {
    setImportBusy(true)
    setImportMessage('')
    setImportError('')
    try {
      const result = await onImportSnapshot(rawSnapshot)
      setImportMessage(`${result.rankingCount} ranking(s) validados. ${result.message}`)
      setRawSnapshot('')
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'Não foi possível importar o snapshot.')
    } finally { setImportBusy(false) }
  }
  return <div className="page-content rankings-page">
    <div className="page-heading"><div><div className="eyebrow gold-text">TEYVAT NEXUS · FONTE EXTERNA OPCIONAL</div><h1>Rankings <em>Akasha</em></h1><p>Consulta pública independente; não altera dados Enka, HoYoLAB ou desejos.</p></div></div>
    <div className="akasha-topbar">
      <div className="akasha-query-meta" aria-label="Informações da consulta">
        {activeUid && <span>UID ativo · {activeUid}</span>}
        {cache?.lastAttemptAt && <span>Última tentativa: {formatAkashaTime(cache.lastAttemptAt)} · {akashaAttemptSummary(cache)}</span>}
        {snapshot && <span>Última consulta válida: {formatAkashaTime(snapshot.fetchedAt)}</span>}
        {!cache && activeUid && <span>{akashaFetchStatusLabel('idle')}</span>}
      </div>
      <div className="akasha-actions" aria-label="Estado do Akasha">
        <span className="nexus-sync-indicator" role="status">{loading ? 'Sincronizando…' : cloudReady ? 'Sincronizado na Nuvem' : 'Sincronização automática ao entrar'}</span>
        {profileUrl && <a className="akasha-profile-link" href={profileUrl} target="_blank" rel="noreferrer">Abrir perfil no Akasha.cv ↗</a>}
      </div>
    </div>
    {!cloudReady && <details className="panel akasha-import-panel" aria-labelledby="akasha-import-heading" open={!snapshot?.rankings.length}>
      <summary className="akasha-import-summary"><span>Importar dados do Akasha manualmente</span><small>{snapshot?.rankings.length ? 'Importação concluída · abrir passos' : 'Ver os passos de importação'}</small></summary>
      <div><p>Se a consulta automática estiver bloqueada, abra a resposta pública no seu navegador e cole o JSON aqui. O snapshot será validado antes de substituir os dados Akasha deste UID.</p></div>
      <ol className="akasha-import-steps">
        <li><span>Passo 1</span>{calculationsUrl ? <a className="akasha-profile-link" href={calculationsUrl} target="_blank" rel="noreferrer">Abrir JSON público de cálculos ↗</a> : <span>Selecione um UID válido para continuar.</span>}<small>Na página aberta, use Ctrl+A e Ctrl+C para copiar a resposta.</small></li>
        <li><label htmlFor="akasha-snapshot-json"><span>Passo 2</span> Cole o JSON do snapshot</label><textarea id="akasha-snapshot-json" value={rawSnapshot} onChange={(event) => { setRawSnapshot(event.target.value); setImportError(''); setImportMessage('') }} placeholder="Cole o JSON copiado do Akasha…" spellCheck={false} disabled={!activeUid || importBusy} /></li>
        <li><span>Passo 3</span><button className="primary-button" type="button" onClick={() => void handleSnapshotImport()} disabled={!activeUid || !rawSnapshot.trim() || importBusy}>{importBusy ? 'Validando e salvando…' : 'Importar Rankings'}</button></li>
      </ol>
    </details>}
    {!cloudReady && importError && <p className="akasha-import-feedback error" role="alert">{importError}</p>}
    {!cloudReady && importMessage && <p className="akasha-import-feedback success" role="status">{importMessage}</p>}
    {!activeUid && <article className="panel akasha-state-panel"><b>Selecione uma conta</b><p>O ranking é consultado por UID e armazenado separado para cada conta.</p></article>}
    {loading && <article className="panel akasha-state-panel" role="status"><b>{statusLabel}</b><p>A consulta pública está ocorrendo em segundo plano.</p></article>}
    {!cache && activeUid && !loading && <article className="panel akasha-state-panel"><b>{statusLabel}</b><p>Rankings só serão exibidos após validar uma resposta real.</p></article>}
    {cache?.fetchStatus === 'success' && dataState === 'stale' && <article className="panel akasha-state-panel akasha-warning"><b>Dados anteriores disponíveis</b><p>A última resposta válida expirou. Rankings mantidos desde {formatAkashaTime(snapshot?.fetchedAt)}.</p></article>}
    {cache?.fetchStatus === 'success' && dataState === 'empty_confirmed' && <article className="panel akasha-state-panel"><b>Consulta válida · nenhum ranking confirmado</b><p>O Akasha respondeu com dados válidos, sem classificações para este perfil.</p></article>}
    {dataState === 'none' && cache?.fetchStatus === 'success' && !loading && <article className="panel akasha-state-panel"><b>Nenhum resultado disponível</b><p>A resposta válida não contém um snapshot para exibição.</p></article>}
    {snapshot?.rankings.length ? <div className="akasha-ranking-list">{sortAkashaRankings(snapshot.rankings).map((ranking) => {
      const character = characterById.get(ranking.characterId)
      const key = `${ranking.characterId}-${ranking.leaderboard}-${ranking.variant ?? ''}`
      const topPercent = akashaTopPercent(ranking)
      const tier = akashaCompetitiveTier(topPercent)
      const topProgress = akashaTopOneProgress(topPercent)
      const expanded = expandedRankingKey === key
      return <article className={`panel akasha-ranking-card${expanded ? ' expanded' : ''}`} key={key}>
        <button type="button" className="akasha-ranking-card-toggle" aria-expanded={expanded} aria-controls={`akasha-build-${key.replace(/[^a-zA-Z0-9_-]/g, '-')}`} onClick={() => setExpandedRankingKey(expanded ? undefined : key)}>
          <span className="akasha-ranking-avatar"><CharacterAvatar src={character?.avatarUrl} characterId={String(ranking.characterId)} element={character?.element} name={character?.name ?? `Personagem ${ranking.characterId}`} /></span>
          <span className="akasha-ranking-character"><b>{character?.name ?? `Personagem ${ranking.characterId}`}</b><small>{ranking.leaderboard}{ranking.variant ? ` · ${ranking.variant}` : ''}{ranking.weaponName ? ` · ${ranking.weaponName}` : ''}</small><small className="akasha-character-id">ID {ranking.characterId} · {expanded ? 'Recolher build' : 'Abrir build'}</small></span>
          {ranking.ranking !== undefined && ranking.outOf !== undefined && <span className="akasha-ranking-position"><span>POSIÇÃO</span><b>#{ranking.ranking.toLocaleString('pt-BR')} / {ranking.outOf.toLocaleString('pt-BR')}</b></span>}
          <span className={`akasha-ranking-top tier-${tier}`}><span>{tier === 'elite' ? 'DESTAQUE ELITE' : tier === 'high' ? 'DESTAQUE ALTO' : tier === 'competitive' ? 'DESTAQUE COMPETITIVO' : 'PERCENTIL'}</span><b>{topPercent !== undefined ? `Top ${new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(topPercent)}%` : 'Indisponível'}</b>{ranking.result !== undefined && <small>Pontuação · {ranking.result.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}</small>}</span>
          {topProgress !== undefined && <span className="akasha-ranking-progress" role="img" aria-label={`Escala linear do Top 100% ao Top 1%: ${topProgress.toFixed(1)}%`}><span><span>Escala percentual · 100% a 1%</span><b>{new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(topProgress)}%</b></span><progress max="100" value={topProgress} /></span>}
        </button>
        {expanded && <div id={`akasha-build-${key.replace(/[^a-zA-Z0-9_-]/g, '-')}`}><AkashaBuildCard character={character} ranking={ranking} uid={activeUid} nickname={accountNickname} /></div>}
      </article>
    })}</div> : null}
    {snapshot && <small className="akasha-attribution">Fonte · Akasha.cv · consulta pública GET · {formatAkashaTime(snapshot.fetchedAt)}{stale ? ' · dados anteriores' : ''}</small>}
  </div>
}

function SectionPage({ section, accountState, wishState, onImport, onImportData2, onImportTemporaryWishUrl, wishCloudNotice, akashaCache, activeUid, accountNickname, characters, onImportAkasha, akashaLoading, cloudReady, hoyolab }: { section: Section; accountState: DataState<ImportedAccount>; wishState: DataState<WishArchive>; onImport: () => void; onImportData2: (file: File) => void; onImportTemporaryWishUrl: (url: string) => Promise<void>; wishCloudNotice: string; akashaCache?: AkashaCacheRecord; activeUid?: string; accountNickname?: string; characters: ImportedAccountCharacter[]; onImportAkasha: (raw: string) => Promise<{ rankingCount: number; cloudSynced: boolean; message: string }>; akashaLoading: boolean; cloudReady: boolean; hoyolab?: UidAccountData['hoyolab'] }) {
  if (section === 'Desejos' || section === 'Histórico') return <WishesSectionPage state={wishState} onImport={onImport} onImportData2={onImportData2} onImportTemporaryWishUrl={onImportTemporaryWishUrl} cloudNotice={wishCloudNotice} activeUid={cloudReady ? activeUid : undefined} title={section} />
  if (section === 'Rankings') return <AkashaRankingsPage cache={akashaCache} activeUid={activeUid} accountNickname={accountNickname} characters={characters} onImportSnapshot={onImportAkasha} loading={akashaLoading} cloudReady={cloudReady} />
  if (section === 'Central de Ferramentas') return <div className="page-content"><div className="page-heading"><div><div className="eyebrow gold-text">TEYVAT NEXUS · LINKS EXTERNOS</div><h1>Central de <em>Ferramentas</em></h1><p>Serviços comunitários abertos diretamente, sem compartilhar dados automaticamente.</p></div></div><ContextualToolLauncher /></div>
  if (section === 'Exploração') return <div className="page-content"><div className="page-heading"><div><div className="eyebrow gold-text">TEYVAT NEXUS · HOYOLAB</div><h1>Exploração <em>e Abismo</em></h1><p>Dados recebidos da fonte HoYoLAB associada à conta ativa.</p></div></div><section className="journey-grid"><ExplorationPanel data={hoyolab} /><AbyssPanel data={hoyolab} characters={characters} /></section></div>
  const hasAccount = isAccountAvailable(accountState)
  const message = section === 'Equipe'
    ? 'O construtor de equipes ainda não foi implementado. Nenhuma composição é presumida.'
    : section === 'Minha Jornada'
      ? 'Esta visualização da jornada ainda não foi implementada. O histórico de builds e as atividades disponíveis continuam acessíveis em suas páginas.'
      : section === 'Armas' || section === 'Artefatos'
        ? 'A visualização do inventário completo ainda não foi implementada. A ficha mantém os equipamentos realmente recebidos nas builds Enka.'
        : hasAccount ? 'Os dados desta área dependem dos campos disponíveis na fonte importada.' : 'A conexão de conta HoYoLAB/Enka ainda não está configurada. Nenhum dado de perfil é presumido.'
  return <div className="section-empty-wrap"><article className="panel section-empty"><div className="empty-symbol" aria-hidden="true">◇</div><div className="eyebrow gold-text">TEYVAT NEXUS · ARQUIVO PESSOAL</div><h1>{section}</h1><p>{message}</p></article></div>
}

function WishesSectionPage({ state, onImport, onImportData2, onImportTemporaryWishUrl, cloudNotice, activeUid, title }: { state: DataState<WishArchive>; onImport: () => void; onImportData2: (file: File) => void; onImportTemporaryWishUrl: (url: string) => Promise<void>; cloudNotice: string; activeUid?: string; title: string }) {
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
    <div className="page-heading"><div><div className="eyebrow gold-text">TEYVAT NEXUS · ARQUIVO PESSOAL</div><h1>{title}</h1><p>Histórico sincronizado com o Supabase, isolado por UID. A confirmação precede qualquer gravação.</p></div></div>
    <WishImportSources busy={state.status === 'loading'} activeUid={activeUid} cloudNotice={cloudNotice} importedWishCount={archive?.records.length} onSelectUigfFile={onImport} onSelectData2File={onImportData2} onImportTemporaryUrl={onImportTemporaryWishUrl} />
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

function ConnectionsSettings({ workspace, onAddGameAccount, onSelectGameAccount, onRemoveGameAccount, akashaBusy, onOpenWishImport, onCloudSyncComplete }: {
  workspace: AccountWorkspace
  onAddGameAccount: (input: { uid: string; region: GameRegion }) => Promise<void>
  onSelectGameAccount: (uid: string) => void
  onRemoveGameAccount: (uid: string) => void
  akashaBusy: boolean
  onOpenWishImport: () => void
  onCloudSyncComplete: (uid: string, data: Record<string, unknown>, at: string, outcome: 'success' | 'partial') => void
}) {
  const activeGameAccount = workspace.accounts.find((account) => account.uid === workspace.activeUid)
  const activeAkasha = workspace.activeUid ? workspace.dataByUid[workspace.activeUid]?.akasha : undefined
  const activeEnka = workspace.activeUid ? workspace.dataByUid[workspace.activeUid]?.enka : undefined
  const hasWishes = workspace.activeUid ? workspace.dataByUid[workspace.activeUid]?.wishes : undefined
  const sourceStatus = activeGameAccount?.sourceStatus
  return <div className="page-content settings-page">
    <div className="page-heading"><div><div className="eyebrow gold-text">CONTA · ESTADO DA NUVEM</div><h1>Configurações <em>/ Conta</em></h1><p>Gerencie a conta principal e confira o estado sincronizado.</p></div></div>
    <CloudAccountPanel workspace={workspace} activeUid={workspace.activeUid} onCloudSyncComplete={onCloudSyncComplete} onOpenWishImport={onOpenWishImport}>
    <AccountWorkspaceManager accounts={workspace.accounts} activeUid={workspace.activeUid} onSelect={onSelectGameAccount} onAdd={onAddGameAccount} onRemove={onRemoveGameAccount} />
    </CloudAccountPanel>
    <section className="source-status-grid" aria-label="Estado das fontes de dados">
      <div className="panel source-status-card"><span>SHOWCASE ENKA</span><b>{activeEnka ? 'Sincronizado na nuvem' : sourceStatus?.enka?.outcome === 'unavailable' ? 'Aguardando consulta' : 'Ainda não sincronizado'}</b><small>{activeEnka ? `Última atualização: ${new Date(activeEnka.provenance.lastUpdated ?? activeEnka.provenance.importedAt).toLocaleString('pt-BR')}` : 'Consulta e atualização pública ocorrem automaticamente.'}</small></div>
      <div className="panel source-status-card akasha-source-status"><span>RANKINGS AKASHA</span><b>{akashaBusy ? 'Consultando…' : activeAkasha?.snapshot ? activeAkasha.snapshot.status === 'available' ? 'Sincronizado na nuvem' : 'Sem ranking neste perfil' : activeAkasha ? akashaFetchStatusLabel(activeAkasha.fetchStatus, activeAkasha.httpStatus) : 'Aguardando consulta'}</b><small>{activeAkasha?.lastAttemptAt ? `Última consulta: ${formatAkashaTime(activeAkasha.lastAttemptAt)}` : 'Snapshot salvo no Supabase quando disponível.'}</small></div>
      <div className="panel source-status-card"><span>HOYOLAB</span><b>{sourceStatus?.hoyolab?.outcome === 'success' ? 'Sincronizado na nuvem' : sourceStatus?.hoyolab?.outcome === 'partial' ? 'Sincronização parcial' : sourceStatus?.hoyolab?.outcome === 'auth_expired' ? 'Sessão expirada' : 'Configuração inicial pendente'}</b><small>{sourceStatus?.hoyolab?.at ? `Última tentativa: ${new Date(sourceStatus.hoyolab.at).toLocaleString('pt-BR')}` : 'Atualização automática a cada seis horas após vincular a sessão.'}</small></div>
      <div className="panel source-status-card"><span>HISTÓRICO DE DESEJOS</span><b>{hasWishes ? `${hasWishes.records.length.toLocaleString('pt-BR')} registros` : 'Não importado'}</b><small>{hasWishes ? `Fonte · ${hasWishes.provenance.sourceLabel}` : 'Importe um arquivo UIGF ou uma URL temporária.'}</small></div>
    </section>
  </div>
}

export default App
