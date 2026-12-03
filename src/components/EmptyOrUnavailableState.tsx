export function EmptyOrUnavailableState({ title, detail, action }: { title: string; detail: string; action?: { label: string; onClick: () => void } }) {
  return <div className="nexus-empty-state"><span aria-hidden="true">✧</span><b>{title}</b><p>{detail}</p>{action && <button type="button" onClick={action.onClick}>{action.label}</button>}</div>
}
