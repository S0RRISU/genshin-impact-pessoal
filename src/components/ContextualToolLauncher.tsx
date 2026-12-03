const tools = [
  { name: 'Genshin Optimizer', kind: 'Builds', url: 'https://www.genshinoptimizer.com/' },
  { name: 'KeqingMains', kind: 'Guias', url: 'https://keqingmains.com/' },
  { name: 'gcsim', kind: 'Simulação', url: 'https://gcsim.app/' },
  { name: 'Genshin Center', kind: 'Planejamento', url: 'https://www.genshin-center.com/' },
]

export function ContextualToolLauncher({ akashaUrl, characterName }: { akashaUrl?: string; characterName?: string } = {}) {
  const contextualTools = [...tools, ...(akashaUrl ? [{ name: 'Akasha System', kind: 'Rankings públicos', url: akashaUrl }] : [])]
  return <section className="nexus-panel nexus-tools-panel"><div className="nexus-panel-heading"><div><small>{characterName ? `ATALHOS · ${characterName.toLocaleUpperCase('pt-BR')}` : 'ATALHOS EXTERNOS'}</small><h2>{characterName ? 'Ferramentas para este personagem' : 'Central de ferramentas'}</h2></div></div><p>Links diretos para serviços comunitários. O SORRISU não envia automaticamente dados ou a build selecionada.</p><div className="nexus-tools-grid">{contextualTools.map((tool) => <a key={tool.name} href={tool.url} target="_blank" rel="noreferrer"><span>{tool.kind}</span><b>{tool.name}</b><i aria-hidden="true">↗</i></a>)}</div></section>
}
