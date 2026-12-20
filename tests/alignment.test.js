import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Vector3 } from 'three'
import { parseModelReply, validateParts } from '../lib/build-core.js'
import { halfExtents, physicalSize } from '../lib/recipe.js'
import { parseChanges, taskMessages } from '../lib/tasks.js'
import { DIY_CATALOG, diyGeometry } from '../src/diy.js'
import { audit, construction } from '../src/geometry.js'

const decode = (...parts) => parseModelReply(JSON.stringify({ parts })).parts

test('All catalog bounds are centered at the requested pivot', () => {
  for (const name of DIY_CATALOG) {
    const geometry = diyGeometry(name)
    geometry.computeBoundingBox()
    assert.ok(geometry.boundingBox.getCenter(new Vector3()).length() < 1e-6, name)
  }
})

test('Mirrored slopes match reflected vertices after compound rotations', () => {
  for (const diy of ['Corner wedge', 'Quarter prism', 'Right angle triangle', 'Half U-shaped table']) {
    const [a, b] = decode([diy, 'Atap', -2, 4, 0, 4, 2, 3, 1, [12, 18, 27]], ['mirror', 0, 'x'])
    const attr = diyGeometry(diy).getAttribute('position')
    const vertices = (p) => {
      const rot = new Euler(...p.rot.map((v) => v * Math.PI / 180))
      return Array.from({ length: attr.count }, (_, i) =>
        new Vector3().fromBufferAttribute(attr, i).multiply(new Vector3(...p.scale))
          .applyEuler(rot).add(new Vector3(...p.pos)))
    }
    const other = vertices(b)
    for (const v of vertices(a)) {
      v.x *= -1
      assert.ok(other.some((w) => w.distanceTo(v) < 1e-5), diy)
    }
  }
})

test('Thin profiles keep physical dimensions in storage, AI review and additions', () => {
  const base = decode([21, 'Panel', 0, 1, 0, 2, 2, 3.6, 1, [0, 90, 0]])
  const [p] = validateParts(base)
  assert.equal(p.scale[2], 36)
  assert.equal(physicalSize(p)[2], 3.6)
  assert.ok(Math.abs(halfExtents(p)[0] - 1.8) < 1e-6)
  assert.match(taskMessages('cek', { base, review: true })[1].content, /3\.6\]/)
  const { changes, add } = parseChanges(JSON.stringify({
    changes: [{ id: 1, scale: [2, 2, 4] }],
    add: [{ diy: 'Square board', scale: [3, 0.2, 3], pos: [0, 0.1, 0] }],
  }), { base, revise: true })
  assert.equal(changes[0].scale[2], 40)
  assert.equal(add[0].scale[1], 2)
})

test('Roof and trim settle on indirect supports even when supplied top first', () => {
  const base = validateParts([3.8, 2.65, 1.5, 0.5].map((y) => ({ diy: 'Cube', pos: [0, y, 0] })))
  const parts = construction(base)
  assert.deepEqual(parts.map((p) => p.pos[1]), [0.5, 1.5, 2.5, 3.5])
  assert.deepEqual(parts.map((p) => p.anchor), [undefined, 1, 2, 3])
  assert.deepEqual(audit(parts), [])
  assert.equal(construction([{ ...base[0], locked: true }, ...base.slice(1)]).at(-1).pos[1], 3.8)
})

test('Mirror updates only the direction on its axis in the assembly guide', () => {
  const parts = decode([12, 'Atap Kiri depan', -2, 3, 1, 4, 1, 6, 1], ['mirror', 0, 'x'])
  assert.deepEqual(parts.map((p) => p.label), ['Atap Kiri depan', 'Atap Kanan depan'])
})
