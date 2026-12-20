import test from 'node:test'
import assert from 'node:assert/strict'
import { validateParts } from '../lib/build-core.js'
import { UNI_BASIC_SET } from '../lib/palette.js'
import { UNI_TEXTURES } from '../lib/textures.js'
import { normalizeTiling } from '../lib/tiling.js'
import { reviseParts, parseChanges, cleanJob, taskMessages, applyChanges } from '../lib/tasks.js'
import { audit, construction } from '../src/geometry.js'
import { city, copyGroups } from '../src/city.js'
import { vehicle } from '../src/vehicles.js'
import { generateLocal } from '../src/generator.js'
import { serialize, deserialize } from '../src/archive.js'
import { build } from '../src/pipeline.js'

function valid(p) {
  assert(UNI_BASIC_SET.has(p.color))
  assert(UNI_TEXTURES.some((t) => t.name === p.texture && t.slug === p.textureSlug))
  for (const [k, v] of Object.entries(normalizeTiling(p))) assert.equal(p[k], v)
}
test('All 95 catalog images retain their identity through editing and validation', () => {
  for (const t of UNI_TEXTURES) {
    const p = validateParts([
      { diy: 'Cube', texture: t.name, textureSlug: t.slug, color: '#123456', tm: 'random', tv: 99 },
    ])[0]
    valid(p)
    assert.equal(p.textureSlug, t.slug)
    const changes = parseChanges(
      JSON.stringify({ changes: [{ id: 1, texture: t.name, textureSlug: t.slug }] }),
      { base: [p], target: 1 },
    )
    assert.equal(applyChanges([p], changes.changes, 1)[0].textureSlug, t.slug)
  }
  const [bad] = validateParts([
    {
      diy: 'Cube',
      texture: 'fabricated',
      textureSlug: '../../',
      color: 'fake',
      tm: 'unknown',
      tx: -54,
      ox: 4,
    },
  ])
  valid(bad)
  assert.equal(bad.texture, 'No texture')
  for (const prompt of ['rumah atap biru pintu merah', 'mobil merah', 'kapal', 'kota', 'robot', 'menara'])
    generateLocal(prompt).parts.forEach(valid)
})
const house = validateParts([
  { diy: 'Cube', label: 'Lantai', scale: [6, 0.2, 6], pos: [0, 0.1, 0], locked: true },
  { diy: 'Cube', label: 'Dinding', pos: [0, 1.7, -2.9], scale: [6, 3, 0.2] },
  { diy: 'Cube', label: 'Atap', pos: [0, 3.3, 0], scale: [6, 0.2, 6] },
])
const divider = { diy: 'Cube', label: 'Sekat', pos: [0, 1.7, 0], scale: [2, 3, 0.1] }
test('Adding rooms leaves all prior geometry intact even on an overbroad AI reply', () => {
  const job = cleanJob({ revise: true, base: house })
  assert.match(taskMessages('tambah kamar', job)[1].content, /Dinding/)
  const patch = parseChanges(
    JSON.stringify({ changes: [{ id: 3, pos: [10, 0, 0] }], add: [divider], remove: [1, 2, 3] }),
    job,
  )
  const result = reviseParts(house, patch, 'tambah kamar, jangan ubah atau hapus atap')
  assert.deepEqual(result.parts.slice(0, 3), house)
  assert.deepEqual(result.changed, [4])
  assert.deepEqual(audit(result.parts), [])
  assert.throws(() =>
    reviseParts(house, { ...patch, add: [{ ...divider, pos: [40, 1, 0] }] }, 'tambahkan ruang'),
  )
  assert.throws(() => reviseParts(house, { changes: [], remove: [1] }, 'hapus lantai'))
  assert.throws(() => parseChanges('{"parts":[]}', job))
})
test('Revisions send the active build and never regenerate on error', async (t) => {
  let calls = 0
  t.mock.method(globalThis, 'fetch', async (_, req) => {
    const job = JSON.parse(req.body)
    assert.equal(job.revise, true)
    assert.deepEqual(job.base, house)
    calls++
    if (calls === 1) return Response.json({ changes: [], add: [divider] })
    return Response.json({ error: 'timeout', code: 'provider_timeout' }, { status: 502 })
  })
  const args = {
    brief: 'tambah kamar',
    quality: 'Ultra',
    revise: true,
    base: { parts: house, title: 'Rumah' },
    cfg: { apiKey: '' },
    report() {},
    signal: new AbortController().signal,
  }
  const { result } = await build(args)
  assert.deepEqual(result.parts.slice(0, 3), house)
  await assert.rejects(build(args))
  assert.equal(calls, 2)
})
test('Supports precede upper pieces, near gaps close and duplicate geometry is removed', () => {
  const p = construction([house[2], { ...house[1], pos: [0, 1.8, -2.9] }, house[0], house[0]])
  assert.equal(p.length, 3)
  assert.equal(p[0].label, 'Lantai')
  assert.equal(p[2].label, 'Atap')
  assert.deepEqual(audit(p), [])
})
test('Full map is compact, complete and copies detach after edits', () => {
  const m = city('full map kota', 'Ultra')
  assert(m.parts.length > 5000)
  m.parts.forEach(valid)
  assert.deepEqual(audit(m.parts), [])
  const copies = copyGroups(m.parts)
  assert(copies.size > 80)
  const obj = { messages: [{ result: m }] }
  const saved = serialize(obj)
  assert(saved.length < JSON.stringify(obj).length / 2)
  const restored = deserialize(saved).messages[0].result.parts
  assert.equal(copyGroups(restored).size, copies.size)
  const id = [...copies.keys()][0]
  restored[id - 1].pos = [0, 0, 0]
  assert(!copyGroups(restored).has(id))
  assert(!city('kota futuristik dengan sungai', 'Ultra'))
})
test('Vehicle presets add grounded detail, specific briefs still go to AI', () => {
  for (const q of ['motor cbr', 'pesawat', 'mobil porsche detail']) {
    let last = 0
    for (const mode of ['Cepat', 'Detail', 'Ultra']) {
      const { parts } = vehicle(q, mode)
      assert(parts.length > last)
      last = parts.length
      parts.forEach(valid)
      assert.deepEqual(audit(parts), [])
    }
  }
  assert(!vehicle('motor cbr warna custom dengan box', 'Ultra'))
})
