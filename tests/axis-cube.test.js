import test from 'node:test'
import assert from 'node:assert/strict'
import { AXIS_FACES, axisCubeQuaternion, axisCubeViewport } from '../lib/axis-cube.js'

test('Kubus arah: enam wajah X merah, Y hijau, Z biru urutan BoxGeometry', () => {
  assert.deepEqual(
    AXIS_FACES.map((f) => f.label),
    ['X', '-X', 'Y', '-Y', 'Z', '-Z'],
  )
  const [x, nx, y, ny, z, nz] = AXIS_FACES.map((f) => f.color)
  assert.ok(x.startsWith('#d9') && nx.startsWith('#c2')) // merah
  assert.ok(y.startsWith('#69') && ny.startsWith('#57')) // hijau
  assert.ok(z.startsWith('#5b') && nz.startsWith('#4d')) // biru
})

test('Kubus arah selalu di pojok kanan atas tampilan', () => {
  assert.deepEqual(axisCubeViewport(1000, 600), { x: 906, y: 506, size: 80 })
  assert.deepEqual(axisCubeViewport(360, 480), { x: 266, y: 386, size: 80 })
})

test('Rotasi kubus adalah kebalikan rotasi kamera', () => {
  assert.deepEqual(axisCubeQuaternion({ x: 0, y: 0, z: 0, w: 1 }), { x: 0, y: 0, z: 0, w: 1 })
  const s = Math.SQRT1_2
  // Kamera memutar 90 derajat mengelilingi Y: kubus memutar -90.
  assert.deepEqual(axisCubeQuaternion({ x: 0, y: s, z: 0, w: s }), { x: 0, y: -s, z: 0, w: s })
})
