import test from 'node:test'
import assert from 'node:assert/strict'
import { UNI_BASIC_PALETTE, UNI_BASIC_PALETTE_ROWS, UNI_BASIC_SET, snapColor } from '../lib/palette.js'
import { validateParts, buildSystemPrompt } from '../lib/build-core.js'
import { generateLocal } from '../src/generator.js'

test('palet Basic Uni 246 warna 41 baris x 6, unik, urut panel', () => {
  assert.equal(UNI_BASIC_PALETTE_ROWS.length, 41)
  assert.ok(UNI_BASIC_PALETTE_ROWS.every((r) => r.length === 6))
  assert.equal(UNI_BASIC_PALETTE.length, 246)
  assert.equal(new Set(UNI_BASIC_PALETTE).size, 246)
  assert.deepEqual(UNI_BASIC_PALETTE_ROWS[0], ['#ffffff', '#e6e6e6', '#b7b7b7', '#8f8f8f', '#3c3c3c', '#1b1b1b'])
  assert.deepEqual(UNI_BASIC_PALETTE_ROWS[40], ['#d992e2', '#bb6cb6', '#8d467f', '#5f3450', '#392938', '#231c22'])
})

test('warna di luar palet digeser ke warna palet terdekat', () => {
  assert.equal(snapColor('#ffffff'), '#ffffff')
  assert.equal(snapColor('#FF0000'), snapColor('#ff0000'))
  assert.ok(UNI_BASIC_SET.has(snapColor('#123456')))
  assert.ok(UNI_BASIC_SET.has(snapColor('#b08968')))
  assert.equal(snapColor('merah'), '#ffffff')
  assert.equal(snapColor(undefined), '#ffffff')
})

test('semua bagian model hanya memakai warna palet', () => {
  const parts = validateParts([
    { diy: 'Cube', label: 'A', pos: [0, 0.5, 0], scale: [1, 1, 1], color: '#123456', step: 1 },
    { diy: 'Sphere', label: 'B', pos: [2, 0.5, 0], scale: [1, 1, 1], color: 'bukan-warna', step: 1 },
  ])
  assert.ok(parts.every((p) => UNI_BASIC_SET.has(p.color)))
  for (const title of ['rumah', 'mobil', 'kapal layar', 'menara jam']) {
    const { parts: local } = generateLocal(title)
    assert.ok(local.every((p) => UNI_BASIC_SET.has(p.color)), title)
  }
})

test('prompt AI memuat palet dan larangan hex lain', () => {
  const prompt = buildSystemPrompt()
  assert.match(prompt, /HANYA boleh dari palet Basic Uni/)
  for (const c of UNI_BASIC_PALETTE) assert.ok(prompt.includes(c), c)
})
