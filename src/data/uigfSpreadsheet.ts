type CellValue = string | number

function readU16(view: DataView, offset: number): number { return view.getUint16(offset, true) }
function readU32(view: DataView, offset: number): number { return view.getUint32(offset, true) }

async function inflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') throw new Error('Este navegador não oferece suporte para abrir arquivos .xlsx localmente.')
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  const stream = new Blob([copy.buffer as ArrayBuffer]).stream().pipeThrough(new DecompressionStream('deflate-raw' as CompressionFormat))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

async function zipEntries(buffer: ArrayBuffer): Promise<Map<string, Uint8Array>> {
  const bytes = new Uint8Array(buffer)
  const view = new DataView(buffer)
  let end = -1
  for (let offset = Math.max(0, bytes.length - 65_557); offset <= bytes.length - 22; offset += 1) {
    if (readU32(view, offset) === 0x06054b50) end = offset
  }
  if (end < 0) throw new Error('O arquivo selecionado não é uma planilha .xlsx válida.')
  const count = readU16(view, end + 10)
  let cursor = readU32(view, end + 16)
  const result = new Map<string, Uint8Array>()
  const decoder = new TextDecoder()
  for (let index = 0; index < count; index += 1) {
    if (readU32(view, cursor) !== 0x02014b50) throw new Error('Estrutura ZIP inválida na planilha.')
    const method = readU16(view, cursor + 10)
    const compressedSize = readU32(view, cursor + 20)
    const nameLength = readU16(view, cursor + 28)
    const extraLength = readU16(view, cursor + 30)
    const commentLength = readU16(view, cursor + 32)
    const localOffset = readU32(view, cursor + 42)
    const name = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength))
    if (readU32(view, localOffset) !== 0x04034b50) throw new Error('Arquivo interno inválido na planilha.')
    const localNameLength = readU16(view, localOffset + 26)
    const localExtraLength = readU16(view, localOffset + 28)
    const dataStart = localOffset + 30 + localNameLength + localExtraLength
    const compressed = bytes.subarray(dataStart, dataStart + compressedSize)
    if (name && !name.endsWith('/')) {
      if (method === 0) result.set(name, compressed.slice())
      else if (method === 8) result.set(name, await inflateRaw(compressed))
      else throw new Error('Método de compressão não suportado no arquivo .xlsx.')
    }
    cursor += 46 + nameLength + extraLength + commentLength
  }
  return result
}

function xmlText(xml: string): string {
  return xml.replace(/<[^>]+>/g, '').replace(/&#(\d+);/g, (_match, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([\da-f]+);/gi, (_match, code: string) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
}

function columnIndex(reference: string): number {
  const letters = reference.match(/^[A-Z]+/i)?.[0]?.toUpperCase() ?? ''
  return [...letters].reduce((value, letter) => value * 26 + letter.charCodeAt(0) - 64, 0) - 1
}

function sharedStrings(xml: string | undefined): string[] {
  if (!xml) return []
  return [...xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((entry) => [...entry[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((part) => xmlText(part[1])).join(''))
}

function worksheetRows(xml: string, strings: string[]): CellValue[][] {
  return [...xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map((rowMatch) => {
    const cells: CellValue[] = []
    for (const cell of rowMatch[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
      const ref = cell[1].match(/\br="([A-Z]+\d+)"/i)?.[1] ?? ''
      const type = cell[1].match(/\bt="([^"]+)"/)?.[1]
      const value = cell[2].match(/<v\b[^>]*>([\s\S]*?)<\/v>/)?.[1]
      const inline = cell[2].match(/<is\b[^>]*>([\s\S]*?)<\/is>/)?.[1]
      if (!ref) continue
      let parsed: CellValue = value === undefined ? inline ? xmlText(inline) : '' : xmlText(value)
      if (type === 's' && value !== undefined) parsed = strings[Number(value)] ?? ''
      const index = columnIndex(ref)
      if (index >= 0) cells[index] = parsed
    }
    return cells
  })
}

function headerKey(value: CellValue): string {
  return String(value).toLowerCase().trim().replace(/[\s-]+/g, '_')
}

/** Converts a tabular UIGF workbook to an ordinary UIGF JSON object in memory. */
export async function parseUigfSpreadsheet(buffer: ArrayBuffer): Promise<Record<string, unknown>> {
  const files = await zipEntries(buffer)
  const decoder = new TextDecoder()
  const sheet = files.get('xl/worksheets/sheet1.xml')
  if (!sheet) throw new Error('A planilha não contém a primeira aba de dados esperada.')
  const rows = worksheetRows(decoder.decode(sheet), sharedStrings(files.has('xl/sharedStrings.xml') ? decoder.decode(files.get('xl/sharedStrings.xml')) : undefined)).filter((row) => row.some((value) => value !== undefined && value !== ''))
  if (rows.length < 2) throw new Error('A planilha não contém linhas de desejos para importar.')
  const headers = rows[0].map(headerKey)
  const aliases: Record<string, string[]> = {
    id: ['id', 'uigf_wish_id', 'uigf_id'],
    uid: ['uid'], name: ['name', 'item_name'], time: ['time', 'pulled_at'],
    gacha_type: ['gacha_type', 'banner_type'],
    uigf_gacha_type: ['uigf_gacha_type'],
    item_id: ['item_id'], item_type: ['item_type', 'type'], rank_type: ['rank_type', 'rarity'],
  }
  const indexes = Object.fromEntries(Object.entries(aliases).map(([key, names]) => [key, headers.findIndex((header) => names.includes(header))]))
  if (indexes.time < 0 || (indexes.gacha_type < 0 && indexes.uigf_gacha_type < 0) || indexes.rank_type < 0) {
    throw new Error('A planilha não possui colunas essenciais de desejos (data, banner e raridade).')
  }
  const list = rows.slice(1).map((row) => Object.fromEntries(Object.entries(indexes).filter(([, index]) => index >= 0 && row[index] !== undefined).map(([key, index]) => [key, row[index]])))
  const uids = new Set(list.map((row) => String(row.uid ?? '')).filter(Boolean))
  if (uids.size > 1) throw new Error('A planilha contém mais de um UID. Importe uma conta por vez.')
  const uid = [...uids][0]
  return { info: { uigf_version: 'v3.0', ...(uid ? { uid } : {}) }, list }
}
