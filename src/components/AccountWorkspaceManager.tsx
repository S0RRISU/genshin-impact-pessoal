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
  onAdd: (input: { uid: string; region: GameRegion }) => Promise<void>
  onRemove: (uid: string) => void
  onConnectBridge: () => void
  onAssociateBridge: (uid: string, accountKey: string) => void
  onExport: () => void
  onImportBackup: (file: File) => void
}) {
  const [uid, setUid] = useState('')
  const [selectedRegion, setSelectedRegion] = useState<GameRegion>()
  const [confirmedRegion, setConfirmedRegion] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [connectError, setConnectError] = useState('')
  const [backupInput, setBackupInput] = useState<HTMLInputElement | null>(null)
  const activeAccount = accounts.find((account) => account.uid === activeUid)
  const detectedRegion = ({ '6': 'America', '7': 'Europe', '8': 'Asia', '9': 'TW_HK_MO' } as Record<string, GameRegion>)[uid[0]]
  const bridgeMatches = bridgeState.status === 'connected'
    ? bridgeState.accounts.filter((account) => account.uids.some((association) => association.uid === activeUid))
    : []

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

  function importBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) onImportBackup(file)
  }

  return <section className="panel account-manager" aria-labelledby="account-manager-title">
    <div className="account-manager-heading">
      <div><span className="eyebrow gold-text">PERFIS LOCAIS · ISOLADOS POR UID</span><h2 id="account-manager-title">Contas de jogo</h2><p>Os dados de Enka, HoYoLAB e desejos ficam separados por UID neste navegador.</p></div>
    </div>

    <form className="game-account-form game-account-connect-form" onSubmit={(event) => void submit(event)}>
      <label>UID Genshin Impact <input value={uid} onChange={(event) => { const nextUid = event.target.value.replace(/\D/g, '').slice(0, 9); setUid(nextUid); setSelectedRegion(({ '6': 'America', '7': 'Europe', '8': 'Asia', '9': 'TW_HK_MO' } as Record<string, GameRegion>)[nextUid[0]]); setConfirmedRegion(false); setConnectError('') }} inputMode="numeric" autoComplete="off" maxLength={9} placeholder="UID de 9 digitos" required /></label>
      <label className="uid-region-confirm"><span>Servidor sugerido pelo UID</span><select value={selectedRegion ?? ''} onChange={(event) => { setSelectedRegion(event.target.value as GameRegion || undefined); setConfirmedRegion(false) }} disabled={!detectedRegion} aria-label="Selecionar servidor da conta">{!selectedRegion && <option value="">Informe um UID de 9 dígitos</option>}{regions.filter((region) => region.value !== 'China').map((region) => <option key={region.value} value={region.value}>{region.label}{region.value === detectedRegion ? ' (detectado)' : ''}</option>)}</select></label>
      {detectedRegion && <label className="uid-region-checkbox"><input type="checkbox" checked={confirmedRegion} onChange={(event) => setConfirmedRegion(event.target.checked)} /> Confirmo o servidor selecionado</label>}
      <button className="primary-button" type="submit" disabled={uid.length !== 9 || !detectedRegion || !selectedRegion || !confirmedRegion || connecting || busy}>{connecting ? 'Consultando Enka...' : 'Conectar UID'}</button>
    </form>
    {connectError && <p className="cloud-error-message" role="alert">{connectError}</p>}

    {accounts.length ? <div className="game-account-list" role="list" aria-label="Contas de jogo cadastradas">
      {accounts.map((account) => <article className={`game-account-row${account.uid === activeUid ? ' active' : ''}`} role="listitem" key={account.id}>
        <label className="game-account-select"><input type="radio" name="active-game-account" checked={account.uid === activeUid} onChange={() => onSelect(account.uid)} /><span><b>{account.nickname || 'Nickname pendente'}</b><small>UID {account.uid}{' · '}{regions.find((item) => item.value === account.region)?.label ?? 'Servidor não identificado'}{account.adventureRank !== undefined ? ` · AR ${account.adventureRank}` : ''}</small></span></label>
        <SourceBadges account={account} />
        <button className="text-button danger-text" type="button" onClick={() => onRemove(account.uid)}>Remover</button>
      </article>)}
    </div> : <div className="account-manager-empty">Adicione um UID para começar a organizar as fontes por conta.</div>}

    <details className="advanced-account-options"><summary>Opções Avançadas · Local Bridge e Backup</summary>
    <div className="account-backup-actions">
      <button className="outline-button" type="button" onClick={onExport}>Exportar backup local</button>
      <button className="outline-button" type="button" onClick={() => backupInput?.click()}>Restaurar backup</button>
      <input ref={setBackupInput} className="visually-hidden" type="file" accept=".json,application/json" onChange={importBackup} aria-label="Selecionar backup SORRISU" />
    </div>
    <div className="bridge-association-row">
      <div><span className="eyebrow">CONTA HOYOLAB · LOCAL BRIDGE</span><p>{activeAccount ? bridgeState.status === 'connected' ? bridgeMatches.length ? `O Bridge confirmou ${bridgeMatches.length} associação(ões) para o UID ativo.` : 'Nenhuma associação deste UID foi confirmada pelo Bridge.' : bridgeState.status === 'error' ? bridgeState.message : 'Consulte o Bridge para verificar associações existentes.' : 'Selecione ou adicione uma conta de jogo.'}</p></div>
      <div className="bridge-actions"><span className={`bridge-state ${bridgeState.status}`}>{bridgeState.status === 'connected' ? 'Online' : bridgeState.status === 'loading' ? 'Verificando' : bridgeState.status === 'error' ? 'Indisponível' : 'Não consultado'}</span><button className="outline-button" type="button" onClick={onConnectBridge} disabled={busy || bridgeState.status === 'loading'}>Conectar ao Bridge</button>
        {activeAccount && bridgeMatches.map((account) => <button className="outline-button" key={account.accountKey} type="button" disabled={!account.credentialExists || busy} onClick={() => onAssociateBridge(activeAccount.uid, account.accountKey)}>{activeAccount.hoyolabAccountKey === account.accountKey ? 'HoYoLAB associado' : `Associar ${account.label}`}</button>)}
      </div>
    </div>
    <small className="bridge-security-note">O navegador pode solicitar permissão de loopback. Cookies permanecem no Windows Credential Manager e nunca são enviados ao frontend.</small>
    <small className="bridge-security-note">Para associar outro UID a uma conta HoYoLAB, use <code>python -m bridge.cli add-uid</code> no Local Bridge e consulte o Bridge novamente. O comando altera somente metadados, sem solicitar cookies.</small>
    </details>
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
