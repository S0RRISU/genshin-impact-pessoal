import { useState, type FormEvent } from 'react'
import { MAX_GAME_ACCOUNTS, type GameAccount, type GameRegion, type SourceName } from '../data/accountWorkspace'

const regions: { value: GameRegion; label: string }[] = [
  { value: 'America', label: 'América' },
  { value: 'Europe', label: 'Europa' },
  { value: 'Asia', label: 'Ásia' },
  { value: 'China', label: 'China' },
  { value: 'TW_HK_MO', label: 'Taiwan / Hong Kong / Macau' },
]

export function AccountWorkspaceManager({
  accounts,
  activeUid,
  onSelect,
  onAdd,
  onRemove,
}: {
  accounts: GameAccount[]
  activeUid?: string
  onSelect: (uid: string) => void
  onAdd: (input: { uid: string; region: GameRegion }) => Promise<void>
  onRemove: (uid: string) => void
}) {
  const [uid, setUid] = useState('')
  const [selectedRegion, setSelectedRegion] = useState<GameRegion>()
  const [confirmedRegion, setConfirmedRegion] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [connectError, setConnectError] = useState('')
  const detectedRegion = ({ '6': 'America', '7': 'Europe', '8': 'Asia', '9': 'TW_HK_MO' } as Record<string, GameRegion>)[uid[0]]

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!detectedRegion || !selectedRegion || uid.length !== 9 || !confirmedRegion || connecting) return
    setConnecting(true)
    setConnectError('')
    try {
      await onAdd({ uid, region: selectedRegion })
      setUid('')
      setSelectedRegion(undefined)
      setConfirmedRegion(false)
    } catch (error) {
      setConnectError(error instanceof Error ? error.message : 'Nao foi possivel conectar este UID.')
    } finally {
      setConnecting(false)
    }
  }

  return <section className="panel account-manager" aria-labelledby="account-manager-title">
    <div className="account-manager-heading">
      <div><span className="eyebrow gold-text">CONTAS DA NUVEM · RLS ATIVO</span><h2 id="account-manager-title">{accounts.length ? 'Contas de jogo' : 'Adicionar conta principal'}</h2><p>{accounts.length ? 'Adicione contas secundárias ao mesmo login TEYVAT NEXUS.' : 'Conecte a conta principal para começar a sincronizar seus dados.'}</p></div>
    </div>

    <form className="game-account-form game-account-connect-form" onSubmit={(event) => void submit(event)}>
      <label>UID Genshin Impact <input value={uid} onChange={(event) => { const nextUid = event.target.value.replace(/\D/g, '').slice(0, 9); setUid(nextUid); setSelectedRegion(({ '6': 'America', '7': 'Europe', '8': 'Asia', '9': 'TW_HK_MO' } as Record<string, GameRegion>)[nextUid[0]]); setConfirmedRegion(false); setConnectError('') }} inputMode="numeric" autoComplete="off" maxLength={9} placeholder="UID de 9 digitos" required /></label>
      <label className="uid-region-confirm"><span>Servidor sugerido pelo UID</span><select value={selectedRegion ?? ''} onChange={(event) => { setSelectedRegion(event.target.value as GameRegion || undefined); setConfirmedRegion(false) }} disabled={!detectedRegion} aria-label="Selecionar servidor da conta">{!selectedRegion && <option value="">Informe um UID de 9 dígitos</option>}{regions.filter((region) => region.value !== 'China').map((region) => <option key={region.value} value={region.value}>{region.label}{region.value === detectedRegion ? ' (detectado)' : ''}</option>)}</select></label>
      {detectedRegion && <label className="uid-region-checkbox"><input type="checkbox" checked={confirmedRegion} onChange={(event) => setConfirmedRegion(event.target.checked)} /> Confirmo o servidor selecionado</label>}
      <button className="primary-button" type="submit" disabled={uid.length !== 9 || !detectedRegion || !selectedRegion || !confirmedRegion || connecting || accounts.length >= MAX_GAME_ACCOUNTS}>{connecting ? 'Consultando Enka...' : accounts.length ? 'Adicionar conta secundária' : 'Adicionar conta principal'}</button>
    </form>
    {connectError && <p className="cloud-error-message" role="alert">{connectError}</p>}
    {accounts.length >= MAX_GAME_ACCOUNTS && <p className="cloud-state-note" role="status">Limite atingido: {MAX_GAME_ACCOUNTS} contas no mesmo login TEYVAT NEXUS.</p>}

    {accounts.length ? <div className="game-account-list" role="list" aria-label="Contas de jogo cadastradas">
      {accounts.map((account) => <article className={`game-account-row${account.uid === activeUid ? ' active' : ''}`} role="listitem" key={account.id}>
        <label className="game-account-select"><input type="radio" name="active-game-account" checked={account.uid === activeUid} onChange={() => onSelect(account.uid)} /><span><b>{account.nickname || 'Nickname pendente'}</b><small>{account.uid === activeUid ? 'Conta principal' : 'Conta secundária'}</small><small>UID {account.uid}{' · '}{regions.find((item) => item.value === account.region)?.label ?? 'Servidor não identificado'}{account.adventureRank !== undefined ? ` · AR ${account.adventureRank}` : ''}</small></span></label>
        <SourceBadges account={account} />
        <button className="text-button danger-text" type="button" onClick={() => onRemove(account.uid)}>Remover</button>
      </article>)}
    </div> : <div className="account-manager-empty">Adicione um UID para começar a organizar as fontes por conta.</div>}

  </section>
}

function SourceBadges({ account }: { account: GameAccount }) {
  const sources: { key: SourceName; label: string }[] = [
    { key: 'enka', label: 'Enka' },
    { key: 'hoyolab', label: 'HoYoLAB' },
    { key: 'wishes', label: 'Desejos' },
  ]
  return <div className="game-account-sources" aria-label="Estado das fontes">
    {sources.map(({ key, label }) => {
      const source = account.sourceStatus?.[key]
      const outcome = source?.outcome ?? (key === 'hoyolab' && account.hoyolabAccountKey ? 'pending' : 'unavailable')
      return <span className={`source-chip ${outcome}`} key={key} title={source?.message ?? (source ? new Date(source.at).toLocaleString('pt-BR') : undefined)}>{label}: {sourceLabel(outcome)}</span>
    })}
  </div>
}

function sourceLabel(outcome: string): string {
  return ({ success: 'ok', partial: 'parcial', error: 'erro', auth_expired: 'sessão expirada', unavailable: 'indisponível', imported: 'importado', pending: 'aguardando' } as Record<string, string>)[outcome] ?? 'aguardando'
}
