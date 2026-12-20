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
  assert.equal(parts.find((p) => p.label === 'Atap kiri').color, '#3a5eb7')
  assert.equal(parts.find((p) => p.label === 'Pintu').color, '#ce4b3d')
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

import { DIY_CATALOG, DIY_DISPLAY_CATALOG, DIY_HIDDEN } from '../lib/diy-catalog.js'
import { diyGeometry } from '../src/diy.js'

test('Katalog tampil menyembunyikan bagian tidak penting, validasi tetap 54', () => {
  assert.equal(DIY_CATALOG.length, 54)
  assert.equal(DIY_DISPLAY_CATALOG.length, 43)
  for (const name of DIY_HIDDEN) {
    assert.ok(DIY_SET.has(name), name + ' tetap valid untuk model')
    assert.ok(!DIY_DISPLAY_CATALOG.includes(name), name + ' tidak tampil')
  }
  for (const name of ['Right hand','Left hand','Head','Invisible Wall','Cube Light','Light','Cone light']) {
    assert.ok(DIY_HIDDEN.includes(name))
  }
})

test('Arched, Thin Arch, Thick Arch geometrinya berbeda nyata', () => {
  const sig = (name) => {
    const g = diyGeometry(name)
    g.computeBoundingBox()
    const b = g.boundingBox
    const pos = g.attributes.position
    let checksum = 0
    for (let i = 0; i < pos.count; i++) checksum += pos.getX(i) * 3 + pos.getY(i) * 5 + pos.getZ(i) * 7
    return [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z, checksum]
  }
  const arched = sig('Arched'), thin = sig('Thin Arch'), thick = sig('Thick Arch')
  assert.notDeepEqual(arched, thin)
  assert.notDeepEqual(thin, thick)
  assert.notDeepEqual(arched, thick)
  assert.ok(arched[2] < thin[2], 'Arched lebih pendek kedalamannya dari Thin Arch')
})

test('Half U-shaped table ramp cekung setengah-U, bukan balok beralur', () => {
  const g = diyGeometry('Half U-shaped table')
  g.computeBoundingBox()
  const b = g.boundingBox, pos = g.attributes.position
  assert.ok(Math.abs((b.max.x - b.min.x) - 1) < 0.01)
  assert.ok(Math.abs((b.max.y - b.min.y) - 1) < 0.01)
  let topFront = false, topBack = false, midTop = -Infinity
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i)
    if (x < -0.4 && y > 0.4) topFront = true
    if (x > 0.4 && y > 0.4) topBack = true
    if (Math.abs(x) < 0.05) midTop = Math.max(midTop, y)
  }
  assert.equal(topFront, false, 'tidak ada sudut atas depan, ujung depan runcing di bawah')
  assert.equal(topBack, true, 'belakang tegak sampai atas')
  assert.ok(midTop < -0.25, 'permukaan tengah cekung jauh di bawah tepi atas: ' + midTop)
})

test('Eighth ball oktant padat dan Wedge beda dari Corner wedge', () => {
  const eighth = diyGeometry('Eighth ball')
  eighth.computeBoundingBox()
  const b = eighth.boundingBox
  assert.ok(Math.abs((b.max.x - b.min.x) - (b.max.y - b.min.y)) < 0.01)
  assert.ok(Math.abs((b.max.y - b.min.y) - (b.max.z - b.min.z)) < 0.01)
  const wedge = diyGeometry('Wedge'), corner = diyGeometry('Corner wedge')
  wedge.computeBoundingBox(); corner.computeBoundingBox()
  assert.ok(wedge.boundingBox.max.y - wedge.boundingBox.min.y < corner.boundingBox.max.y - corner.boundingBox.min.y)
})
