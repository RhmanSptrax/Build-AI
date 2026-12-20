import test from 'node:test'
import assert from 'node:assert/strict'
import { generateLocal, validateParts } from '../src/generator.js'
import { DIY_SET } from '../lib/diy-catalog.js'

test('Local recipes only use ordered catalog parts', () => {
  for (const title of ['rumah', 'mobil', 'kapal', 'menara', 'kastil', 'jembatan', 'kota', 'robot']) {
    const { parts } = generateLocal(title)
    assert.ok(parts.length)
    parts.forEach((p, i) => {
      assert.ok(DIY_SET.has(p.diy))
      assert.equal(p.id, i + 1)
      if (i) assert.ok(parts[i - 1].step <= p.step)
    })
  }
})
test('No unrelated default model', () => {
  for (const title of ['naga', 'carikan pesawat', 'jamur']) assert.throws(() => generateLocal(title))
})
test('Floor count, component color and roof style', () => {
  const { parts } = generateLocal('rumah dua lantai atap biru pintu merah')
  assert.ok(parts.length > generateLocal('rumah').parts.length)
  assert.equal(parts.find((p) => p.label === 'Atap kiri').color, '#3267bb')
  assert.equal(parts.find((p) => p.label === 'Pintu').color, '#d94242')
  assert.ok(!generateLocal('rumah modern').parts.some((p) => p.diy === 'Wedge'))
})
test('Stable stage order after validation', () => {
  const parts = validateParts([
    { diy: 'Wedge', step: 3 },
    { diy: 'Unknown' },
    { diy: 'Cube', step: 1 },
    { diy: 'Cylinder', step: 1 },
  ])
  assert.deepEqual(
    parts.map((p) => p.diy),
    ['Cube', 'Cylinder', 'Wedge'],
  )
})
