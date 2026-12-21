import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { UNI_TEXTURES, UNI_TEXTURE_NAMES } from '../lib/textures.js'
import { validateParts, buildSystemPrompt, parseModelReply } from '../lib/build-core.js'
import { normalizeTiling, formatTiling, TILING_RANGES } from '../lib/tiling.js'
import { parseChanges, applyChanges, taskMessages } from '../lib/tasks.js'

test('95 tekstur Uni urut panel, tiling default Auto 2.00', () => {
  assert.equal(UNI_TEXTURES.length, 95)
  assert.equal(UNI_TEXTURES[0].name, 'No texture')
  assert.equal(UNI_TEXTURES.at(-1).name, 'Fossil')
  assert.ok(UNI_TEXTURE_NAMES.includes('Macadam'))
  assert.ok(UNI_TEXTURE_NAMES.includes('Magma'))
  assert.equal(UNI_TEXTURE_NAMES.filter(n => n === 'Concrete').length, 2)
  assert.equal(UNI_TEXTURE_NAMES.filter(n => n === 'Stone').length, 2)
  for (const t of UNI_TEXTURES) {
    assert.equal(t.tilingMode, 'Auto')
    assert.equal(t.tilingValue, 2)
    assert.equal(t.tilingX, 1)
    assert.equal(t.tilingY, 1)
    assert.equal(t.offsetX, 0)
    assert.equal(t.offsetY, 0)
    assert.ok(fs.existsSync(new URL('../public/' + t.file, import.meta.url)), t.file)
  }
  assert.equal(new Set(UNI_TEXTURES.map(t => t.slug)).size, 95)
  const data = JSON.parse(fs.readFileSync(new URL('../data/uni-textures.json', import.meta.url)))
  assert.deepEqual(data.tiling.modes, ['Auto', 'Stretch', 'Manual'])
  assert.equal(data.tiling.tilingValue.min, 0.1)
  assert.equal(data.tiling.tilingValue.max, 20)
  assert.equal(data.tiling.tilingValue.default, 2)
  assert.equal(data.tiling.offsetX.min, -1)
  assert.equal(data.tiling.offsetY.max, 1)
  assert.ok(data.textures.every(t => t.tilingMode === 'Auto' && t.tilingValue === 2))
})

test('validateParts menerima tekstur panel, menolak karangan, tiling default', () => {
  const [a] = validateParts([{ diy: 'Cube', texture: 'Wood grain' }])
  assert.equal(a.texture, 'Wood grain')
  assert.equal(a.tilingMode, 'Auto')
  assert.equal(a.tilingValue, 2)
  assert.equal(a.tilingX, 1)
  assert.equal(a.offsetY, 0)
  const [b] = validateParts([{ diy: 'Cube', texture: 'Tekstur Karangan' }])
  assert.equal(b.texture, 'No texture')
  const model = parseModelReply('{"title":"x","parts":[{"d":"Cube","l":"Air","p":[0,0.5,0],"s":[2,1,2],"c":"#ffffff","x":"Water","t":1,"n":"Kolam"}]}')
  assert.equal(model.parts[0].texture, 'Water')
  assert.equal(model.parts[0].tilingMode, 'Auto')
  assert.equal(model.parts[0].tilingValue, 2)
})

test('tiling Manual dan Stretch dari kunci singkat AI, nilai di-clamp', () => {
  const model = parseModelReply(JSON.stringify({ title: 'x', parts: [
    { d: 'Cube', l: 'Chip', p: [0, 0.5, 0], s: [1, 1, 1], c: '#ffffff', x: 'Chip circuits', tm: 'Manual', tv: 2, tx: 5, ty: 1, ox: 0.5, oy: -1, t: 1, n: 'Chip' },
    { d: 'Cube', l: 'Mata', p: [2, 0.5, 0], s: [1, 1, 1], c: '#ffffff', x: 'Eyeball', tm: 'Stretch', tv: 1, t: 1, n: 'Mata' },
    { d: 'Cube', l: 'Aneh', p: [4, 0.5, 0], s: [1, 1, 1], c: '#ffffff', x: 'Water', tm: 'Karangan', tv: 999, tx: 0, ox: -9, t: 1, n: 'Aneh' },
  ] }))
  const [manual, stretch, clamped] = model.parts
  assert.deepEqual(
    [manual.tilingMode, manual.tilingX, manual.tilingY, manual.offsetX, manual.offsetY],
    ['Manual', 5, 1, 0.5, -1],
  )
  assert.equal(stretch.tilingMode, 'Stretch')
  assert.equal(stretch.tilingValue, 1)
  assert.equal(clamped.tilingMode, 'Auto')
  assert.equal(clamped.tilingValue, TILING_RANGES.tilingValue.max)
  assert.equal(clamped.tilingX, TILING_RANGES.tilingX.min)
  assert.equal(clamped.offsetX, -1)
  assert.deepEqual(normalizeTiling({ tilingMode: null, tilingValue: null }), {
    tilingMode: 'Auto', tilingValue: 2, tilingX: 1, tilingY: 1, offsetX: 0, offsetY: 0,
  })
  assert.equal(formatTiling(manual),
    'Tiling Mode Manual · Tiling Value 2.00 · Tiling_X 5.00 · Tiling_Y 1.00 · Offset_X 0.50 · Offset_Y -1.00')
  assert.equal(formatTiling({ texture: 'No texture' }), '')
})

test('revisi AI bisa mengubah tiling dan mempertahankannya', () => {
  const base = validateParts([{ diy: 'Cube', texture: 'Chip circuits' }])
  const job = { base, target: 1 }
  const { changes } = parseChanges('{"changes":[{"id":1,"tilingMode":"Manual","tilingX":5,"offsetY":0.5}]}', job)
  const [next] = applyChanges(base, changes, 1)
  assert.equal(next.tilingMode, 'Manual')
  assert.equal(next.tilingX, 5)
  assert.equal(next.tilingY, 1)
  assert.equal(next.offsetY, 0.5)
  assert.equal(next.tilingValue, 2)
  const messages = taskMessages('ubah tiling', { base, target: 1 })
  assert.ok(messages[0].content.includes('tilingMode (Auto, Stretch, Manual)'))
  assert.ok(messages[1].content.includes('Chip circuits'))
})

test('prompt memuat daftar tekstur dan aturan tiling Uni', () => {
  const prompt = buildSystemPrompt()
  assert.ok(prompt.includes('Red brick wall-window'))
  assert.ok(prompt.includes('default tm Auto dan tv 2.00'))
  assert.ok(prompt.includes('Stretch berarti tekstur ditarik mengikuti wajah'))
  assert.ok(prompt.includes('ox dan oy geseran pola'))
  assert.ok(!prompt.includes('Jangan isi tilingMode'))
})
