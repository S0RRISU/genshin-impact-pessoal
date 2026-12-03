export type OverviewMetric = { label: string; value?: string | number; note: string; icon: string; unavailable: string; onClick?: () => void }
export function AccountOverview({ metrics }: { metrics: OverviewMetric[] }) {
  return <section className="nexus-account-overview" aria-label="Resumo da conta">{metrics.map((metric) => <button className="nexus-metric" type="button" key={metric.label} onClick={metric.onClick} disabled={!metric.onClick}><span className="nexus-metric-icon" aria-hidden="true">{metric.icon}</span><span className="nexus-metric-copy"><small>{metric.label}</small><b>{metric.value ?? metric.unavailable}</b><i>{metric.note}</i></span></button>)}</section>
}
