import type { CSSProperties } from 'react'
import type { DataState, ImportedAccount, ImportedAccountCharacter, WishArchive } from '../data/accountData'
import type { AkashaCacheRecord } from '../data/akashaData'
import { getCurrentAbyss, normalizeExplorations } from '../data/accountPresentation'
import type { UidAccountData, AccountWorkspace } from '../data/accountWorkspace'
import { getRegionBackground, getRegionalOverlay, getTeyvatBackground } from '../data/themeConfig'
import { AccountOverview } from './AccountOverview'
import type { OverviewMetric } from './AccountOverview'
import { CharacterCard } from './CharacterCard'
import { ElementalAtmosphere } from './ElementalAtmosphere'
import { ContextualToolLauncher } from './ContextualToolLauncher'
import { EmptyOrUnavailableState } from './EmptyOrUnavailableState'
import { RegionProgress } from './RegionProgress'
import { SourceBadge } from './SourceBadge'
import { CharacterAvatar } from './CharacterAvatar'
import { resolveWishItem } from '../data/wishAnalytics'
import { recentAccountActivity, recentWishRecords } from '../data/teyvatHome'
import { akashaCompetitiveTier, akashaTopPercent, sortAkashaRankings, visibleAkashaSnapshot } from '../services/akashaService'

function isAvailable(state: DataState<ImportedAccount>): state is Extract<DataState<ImportedAccount>, { data: ImportedAccount }> {
  return state.status === 'connected' || state.status === 'partial'
}

function rawCount(value: unknown, keys: string[]): number | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const record = value as Record<string, unknown>
  for (const key of keys) {
    const candidate = record[key]
    if (typeof candidate === 'number' && Number.isFinite(candidate)) return candidate
  }
  return undefined
}

export function TeyvatNexusHome({ accountState, characters, selectedCharacter, onSelectCharacter, onOpenCharacter, onOpenWishes, onOpenExploration, onOpenRankings, onImportWishes, onUpdateAll, updating, workspace, hoyolab, wishState }: {
  accountState: DataState<ImportedAccount>
  characters: ImportedAccountCharacter[]
  selectedCharacter: ImportedAccountCharacter | null
  onSelectCharacter: (id: string) => void
  onOpenCharacter: (id?: string) => void
  onOpenWishes: () => void
  onOpenExploration: () => void
  onOpenRankings: () => void
  onImportWishes: () => void
  onUpdateAll: () => void
  updating: boolean
  workspace: AccountWorkspace
  hoyolab?: UidAccountData['hoyolab']
  wishState: DataState<WishArchive>
}) {
  const account = isAvailable(accountState) ? accountState.data : undefined
  const regions = normalizeExplorations(hoyolab?.data.explorations, hoyolab?.provenance.sourceLabel === 'HoYoLAB · Local Bridge' ? 'genshin-py-0-1000' : 'auto')
  const archive = wishState.status === 'connected' || wishState.status === 'partial' ? wishState.data : undefined
  const akashaCache: AkashaCacheRecord | undefined = workspace.activeUid ? workspace.dataByUid[workspace.activeUid]?.akasha : undefined
  const { snapshot: akashaSnapshot, stale: akashaStale } = visibleAkashaSnapshot(akashaCache)
  const competitiveRankings = sortAkashaRankings(akashaSnapshot?.rankings ?? [])
  const rankedCharacterIds = new Set<number>()
  const topCharacters = competitiveRankings.filter((ranking) => {
    if (rankedCharacterIds.has(ranking.characterId) || akashaTopPercent(ranking) === undefined) return false
    rankedCharacterIds.add(ranking.characterId)
    return true
  }).slice(0, 3)
  const characterById = new Map(characters.filter((character) => /^\d+$/.test(character.id)).map((character) => [Number(character.id), character]))
  const recentWishes = archive ? recentWishRecords(archive.records) : []
  const abyss = getCurrentAbyss(hoyolab?.data.abyss, characters)
  const achievementCount = account?.finishAchievementCount ?? rawCount(hoyolab?.data.stats, ['finish_achievement_num', 'finishAchievementCount', 'achievement_count'])
  const exploredCount = regions.filter((region) => region.percentage !== undefined).length
  const metrics: OverviewMetric[] = [
    { label: 'Personagens', value: characters.length || undefined, note: characters.length ? 'na conta ativa' : 'Aguardando importação', icon: '♙', unavailable: 'Indisponível', onClick: characters.length ? onOpenCharacter : undefined },
    { label: 'Exploração', value: exploredCount || undefined, note: exploredCount ? 'regiões com progresso' : 'Fonte HoYoLAB indisponível', icon: '⌖', unavailable: 'Indisponível', onClick: regions.length ? onOpenExploration : undefined },
    { label: 'Conquistas', value: achievementCount, note: achievementCount !== undefined ? 'valor recebido da fonte' : 'Não fornecido', icon: '♜', unavailable: 'Indisponível' },
    { label: 'Abismo', value: abyss?.totalStars !== undefined ? `${abyss.totalStars}★` : undefined, note: abyss?.season !== undefined ? `temporada ${abyss.season}` : 'Dados HoYoLAB não disponíveis', icon: '✧', unavailable: 'Indisponível', onClick: abyss ? onOpenExploration : undefined },
    { label: 'Desejos', value: archive?.records.length || undefined, note: archive ? 'registros importados' : 'Importação UIGF pendente', icon: '✦', unavailable: 'Indisponível', onClick: archive ? onOpenWishes : onImportWishes },
  ]
  const profileName = workspace.accounts.find((item) => item.uid === workspace.activeUid)?.nickname ?? account?.nickname ?? 'Perfil local'
  const sourceAt = account?.provenance.lastUpdated ?? account?.provenance.importedAt
  const activity = recentAccountActivity(workspace.history, workspace.activeUid)
  const regionalOverlay = getRegionalOverlay(selectedCharacter?.element)
  const heroStyle = {
    '--nexus-scene-image': `url("${selectedCharacter ? getRegionBackground(selectedCharacter.nation) ?? getTeyvatBackground() : getTeyvatBackground()}")`,
    '--nexus-element-glow': regionalOverlay?.glow ?? 'rgba(91, 160, 228, .18)',
  } as CSSProperties
  const selectedIndex = selectedCharacter ? characters.findIndex((character) => character.id === selectedCharacter.id) : -1
  const visibleCharacters = characters.length <= 5 || selectedIndex < 0
    ? characters.slice(0, 5)
    : Array.from({ length: 5 }, (_, offset) => characters[(selectedIndex + offset - 2 + characters.length) % characters.length])
  const stepCharacter = (step: number) => {
    if (!characters.length) return
    const nextIndex = selectedIndex < 0 ? (step > 0 ? 0 : characters.length - 1) : (selectedIndex + step + characters.length) % characters.length
    onSelectCharacter(characters[nextIndex].id)
  }

  return <div className="teyvat-home">
    <section className="nexus-hero" aria-label="Visão geral da conta" data-element={selectedCharacter?.element?.toLowerCase() ?? 'unknown'} style={heroStyle}>
      {selectedCharacter && <ElementalAtmosphere element={selectedCharacter.element} />}
      <div className="nexus-hero-copy"><span className="nexus-kicker">GENSHIN ACCOUNT CENTER</span><p>Bem-vindo à sua jornada,</p><h1>{profileName}<span>✧</span></h1><p className="nexus-hero-subtitle">Seu arquivo de Teyvat, reunido em um só lugar.</p><div className="nexus-hero-meta"><span>{workspace.activeUid ? `UID ${workspace.activeUid}` : 'Nenhuma conta selecionada'}</span><SourceBadge source={account?.provenance.sourceLabel} updatedAt={sourceAt} /></div>{selectedCharacter && <p className="nexus-hero-featured-name">Em destaque <b>{selectedCharacter.name}</b>{selectedCharacter.level !== undefined ? ` · Nv. ${selectedCharacter.level}` : ''}</p>}<button className="nexus-gold-button" type="button" onClick={() => onOpenCharacter(selectedCharacter?.id)} disabled={!selectedCharacter}>Abrir ficha <span>→</span></button></div>
      <div className="nexus-hero-character" aria-label={selectedCharacter ? `Personagem em destaque: ${selectedCharacter.name}` : 'Personagem indisponível'}>
        {selectedCharacter && <CharacterAvatar key={selectedCharacter.id} src={selectedCharacter.splashArtUrl} characterId={selectedCharacter.id} element={selectedCharacter.element} name={selectedCharacter.name} title={selectedCharacter.assetSources?.splash} className="nexus-hero-avatar" altKind="artwork" />}
      </div>
      <div className="nexus-hero-actions"><button type="button" onClick={onOpenRankings}>Rankings Akasha ↗</button><button type="button" onClick={onUpdateAll} disabled={updating || !workspace.activeUid}>{updating ? 'Atualizando fontes…' : 'Atualizar fontes'}</button></div>
    </section>

    <AccountOverview metrics={metrics} />

    <section className="nexus-panel nexus-characters-panel"><div className="nexus-panel-heading"><div><small>ELENCO IMPORTADO</small><h2>Personagens da conta</h2></div><SourceBadge source={characters.length ? [...new Set(characters.map((character) => character.provenance.sourceLabel))].join(' · ') : undefined} /><button type="button" className="nexus-text-action" onClick={() => onOpenCharacter()}>Abrir ficha <span>→</span></button></div>
      {characters.length ? <div className="nexus-character-carousel"><button className="nexus-carousel-step" type="button" onClick={() => stepCharacter(-1)} aria-label="Personagem anterior">‹</button><div className="nexus-character-grid" aria-live="polite">{visibleCharacters.map((character) => <CharacterCard key={character.id} character={character} selected={character.id === selectedCharacter?.id} onSelect={() => onSelectCharacter(character.id)} />)}</div><button className="nexus-carousel-step" type="button" onClick={() => stepCharacter(1)} aria-label="Próximo personagem">›</button></div> : <EmptyOrUnavailableState title={accountState.status === 'loading' ? 'Consultando personagens' : 'Personagens ainda não disponíveis'} detail={accountState.status === 'error' ? accountState.message : 'Importe o showcase Enka ou sincronize HoYoLAB para ver os personagens reais deste UID.'} />}
    </section>

    <RegionProgress regions={regions} onOpen={onOpenExploration} />

    <div className="nexus-home-columns">
      <section className="nexus-panel nexus-wishes-panel"><div className="nexus-panel-heading"><div><small>HISTÓRICO UIGF / PAIMON.MOE</small><h2>Desejos recentes</h2></div><button className="nexus-text-action" type="button" onClick={onOpenWishes}>Ver histórico <span>→</span></button></div>
        {recentWishes.length ? <><SourceBadge source={archive?.provenance.sourceLabel} updatedAt={archive?.provenance.lastUpdated ?? archive?.provenance.importedAt} /><div className="nexus-recent-list">{recentWishes.map((wish) => <article key={wish.id}><span className="nexus-rarity-mark">{wish.rarity ? `${wish.rarity}★` : '—'}</span><div><b>{resolveWishItem(wish).name}</b><small>{wish.banner ?? `Banner ${wish.gachaType}`} · {wish.time}</small></div></article>)}</div></> : <EmptyOrUnavailableState title="Histórico não importado" detail={wishState.status === 'error' ? wishState.message : 'Importe um arquivo compatível para consultar desejos e pity reais.'} action={{ label: 'Importar arquivo', onClick: onImportWishes }} />}
      </section>
      <section className="nexus-panel nexus-activity-panel"><div className="nexus-panel-heading"><div><small>REGISTROS LOCAIS</small><h2>Atividade recente</h2></div><SourceBadge source="Histórico de sincronização" /></div>
        {activity.length ? <div className="nexus-recent-list">{activity.map((entry, index) => <article key={`${entry.source}-${entry.at}-${index}`}><span className={`nexus-activity-dot ${entry.outcome}`} /><div><b>{entry.source === 'enka' ? 'Enka.Network' : entry.source === 'hoyolab' ? 'HoYoLAB' : 'Desejos UIGF'} · {entry.outcome === 'success' ? 'sincronizado' : entry.outcome === 'partial' ? 'dados parciais' : entry.outcome === 'imported' ? 'importado' : entry.outcome === 'auth_expired' ? 'autenticação expirada' : 'falha registrada'}</b><small>{new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(entry.at))}{entry.count !== undefined ? ` · ${entry.count} registro(s)` : ''}</small></div></article>)}</div> : <EmptyOrUnavailableState title="Sem atividade registrada" detail="Consultas e importações reais desta conta aparecerão aqui após ocorrerem." />}
      </section>
    </div>
    <section className="nexus-panel nexus-akasha-preview" aria-label="Resumo competitivo Akasha">
      <div className="nexus-panel-heading"><div><small>RANKING EXTERNO</small><h2>Akasha System · melhores posições</h2></div><button className="nexus-text-action" type="button" onClick={onOpenRankings}>Ver todos os rankings <span>→</span></button></div>
      {topCharacters.length ? <div className="nexus-akasha-results">{topCharacters.map((ranking) => {
        const character = characterById.get(ranking.characterId)
        const topPercent = akashaTopPercent(ranking)
        const tier = akashaCompetitiveTier(topPercent)
        return <article className="nexus-akasha-result-card" key={`${ranking.characterId}-${ranking.leaderboard}-${ranking.variant ?? ''}`}>
          {character?.avatarUrl ? <CharacterAvatar src={character.avatarUrl} characterId={character.id} element={character.element} name={character.name} className="nexus-akasha-avatar" /> : <span className="nexus-akasha-avatar nexus-akasha-id-avatar">ID</span>}
          <div><b>{character?.name ?? `ID ${ranking.characterId}`}</b><small>{ranking.leaderboard}{ranking.variant ? ` · ${ranking.variant}` : ''}</small></div>
          {topPercent !== undefined && <span className={`nexus-akasha-tier tier-${tier}`}>Top {new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(topPercent)}%</span>}
          {ranking.ranking !== undefined && ranking.outOf !== undefined && <strong>#{ranking.ranking.toLocaleString('pt-BR')} / {ranking.outOf.toLocaleString('pt-BR')}</strong>}
        </article>
      })}</div> : <p className="nexus-akasha-status">Nenhum ranking importado para esta conta. Abra Rankings para importar o snapshot JSON do Akasha.</p>}
      {akashaSnapshot && <small className="nexus-akasha-attribution">Akasha.cv · {akashaStale ? 'última resposta válida' : 'snapshot válido'} · {new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(akashaSnapshot.fetchedAt))}</small>}
    </section>
    <ContextualToolLauncher />
    <div className="nexus-data-note">Os indicadores refletem somente os dados disponíveis para o UID ativo. Fontes ausentes permanecem indisponíveis; atalhos externos não recebem dados automaticamente.</div>
  </div>
}
