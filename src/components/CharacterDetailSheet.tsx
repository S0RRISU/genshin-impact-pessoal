import { useState, type CSSProperties } from 'react'
import type { ImportedAccountCharacter } from '../data/accountData'
import type { AkashaCacheRecord } from '../data/akashaData'
import type { BuildSnapshot } from '../data/buildHistory'
import { getCharacterAssets, getRegionBackground, getTeyvatBackground } from '../data/themeConfig'
import { formatAttribute } from '../data/overviewPresentation'
import { akashaProfileUrl, findCharacterRankings, visibleAkashaSnapshot } from '../services/akashaService'
import { BuildHistory } from './BuildHistory'
import { ContextualToolLauncher } from './ContextualToolLauncher'
import { EmptyOrUnavailableState } from './EmptyOrUnavailableState'
import { SourceBadge } from './SourceBadge'
import { ElementalAtmosphere } from './ElementalAtmosphere'

const STAT_LABELS: Record<string, string> = {
  maxHp: 'Vida Máxima', attack: 'ATQ', defense: 'DEF', elementalMastery: 'Proficiência Elemental',
  critRate: 'Taxa Crítica', critDmg: 'Dano Crítico', energyRecharge: 'Recarga de Energia',
  hydroBonus: 'Bônus Hydro', pyroBonus: 'Bônus Pyro', electroBonus: 'Bônus Electro', cryoBonus: 'Bônus Cryo',
  anemoBonus: 'Bônus Anemo', geoBonus: 'Bônus Geo', dendroBonus: 'Bônus Dendro', physicalBonus: 'Bônus Físico',
}

const SLOT_LABELS: Record<string, string> = {
  EQUIP_BRACER: 'Flor da Vida', EQUIP_NECKLACE: 'Pluma da Morte', EQUIP_SHOES: 'Areias do Tempo',
  EQUIP_RING: 'Cálice de Eonothem', EQUIP_DRESS: 'Tiara de Logos',
}

function displayNumber(value: number, percent = false) {
  return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: percent ? 1 : Number.isInteger(value) ? 0 : 2 }).format(value)
}

function artifactCV(artifact: NonNullable<ImportedAccountCharacter['artifacts']>[number]): number | undefined {
  const rate = artifact.substats?.find((stat) => /taxa cr[ií]tica|critical rate|FIGHT_PROP_CRITICAL(?:$|_)/i.test(stat.name) && !/HURT/i.test(stat.name))?.value
  const damage = artifact.substats?.find((stat) => /dano cr[ií]tico|critical damage|FIGHT_PROP_CRITICAL_HURT/i.test(stat.name))?.value
  return rate !== undefined && damage !== undefined ? rate * 2 + damage : undefined
}

function originLabel(character: ImportedAccountCharacter) {
  if (character.hasDetailedBuild) return 'Build Enka'
  if (character.sourceProvenance?.hoyolab || character.provenance.source === 'hoyolab') return 'Base HoYoLAB'
  if (character.sourceProvenance?.enka || character.provenance.source === 'enka') return 'Showcase Enka · detalhes limitados'
  return character.provenance.sourceLabel
}

function rankFormat(value: number) {
  return value.toLocaleString('pt-BR')
}

function DataDisclosure({ label, children }: { label: string; children: string[] }) {
  return <details className="character-detail-tooltip"><summary aria-label={label} title={label}>i</summary><div role="tooltip">{children.map((line, index) => <span key={`${line}-${index}`}>{line}</span>)}</div></details>
}

function OptionalAsset({ src, alt, className, fallback }: { src?: string; alt: string; className: string; fallback: string }) {
  const [failed, setFailed] = useState(false)
  return src && !failed ? <img className={className} src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} /> : <span className={`${className} asset-unavailable`}>{fallback}</span>
}

export function CharacterDetailSheet({ characters, character, uid, onSelectCharacter, onBack, backLabel, snapshots, historyError, akashaCache }: {
  characters: ImportedAccountCharacter[]
  character: ImportedAccountCharacter
  uid?: string
  onSelectCharacter: (id: string) => void
  onBack: () => void
  backLabel: string
  snapshots: BuildSnapshot[]
  historyError: boolean
  akashaCache?: AkashaCacheRecord
}) {
  const [failedSplash, setFailedSplash] = useState<string>()
  const [failedCostume, setFailedCostume] = useState<string>()
  const [loadedCostume, setLoadedCostume] = useState<string>()
  const assets = getCharacterAssets(character)
  const scene = getRegionBackground(character.nation) ?? getTeyvatBackground()
  const splash = assets.characterSplashArt && assets.characterSplashArt !== failedSplash ? assets.characterSplashArt : undefined
  const costume = character.costumeArtUrl && character.costumeArtUrl !== failedCostume ? character.costumeArtUrl : undefined
  const artwork = costume ?? splash
  const currentIndex = characters.findIndex((item) => item.id === character.id)
  const weapon = character.weapon ?? character.baseWeapon
  const slotOrder = Object.keys(SLOT_LABELS)
  const artifacts = [...(character.artifacts ?? [])].sort((a, b) => {
    const left = slotOrder.indexOf(a.slot ?? '')
    const right = slotOrder.indexOf(b.slot ?? '')
    return (left < 0 ? 99 : left) - (right < 0 ? 99 : right)
  }).slice(0, 5)
  const sets = new Map<string, number>()
  artifacts.forEach((artifact) => { if (artifact.setName) sets.set(artifact.setName, (sets.get(artifact.setName) ?? 0) + 1) })
  const activeSets = [...sets].filter(([, count]) => count >= 2)
  const stats = Object.entries(character.stats ?? {}).filter(([key, value]) => key in STAT_LABELS && Number.isFinite(value))
  const cache = akashaCache?.uid === uid ? akashaCache : undefined
  const { snapshot, stale } = visibleAkashaSnapshot(cache)
  const rankings = findCharacterRankings(cache, character.id)
  const profileUrl = akashaProfileUrl(uid)

  function stepCharacter(direction: number) {
    if (!characters.length || currentIndex < 0) return
    onSelectCharacter(characters[(currentIndex + direction + characters.length) % characters.length].id)
  }

  return <section className="page-content character-detail-page" aria-labelledby="character-detail-title">
    <header className="character-detail-toolbar"><button type="button" className="character-detail-back" onClick={onBack}>‹ <span>{backLabel}</span></button><div className="character-detail-switcher"><button type="button" onClick={() => stepCharacter(-1)} aria-label="Personagem anterior" disabled={characters.length < 2}>‹</button><span>{currentIndex + 1} / {characters.length}</span><button type="button" onClick={() => stepCharacter(1)} aria-label="Próximo personagem" disabled={characters.length < 2}>›</button></div></header>

    <section className="character-detail-hero" data-element={character.element?.toLowerCase() ?? 'unknown'} style={{ '--character-scene-image': `url("${scene}")` } as CSSProperties}>
      <ElementalAtmosphere element={character.element} />
      <div className="character-detail-art" aria-label={`Arte de ${character.name}`}>
        {artwork ? <img src={artwork} alt={costume ? `Visual de roupa alternativa de ${character.name}` : `Arte oficial de ${character.name}`} onLoad={() => { if (costume) setLoadedCostume(costume) }} onError={() => { if (costume) setFailedCostume(costume); else if (splash) setFailedSplash(splash) }} /> : <span className="character-detail-fallback asset-unavailable">Arte oficial indisponível</span>}
      </div>
      <div className="character-detail-identity"><span className="eyebrow gold-text">FICHA DO PERSONAGEM</span><h1 id="character-detail-title">{character.name}</h1><div className="character-detail-tags">
        {character.element && <span>{character.element}</span>}{character.nation && <span>{character.nation}</span>}{character.rarity !== undefined && <span className={`rarity-stars rarity-${character.rarity}`} aria-label={`${character.rarity} estrelas`}>{'★'.repeat(Math.max(0, Math.min(5, character.rarity)))}</span>}
      </div><div className="character-detail-level">{character.level !== undefined ? `Nv. ${character.level}` : 'Nível indisponível'}{character.constellation !== undefined ? ` · C${character.constellation}` : ''}{character.friendship !== undefined ? ` · Amizade ${character.friendship}` : ''}</div>
      <div className="character-detail-sources"><SourceBadge source={originLabel(character)} updatedAt={character.provenance.lastUpdated ?? character.provenance.importedAt} />{character.sourceProvenance?.hoyolab && <SourceBadge source="HoYoLAB · dados base" updatedAt={character.sourceProvenance.hoyolab.lastUpdated ?? character.sourceProvenance.hoyolab.importedAt} />}{character.sourceProvenance?.enka && <SourceBadge source="Enka.Network · showcase" updatedAt={character.sourceProvenance.enka.lastUpdated ?? character.sourceProvenance.enka.importedAt} />}{costume && loadedCostume === costume && <SourceBadge source="Roupa equipada · Enka" />}</div>
      </div>
    </section>

    <div className="character-detail-columns">
      <section className="nexus-panel character-detail-equipment"><div className="nexus-panel-heading"><div><small>EQUIPAMENTO</small><h2>Arma equipada</h2></div></div>
        {weapon ? <div className="character-detail-weapon"><OptionalAsset src={weapon.iconUrl} alt={`Ícone de ${weapon.name}`} className="character-detail-weapon-image character-detail-weapon-pending" fallback="Ícone pendente" /><div><b>{weapon.name}</b><small>{[weapon.level !== undefined ? `Nv. ${weapon.level}` : undefined, weapon.refinement !== undefined ? `R${weapon.refinement}` : undefined, weapon.rarity !== undefined ? `${weapon.rarity}★` : undefined, weapon.baseAttack !== undefined ? `ATQ Básico ${formatAttribute('attack', weapon.baseAttack)}` : undefined].filter(Boolean).join(' · ') || 'Detalhes adicionais não fornecidos'}</small><SourceBadge source={weapon.provenance.sourceLabel} updatedAt={weapon.provenance.lastUpdated ?? weapon.provenance.importedAt} /><DataDisclosure label={`Detalhes importados da arma ${weapon.name}`} children={[`Nome: ${weapon.name}`, ...(weapon.level !== undefined ? [`Nível: ${weapon.level}`] : []), ...(weapon.refinement !== undefined ? [`Refino: ${weapon.refinement}`] : []), ...(weapon.baseAttack !== undefined ? [`ATQ Básico: ${String(weapon.baseAttack)}`] : []), `Origem: ${weapon.provenance.sourceLabel}`, ...(weapon.provenance.importedAt ? [`Importado em: ${weapon.provenance.importedAt}`] : []), ...(weapon.provenance.externalId ? [`ID externo: ${weapon.provenance.externalId}`] : [])]} /></div></div> : <EmptyOrUnavailableState title="Arma indisponível" detail={character.hasDetailedBuild ? 'A fonte não forneceu uma arma equipada para este personagem.' : 'Armas detalhadas dependem do showcase Enka; dados base HoYoLAB são mostrados quando recebidos.'} />}
        <div className="character-detail-stats"><div className="nexus-panel-heading"><div><small>VALORES IMPORTADOS</small><h2>Atributos</h2></div></div>{stats.length ? stats.map(([key, value]) => <div className="character-detail-stat" key={key}><span>{STAT_LABELS[key]}</span><b>{formatAttribute(key, value)}</b><DataDisclosure label={`Detalhes de ${STAT_LABELS[key]}`} children={[`Valor importado: ${String(value)}`, `Origem: ${character.provenance.sourceLabel}`, ...(character.provenance.importedAt ? [`Importado em: ${character.provenance.importedAt}`] : [])]} /></div>) : <EmptyOrUnavailableState title="Atributos indisponíveis" detail="A fonte não forneceu atributos detalhados para este personagem." />}</div>
      </section>

      <section className="nexus-panel character-detail-artifacts"><div className="nexus-panel-heading"><div><small>EQUIPAMENTO IMPORTADO</small><h2>Artefatos <span>{artifacts.length}/5 recebidos</span></h2></div><span className="character-detail-evaluation">Avaliação pessoal · Não calculada<br />Percentil global · Indisponível</span></div>
        {artifacts.length ? <div className="character-detail-artifact-list">{artifacts.map((artifact) => {
          const cv = artifactCV(artifact)
          return <article className="character-detail-artifact" key={artifact.id}><div className="character-detail-artifact-icon"><OptionalAsset src={artifact.iconUrl} alt={`Ícone de ${artifact.name}`} className="character-detail-artifact-image" fallback="Asset pendente" /></div><div className="character-detail-artifact-body"><b>{artifact.slot ? SLOT_LABELS[artifact.slot] ?? artifact.name : artifact.name}</b><span>{artifact.setName ?? 'Conjunto não informado'}{artifact.level !== undefined ? ` · +${artifact.level}` : ''}</span><strong>{artifact.mainStat ? `${artifact.mainStat.name} · ${displayNumber(artifact.mainStat.value, /%|crit|recarga|bônus/i.test(artifact.mainStat.name))}${/%|crit|recarga|bônus/i.test(artifact.mainStat.name) ? '%' : ''}` : 'Atributo principal indisponível'}</strong><div className="character-detail-substats">{(artifact.substats ?? []).map((stat, index) => <span key={`${stat.name}-${index}`}>{stat.name}<b>{displayNumber(stat.value, /%|crit|recarga|bônus/i.test(stat.name))}{/%|crit|recarga|bônus/i.test(stat.name) ? '%' : ''}</b></span>)}{!artifact.substats?.length && <small>Subatributos indisponíveis</small>}</div></div><b className="character-detail-cv">CV {cv !== undefined ? displayNumber(cv, true) : '—'}</b><DataDisclosure label={`Dados importados de ${artifact.name}`} children={[`Peça: ${artifact.name}`, ...(artifact.mainStat ? [`Atributo principal: ${artifact.mainStat.name} · ${String(artifact.mainStat.value)}`] : []), ...(artifact.substats ?? []).map((stat) => `Subatributo: ${stat.name} · ${String(stat.value)}`), `CV: ${cv !== undefined ? `2 × ${String(artifact.substats?.find((stat) => /taxa cr[ií]tica|critical rate|FIGHT_PROP_CRITICAL(?:$|_)/i.test(stat.name) && !/HURT/i.test(stat.name))?.value)} + ${String(artifact.substats?.find((stat) => /dano cr[ií]tico|critical damage|FIGHT_PROP_CRITICAL_HURT/i.test(stat.name))?.value)} = ${String(cv)}` : 'Indisponível'}`, `Origem: ${artifact.provenance.sourceLabel}`, ...(artifact.provenance.importedAt ? [`Importado em: ${artifact.provenance.importedAt}`] : []), ...(artifact.provenance.externalId ? [`ID externo: ${artifact.provenance.externalId}`] : [])]} /></article>
        })}</div> : <EmptyOrUnavailableState title="Artefatos indisponíveis" detail={character.hasDetailedBuild ? 'Nenhum artefato equipado foi recebido nesta resposta.' : 'Esta fonte ainda não forneceu artefatos para o personagem.'} />}
        {activeSets.length > 0 && <div className="character-detail-set-summary"><b>Conjuntos recebidos</b>{activeSets.map(([name, count]) => <span key={name}>{count >= 4 ? '4p' : '2p'} · {name}</span>)}</div>}
      </section>

      <section className="nexus-panel character-detail-progression"><div className="nexus-panel-heading"><div><small>PROGRESSÃO</small><h2>Talentos e constelações</h2></div></div><div className="character-detail-progression-values"><div><span>Constelação ativa</span><b>{character.constellation !== undefined ? `C${character.constellation}` : 'Indisponível'}</b></div><div><span>Amizade</span><b>{character.friendship !== undefined ? character.friendship : 'Indisponível'}</b></div><div><span>Níveis de talento</span><b>Indisponível no modelo importado</b></div></div><p>Somente os campos presentes nas fontes são exibidos. Não há níveis de talento normalizados para este personagem.</p></section>

      <section className="nexus-panel character-detail-akasha"><div className="nexus-panel-heading"><div><small>FONTE EXTERNA OPCIONAL</small><h2>Akasha System</h2></div>{profileUrl && <a href={profileUrl} target="_blank" rel="noreferrer">Abrir perfil ↗</a>}</div>
        {cache && cache.fetchStatus !== 'success' && <p className="character-detail-muted">A última consulta não foi concluída. {snapshot ? 'O snapshot válido anterior continua visível.' : 'Nenhum ranking válido está disponível.'}</p>}
        {rankings.length ? <div className="character-detail-rankings">{rankings.map((ranking) => <article key={`${ranking.characterId}-${ranking.leaderboard}-${ranking.variant ?? ''}`}><b>{ranking.leaderboard}{ranking.variant ? ` · ${ranking.variant}` : ''}</b><span>{ranking.topPercent !== undefined ? `Top ${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(ranking.topPercent)}%` : 'Percentil indisponível'}{ranking.ranking !== undefined && ranking.outOf !== undefined ? ` · #${rankFormat(ranking.ranking)} / ${rankFormat(ranking.outOf)}` : ''}</span></article>)}</div> : <p className="character-detail-muted">{snapshot ? stale ? 'O último snapshot válido não tem ranking para este personagem.' : 'Nenhum ranking estruturado disponível para este personagem.' : 'Rankings indisponíveis até uma consulta pública válida.'}</p>}
      </section>
      <BuildHistory snapshots={snapshots} storageError={historyError} />
    </div>
    <ContextualToolLauncher akashaUrl={profileUrl} characterName={character.name} />
  </section>
}
