import type { WishImportPreview } from '../data/wishImportPreview'

const bannerLabels: Record<string, string> = {
  'character-event': 'Personagem · Evento',
  standard: 'Padrão',
  'weapon-event': 'Armas · Evento',
  beginners: 'Iniciante',
  chronicled: 'Crônica',
}

export function WishImportPreviewDialog({
  preview,
  onCancel,
  onConfirm,
}: {
  preview: WishImportPreview
  onCancel: () => void
  onConfirm: () => void
}) {
  return <div className="wish-preview-backdrop" role="presentation">
    <section className="panel wish-preview-dialog" role="dialog" aria-modal="true" aria-labelledby="wish-preview-title">
      <div className="eyebrow gold-text">SORRISU · IMPORTAÇÃO DE DESEJOS</div>
      <h2 id="wish-preview-title">Prévia antes de importar</h2>
      <p>Os registros serão associados somente à conta selecionada abaixo.</p>
      <dl className="wish-preview-counts">
        <div><dt>UID de destino</dt><dd>{preview.uid}</dd></div>
        <div><dt>Total no arquivo</dt><dd>{preview.totalCount.toLocaleString('pt-BR')}</dd></div>
        <div><dt>Registros válidos</dt><dd>{preview.validCount.toLocaleString('pt-BR')}</dd></div>
        <div><dt>Registros inválidos</dt><dd>{preview.invalidCount.toLocaleString('pt-BR')}</dd></div>
        <div><dt>Serão adicionados</dt><dd>{preview.addCount.toLocaleString('pt-BR')}</dd></div>
        <div><dt>Já existentes</dt><dd>{preview.existingCount.toLocaleString('pt-BR')}</dd></div>
        <div><dt>Com ID UIGF para nuvem</dt><dd>{preview.cloudEligibleCount.toLocaleString('pt-BR')}</dd></div>
        <div><dt>Sem ID original (somente local)</dt><dd>{preview.cloudIncompleteCount.toLocaleString('pt-BR')}</dd></div>
      </dl>
      <div className="wish-preview-banners">
        <b>Distribuição por banner</b>
        {Object.entries(preview.bannerBreakdown).map(([banner, count]) => <div key={banner}>
          <span>{bannerLabels[banner] ?? banner}</span><strong>{count.toLocaleString('pt-BR')}</strong>
        </div>)}
      </div>
      {preview.warnings.length > 0 && <div className="wish-preview-warnings" role="status">
        <b>Avisos</b><ul>{preview.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
      </div>}
      {preview.cloudIncompleteCount > 0 && <p className="wish-preview-warnings" role="note">Os registros sem identificador externo original permanecem no arquivo local, mas não serão enviados à nuvem para evitar IDs fabricados ou colisões.</p>}
      <div className="wish-preview-actions">
        <button className="outline-button" type="button" onClick={onCancel}>Cancelar</button>
        <button className="primary-button" type="button" onClick={onConfirm} disabled={preview.invalidCount > 0 || preview.addCount + preview.existingCount === 0}>
          Confirmar importação
        </button>
      </div>
    </section>
  </div>
}
