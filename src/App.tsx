import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, CSSProperties, ReactNode } from 'react'
import {
  Area,
  AreaChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
} from 'recharts'
import type { DataState, ImportedAccount, ImportedAccountCharacter, WishArchive } from './data/accountData'
import { parseImportedAccounts, upsertImportedAccount } from './data/accountPersistence'
import { getCharacterAssets, getElementColors, getRegionBackground, getRegionalOverlay, getTeyvatBackground } from './data/themeConfig'
import { formatAttribute, resolveSelectedCharacter } from './data/overviewPresentation'
import { parseWishArchive } from './data/uigf'
import { fetchEnkaPreview, refreshImportedAccountMetadata } from './services/enkaService'
import type { EnkaPreview } from './services/enkaService'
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isAccountAvailable(state: DataState<ImportedAccount>): state is Extract<DataState<ImportedAccount>, { data: ImportedAccount }> {
  return state.status === 'connected' || state.status === 'partial'
}

function App() {
  const [section, setSection] = useState<Section>('Visão Geral')
  const [importedAccounts, setImportedAccounts] = useState<ImportedAccount[]>(readImportedAccounts)
  const [enkaQueryState, setEnkaQueryState] = useState<DataState<EnkaPreview>>({ status: 'disconnected' })
  const [uid, setUid] = useState(() => [...readImportedAccounts()].reverse().find((account) => account.provenance.source === 'enka')?.uid ?? '')
  const [syncHistory, setSyncHistory] = useState<SyncHistoryEntry[]>(readSyncHistory)
  const [wishState, setWishState] = useState<DataState<WishArchive>>({ status: 'disconnected' })
  const [search, setSearch] = useState('')
  const [selectedCharacterId, setSelectedCharacterId] = useState<string | null>(null)
  const [toast, setToast] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const results = useMemo(() => navigation.filter(({ label }) => label.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR'))), [search])
  const importedAccount = [...importedAccounts].reverse().find((account) => account.provenance.source === 'enka')
  const accountState: DataState<ImportedAccount> = importedAccount
    ? { status: 'partial', data: importedAccount, provenance: importedAccount.provenance, missing: ['Personagens fora do showcase', 'Inventário completo', 'Rank de Aventura'] }
    : enkaQueryState.status === 'loading' || enkaQueryState.status === 'error' || enkaQueryState.status === 'empty'
      ? enkaQueryState
      : { status: 'disconnected' }
  const characters = isAccountAvailable(accountState) ? accountState.data.characters : []
  const selectedCharacter = resolveSelectedCharacter(characters, selectedCharacterId)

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
    setImportedAccounts((current) => {
      const next = upsertImportedAccount(current, account)
      try { localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(next)) } catch { /* local storage can be disabled */ }
      return next
    })
    addSyncEntry({ uid: account.uid ?? uid, at: new Date().toISOString(), outcome: 'imported', characters: account.characters.length })
    setSelectedCharacterId(null)
    setSection('Visão Geral')
    notify('Dados do showcase Enka importados para este navegador.')
  }

  async function importWishFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setWishState({ status: 'loading' })
    try {
      const archive = parseWishArchive(await file.text(), file.name)
      setWishState(archive.records.length ? { status: 'connected', data: archive, provenance: archive.provenance } : { status: 'empty' })
      notify(archive.records.length ? `${archive.records.length.toLocaleString('pt-BR')} registros de desejo importados.` : 'Arquivo válido, mas sem registros de desejo.')
    } catch (error) {
      setWishState({ status: 'error', message: error instanceof Error ? error.message : 'Não foi possível ler este arquivo.' })
    }
  }

  return (
    <main className="app-shell">
      <GlobalRegionBackground character={selectedCharacter} />
      <div className="ambient ambient-one" aria-hidden="true" /><div className="ambient ambient-two" aria-hidden="true" />
      <Header section={section} onNavigate={setSection} search={search} onSearch={setSearch} results={results} onSelectResult={(target) => { setSection(target); setSearch('') }} accountState={accountState} />
      <input ref={fileInput} className="visually-hidden" type="file" accept=".json,application/json" onChange={importWishFile} aria-label="Importar arquivo UIGF de desejos" />
      {section === 'Visão Geral' ? (
        <Overview accountState={accountState} characters={characters} selectedCharacter={selectedCharacter} onSelectCharacter={setSelectedCharacterId} wishState={wishState} onImport={openImport} />
      ) : section === 'Configurações' ? (
        <ConnectionsSettings uid={uid} onUidChange={setUid} queryState={enkaQueryState} onQuery={queryEnka} onImportPreview={importEnkaPreview} syncHistory={syncHistory} importedAccounts={importedAccounts} wishState={wishState} />
      ) : (
        <SectionPage section={section} accountState={accountState} wishState={wishState} onImport={openImport} />
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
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

function Overview({ accountState, characters, selectedCharacter, onSelectCharacter, wishState, onImport }: {
  accountState: DataState<ImportedAccount>; characters: ImportedAccountCharacter[]; selectedCharacter: ImportedAccountCharacter | null
  onSelectCharacter: (id: string) => void; wishState: DataState<WishArchive>; onImport: () => void
}) {
  return (
    <div className="page-content">
      <div className="page-heading"><div><div className="eyebrow gold-text">ARQUIVO PESSOAL · TEYVAT</div><h1>Visão <em>Geral</em></h1><p>Seu progresso, personagens e jornadas em um só lugar.</p></div><button className="primary-button" type="button" onClick={onImport}><span>＋</span> Importar UIGF</button></div>
      <CharacterCarousel characters={characters} selected={selectedCharacter} onSelect={onSelectCharacter} />
      <section className="hero-grid">
        <CharacterShowcase state={accountState} character={selectedCharacter} />
        <AttributesPanel character={selectedCharacter} />
        <BuildPanel />
      </section>
      <section className="middle-grid">
        <EquipmentPanel character={selectedCharacter} />
        <PerformancePanel />
        <AccountPanel state={accountState} />
      </section>
      <section className="bottom-grid">
        <ProgressPanel state={accountState} />
        <WishesPanel state={wishState} onImport={onImport} />
      </section>
      <div className="data-provenance-note"><span>✧</span> Os dados só aparecem após uma importação ou consulta válida. Desejos importados não conectam seu perfil.</div>
    </div>
  )
}

function CharacterCarousel({ characters, selected, onSelect }: { characters: ImportedAccountCharacter[]; selected: ImportedAccountCharacter | null; onSelect: (id: string) => void }) {
  return <div className="character-strip" aria-label="Carrossel de personagens">
    {characters.length ? <><div className="carousel-items">{characters.map((character) => <button key={character.id} className={`character-token ${selected?.id === character.id ? 'selected' : ''}`} type="button" onClick={() => onSelect(character.id)} aria-pressed={selected?.id === character.id}><span className="token-art"><AssetImage src={getCharacterAssets(character).characterAvatar} alt={`Ícone de ${character.name}`} title={character.assetSources?.avatar} fallback={<span className="asset-pending">ÍCONE<br />PENDENTE</span>} /></span><span className="token-name">{character.name}</span><small>{Number.isFinite(character.level) ? `NV. ${character.level}` : 'NÍVEL INDISPONÍVEL'}</small></button>)}</div><span className="strip-caption">{characters.length} PERSONAGEM(NS) IMPORTADO(S)</span></> : <div className="carousel-empty"><span className="empty-orbit" aria-hidden="true">◇</span><div><b>Nenhum personagem disponível</b><small>Conecte uma fonte de conta para preencher o carrossel.</small></div></div>}
  </div>
}

function AssetImage({ src, alt, title, className, fallback }: { src?: string; alt: string; title?: string; className?: string; fallback: ReactNode }) {
  const [failedSource, setFailedSource] = useState<string>()
  return src && failedSource !== src ? <img src={src} alt={alt} title={title} className={className} onError={() => setFailedSource(src)} /> : <>{fallback}</>
}

function ElementIcon({ element }: { element?: string }) {
  const key = element?.toLowerCase()
  const source = key ? `/assets/elements/${key}.png` : undefined
  return source ? <AssetImage src={source} alt={`${element} · ícone original`} className="element-icon" fallback={<span className="element-icon-pending" aria-label="Ícone elemental pendente" />} /> : <span className="element-icon-pending" aria-label="Elemento não informado" />
}

function CharacterShowcase({ state, character }: { state: DataState<ImportedAccount>; character: ImportedAccountCharacter | null }) {
  const title = character?.name ?? (state.status === 'loading' ? 'Buscando conta' : state.status === 'error' ? 'Falha na consulta' : state.status === 'empty' ? 'Nenhum dado encontrado' : 'Personagem em destaque')
  const { characterSplashArt } = getCharacterAssets(character)
  const elementColors = getElementColors(character?.element)
  const elementStyle = elementColors ? { '--element-accent': elementColors.accent, '--element-glow': elementColors.glow } as CSSProperties : undefined
  return <article className="character-showcase panel" data-nation={character?.nation ?? 'unknown'} style={elementStyle}>
    <div className="scene-glow" aria-hidden="true" /><div className="showcase-ornament ornament-a" aria-hidden="true">❖</div><div className="showcase-ornament ornament-b" aria-hidden="true">✧</div>
    <div className="character-art-frame">{character ? <AssetImage src={characterSplashArt} alt={`Arte original de ${character.name}`} title={character.assetSources?.splash} className="splash-image" fallback={<div className="asset-empty"><span className="empty-rune">◇</span><b>Arte oficial indisponível</b><small>Splash art pendente no catálogo</small></div>} /> : <div className="asset-empty"><span className="empty-rune">◇</span><b>Aguardando dados da conta</b><small>Nenhum personagem foi selecionado</small></div>}</div>
    <div className="character-info"><div className="character-kicker">{character ? 'PERSONAGEM IMPORTADO' : 'ARQUIVO DE PERSONAGEM'}</div><h2>{title}</h2>{character ? <><div className="element-line"><ElementIcon element={character.element} />{character.element ?? 'Elemento indisponível'}</div><div className="level-line">NV. <b>{Number.isFinite(character.level) ? character.level : '—'}</b></div><div className="character-tags">{character.nation && <span>{character.nation}</span>}{character.element && <span>{character.element}</span>}</div></> : <p className="empty-copy">{state.status === 'error' ? state.message : state.status === 'loading' ? 'Consultando a fonte selecionada…' : state.status === 'empty' ? 'A fonte consultada não retornou personagens.' : state.status === 'partial' && state.data.characters.length > 0 ? 'Selecione um personagem no carrossel para visualizar seus dados.' : state.status === 'partial' ? 'A fonte não incluiu personagens para esta conta.' : 'Nenhuma fonte de conta conectada. A consulta HoYoLAB/Enka ainda não está integrada.'}</p>}</div>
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

function BuildPanel() {
  return <article className="panel build-panel"><PanelTitle icon="✧">Análise da build</PanelTitle>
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
  return <article className="panel performance-panel"><PanelTitle icon="✧">Desempenho</PanelTitle><EmptyPanelState title="Análise indisponível" detail="Radar, DPS e tier só aparecerão após existir um cálculo verificável sobre dados importados." /><div className="empty-radar" aria-hidden="true"><ResponsiveContainer width="100%" height="100%"><RadarChart data={[]}><PolarGrid stroke="rgba(140,190,255,.2)" /><PolarAngleAxis dataKey="stat" /><Radar dataKey="value" stroke="#63caff" fill="#1689ec" fillOpacity={0.12} /></RadarChart></ResponsiveContainer></div></article>
}

function AccountPanel({ state }: { state: DataState<ImportedAccount> }) {
  const data = isAccountAvailable(state) ? state.data : null
  return <article className="panel account-panel"><PanelTitle icon="♙">Resumo da conta</PanelTitle>
    {data ? <div className="account-data"><div><span>UID do showcase</span><b>{data.uid ?? 'Indisponível'}</b></div><div><span>Nível de Mundo</span><b>{data.worldLevel ?? 'Indisponível'}</b></div><div><span>Conquistas</span><b>{data.finishAchievementCount ?? 'Indisponível'}</b></div><div><span>Personagens mapeados</span><b>{data.characters.length}</b></div><small>FONTE · {data.provenance.sourceLabel}</small><small>HoYoLAB · não autenticado</small>{Boolean(data.unmappedCharacters?.length) && <details className="unmapped-diagnostics"><summary>{data.unmappedCharacters?.length} ID(s) fora do catálogo</summary><pre>{JSON.stringify(data.unmappedCharacters, null, 2)}</pre></details>}</div> : <EmptyPanelState title={state.status === 'loading' ? 'Buscando showcase Enka' : state.status === 'error' ? 'Falha na consulta' : state.status === 'empty' ? 'Nenhum dado encontrado' : 'Showcase Enka não importado'} detail={state.status === 'error' ? state.message : state.status === 'loading' ? 'Aguardando resposta da fonte selecionada.' : state.status === 'empty' ? 'A fonte consultada não retornou dados para a conta.' : 'Este perfil local não está autenticado na HoYoverse. Consulte e importe um showcase público Enka nas Configurações.'} />}
  </article>
}

function ProgressPanel({ state }: { state: DataState<ImportedAccount> }) {
  const data = isAccountAvailable(state) ? state.data : null
  return <article className="panel progress-panel"><PanelTitle icon="⌖">Seu progresso em Teyvat</PanelTitle>
    <div className="progress-empty"><div className="map-placeholder"><span>MAPA PENDENTE</span><small>ASSET OFICIAL NÃO DISPONÍVEL</small></div><div className="region-progress">{['Mondstadt', 'Liyue', 'Inazuma', 'Sumeru', 'Fontaine', 'Natlan'].map((nation) => <div className="region" key={nation}><span className="region-symbol" aria-hidden="true" /><b>{nation}</b><strong>{data ? 'Não informado' : '—'}</strong></div>)}</div><div className="progress-chart-empty"><span>EVOLUÇÃO</span><AreaChart width={100} height={40} data={[]}><Area dataKey="value" stroke="#67caff" fill="transparent" /></AreaChart><small>{data ? 'Sem histórico de snapshots' : 'Aguardando dados'}</small></div></div>
  </article>
}

function WishesPanel({ state, onImport }: { state: DataState<WishArchive>; onImport: () => void }) {
  const archive = isWishArchive(state) ? state.data : null
  const recentRecords = archive ? [...archive.records].sort((a, b) => Date.parse(b.time) - Date.parse(a.time)).slice(0, 3) : []
  return <article className="panel wishes-panel"><PanelTitle icon="✦">Histórico de desejos</PanelTitle>
    {archive ? <><div className="wish-import-summary"><div><span>REGISTROS IMPORTADOS</span><b>{archive.records.length.toLocaleString('pt-BR')}</b></div><div className="source-badge">FONTE · {archive.provenance.sourceLabel}</div></div><div className="wish-records">{recentRecords.map((record) => <div className="wish-record" key={record.id}><b>{record.name}</b><span>{record.time}</span><small>TIPO {record.gachaType}{record.rarity ? ` · ${record.rarity}★` : ''}</small></div>)}</div><button className="mini-link" type="button" onClick={onImport}>Importar outro arquivo <span>↗</span></button></> : <div className="wishes-empty"><div><b>{state.status === 'loading' ? 'Importando arquivo…' : state.status === 'error' ? 'Falha na importação' : state.status === 'empty' ? 'Nenhum desejo no arquivo' : 'Histórico não importado'}</b><p>{state.status === 'error' ? state.message : 'Importe seu JSON UIGF para visualizar apenas os registros presentes no arquivo.'}</p></div><button className="outline-button" type="button" onClick={onImport} disabled={state.status === 'loading'}>Importar UIGF <span>›</span></button></div>}
  </article>
}

function isWishArchive(state: DataState<WishArchive>): state is Extract<DataState<WishArchive>, { data: WishArchive }> {
  return state.status === 'connected' || state.status === 'partial'
}

function SectionPage({ section, accountState, wishState, onImport }: { section: Section; accountState: DataState<ImportedAccount>; wishState: DataState<WishArchive>; onImport: () => void }) {
  const hasAccount = isAccountAvailable(accountState)
  const hasWishes = isWishArchive(wishState)
  const message = section === 'Desejos' || section === 'Histórico'
    ? hasWishes ? `${wishState.status === 'connected' ? wishState.data.records.length : 0} registros importados · origem ${wishState.status === 'connected' ? wishState.provenance.sourceLabel : 'desconhecida'}` : 'Importe seu histórico UIGF para consultar desejos.'
    : hasAccount ? 'Os dados desta área dependem dos campos disponíveis na fonte importada.' : 'A conexão de conta HoYoLAB/Enka ainda não está configurada. Nenhum dado de perfil é presumido.'
  return <div className="section-empty-wrap"><article className="panel section-empty"><div className="empty-symbol" aria-hidden="true">◇</div><div className="eyebrow gold-text">SORRISU · ARQUIVO PESSOAL</div><h1>{section}</h1><p>{message}</p>{(section === 'Desejos' || section === 'Histórico') && <button className="primary-button" type="button" onClick={onImport}><span>＋</span> Importar UIGF</button>}</article></div>
}

function ConnectionsSettings({ uid, onUidChange, queryState, onQuery, onImportPreview, syncHistory, importedAccounts, wishState }: {
  uid: string; onUidChange: (value: string) => void; queryState: DataState<EnkaPreview>; onQuery: () => void
  onImportPreview: () => void; syncHistory: SyncHistoryEntry[]; importedAccounts: ImportedAccount[]; wishState: DataState<WishArchive>
}) {
  const preview = queryState.status === 'connected' || queryState.status === 'partial' ? queryState.data : undefined
  const importedEnkaCount = importedAccounts.filter((account) => account.provenance.source === 'enka').length
  const activeImportedEnka = [...importedAccounts].reverse().find((account) => account.provenance.source === 'enka')
  return <div className="page-content settings-page">
    <div className="page-heading"><div><div className="eyebrow gold-text">FONTES DE DADOS · PRIVACIDADE LOCAL</div><h1>Configurações <em>/ Conexões</em></h1><p>Consulte uma fonte, revise a prévia e confirme antes de importar.</p></div></div>
    <section className="source-status-grid" aria-label="Estado das fontes de dados">
      <div className="panel source-status-card"><span>PERFIL LOCAL</span><b>Ativo neste navegador</b><small>Dados importados ficam no armazenamento local.</small></div>
      <div className="panel source-status-card"><span>SHOWCASE ENKA</span><b>{activeImportedEnka ? `Importado · UID ${activeImportedEnka.uid ?? 'indisponível'}` : 'Não importado'}</b><small>{activeImportedEnka ? 'Dados públicos parciais do showcase.' : 'A consulta não autentica a conta HoYoverse.'}</small></div>
      <div className="panel source-status-card"><span>HOYOLAB / HOYOVERSE</span><b>Não autenticado</b><small>O SORRISU não solicitou senha nem cookies.</small></div>
      <div className="panel source-status-card"><span>HISTÓRICO DE DESEJOS</span><b>{isWishArchive(wishState) ? `${wishState.data.records.length.toLocaleString('pt-BR')} registros` : 'Não importado'}</b><small>{isWishArchive(wishState) ? `Fonte separada · ${wishState.provenance.sourceLabel}` : 'Importação UIGF independente do showcase.'}</small></div>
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
            {preview.account.characters.length ? <div className="preview-characters">{preview.account.characters.map((character) => <div className="preview-character" key={character.id}><div className="preview-character-art"><AssetImage src={character.avatarUrl} alt={`Ícone oficial de ${character.name}`} title={character.assetSources?.avatar} fallback={<small>Ícone oficial pendente</small>} /></div><div><b>{character.name}</b><span>{character.level !== undefined ? `Nv. ${character.level}` : 'Nível não fornecido'}{character.element ? ` · ${character.element}` : ''}</span><small>{character.weapon ? character.weapon.name : 'Arma não identificada'} · {character.artifacts?.length ?? 0} artefato(s)</small></div></div>)}</div> : <div className="connection-message">A consulta retornou perfil, mas nenhum personagem detalhado no showcase.</div>}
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
