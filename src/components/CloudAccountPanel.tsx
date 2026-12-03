import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import type { AccountWorkspace } from '../data/accountWorkspace'
import { supabase } from '../lib/supabaseClient'
import { useSupabaseAuth } from '../hooks/useSupabaseAuth'
import { deleteSavedHoyolabCredentials, hasSavedHoyolabCredentials, saveHoyolabCredentials, syncHoyolabCloudAccount, syncSavedHoyolabCloudAccount, describeHoyolabSyncError, HoyolabCloudSyncError } from '../services/hoyolabCloudSyncService'
import type { HoyolabCloudCookies, HoyolabCloudSyncSummary } from '../services/hoyolabCloudSyncService'

type Props = {
  workspace: AccountWorkspace
  activeUid?: string
  onCloudSyncComplete: (uid: string, data: Record<string, unknown>, at: string, outcome: 'success' | 'partial') => void
  children?: ReactNode
  onOpenWishImport: () => void
}
type AuthMode = 'sign-in' | 'sign-up'

export function CloudAccountPanel({ workspace, activeUid, onCloudSyncComplete, onOpenWishImport, children }: Props) {
  const auth = useSupabaseAuth()
  const [mode, setMode] = useState<AuthMode>('sign-in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [cloudCookies, setCloudCookies] = useState<HoyolabCloudCookies>({ ltuid_v2: '', ltoken_v2: '', ltmid_v2: '' })
  const [cloudSyncBusy, setCloudSyncBusy] = useState(false)
  const [cloudSyncError, setCloudSyncError] = useState<{ code: string; message: string; status?: number }>()
  const [cloudSyncSummary, setCloudSyncSummary] = useState<HoyolabCloudSyncSummary>()
  const [backupNotice, setBackupNotice] = useState('')
  const [credentialsStateEntry, setCredentialsStateEntry] = useState<{ userId: string; accountId: string; state: 'saved' | 'missing' | 'error' }>()
  const activeGameAccount = workspace.accounts.find((account) => account.uid === activeUid)
  const credentialsState = !auth.user || !activeGameAccount?.id
    ? 'missing'
    : credentialsStateEntry?.userId === auth.user.id && credentialsStateEntry.accountId === activeGameAccount.id
      ? credentialsStateEntry.state
      : 'loading'
  const hoyolabSyncAt = activeGameAccount?.sourceStatus?.hoyolab?.outcome === 'success'
    ? activeGameAccount.sourceStatus.hoyolab.at
    : undefined
  const hasNewerData = (['enka', 'wishes'] as const).some((source) => {
    const updatedAt = activeGameAccount?.sourceStatus?.[source]?.at
    return Boolean(updatedAt && (!hoyolabSyncAt || Date.parse(updatedAt) > Date.parse(hoyolabSyncAt)))
  })
  const needsManualSync = credentialsState === 'saved' && (!hoyolabSyncAt || hasNewerData)

  const setCredentialsState = useCallback((state: 'saved' | 'missing' | 'error') => {
    if (auth.user?.id && activeGameAccount?.id) {
      setCredentialsStateEntry({ userId: auth.user.id, accountId: activeGameAccount.id, state })
    }
  }, [auth.user, activeGameAccount])

  useEffect(() => {
    let active = true
    if (!auth.user || !activeGameAccount?.id) return
    void hasSavedHoyolabCredentials(activeGameAccount.id).then((saved) => {
      if (active) setCredentialsState(saved ? 'saved' : 'missing')
    }).catch(() => {
      if (active) setCredentialsState('error')
    })
    return () => { active = false }
  }, [auth.user, activeGameAccount?.id, setCredentialsState])

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (mode === 'sign-up') await auth.signUp(email.trim(), password)
    else await auth.signIn(email.trim(), password)
    setPassword('')
  }

  function clearCloudCookies() { setCloudCookies({ ltuid_v2: '', ltoken_v2: '', ltmid_v2: '' }); setCloudSyncError(undefined) }

  async function syncHoyolab() {
    if (!activeUid || !activeGameAccount?.id || !auth.session?.access_token || cloudSyncBusy) return
    setCloudSyncBusy(true); setCloudSyncError(undefined); setCloudSyncSummary(undefined)
    try {
      await saveHoyolabCredentials({
        gameAccountId: activeGameAccount.id,
        cookies: cloudCookies,
        accessToken: auth.session.access_token,
      })
      setCredentialsState('saved')
      const result = await syncHoyolabCloudAccount({ uid: activeUid, cookies: cloudCookies, accessToken: auth.session.access_token })
      setCloudSyncSummary(result.summary)
      if (result.data) onCloudSyncComplete(activeUid, result.data, result.at, result.outcome)
    } catch (error) {
      const code = error instanceof HoyolabCloudSyncError ? error.code : 'ERR_HOYO_SYNC'
      setCloudSyncError({ code, message: error instanceof HoyolabCloudSyncError ? error.message : describeHoyolabSyncError(code), ...(error instanceof HoyolabCloudSyncError && error.httpStatus ? { status: error.httpStatus } : {}) })
    } finally {
      clearCloudCookies()
      setCloudSyncBusy(false)
    }
  }

  async function sendHoyolabData() {
    if (!activeUid || !activeGameAccount?.id || !auth.session?.access_token || cloudSyncBusy) return
    setCloudSyncBusy(true)
    setCloudSyncError(undefined)
    setCloudSyncSummary(undefined)
    try {
      const result = await syncSavedHoyolabCloudAccount({
        uid: activeUid,
        gameAccountId: activeGameAccount.id,
        accessToken: auth.session.access_token,
      })
      setCloudSyncSummary(result.summary)
      if (result.data) onCloudSyncComplete(activeUid, result.data, result.at, result.outcome)
    } catch (error) {
      const code = error instanceof HoyolabCloudSyncError ? error.code : 'ERR_HOYO_SYNC'
      setCloudSyncError({ code, message: error instanceof HoyolabCloudSyncError ? error.message : describeHoyolabSyncError(code), ...(error instanceof HoyolabCloudSyncError && error.httpStatus ? { status: error.httpStatus } : {}) })
    } finally {
      setCloudSyncBusy(false)
    }
  }

  function downloadBackup() {
    setBackupNotice('')
    try {
      const blob = new Blob([JSON.stringify({ format: 'teyvat-nexus-backup', version: 1, exportedAt: new Date().toISOString(), workspace }, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `teyvat-nexus-backup-${new Date().toISOString().slice(0, 10)}.json`
      anchor.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setBackupNotice('Backup baixado com sucesso.')
    } catch (error) {
      setBackupNotice(error instanceof Error ? `Não foi possível gerar o backup: ${error.message}` : 'Não foi possível gerar o backup.')
    }
  }

  async function removeSavedCredentials() {
    if (!activeGameAccount?.id || cloudSyncBusy) return
    setCloudSyncBusy(true)
    setCloudSyncError(undefined)
    try {
      await deleteSavedHoyolabCredentials(activeGameAccount.id)
      setCredentialsState('missing')
      setCloudSyncSummary(undefined)
    } catch (error) {
      const code = error instanceof HoyolabCloudSyncError ? error.code : 'ERR_HOYO_CREDENTIAL_SAVE'
      setCloudSyncError({ code, message: error instanceof Error ? error.message : describeHoyolabSyncError(code) })
    } finally {
      setCloudSyncBusy(false)
    }
  }

  return <section className="panel cloud-account-panel settings-wizard" aria-labelledby="cloud-account-heading">
    <header className="cloud-panel-heading"><div><span className="eyebrow gold-text">TEYVAT NEXUS · NUVEM</span><h2 id="cloud-account-heading">Conta e sincronização</h2><p>Os dados da conta ativa são hidratados do Supabase sob RLS.</p></div></header>

    {!auth.user ? <section className="wizard-step" aria-labelledby="wizard-account-title">
      <div className="wizard-step-heading"><span>1</span><div><h3 id="wizard-account-title">Conectar conta TEYVAT NEXUS</h3><p>Autenticação Supabase com políticas RLS.</p></div><span className="wizard-step-state">{auth.loading ? 'Verificando' : 'Necessária para nuvem'}</span></div>
      <div className="wizard-step-content">{auth.configurationStatus === 'missing' || auth.configurationStatus === 'invalid' ? <div className="cloud-state-note" role="status"><b>{auth.configurationStatus === 'missing' ? 'Nuvem não configurada neste ambiente' : 'Configuração Supabase inválida'}</b><p>{auth.configurationStatus === 'missing' ? 'Configure a URL e a chave pública do Supabase.' : 'Revise a URL HTTPS e a chave pública do Supabase; não coloque configuração privada no frontend.'}</p></div> : auth.loading ? <p className="cloud-state-note" role="status">Verificando sessão Supabase…</p> : <div className="cloud-auth-area"><div className="cloud-auth-tabs" role="tablist" aria-label="Acesso à conta TEYVAT NEXUS"><button type="button" role="tab" aria-selected={mode === 'sign-in'} onClick={() => setMode('sign-in')}>Entrar</button><button type="button" role="tab" aria-selected={mode === 'sign-up'} onClick={() => setMode('sign-up')}>Criar conta</button></div><form className="cloud-auth-form" onSubmit={submitAuth}><label>E-mail<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required /></label><label>Senha<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'} minLength={6} required /></label><button className="primary-button" type="submit" disabled={auth.busy || !supabase}>{auth.busy ? 'Aguarde…' : mode === 'sign-in' ? 'Entrar' : 'Criar conta'}</button></form>{auth.notice && <p className="cloud-success-message" role="status">{auth.notice}</p>}{auth.error && <p className="cloud-error-message" role="alert">{auth.error}</p>}</div>}</div>
    </section> : <div className="cloud-user-line cloud-user-compact"><div><span>SESSÃO AUTENTICADA · RLS ATIVO</span><b>{auth.user.email ?? 'Usuário Supabase'}</b></div><button type="button" className="outline-button" onClick={() => void auth.signOut()} disabled={auth.busy}>{auth.busy ? 'Saindo…' : 'Sair'}</button></div>}

    {auth.user && workspace.accounts.length > 0 && <div className="cloud-backup-actions"><button type="button" className="outline-button" onClick={downloadBackup}>Baixar backup</button>{backupNotice && <span role={backupNotice.startsWith('Não foi') ? 'alert' : 'status'}>{backupNotice}</span>}</div>}

    {auth.user && children}

    <section className="wizard-step" aria-labelledby="wizard-sources-title"><div className="wizard-step-heading"><span>3</span><div><h3 id="wizard-sources-title">Sincronização HoYoLAB</h3><p>Após o vínculo inicial, a sincronização ocorre no backend a cada seis horas.</p></div><span className="wizard-step-state">{activeUid ? 'Conta ativa' : 'Selecione uma conta'}</span></div>
      {!auth.user ? <p className="cloud-state-note">Entre na conta TEYVAT NEXUS para habilitar a sincronização HoYoLAB.</p>
        : !activeGameAccount ? <p className="cloud-state-note">Selecione uma conta de jogo sincronizada com o Supabase.</p>
          : credentialsState === 'loading' ? <p className="cloud-state-note" role="status">Verificando o vínculo seguro da HoYoLAB…</p>
            : credentialsState === 'saved' ? <div className="cloud-success-message" role="status"><b>HoYoLAB vinculada · sincronizada na nuvem</b><p>A sessão está criptografada no servidor. Dados de fontes atualizados depois da última sincronização podem ser enviados manualmente.</p>{needsManualSync ? <button className="primary-button" type="button" onClick={() => void sendHoyolabData()} disabled={cloudSyncBusy || !auth.session?.access_token}>{cloudSyncBusy ? 'Enviando dados…' : 'Enviar dados'}</button> : <p className="cloud-state-note">Dados enviados. O botão reaparecerá quando houver novos dados.</p>}<button className="text-button danger-text" type="button" onClick={() => void removeSavedCredentials()} disabled={cloudSyncBusy}>{cloudSyncBusy ? 'Removendo…' : 'Remover sessão HoYoLAB salva'}</button></div>
              : credentialsState === 'error' ? <p className="cloud-error-message" role="alert">Não foi possível verificar a configuração da sessão salva. Atualize a página ou tente novamente mais tarde.</p>
                : <div className="hoyolab-cloud-sync">
                  <p className="cloud-local-safety">Configuração inicial: os cookies são criptografados com AES-256-GCM no servidor antes de serem armazenados. Eles nunca ficam no localStorage nem em logs.</p>
                  <form className="cloud-auth-form" onSubmit={(event) => { event.preventDefault(); void syncHoyolab() }}>
                    <label>ltuid_v2<input type="password" value={cloudCookies.ltuid_v2} onChange={(event) => setCloudCookies((current) => ({ ...current, ltuid_v2: event.target.value }))} autoComplete="off" spellCheck={false} required /></label>
                    <label>ltoken_v2<input type="password" value={cloudCookies.ltoken_v2} onChange={(event) => setCloudCookies((current) => ({ ...current, ltoken_v2: event.target.value }))} autoComplete="off" spellCheck={false} required /></label>
                    <label>ltmid_v2 <small>(opcional)</small><input type="password" value={cloudCookies.ltmid_v2 ?? ''} onChange={(event) => setCloudCookies((current) => ({ ...current, ltmid_v2: event.target.value }))} autoComplete="off" spellCheck={false} /></label>
                    <button className="primary-button" type="submit" disabled={cloudSyncBusy || !auth.session?.access_token}>{cloudSyncBusy ? 'Salvando e sincronizando…' : 'Vincular HoYoLAB com segurança'}</button>
                  </form>
                </div>}
      {cloudSyncBusy && <p className="cloud-state-note" role="status" aria-live="polite">Salvando a sessão e sincronizando domínios disponíveis…</p>}
      {cloudSyncError && <div className="cloud-error-message" role="alert"><b>{cloudSyncError.code}</b>{cloudSyncError.status && <span> · HTTP {cloudSyncError.status}</span>}<p>{cloudSyncError.message}</p></div>}
      {cloudSyncSummary && <div className={cloudSyncSummary.status === 'connected' ? 'cloud-success-message' : 'cloud-state-note'} role="status"><b>{cloudSyncSummary.status === 'connected' ? 'Sincronização completa' : cloudSyncSummary.status === 'partial' ? 'Sincronização parcial' : cloudSyncSummary.status === 'auth_expired' ? 'Sessão HoYoLAB recusada' : cloudSyncSummary.status === 'antibot_blocked' ? 'Verificação HoYoLAB necessária' : 'HoYoLAB indisponível'}</b><p>{new Date(cloudSyncSummary.completedAt).toLocaleString('pt-BR')} · {cloudSyncSummary.errorCode ?? 'sem erro reportado'}</p><ul className="hoyolab-domain-results">{cloudSyncSummary.domains.map((domain) => <li key={domain.domain}><span>{domain.domain}</span><b>{domain.status === 'connected' ? 'Disponível' : 'Indisponível'}</b>{domain.count !== undefined && <small>{domain.count} item(ns)</small>}{domain.errorCode && <small><code>{domain.errorCode}</code>{domain.retcode !== undefined && ` · retcode ${domain.retcode}`}<br />{describeHoyolabSyncError(domain.errorCode)}</small>}</li>)}</ul></div>}
      <p className="cloud-state-note">Desejos: importe arquivo UIGF, cache local do jogo ou URL temporária na página dedicada. O arquivo e a credencial temporária não são armazenados.</p>
      <button type="button" className="outline-button" onClick={onOpenWishImport} disabled={!activeUid}>Importar arquivos de desejos</button>
    </section>

  </section>
}
