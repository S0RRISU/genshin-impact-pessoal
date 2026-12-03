import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import type { AccountWorkspace } from '../data/accountWorkspace'
import { exportLocalBackupJson, getLocalAccountSummary, migrateLocalAccountToSupabase } from '../services/cloudMigrationService'
import type { CloudMigrationCounts, CloudMigrationProgress } from '../services/cloudMigrationService'
import { supabase } from '../lib/supabaseClient'
import { useSupabaseAuth } from '../hooks/useSupabaseAuth'
import { syncHoyolabCloudAccount, describeHoyolabSyncError, HoyolabCloudSyncError } from '../services/hoyolabCloudSyncService'
import type { HoyolabCloudCookies, HoyolabCloudSyncSummary } from '../services/hoyolabCloudSyncService'

type Props = {
  workspace: AccountWorkspace
  activeUid?: string
  onCloudSyncComplete: (uid: string, data: Record<string, unknown>, at: string, outcome: 'success' | 'partial') => void
  children?: ReactNode
  activeRegion?: string
  activeNickname?: string
  activeAdventureRank?: number
  onOpenWishImport: () => void
}
type AuthMode = 'sign-in' | 'sign-up'

export function CloudAccountPanel({ workspace, activeUid, activeRegion, activeNickname, activeAdventureRank, onCloudSyncComplete, onOpenWishImport, children }: Props) {
  const auth = useSupabaseAuth()
  const [mode, setMode] = useState<AuthMode>('sign-in')
  const [accountStepOpen, setAccountStepOpen] = useState(false)
  const [uidEditorUid, setUidEditorUid] = useState<string>()
  const uidEditorOpen = Boolean(activeUid && uidEditorUid === activeUid)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [migrationBusy, setMigrationBusy] = useState(false)
  const [progress, setProgress] = useState<CloudMigrationProgress>()
  const [migrationError, setMigrationError] = useState('')
  const [migrationCounts, setMigrationCounts] = useState<CloudMigrationCounts>()
  const [cloudCookies, setCloudCookies] = useState<HoyolabCloudCookies>({ ltuid_v2: '', ltoken_v2: '', ltmid_v2: '' })
  const [cloudSyncBusy, setCloudSyncBusy] = useState(false)
  const [cloudSyncError, setCloudSyncError] = useState<{ code: string; message: string; status?: number }>()
  const [cloudSyncSummary, setCloudSyncSummary] = useState<HoyolabCloudSyncSummary>()
  const summaryResult = useMemo(() => {
    if (!activeUid) return { summary: undefined, error: '' }
    try { return { summary: getLocalAccountSummary(activeUid, workspace), error: '' } }
    catch (error) { return { summary: undefined, error: error instanceof Error ? error.message : 'Não foi possível ler o resumo local.' } }
  }, [activeUid, workspace])
  const summary = summaryResult.summary

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (mode === 'sign-up') await auth.signUp(email.trim(), password)
    else await auth.signIn(email.trim(), password)
    setPassword('')
  }

  function exportBackup() {
    setMigrationError('')
    try { exportLocalBackupJson(workspace) }
    catch (error) { setMigrationError(error instanceof Error ? error.message : 'Não foi possível gerar o backup local.') }
  }

  async function migrateSelectedAccount() {
    if (!activeUid || migrationBusy) return
    setMigrationBusy(true); setMigrationError(''); setMigrationCounts(undefined); setProgress({ phase: 'Preparando', completed: 0, total: 7 })
    try { setMigrationCounts(await migrateLocalAccountToSupabase(activeUid, workspace, { onProgress: setProgress })) }
    catch (error) { setMigrationError(error instanceof Error ? error.message : 'A migração não foi concluída.') }
    finally { setMigrationBusy(false) }
  }

  function clearCloudCookies() { setCloudCookies({ ltuid_v2: '', ltoken_v2: '', ltmid_v2: '' }); setCloudSyncError(undefined) }

  async function syncHoyolab() {
    if (!activeUid || !auth.session?.access_token || cloudSyncBusy) return
    setCloudSyncBusy(true); setCloudSyncError(undefined); setCloudSyncSummary(undefined)
    try {
      const result = await syncHoyolabCloudAccount({ uid: activeUid, cookies: cloudCookies, accessToken: auth.session.access_token })
      setCloudSyncSummary(result.summary)
      if (result.data) onCloudSyncComplete(activeUid, result.data, result.at, result.outcome)
    } catch (error) {
      const code = error instanceof HoyolabCloudSyncError ? error.code : 'ERR_HOYO_SYNC'
      setCloudSyncError({ code, message: error instanceof HoyolabCloudSyncError ? error.message : describeHoyolabSyncError(code), ...(error instanceof HoyolabCloudSyncError && error.httpStatus ? { status: error.httpStatus } : {}) })
    } finally { setCloudSyncBusy(false) }
  }

  return <section className="panel cloud-account-panel settings-wizard" aria-labelledby="cloud-account-heading">
    <header className="cloud-panel-heading"><div><span className="eyebrow gold-text">CONFIGURAÇÃO GUIADA</span><h2 id="cloud-account-heading">Conta e fontes de dados</h2><p>Avance por conta, UID e fontes. Dados locais só são enviados após uma ação explícita.</p></div></header>

    <section className={`wizard-step${auth.user && !accountStepOpen ? ' wizard-step-complete' : ''}`} aria-labelledby="wizard-account-title">
      <div className="wizard-step-heading">
        <span>1</span><div><h3 id="wizard-account-title">Conectar conta TEYVAT NEXUS</h3><p>{auth.user ? auth.user.email ?? 'Usu?rio Supabase' : 'Autentica??o Supabase com pol?ticas RLS.'}</p></div>
        {auth.user && <span className="wizard-complete-badge">{'Conclu\u00eddo'}</span>}
        {auth.user && <button type="button" className="text-button wizard-edit-button" aria-expanded={accountStepOpen} onClick={() => setAccountStepOpen((open) => !open)}>{accountStepOpen ? 'Fechar' : 'Editar'}</button>}
        {!auth.user && <span className="wizard-step-state">{auth.loading ? 'Verificando' : 'Necess?ria para nuvem'}</span>}
      </div>
      {(!auth.user || accountStepOpen) && <div className="wizard-step-content">      {auth.configurationStatus === 'missing' || auth.configurationStatus === 'invalid' ? <div className="cloud-state-note" role="status"><b>{auth.configurationStatus === 'missing' ? 'Nuvem não configurada neste ambiente' : 'Configuração Supabase inválida'}</b><p>{auth.configurationStatus === 'missing' ? 'Configure a URL e a chave pública do Supabase. O modo local continua funcionando normalmente.' : 'Revise a URL HTTPS e a chave pública do Supabase; não coloque configuração privada no frontend.'}</p></div> : auth.loading ? <p className="cloud-state-note" role="status">Verificando sessão Supabase…</p> : auth.user ? <div className="cloud-user-line cloud-user-compact"><div><span>SESSÃO AUTENTICADA · RLS ATIVO</span><b>{auth.user.email ?? 'Usuário Supabase'}</b></div><button type="button" className="outline-button" onClick={() => void auth.signOut()} disabled={auth.busy}>{auth.busy ? 'Saindo…' : 'Sair'}</button></div> : <div className="cloud-auth-area"><div className="cloud-auth-tabs" role="tablist" aria-label="Acesso à conta TEYVAT NEXUS"><button type="button" role="tab" aria-selected={mode === 'sign-in'} onClick={() => setMode('sign-in')}>Entrar</button><button type="button" role="tab" aria-selected={mode === 'sign-up'} onClick={() => setMode('sign-up')}>Criar conta</button></div><form className="cloud-auth-form" onSubmit={submitAuth}><label>E-mail<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required /></label><label>Senha<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'} minLength={6} required /></label><button className="primary-button" type="submit" disabled={auth.busy || !supabase}>{auth.busy ? 'Aguarde…' : mode === 'sign-in' ? 'Entrar' : 'Criar conta'}</button></form>{auth.notice && <p className="cloud-success-message" role="status">{auth.notice}</p>}{auth.error && <p className="cloud-error-message" role="alert">{auth.error}</p>}<small className="cloud-local-safety">Autenticar não envia nem migra dados locais.</small></div>}</div>}
    </section>

    <section className={`wizard-step${activeUid && !uidEditorOpen ? ' wizard-step-complete' : ''}`} aria-label="UID da conta de jogo">
      {activeUid ? <div className="settings-active-uid"><div><span className="eyebrow">UID ATIVO</span><b>UID {activeUid}{activeNickname ? ` · ${activeNickname}` : ' · Nickname pendente'}{activeAdventureRank !== undefined ? ` · AR ${activeAdventureRank}` : ''}{activeRegion ? ` · ${activeRegion}` : ''}</b></div><span className="wizard-complete-badge">{'Conclu\u00eddo'}</span><button className="outline-button compact-uid-button" type="button" aria-expanded={uidEditorOpen} onClick={() => setUidEditorUid((current) => current === activeUid ? undefined : activeUid)}>{uidEditorOpen ? 'Fechar' : 'Editar'}</button></div> : <div className="wizard-step-heading"><span>2</span><div><h3 id="wizard-uid-title">Informar ou selecionar UID</h3><p>Conecte o UID para consultar e importar o showcase Enka.</p></div><span className="wizard-step-state">Nenhum UID selecionado</span></div>}
      {(!activeUid || uidEditorOpen) && <div className="wizard-step-content">{children}</div>}
    </section>

    <section className="wizard-step" aria-labelledby="wizard-sources-title"><div className="wizard-step-heading"><span>3</span><div><h3 id="wizard-sources-title">Sincronizar fontes e desejos</h3><p>HoYoLAB requer sessão própria; desejos são importados de arquivo UIGF/Paimon.moe.</p></div><span className="wizard-step-state">{activeUid ? 'Pronta para configurar' : 'Selecione um UID primeiro'}</span></div>
      {!auth.user ? <p className="cloud-state-note">Entre na conta TEYVAT NEXUS para habilitar a sincronização HoYoLAB. A consulta pública Enka e a importação local de desejos continuam independentes.</p> : <div className="hoyolab-cloud-sync">
        <p className="cloud-local-safety">Os cookies são enviados somente nesta requisição e não são salvos no navegador, banco ou logs.</p>
        {!activeUid ? <p className="cloud-state-note">Selecione primeiro um UID de jogo na etapa 2.</p> : <details className="hoyolab-credentials"><summary>Informar sessão HoYoLAB para sincronizar</summary><form className="cloud-auth-form" onSubmit={(event) => { event.preventDefault(); void syncHoyolab() }}><label>ltuid_v2<input type="password" value={cloudCookies.ltuid_v2} onChange={(event) => setCloudCookies((current) => ({ ...current, ltuid_v2: event.target.value }))} autoComplete="off" spellCheck={false} required /></label><label>ltoken_v2<input type="password" value={cloudCookies.ltoken_v2} onChange={(event) => setCloudCookies((current) => ({ ...current, ltoken_v2: event.target.value }))} autoComplete="off" spellCheck={false} required /></label><label>ltmid_v2 <small>(opcional)</small><input type="password" value={cloudCookies.ltmid_v2 ?? ''} onChange={(event) => setCloudCookies((current) => ({ ...current, ltmid_v2: event.target.value }))} autoComplete="off" spellCheck={false} /></label><button className="primary-button" type="submit" disabled={cloudSyncBusy || !auth.session?.access_token}>{cloudSyncBusy ? 'Sincronizando…' : 'Sincronizar HoYoLAB'}</button><div className="hoyolab-form-actions"><button className="outline-button" type="button" onClick={clearCloudCookies} disabled={cloudSyncBusy}>Limpar campos</button></div></form></details>}
        {cloudSyncBusy && <p className="cloud-state-note" role="status" aria-live="polite">Consultando HoYoLAB e salvando domínios válidos…</p>}
        {cloudSyncError && <div className="cloud-error-message" role="alert"><b>{cloudSyncError.code}</b>{cloudSyncError.status && <span> · HTTP {cloudSyncError.status}</span>}<p>{cloudSyncError.message}</p></div>}
        {cloudSyncSummary && <div className={cloudSyncSummary.status === 'connected' ? 'cloud-success-message' : 'cloud-state-note'} role="status"><b>{cloudSyncSummary.status === 'connected' ? 'Sincronização completa' : cloudSyncSummary.status === 'partial' ? 'Sincronização parcial' : cloudSyncSummary.status === 'auth_expired' ? 'Sessão HoYoLAB recusada' : cloudSyncSummary.status === 'antibot_blocked' ? 'Verificação HoYoLAB necessária' : 'HoYoLAB indisponível'}</b><p>{new Date(cloudSyncSummary.completedAt).toLocaleString('pt-BR')} · {cloudSyncSummary.errorCode ?? 'sem erro reportado'}</p><ul className="hoyolab-domain-results">{cloudSyncSummary.domains.map((domain) => <li key={domain.domain}><span>{domain.domain}</span><b>{domain.status === 'connected' ? 'Disponível' : 'Indisponível'}</b>{domain.count !== undefined && <small>{domain.count} item(ns)</small>}{domain.errorCode && <small><code>{domain.errorCode}</code>{domain.retcode !== undefined && ` · retcode ${domain.retcode}`}<br />{describeHoyolabSyncError(domain.errorCode)}</small>}</li>)}</ul><small>Enka, Akasha, desejos e histórico de builds permanecem separados.</small></div>}
      </div>}
      <p className="cloud-state-note">Desejos: importe arquivo UIGF, cache local do jogo ou URL temporária na página dedicada. O arquivo e a credencial temporária não são armazenados.</p>
      <button type="button" className="outline-button" onClick={onOpenWishImport} disabled={!activeUid}>Abrir importação de desejos</button>
    </section>

    <details className="advanced-cloud-options"><summary>Opções Avançadas · Backup e Migração Local</summary><div className="cloud-migration-content"><div className="cloud-migration-summary" aria-label="Resumo dos dados locais da conta ativa"><span><b>{summary?.characters ?? 0}</b> personagens</span><span><b>{summary?.wishes ?? 0}</b> desejos</span><span><b>{summary?.snapshots ?? 0}</b> snapshots</span><span><b>{summary?.explorations ?? 0}</b> regiões</span><span><b>{summary?.abyssRecords ?? 0}</b> registros de Abismo</span><span><b>{summary?.statistics ?? 0}</b> conjuntos de estatísticas</span></div>{!activeUid && <p className="cloud-state-note">Selecione uma conta de jogo para habilitar a migração.</p>}{summaryResult.error && <p className="cloud-error-message" role="alert">{summaryResult.error}</p>}<div className="cloud-migration-actions"><button type="button" className="outline-button" onClick={exportBackup} disabled={migrationBusy}>Baixar Backup Local (.json)</button><button type="button" className="primary-button" onClick={() => void migrateSelectedAccount()} disabled={!auth.user || !activeUid || !summary || Boolean(summaryResult.error) || migrationBusy}>{migrationBusy ? 'Enviando dados consentidos…' : 'Enviar Dados Locais para Minha Conta Supabase'}</button></div><small className="cloud-local-safety">Backup e migração preservam os dados locais; o envio exige autenticação e clique explícito.</small>{progress && migrationBusy && <div className="cloud-progress" role="status" aria-live="polite"><span>{progress.phase}</span><progress value={progress.completed} max={progress.total} /><small>Etapa {progress.completed} de {progress.total}</small></div>}{migrationError && <p className="cloud-error-message" role="alert">{migrationError}</p>}{migrationCounts && <div className="cloud-success-message" role="status"><b>Migração concluída para a conta selecionada.</b><p>{migrationCounts.account} conta · {migrationCounts.characters} personagens · {migrationCounts.sourceStates} estados de fonte · {migrationCounts.snapshots} snapshots novos · {migrationCounts.accountRecords} registros · {migrationCounts.wishRecords} desejos novos · {migrationCounts.integrationStatuses} fontes.</p></div>}</div></details>
  </section>
}
