import type { ExplorationEntry } from '../data/accountPresentation'
import { formatExploration } from '../data/accountPresentation'
import { EmptyOrUnavailableState } from './EmptyOrUnavailableState'
export function RegionProgress({ regions, onOpen }: { regions: ExplorationEntry[]; onOpen: () => void }) {
  return <section className="nexus-panel nexus-regions-panel"><div className="nexus-panel-heading"><div><small>JORNADA</small><h2>Progresso de Teyvat</h2></div><button type="button" className="nexus-text-action" onClick={onOpen}>Ver exploração <span>→</span></button></div>
    {regions.length ? <div className="nexus-region-grid">{regions.map((region, index) => <article className="nexus-region-card" key={`${region.id ?? region.name}-${index}`}><div className="nexus-region-scene" data-region={region.name.toLowerCase()} /><div className="nexus-region-caption"><b>{region.name}</b><span>{region.percentage !== undefined ? formatExploration(region.percentage) : 'Progresso indisponível'}</span></div>{region.percentage !== undefined && <div className="nexus-region-meter"><i style={{ width: `${Math.max(0, Math.min(region.percentage, 100))}%` }} /></div>}<small>{region.percentage !== undefined ? 'Fonte HoYoLAB' : 'Sem percentual fornecido'}</small></article>)}</div> : <EmptyOrUnavailableState title="Progresso regional indisponível" detail="Sincronize os dados HoYoLAB para exibir apenas as regiões e percentuais recebidos." />}
  </section>
}
