import test from 'node:test'
import assert from 'node:assert/strict'
import { validateParts } from '../lib/build-core.js'
import { taskMessages } from '../lib/tasks.js'
import { audit, completePairs, relabelDirections } from '../src/geometry.js'
import { build } from '../src/pipeline.js'

test('Simple wording does not shrink the Ultra budget or DIY diversity', () => {
  const system = taskMessages('mobil merah kecil sederhana dengan empat roda hitam', { quality: 'Ultra', effort: 'max' })[0].content
  assert.match(system, /240–298/)
  assert.match(system, /sederhana, kecil, atau biasa menggambarkan objeknya, bukan menurunkan target/)
  assert.match(system, /minimal 10 jenis DIY/)
  assert.match(system, /kaca depan belakang dan samping kiri kanan/)
})

test('Direction labels follow position and missing paired side is completed', () => {
  const parts = validateParts([
    { diy: 'Cube', label: 'Bodi', pos: [0, 0.5, 0], scale: [1.8, 0.6, 4] },
    { diy: 'Cylinder', label: 'Ban depan kiri', pos: [-0.8, 0.35, -1.4], scale: [0.7, 0.25, 0.7], rot: [0, 0, 90] },
    { diy: 'Cylinder', label: 'Ban depan kanan', pos: [0.8, 0.35, -1.4], scale: [0.7, 0.25, 0.7], rot: [0, 0, 90] },
    { diy: 'Round rectangle', label: 'Kaca samping kiri', pos: [-0.85, 1.1, 0], scale: [0.05, 0.45, 1.6] },
    { diy: 'Cube', label: 'Lampu depan kiri', pos: [-0.6, 0.7, 1.9], scale: [0.4, 0.15, 0.08] },
    { diy: 'Cube', label: 'Lampu depan kanan', pos: [0.6, 0.7, 1.9], scale: [0.4, 0.15, 0.08] },
  ])
  const fixed = completePairs(relabelDirections(parts, 'mobil'), 'mobil')
  assert.equal(fixed[1].label, 'Ban belakang kiri')
  assert.equal(fixed[2].label, 'Ban belakang kanan')
  assert.equal(fixed.length, parts.length + 1)
  assert.equal(fixed.at(-1).label, 'Kaca samping kanan')
  assert.equal(fixed.at(-1).pos[0], 0.85)
})

test('Concentric hub inside tyre is not an overlap warning', () => {
  const parts = validateParts([
    { diy: 'Cylinder', label: 'Ban', pos: [0.8, 0.35, 1.2], scale: [0.7, 0.25, 0.7], rot: [0, 0, 90] },
    { diy: 'Cylinder', label: 'Velg', pos: [0.8, 0.35, 1.2], scale: [0.42, 0.27, 0.42], rot: [0, 0, 90] },
  ])
  assert.deepEqual(audit(parts).filter((x) => x.other), [])
})

test('Ultra result far below budget is enriched with added layers', async (t) => {
  const base = validateParts(Array.from({ length: 17 }, (_, i) => ({
    diy: i % 3 ? 'Cube' : 'Round rectangle', label: 'Bagian ' + i,
    pos: [(i % 5) - 2, 0.5, Math.floor(i / 5)], scale: [0.5, 0.5, 0.5],
  })))
  const additions = validateParts(Array.from({ length: 190 }, (_, i) => ({
    diy: ['Wedge', 'Tube', 'Ring', 'Square board', 'Semi tube'][i % 5],
    label: 'Detail ' + i, pos: [(i % 19) - 9, 1.2, Math.floor(i / 19) - 4], scale: [0.2, 0.1, 0.2],
  })))
  let calls = 0
  t.mock.method(globalThis, 'fetch', async (_, req) => {
    calls++
    const body = JSON.parse(req.body)
    if (body.review) return Response.json({ changes: [] })
    if (body.base) return Response.json({ title: 'Mobil', parts: additions })
    // First build and the fresh regeneration both stay boxy and small.
    return Response.json({ title: 'Mobil', parts: base })
  })
  const { result, note } = await build({
    brief: 'mobil merah kecil sederhana', quality: 'Ultra', effort: 'max',
    reviewEnabled: false, signal: new AbortController().signal, report() {}, preview() {},
  })
  assert.ok(result.parts.length >= 200, 'parts=' + result.parts.length)
  assert.match(note, /Ditambah/)
  assert.ok(calls >= 3)
})

test('House prompt carries measured gable roof recipe and full catalogs', async () => {
  const { DIY_CATALOG } = await import('../lib/diy-catalog.js')
  const { UNI_BASIC_PALETTE } = await import('../lib/palette.js')
  const { UNI_TEXTURE_NAMES } = await import('../lib/textures.js')
  const system = taskMessages('rumah pedesaan Tudor dua lantai', { quality: 'Ultra', effort: 'high' })[0].content
  for (const name of DIY_CATALOG) assert.ok(system.includes(name), name)
  for (const hex of UNI_BASIC_PALETTE) assert.ok(system.includes(hex), hex)
  for (const name of UNI_TEXTURE_NAMES) assert.ok(system.includes(name), name)
  assert.match(system, /Bidang atap kiri/)
  assert.match(system, /tidak bersilang melewati bubungan/)
  assert.match(system, /Gable depan dan belakang Regular prism/)
  assert.match(system, /balok kayu gelap/)
})
