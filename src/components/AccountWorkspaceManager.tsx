import { useState, type ChangeEvent, type FormEvent } from 'react'
import type { GameAccount, GameRegion, SourceName } from '../data/accountWorkspace'
import type { BridgeAccount } from '../services/bridgeService'

export type BridgeUiState =
  | { status: 'disconnected' }
  | { status: 'loading' }
  | { status: 'connected'; accounts: BridgeAccount[] }
  | { status: 'error'; message: string }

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
  bridgeState,
  busy,
  onSelect,
  onAdd,
  onUpdate,
  onRemove,
  onConnectBridge,
  onAssociateBridge,
  onExport,
  onImportBackup,
}: {
  accounts: GameAccount[]
  activeUid?: string
  bridgeState: BridgeUiState
  busy: boolean
  onSelect: (uid: string) => void
  onAdd: (input: { uid: string; region: GameRegion; nickname: string }) => void
  onUpdate: (uid: string, patch: { nickname?: string; region?: GameRegion }) => void
  onRemove: (uid: string) => void
  onConnectBridge: () => void
  onAssociateBridge: (uid: string, accountKey: string) => void
  onExport: () => void
  onImportBackup: (file: File) => void
}) {
  const [uid, setUid] = useState('')
  const [nickname, setNickname] = useState('')
  const [region, setRegion] = useState<GameRegion>('America')
  const [backupInput, setBackupInput] = useState<HTMLInputElement | null>(null)
  const activeAccount = accounts.find((account) => account.uid === activeUid)
  const bridgeMatches = bridgeState.status === 'connected'
    ? bridgeState.accounts.filter((account) => account.uids.some((association) => association.uid === activeUid))
    : []

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onAdd({ uid, region, nickname })
    setUid('')
    setNickname('')
  }

  function importBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) onImportBackup(file)
  }

  return <section className="panel account-manager" aria-labelledby="account-manager-title">
    <div className="account-manager-heading">
      <div><span className="eyebrow gold-text">PERFIS LOCAIS · ISOLADOS POR UID</span><h2 id="account-manager-title">Contas de jogo</h2><p>Os dados de Enka, HoYoLAB e desejos ficam separados por UID neste navegador.</p></div>
      <div className="account-backup-actions">
        <button className="outline-button" type="button" onClick={onExport}>Exportar backup local</button>
        <button className="outline-button" type="button" onClick={() => backupInput?.click()}>Restaurar backup</button>
        <input ref={setBackupInput} className="visually-hidden" type="file" accept=".json,application/json" onChange={importBackup} aria-label="Selecionar backup SORRISU" />
      </div>
    </div>

    <form className="game-account-form" onSubmit={submit}>
      <label>UID <input value={uid} onChange={(event) => setUid(event.target.value.replace(/\D/g, '').slice(0, 12))} inputMode="numeric" autoComplete="off" maxLength={12} placeholder="UID do jogo" required /></label>
      <label>Região <select value={region} onChange={(event) => setRegion(event.target.value as GameRegion)}>{regions.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}</select></label>
      <label>Apelido <input value={nickname} onChange={(event) => setNickname(event.target.value.slice(0, 60))} maxLength={60} placeholder="Ex.: Conta principal" /></label>
      <button className="primary-button" type="submit" disabled={uid.length < 6}>Adicionar UID</button>
    </form>

    {accounts.length ? <div className="game-account-list" role="list" aria-label="Contas de jogo cadastradas">
      {accounts.map((account) => <article className={`game-account-row${account.uid === activeUid ? ' active' : ''}`} role="listitem" key={account.id}>
        <label className="game-account-select"><input type="radio" name="active-game-account" checked={account.uid === activeUid} onChange={() => onSelect(account.uid)} /><span><b>{account.nickname}</b><small>UID {account.uid} · {regions.find((item) => item.value === account.region)?.label ?? 'Região não definida'}</small></span></label>
        <div className="game-account-edit">
          <input aria-label={`Apelido do UID ${account.uid}`} value={account.nickname} onChange={(event) => onUpdate(account.uid, { nickname: event.target.value.slice(0, 60) })} />
          <select aria-label={`Região do UID ${account.uid}`} value={account.region ?? ''} onChange={(event) => { if (event.target.value) onUpdate(account.uid, { region: event.target.value as GameRegion }) }}>
            {!account.region && <option value="">Definir região</option>}{regions.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}
          </select>
        </div>
        <SourceBadges account={account} />
        <button className="text-button danger-text" type="button" onClick={() => onRemove(account.uid)}>Remover</button>
      </article>)}
    </div> : <div className="account-manager-empty">Adicione um UID para começar a organizar as fontes por conta.</div>}

    <div className="bridge-association-row">
      <div><span className="eyebrow">CONTA HOYOLAB · LOCAL BRIDGE</span><p>{activeAccount ? bridgeState.status === 'connected' ? bridgeMatches.length ? `O Bridge confirmou ${bridgeMatches.length} associação(ões) para o UID ativo.` : 'Nenhuma associação deste UID foi confirmada pelo Bridge.' : bridgeState.status === 'error' ? bridgeState.message : 'Consulte o Bridge para verificar associações existentes.' : 'Selecione ou adicione uma conta de jogo.'}</p></div>
      <div className="bridge-actions"><span className={`bridge-state ${bridgeState.status}`}>{bridgeState.status === 'connected' ? 'Online' : bridgeState.status === 'loading' ? 'Verificando' : bridgeState.status === 'error' ? 'Indisponível' : 'Não consultado'}</span><button className="outline-button" type="button" onClick={onConnectBridge} disabled={busy || bridgeState.status === 'loading'}>Conectar ao Bridge</button>
        {activeAccount && bridgeMatches.map((account) => <button className="outline-button" key={account.accountKey} type="button" disabled={!account.credentialExists || busy} onClick={() => onAssociateBridge(activeAccount.uid, account.accountKey)}>{activeAccount.hoyolabAccountKey === account.accountKey ? 'HoYoLAB associado' : `Associar ${account.label}`}</button>)}
      </div>
    </div>
    <small className="bridge-security-note">O navegador pode solicitar permissão de loopback. Cookies permanecem no Windows Credential Manager e nunca são enviados ao frontend.</small>
    <small className="bridge-security-note">Para associar outro UID a uma conta HoYoLAB, use <code>python -m bridge.cli add-uid</code> no Local Bridge e consulte o Bridge novamente. O comando altera somente metadados, sem solicitar cookies.</small>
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
