import type { DataState, WishArchive } from './accountData'

export function getWishSectionMessage(state: DataState<WishArchive>): string {
  if (state.status === 'loading') return 'Lendo e validando o arquivo de desejos…'
  if (state.status === 'error') return state.message
  if (state.status === 'empty') return 'O arquivo foi lido, mas não contém desejos válidos.'
  if (state.status === 'connected' || state.status === 'partial') {
    const count = state.data.records.length
    const noun = count === 1 ? 'registro importado' : 'registros importados'
    return `${count.toLocaleString('pt-BR')} ${noun} · origem ${state.provenance.sourceLabel}`
  }
  return 'Importe seu histórico UIGF ou Paimon.moe para consultar desejos.'
}
