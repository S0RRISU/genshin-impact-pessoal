import test from 'node:test'
import assert from 'node:assert/strict'
import { parseWishArchive } from '../src/data/uigf.ts'
import { parseUigfSpreadsheet } from '../src/data/uigfSpreadsheet.ts'

function zipStored(name, content) {
  const encoder = new TextEncoder()
  const fileName = encoder.encode(name)
  const data = encoder.encode(content)
  const local = new Uint8Array(30 + fileName.length + data.length)
  const localView = new DataView(local.buffer)
  localView.setUint32(0, 0x04034b50, true)
  localView.setUint16(4, 20, true)
  localView.setUint16(8, 0, true)
  localView.setUint32(18, data.length, true)
  localView.setUint32(22, data.length, true)
  localView.setUint16(26, fileName.length, true)
  local.set(fileName, 30)
  local.set(data, 30 + fileName.length)

  const central = new Uint8Array(46 + fileName.length)
  const centralView = new DataView(central.buffer)
  centralView.setUint32(0, 0x02014b50, true)
  centralView.setUint16(4, 20, true)
  centralView.setUint16(6, 20, true)
  centralView.setUint16(10, 0, true)
  centralView.setUint32(20, data.length, true)
  centralView.setUint32(24, data.length, true)
  centralView.setUint16(28, fileName.length, true)
  central.set(fileName, 46)

  const eocd = new Uint8Array(22)
  const eocdView = new DataView(eocd.buffer)
  eocdView.setUint32(0, 0x06054b50, true)
  eocdView.setUint16(8, 1, true)
  eocdView.setUint16(10, 1, true)
  eocdView.setUint32(12, central.length, true)
  eocdView.setUint32(16, local.length, true)
  const result = new Uint8Array(local.length + central.length + eocd.length)
  result.set(local); result.set(central, local.length); result.set(eocd, local.length + central.length)
  return result.buffer
}

test('lê uma aba UIGF .xlsx local e preserva o ID como texto original', async () => {
  const headers = ['uid', 'id', 'name', 'time', 'gacha_type', 'item_id', 'item_type', 'rank_type']
  const values = ['900000001', '1823456789012345678', 'Item de teste', '2026-01-01 00:00:00', '301', '1001', 'Weapon', '5']
  const rows = [headers, values].map((row, rowIndex) => `<row r="${rowIndex + 1}">${row.map((value, column) => {
    let letters = String.fromCharCode(65 + column)
    return `<c r="${letters}${rowIndex + 1}" t="inlineStr"><is><t>${value}</t></is></c>`
  }).join('')}</row>`).join('')
  const workbook = zipStored('xl/worksheets/sheet1.xml', `<worksheet><sheetData>${rows}</sheetData></worksheet>`)
  const parsed = await parseUigfSpreadsheet(workbook)
  const archive = parseWishArchive(JSON.stringify(parsed), 'export.xlsx')
  assert.equal(archive.uid, '900000001')
  assert.equal(archive.records.length, 1)
  assert.equal(archive.records[0].uigfWishId, '1823456789012345678')
  assert.equal(archive.records[0].itemType, 'Weapon')
})
