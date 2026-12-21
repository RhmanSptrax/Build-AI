import test from 'node:test'
import assert from 'node:assert/strict'
import { expandProgram } from '../lib/build-core.js'
import { halfExtents } from '../lib/recipe.js'
import { fitDetails } from '../src/detail-fit.js'
import { looseParts, inspection } from '../src/geometry.js'
import { build } from '../src/pipeline.js'

const edge = (part, axis, sign = 1) => part.pos[axis] + sign * halfExtents(part)[axis]
const close = (a, b) => assert.ok(Math.abs(a - b) < 0.00001, a + ' vs ' + b)
const cube = (label, ...dims) => ['Cube', label, ...dims, 1]
const named = (parts, name) => parts.find((p) => p.label === name)

test('Fit disconnected cabin to both windshield ends without changing wheel height', async (t) => {
  const input = expandProgram([
    cube('Bodi utama', 0, 0.52, 0, 1.72, 0.42, 4.3),
    cube('Kap mesin', 0, 0.7, 1.45, 1.62, 0.16, 1.3),
    cube('Bagasi', 0, 0.72, -1.55, 1.62, 0.2, 1.1),
    ['loft', 'Kaca kabin', 0, 0.85, -0.15, 1.7, 2.4, 0.55, 1.4, 1.5, -0.05, '#89cbf5', '#cd2c37'],
    ...[-1.45, 1.45].map((z) => ['pair', ['Cylinder', 'Ban kiri', -0.86, 0.36, z, 0.72, 0.24, 0.72, 1, [0, 0, 90]]]),
  ])
  assert.ok(looseParts(input).length >= 18)
  t.mock.method(globalThis, 'fetch', async () => Response.json({ parts: input }))
  const { result } = await build({
    brief: 'Sedan biru',
    signal: new AbortController().signal,
    report() {},
    preview() {},
  })
  const { parts } = result
  const sill = named(parts, 'Sabuk kabin')
  close(edge(sill, 1), 0.85)
  close(edge(sill, 1, -1), 0.73)
  close(edge(sill, 2), edge(named(parts, 'Kap mesin'), 2, -1))
  close(edge(sill, 2, -1), edge(named(parts, 'Bagasi'), 2))
  assert.equal(parts.filter((p) => p.label.startsWith('Pilar tengah')).length, 2)
  assert.ok(parts.filter((p) => p.label.startsWith('Ban')).every((p) => p.pos[1] === 0.36))
  assert.deepEqual(inspection(parts), [])
  assert.equal(fitDetails(parts, 'Sedan'), parts)
  assert.equal(result.original.length, input.length)
})

test('Frame sits on opposite edges and meets both rails, wall rests on floor', () => {
  const input = expandProgram([
    cube('Lantai', 0, 0.05, 0, 5, 0.1, 4),
    cube('Dinding', 0, 1.32, 0, 5, 2.4, 4),
    cube('Kaca jendela', 1, 1.5, 2.06, 0.66, 0.92, 0.05),
    cube('Kusen samping', 1, 1.5, 2.02, 0.1, 1.1, 0.1),
    cube('Kusen atas', 1, 2.06, 2.02, 0.86, 0.1, 0.1),
    cube('Kusen bawah', 1, 0.94, 2.02, 0.86, 0.1, 0.1),
  ])
  const parts = fitDetails(input, 'rumah')
  const glass = named(parts, 'Kaca jendela')
  const posts = parts.filter((p) => p.label.startsWith('Kusen jendela')).sort((a, b) => a.pos[0] - b.pos[0])
  assert.equal(posts.length, 2)
  close(edge(posts[0], 0), edge(glass, 0, -1))
  close(edge(posts[1], 0, -1), edge(glass, 0))
  close(edge(glass, 1), edge(named(parts, 'Kusen atas'), 1, -1))
  close(edge(named(parts, 'Dinding'), 1, -1), 0.1)
  assert.equal(fitDetails(parts, 'rumah'), parts)
  assert.equal(fitDetails(input, 'rumah 6 bagian'), input)
  assert.equal(fitDetails(input, 'rumah exploded'), input)
  input[0].locked = true
  assert.equal(fitDetails(input, 'rumah'), input)
})

test('Keep the porch accessible, preserve intentional closed railings', () => {
  const input = expandProgram([
    cube('Fondasi', 0, 0.15, 0, 5.6, 0.3, 4.6),
    cube('Lantai rumah', 0, 0.35, 0, 5.2, 0.1, 4.2),
    cube('Lantai teras', 0, 0.35, 3.1, 4.2, 0.1, 1.6),
    cube('Daun pintu', 0, 1.25, 2.14, 1, 1.9, 0.05),
    ['pair', cube('Tiang teras kiri', -1.9, 1.15, 3.8, 0.18, 1.6, 0.18)],
    cube('Balok teras', 0, 1.95, 3.8, 4, 0.15, 0.2),
    cube('Pagar depan teras', 0, 1.1, 3.8, 3.8, 0.08, 0.08),
  ])
  const parts = fitDetails(input, 'rumah teras')
  const rails = parts.filter((p) => p.label.startsWith('Pagar depan'))
  assert.equal(rails.length, 2)
  assert.ok(rails.every((p) => Math.abs(p.pos[0]) - halfExtents(p)[0] > 0.5))
  assert.ok(edge(named(parts, 'Balok teras'), 1, -1) > 2.2)
  close(edge(named(parts, 'Lantai teras'), 2, -1), 2.1)
  assert.deepEqual(looseParts(parts), [])
  assert.ok(named(fitDetails(input, 'rumah teras pagar penuh'), 'Pagar depan teras'))
})

test('Lift the sail above the cabin while keeping the masthead fixed', () => {
  const input = expandProgram([
    cube('Geladak', 0, 0.5, 0, 2, 1, 8),
    cube('Kabin', 0, 1.5, -1.5, 1, 1, 1),
    cube('Atap kabin', 0, 2.05, -1.5, 1.2, 0.1, 1.2),
    ['Cylinder', 'Tiang utama', 0, 3, 0, 0.16, 4, 0.16, 1],
    ['Right angle triangle', 'Layar utama', 0, 3, -1.5, 3, 4, 0.08, 1, [0, 90, 0]],
  ])
  const sail = named(fitDetails(input, 'kapal layar'), 'Layar utama')
  close(edge(sail, 1), 5)
  close(edge(sail, 1, -1), 2.14)
})

test('Ultra adds shaped wheels and body contours to the same direct answer, Detail keeps the simple wheels', async (t) => {
  const input = expandProgram([
    cube('Bodi utama', 0, 0.52, 0, 1.72, 0.42, 4.3),
    ...[-1.45, 1.45].map((z) => ['pair', ['Cylinder', 'Ban kiri', -0.86, 0.36, z, 0.72, 0.24, 0.72, 1, [0, 0, 90]]]),
  ])
  t.mock.method(globalThis, 'fetch', async () => Response.json({ parts: input, directFallback: true }))
  const run = async (quality) =>
    (
      await build({
        brief: 'Sedan biru',
        quality,
        effort: 'high',
        signal: new AbortController().signal,
        report() {},
        preview() {},
      })
    ).result
  const detail = await run('Detail')
  const ultra = await run('Ultra')
  assert.equal(ultra.directFallback, true)
  assert.equal(detail.parts.length, input.length)
  assert.equal(ultra.parts.filter((p) => p.diy === 'Thin Arch').length, 4)
  assert.equal(ultra.parts.filter((p) => p.diy === 'Wedge').length, 4)
  assert.equal(ultra.parts.filter((p) => p.label.startsWith('Jari-jari')).length, 24)
  assert.equal(ultra.parts.filter((p) => p.texture === 'Alloy').length, 28)
  assert.ok(ultra.parts.length <= 150)
  assert.deepEqual(inspection(ultra.parts), [])
})

test('Both reasoning and fallback prompts distinguish Ultra', async () => {
  const { newBuildMessages } = await import('../lib/new-build.js')
  for (const direct of [false, true]) {
    assert.match(newBuildMessages('rumah', { direct, quality: 'Ultra' })[0].content, /ULTRA: utamakan kontur/)
    assert.doesNotMatch(newBuildMessages('rumah', { direct, quality: 'Detail' })[0].content, /ULTRA: utamakan kontur/)
  }
})

test('Ultra exposes recessed glass and avoids changing intentional block styles', async () => {
  const { ultraFit } = await import('../src/ultra-fit.js')
  const parts = expandProgram([
    cube('Dinding depan', 0, 1.5, 0, 4, 3, 0.3),
    cube('Kaca jendela', 0, 1.6, 0.06, 0.8, 1.1, 0.06),
  ])
  const next = ultraFit(parts, 'rumah')
  assert.ok(edge(named(next, 'Kaca jendela'), 2) > edge(next[0], 2))
  assert.equal(ultraFit(parts, 'rumah voxel'), parts)
  assert.equal(ultraFit(next, 'rumah'), next)
})

test('A simple connected shell still needs its requested gable and two windows', () => {
  const shell = expandProgram([
    cube('Fondasi', 0, 0.15, 0, 6, 0.3, 5),
    cube('Dinding', 0, 1.7, 0, 5.6, 2.8, 4.6),
    cube('Pintu', 0, 1, 2.35, 1, 2, 0.1),
  ])
  const brief = 'rumah simpel atap pelana merah dan dua jendela'
  const parts = fitDetails(shell, brief, 'Cepat')
  assert.equal(parts.length, 10)
  assert.equal(named(parts, 'Atap kiri').color, '#cd2c37')
  assert.equal(parts.filter((p) => p.label.startsWith('Kaca jendela')).length, 2)
  assert.equal(looseParts(parts).length, 0)
  assert.equal(fitDetails(parts, brief, 'Cepat'), parts)
  assert.equal(fitDetails(shell, 'rumah tanpa atap pelana dan dua jendela', 'Cepat'), shell)
})
test('Facade panels close the space under a wide lintel without covering the door', () => {
  const shell = expandProgram([
    cube('Dinding depan kiri', -3.1, 1.35, 0, 3, 2.7, 0.2),
    cube('Dinding depan kanan', 3.1, 1.35, 0, 3, 2.7, 0.2),
    cube('Dinding atas pintu', 0, 2.35, 0, 3.2, 0.7, 0.2),
    cube('Daun pintu', 0, 1, 0.13, 1.2, 2, 0.08),
    cube('Kusen pintu vertikal kiri', -0.68, 1, 0.12, 0.12, 2, 0.14),
    cube('Kusen pintu vertikal kanan', 0.68, 1, 0.12, 0.12, 2, 0.14),
  ])
  const out = fitDetails(shell, 'rumah')
  close(edge(out[0], 0), edge(out[3], 0, -1))
  close(edge(out[1], 0, -1), edge(out[2], 0))
  assert.equal(fitDetails(shell, 'rumah dengan kaca samping pintu'), shell)
})
