import { useState, type ChangeEvent, type FormEvent } from 'react'

type Props = {
  busy: boolean
  activeUid?: string
  cloudNotice?: string
  importedWishCount?: number
  onSelectUigfFile: () => void
  onSelectData2File: (file: File) => void
  onImportTemporaryUrl: (url: string) => Promise<void>
}

export function WishImportSources({ busy, activeUid, cloudNotice, importedWishCount, onSelectUigfFile, onSelectData2File, onImportTemporaryUrl }: Props) {
  const [temporaryUrl, setTemporaryUrl] = useState('')

  function chooseData2(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) onSelectData2File(file)
  }

  async function submitUrl(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const url = temporaryUrl.trim()
    if (!url || busy) return
    setTemporaryUrl('')
    try {
      await onImportTemporaryUrl(url)
    } finally {
      setTemporaryUrl('')
    }
  }

  return <section className="panel wish-import-sources" aria-labelledby="wish-import-sources-title">
    <div><span className="eyebrow gold-text">IMPORTAÇÃO SEGURA</span><h2 id="wish-import-sources-title">Adicionar histórico de desejos</h2><p>Escolha UIGF, cache local do jogo ou uma URL temporária. O arquivo data_2 é lido no navegador e não é enviado.</p></div>
    {cloudNotice && <p className="wish-cloud-notice" role="status">{cloudNotice}</p>}
    {importedWishCount !== undefined && <p className="wish-cloud-notice" role="status">Desejos já importados: {importedWishCount.toLocaleString('pt-BR')} registro(s){activeUid ? ` na conta UID ${activeUid}` : ''}.</p>}
    {!activeUid && <p className="wish-cloud-notice" role="note">Entre na conta TEYVAT NEXUS e selecione um UID cadastrado para importar diretamente na nuvem.</p>}
    <div className="wish-import-source-actions">
      <button type="button" className="outline-button" onClick={onSelectUigfFile} disabled={busy || !activeUid}>Importar UIGF (.json / .xlsx)</button>
      <label className="outline-button wish-data2-button">Ler arquivo data_2 do PC<input type="file" accept="*/*" onChange={chooseData2} disabled={busy || !activeUid} /></label>
    </div>
    <form className="wish-temporary-url-form" onSubmit={submitUrl}>
      <label htmlFor="wish-temporary-url">URL getGachaLog temporária <small>fica apenas em memória e é apagada após a tentativa</small></label>
      <textarea id="wish-temporary-url" value={temporaryUrl} onChange={(event) => setTemporaryUrl(event.target.value)} autoComplete="off" spellCheck={false} rows={3} placeholder="Cole a URL temporária de desejos do HoYoverse" disabled={busy || !activeUid} />
      <button type="submit" className="primary-button" disabled={busy || !activeUid || !temporaryUrl.trim()}>{busy ? 'Consultando histórico…' : 'Buscar desejos temporários'}</button>
    </form>
    <small>Authkey não é salvo no workspace, armazenamento local, banco ou logs. A gravação em nuvem exige sessão autenticada e RLS.</small>
  </section>
}
