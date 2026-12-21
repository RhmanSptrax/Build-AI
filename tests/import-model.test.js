import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { parseImportedJsonText, parseImportedModel, restoreParts } from '../lib/import-model.js'

const stored = {
  diy: 'Cube', label: 'Lantai', pos: [0, 0.15, 0], scale: [8, 0.3, 6],
  rot: [0, 0, 0], color: '#ffffff', texture: 'Concrete',
  tilingMode: 'Auto', tilingValue: 2, step: 1, stepName: 'Fondasi',
}

test('impor format Ekspor JSON Build AI', () => {
  const model = parseImportedModel({ title: 'Rumah', brief: 'rumah kecil', parts: [stored] })
  assert.equal(model.title, 'Rumah')
  assert.equal(model.brief, 'rumah kecil')
  assert.equal(model.source, 'manual')
  assert.equal(model.parts.length, 1)
  assert.equal(model.parts[0].texture, 'Concrete')
  assert.equal(model.parts[0].tilingValue, 2)
})

test('impor format model workspace title/totalParts/note', () => {
  const model = parseImportedModel({
    title: 'Motor CBR Detail DIY Uni', totalParts: 1,
    note: 'Dirakit manual di workspace.', parts: [{ id: 1, ...stored, diy: 'Thick Ring', label: 'Ban' }],
  })
  assert.equal(model.title, 'Motor CBR Detail DIY Uni')
  assert.match(model.brief, /Dirakit manual/)
  assert.equal(model.parts[0].diy, 'Thick Ring')
})

test('impor array bagian langsung dan bungkus model/result/data', () => {
  assert.equal(parseImportedModel([stored], 'rumah-ku.json').title, 'rumah-ku')
  assert.equal(parseImportedModel({ model: { title: 'A', parts: [stored] } }).title, 'A')
  assert.equal(parseImportedModel({ result: { title: 'B', parts: [stored] } }).parts.length, 1)
  assert.equal(parseImportedModel({ data: { title: 'C', parts: [stored] } }).parts.length, 1)
})

test('impor baris ringkas AI dengan size meter dikonversi ke scale', () => {
  const model = parseImportedModel({
    title: 'Ringkas',
    parts: [{ d: 'Cube', l: 'Lantai', p: [0, 0.15, 0], size: [8, 0.3, 6], c: '#ffffff', t: 1, n: 'Fondasi' }],
  })
  assert.equal(model.parts.length, 1)
  assert.deepEqual(model.parts[0].scale, [8, 0.3, 6])
})

test('DIY tersembunyi lama tetap bisa diimpor, DIY karangan ditolak jelas', () => {
  assert.equal(restoreParts([{ ...stored, diy: 'Light', label: 'Lentera' }])[0].diy, 'Light')
  assert.throws(
    () => parseImportedModel({ parts: [stored, { ...stored, diy: 'BukanDIY' }] }),
    /Bagian ke-2 memakai DIY yang tidak terdaftar: BukanDIY/,
  )
})

test('JSON rusak dan JSON tanpa parts memberi pesan jelas', () => {
  assert.throws(() => parseImportedJsonText('{bukan json'), /bukan JSON yang valid/)
  assert.throws(() => parseImportedJsonText('{"title":"x"}'), /tidak berisi daftar bagian/)
  assert.throws(() => parseImportedModel({ parts: [] }), /Jumlah bagian/)
})

test('tombol Impor JSON terlihat di header dan file bisa dijatuhkan', () => {
  const app = fs.readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
  const header = app.slice(app.indexOf('<header>'), app.indexOf('</header>'))
  assert.match(header, /Impor JSON/)
  assert.match(header, /accept="\.json,application\/json"/)
  assert.match(app, /onDrop=\{onJsonDrop\}/)
  assert.match(app, /Ekspor JSON/)
})
