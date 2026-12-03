import { useMemo, useState } from 'react'
import type { DataState, ImportedAccount, ImportedAccountCharacter } from '../data/accountData'
import { filterAndSortCharacters } from '../data/characterGallery'
import type { CharacterGalleryFilters } from '../data/characterGallery'
import { CharacterCard } from './CharacterCard'
import { EmptyOrUnavailableState } from './EmptyOrUnavailableState'
import { SourceBadge } from './SourceBadge'

const ELEMENTS = ['Pyro', 'Hydro', 'Anemo', 'Electro', 'Dendro', 'Cryo', 'Geo']

export function CharactersGallery({ characters, accountState, selectedId, onOpenCharacter }: {
  characters: ImportedAccountCharacter[]
  accountState: DataState<ImportedAccount>
  selectedId?: string | null
  onOpenCharacter: (id: string) => void
}) {
  const [filters, setFilters] = useState<CharacterGalleryFilters>({ search: '', element: '', rarity: '', origin: 'all', sort: 'level' })
  const visible = useMemo(() => filterAndSortCharacters(characters, filters), [characters, filters])
  const setFilter = <K extends keyof CharacterGalleryFilters>(key: K, value: CharacterGalleryFilters[K]) => setFilters((current) => ({ ...current, [key]: value }))
  const originSummary = (origin: CharacterGalleryFilters['origin']) => origin === 'enka-build' ? 'Build Enka' : origin === 'hoyolab-base' ? 'Base HoYoLAB' : 'Todos'

  return <section className="page-content character-gallery" aria-labelledby="character-gallery-title">
    <header className="page-heading character-gallery-heading"><div><div className="eyebrow gold-text">ELENCO REAL · UID ATIVO</div><h1 id="character-gallery-title">Personagens</h1><p>Personagens importados das fontes deste perfil, sem completar dados ausentes.</p></div><SourceBadge source={characters.length ? [...new Set(characters.map((character) => character.provenance.sourceLabel))].join(' · ') : undefined} /><b className="character-gallery-count">{characters.length} na conta</b></header>
    <div className="character-gallery-controls" aria-label="Filtros e ordenação de personagens">
      <label className="character-gallery-search">Buscar por nome<input type="search" value={filters.search} onChange={(event) => setFilter('search', event.target.value)} placeholder="Ex.: Yelan" /></label>
      <label>Elemento<select value={filters.element} onChange={(event) => setFilter('element', event.target.value)}><option value="">Todos</option>{ELEMENTS.map((element) => <option key={element}>{element}</option>)}</select></label>
      <label>Raridade<select value={filters.rarity} onChange={(event) => setFilter('rarity', event.target.value)}><option value="">Todas</option><option value="5">5 estrelas</option><option value="4">4 estrelas</option></select></label>
      <label>Origem<select value={filters.origin} onChange={(event) => setFilter('origin', event.target.value as CharacterGalleryFilters['origin'])}><option value="all">Todos</option><option value="enka-build">Build Enka</option><option value="hoyolab-base">Base HoYoLAB</option></select></label>
      <label>Ordenar por<select value={filters.sort} onChange={(event) => setFilter('sort', event.target.value as CharacterGalleryFilters['sort'])}><option value="level">Nível</option><option value="rarity">Raridade</option><option value="constellation">Constelação</option><option value="name">Nome</option></select></label>
    </div>
    {visible.length ? <div className="character-gallery-grid" aria-live="polite">{visible.map((character) => <CharacterCard key={character.id} character={character} selected={character.id === selectedId} onSelect={() => onOpenCharacter(character.id)} />)}</div> : <EmptyOrUnavailableState title={characters.length ? 'Nenhum resultado para estes filtros' : accountState.status === 'loading' ? 'Consultando personagens' : 'Elenco ainda não disponível'} detail={characters.length ? 'Ajuste ou limpe os filtros para ver outros personagens.' : accountState.status === 'error' ? accountState.message : 'Importe o showcase Enka ou sincronize os dados base HoYoLAB do UID ativo.'} action={characters.length && (filters.search || filters.element || filters.rarity || filters.origin !== 'all') ? { label: 'Limpar filtros', onClick: () => setFilters((current) => ({ ...current, search: '', element: '', rarity: '', origin: 'all' })) } : undefined} />}
    {visible.length > 0 && <div className="character-gallery-results"><span>{visible.length} resultado(s) · filtro de origem: {originSummary(filters.origin)}</span><span>Build Enka e roster HoYoLAB são identificados separadamente.</span></div>}
  </section>
}
