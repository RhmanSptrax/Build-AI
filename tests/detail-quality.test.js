import test from 'node:test'
import assert from 'node:assert/strict'
import { validateParts } from '../lib/build-core.js'
import { taskMessages } from '../lib/tasks.js'
import { audit, completePairs, relabelDirections } from '../src/geometry.js'
import { build } from '../src/pipeline.js'

test('Ultra floor is mandatory and built as a parametric program', () => {
  const system = taskMessages('mobil merah kecil sederhana dengan empat roda hitam', { quality: 'Ultra', effort: 'max' })[0].content
  assert.match(system, /120-180/)
  assert.match(system, /lantai detail yang wajib dicapai/)
  assert.match(system, /\["vars"/)
  assert.match(system, /\["pair", bagian\]/)
  assert.match(system, /totalParts menghitung SEMUA bagian hasil ekspansi/)
  assert.doesNotMatch(system, /Minimal .*jenis DIY/)
  assert.match(system, /kaca depan belakang dan samping kiri kanan/)
})

test('Ultra model that stops below the floor gets a detail pass, not a rebuild', async (t) => {
  const main = validateParts(Array.from({ length: 43 }, (_, i) => ({
    diy: 'Cube', label: 'Bagian ' + i,
    pos: [(i % 7) - 3, 0.5 + Math.floor(i / 7) * 0.5, Math.floor(i / 7) - 3], scale: [0.5, 0.5, 0.5],
  })))
  const detail = validateParts(Array.from({ length: 80 }, (_, i) => ({
    diy: 'Square board', label: 'Detail ' + i,
    pos: [-3, 3.8 + i * 0.05, 3], scale: [0.4, 0.1, 0.4],
  })))
  const jobs = []
  t.mock.method(globalThis, 'fetch', async (_, req) => {
    const job = JSON.parse(req.body)
    jobs.push(job)
    return Response.json({ title: 'Kapal', parts: job.detailPass ? detail : main })
  })
  const { result, note } = await build({
    brief: 'buatkan kapal layar', quality: 'Ultra', effort: 'none',
    reviewEnabled: false, signal: new AbortController().signal, report() {}, preview() {},
  })
  assert.equal(jobs.length, 2)
  assert.equal(jobs[1].detailPass, 120 - 43)
  assert.equal(jobs[1].base.length, 43)
  assert.ok(result.parts.length >= 120, result.parts.length)
  assert.match(note, /Ditambah \d+ detail/)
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

test('A low count alone never triggers regeneration or adds unrelated floating parts', async (t) => {
  const base = validateParts(Array.from({ length: 17 }, (_, i) => ({
    diy: i % 3 ? 'Cube' : 'Round rectangle', label: 'Bagian ' + i,
    pos: [(i % 5) - 2, 0.5, Math.floor(i / 5)], scale: [0.5, 0.5, 0.5],
  })))
  let calls = 0
  t.mock.method(globalThis, 'fetch', async (_, req) => {
    calls++
    return Response.json({ title: 'Mobil', parts: base })
  })
  const { result, note } = await build({
    brief: 'mobil merah kecil sederhana', quality: 'Ultra', effort: 'max',
    reviewEnabled: false, signal: new AbortController().signal, report() {}, preview() {},
  })
  assert.equal(result.parts.length, base.length)
  assert.doesNotMatch(note, /Ditambah/)
  assert.equal(calls, 1)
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
