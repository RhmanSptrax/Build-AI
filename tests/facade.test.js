import test from 'node:test'
import assert from 'node:assert/strict'
import { expandProgram } from '../lib/build-core.js'
import { halfExtents } from '../lib/recipe.js'
import { inspection } from '../src/geometry.js'
import { finishFacade } from '../src/facade.js'
import { refineSaved } from '../src/pipeline.js'

const cube = (name, ...dims) => ['Cube', name, ...dims, 1]
const input = () =>
  expandProgram([
    cube('Dinding L1', 0, 1.5, 0, 8, 3, 6),
    ['Round rectangle', 'Kaca L1', 1.8, 1.7, 3.02, 1.8, 1.4, 0.1, 1],
    cube('Kusen kaca L1 kiri', -1, 1.7, 3.04, 0.1, 1.5, 0.12),
    cube('Bidik dinding samping', 4.02, 1.5, 0, 0.12, 2, 1.6),
    cube('Bidik dinding belakang L1', 0, 1.7, -3.05, 2.6, 1.6, 0.12),
    cube('Kusen belakang kiri', -1.3, 1.7, -3.07, 0.1, 1.7, 0.12),
    cube('Kusen belakang kanan', 1.3, 1.7, -3.07, 0.1, 1.7, 0.12),
  ])
test('Imported and already decorated facades receive four measured jambs and rails per pane', () => {
  const parts = input().map((p) => ({ ...p, ultraDetail: true }))
  const fixed = refineSaved({ parts, brief: 'rumah modern 2 lantai bagus' }).parts
  assert.deepEqual(inspection(fixed), [])
  const panes = fixed.filter((p) => /^(Kaca|Bidik)/.test(p.label))
  assert.equal(panes.length, 4)
  for (const p of panes) {
    const bars = fixed.filter((q) => q.label.endsWith('· ' + p.label))
    assert.equal(bars.length, 4)
    const n = Math.abs(p.pos[0]) > 3 ? 0 : 2
    for (const q of bars) {
      assert.ok(Math.abs(q.pos[n]) > Math.abs(p.pos[n]))
      const axis = /kiri|kanan/.test(q.label.split('·')[0]) ? 2 - n : 1
      assert.ok(Math.abs(Math.abs(q.pos[axis] - p.pos[axis]) - halfExtents(p)[axis] - halfExtents(q)[axis]) < 1e-5)
    }
  }
  assert.equal(finishFacade(fixed, 'rumah').length, fixed.length)
})
test('Do not invent side panes when count, empty wall, or locks are intentional', () => {
  const parts = input()
  for (const brief of ['rumah tiga jendela', 'rumah sisi kiri kosong'])
    assert.equal(finishFacade(parts, brief).filter((p) => /^(Kaca|Bidik)/.test(p.label)).length, 3)
  for (const brief of ['rumah tanpa kusen', 'rumah 10 part', 'mobil']) assert.equal(finishFacade(parts, brief), parts)
  assert.ok(finishFacade(parts, 'rumah', 9).length <= 9)
  parts[0].locked = true
  assert.equal(finishFacade(parts, 'rumah'), parts)
})
test('Railing, floating canopy and light reconnect without a new detached detail', () => {
  const parts = expandProgram([
    cube('Dinding L1', 0, 1.5, 0, 8, 3, 6),
    cube('Balkon L2', 0, 3, 3.2, 6.4, 0.16, 1.2),
    cube('Railing kaca', 0, 3.7, 3.79, 5.8, 0.8, 0.06),
    cube('Lampu teras', -1.2, 2.85, 4.55, 0.3, 0.2, 0.14),
    cube('Kanopi pintu', -1.2, 2.75, 3.8, 1.8, 0.12, 1.2),
  ])
  assert.ok(inspection(parts).length)
  assert.deepEqual(inspection(finishFacade(parts, 'rumah')), [])
})

test('Local assembly leaves room for frames beyond the original generation budget', () => {
  const base = input()
  const parts = expandProgram(
    Array.from({ length: 145 }, (_, i) => cube('Batu ' + i, (i % 15) - 7, 0.1, 10 + Math.floor(i / 15), 0.4, 0.2, 0.4)),
  )
  const all = base.concat(parts).map((p, i) => ({ ...p, id: i + 1 }))
  const fixed = finishFacade(all, 'rumah')
  assert.ok(fixed.length > all.length && fixed.length <= 300)
  assert.equal(fixed.filter((p) => p.label.startsWith('Kusen atas ·')).length, 4)
  assert.deepEqual(inspection(fixed), [])
})
test('A detached roof moves as a group and an existing sill sits under the lower rail', () => {
  const parts = expandProgram([
    cube('Dinding', 0, 1.5, 0, 6, 3, 5),
    cube('Plafon', 0, 3.15, 0, 6, 0.2, 5),
    cube('Dak', 0, 3.3, 0, 6, 0.1, 5),
    cube('Kaca jendela depan', 0, 1.5, 2.53, 1.6, 1.2, 0.06),
    cube('Ambang jendela', 0, 0.819, 2.57, 1.9, 0.1, 0.18),
  ])
  const fixed = finishFacade(parts, 'buat rumah')
  assert.equal(fixed.filter((p) => p.label.startsWith('Kusen ')).length, 4)
  assert.deepEqual(inspection(fixed), [])
  assert.equal(fixed.find((p) => p.label === 'Plafon').pos[1], 3.1)
})
test('A window can be narrowed and relocated beside a balcony door', () => {
  const parts = expandProgram([
    cube('Dinding depan L2', 0, 1.5, 0, 10.2, 3, 0.3),
    cube('Pintu balkon', 2.6, 1.15, 0.18, 1.4, 2.3, 0.08),
    cube('Kaca jendela depan L2 3', 3, 1.5, 0.18, 2, 1.6, 0.06),
    cube('Kaca jendela depan L2 2', -1, 1.5, 0.18, 1.4, 1.6, 0.06),
  ])
  const fixed = finishFacade(parts, 'rumah')
  const glass = fixed.find((p) => p.label.endsWith('L2 3') && p.label.startsWith('Kaca'))
  assert.ok(glass.pos[0] - halfExtents(glass)[0] > 3.3)
  assert.deepEqual(inspection(fixed), [])
})

test('An upper slab reaches its storey walls unless a cantilever was requested', () => {
  const parts = expandProgram([
    cube('Plat lantai atas', 0, .1, 0, 5.6, .2, 5),
    cube('Dinding atas kiri', -2.85, 1.7, 0, .3, 3, 5),
    cube('Dinding atas kanan', 2.85, 1.7, 0, .3, 3, 5),
    cube('Dinding atas depan', 0, 1.7, 2.35, 5.4, 3, .3),
  ])
  assert.equal(halfExtents(finishFacade(parts, 'rumah')[0])[0], 3)
  assert.equal(halfExtents(finishFacade(parts, 'rumah kantilever')[0])[0], 2.8)
})
