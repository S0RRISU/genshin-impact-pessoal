export function SourceBadge({ source, updatedAt }: { source?: string; updatedAt?: string }) {
  if (!source) return <span className="nexus-source-badge unavailable">Origem indisponível</span>
  const when = updatedAt && Number.isFinite(Date.parse(updatedAt)) ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(updatedAt)) : undefined
  return <span className="nexus-source-badge">{source}{when ? ` · ${when}` : ''}</span>
}
