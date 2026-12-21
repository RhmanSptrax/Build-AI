import test from 'node:test'
import assert from 'node:assert/strict'
import { validateParts } from '../lib/build-core.js'
import { physicalSize } from '../lib/recipe.js'
import { taskMessages } from '../lib/tasks.js'
import { fitBuilding, roofWarnings } from '../src/building-fit.js'

// Reproduce the bad Ultra result: two roof slopes in different colours,
// asymmetric and crossing the ridge, plus a door lying at an angle.
function badHouse() {
  return validateParts([
    { diy: 'Cube', label: 'Fondasi batu', pos: [0, 0.15, 0], scale: [8.4, 0.3, 6.4], color: '#8f8f8f', step: 1 },
    { diy: 'Cube', label: 'Dinding depan bawah', pos: [0, 1.8, 3], scale: [8, 3, 0.25], color: '#e6d7b8', step: 2 },
    { diy: 'Cube', label: 'Dinding belakang bawah', pos: [0, 1.8, -3], scale: [8, 3, 0.25], color: '#e6d7b8', step: 2 },
    { diy: 'Cube', label: 'Dinding kiri bawah', pos: [-4, 1.8, 0], scale: [0.25, 3, 6], color: '#e6d7b8', step: 2 },
    { diy: 'Cube', label: 'Dinding kanan bawah', pos: [4, 1.8, 0], scale: [0.25, 3, 6], color: '#e6d7b8', step: 2 },
    { diy: 'Cube', label: 'Dinding depan atas', pos: [0, 4.6, 3], scale: [8, 2.6, 0.25], color: '#f2ead8', step: 3 },
    { diy: 'Cube', label: 'Dinding belakang atas', pos: [0, 4.6, -3], scale: [8, 2.6, 0.25], color: '#f2ead8', step: 3 },
    { diy: 'Square board', label: 'Atap kiri', pos: [-1.7, 7.1, 0.4], scale: [5.2, 0.14, 7.6], rot: [4, 3, 42], color: '#8f8f8f', step: 4 },
    { diy: 'Square board', label: 'Atap kanan', pos: [2.3, 6.7, -0.3], scale: [4.4, 0.14, 6.8], rot: [-3, -2, -31], color: '#1b1b1b', step: 4 },
    { diy: 'Square board', label: 'Genteng strip menjorok', pos: [0.2, 9.4, 0], scale: [3, 0.08, 0.3], rot: [0, 0, 20], color: '#b7b7b7', step: 4 },
    { diy: 'Regular prism', label: 'Gable depan', pos: [0.4, 6.8, 3.4], scale: [13, 3, 1], color: '#f2ead8', step: 4 },
    { diy: 'Cube', label: 'Cerobong bata', pos: [1.8, 8.6, 0.8], scale: [0.7, 1.6, 0.7], rot: [0, 0, 12], color: '#8d3b2f', step: 4 },
    { diy: 'Square board', label: 'Pintu utama', pos: [0.3, 0.7, 3.5], scale: [1.4, 0.1, 2.2], rot: [68, 10, 24], color: '#5f4632', step: 5 },
    { diy: 'Arched', label: 'Lengkung pintu', pos: [0.3, 1.4, 3.6], scale: [1.4, 1.6, 0.2], rot: [80, 0, 0], color: '#3c3c3c', step: 5 },
    { diy: 'Square board', label: 'Anak tangga depan', pos: [0.3, 0.5, 3.9], scale: [1.6, 0.1, 0.6], rot: [35, 0, 0], color: '#8f8f8f', step: 5 },
  ])
}

test('Roof pair becomes symmetric, one colour, meeting at the ridge', () => {
  const out = fitBuilding(badHouse(), 'rumah Tudor dua lantai dan mobil merah')
  const left = out.find((p) => p.label === 'Atap kiri')
  const right = out.find((p) => p.label === 'Atap kanan')
  assert.ok(left && right)
  assert.equal(left.color, right.color)
  assert.equal(left.texture, right.texture)
  assert.equal(left.pos[0], -right.pos[0])
  assert.equal(left.pos[1], right.pos[1])
  assert.equal(left.pos[2], right.pos[2])
  assert.equal(left.rot[2], -right.rot[2])
  assert.deepEqual(physicalSize(left), physicalSize(right))
  // Top edges meet exactly at X=0, eaves stop at the same height.
  const rad = (Math.abs(left.rot[2]) * Math.PI) / 180
  const half = physicalSize(left)[0] / 2
  assert.ok(Math.abs(left.pos[0] + half * Math.cos(rad)) < 0.01, 'ridge meets at centre')
  assert.ok(Math.abs(right.pos[0] - half * Math.cos(rad)) < 0.01)
  assert.ok(Math.abs(left.pos[1] - half * Math.sin(rad) - 5.9) < 0.5, 'eave near wall top')
  // The stray tile strip past the ridge is gone, chimney stands upright.
  assert.equal(out.some((p) => /menjorok/.test(p.label)), false)
  const chimney = out.find((p) => /Cerobong/.test(p.label))
  assert.deepEqual(chimney.rot, [0, 0, 0])
  const gable = out.find((p) => /Gable/.test(p.label))
  assert.equal(gable.pos[0], 0)
  assert.deepEqual(gable.rot, [0, 0, 0])
})

test('Door stands upright on the front facade with frame and handle', () => {
  const out = fitBuilding(badHouse(), 'rumah Tudor dua lantai dan mobil merah')
  const door = out.find((p) => /Pintu utama/.test(p.label))
  assert.ok(door)
  assert.deepEqual(door.rot, [0, 0, 0])
  const size = physicalSize(door)
  assert.ok(Math.abs(size[0] - 0.98) < 0.02 && Math.abs(size[1] - 2.12) < 0.02 && size[2] < 0.15)
  assert.ok(Math.abs(door.pos[1] - size[1] / 2 - 0.3) < 0.02, 'bottom rests on the foundation top')
  assert.ok(door.pos[2] > 3 && door.pos[2] < 3.3, 'flush with front facade')
  for (const name of ['Kusen pintu kiri', 'Kusen pintu kanan', 'Ambang atas pintu', 'Gagang pintu depan']) {
    const p = out.find((q) => q.label === name)
    assert.ok(p, name)
    assert.deepEqual(p.rot, [0, 0, 0])
  }
  const arch = out.find((p) => /Lengkung pintu/.test(p.label))
  assert.deepEqual(arch.rot, [0, 0, 0])
  assert.ok(arch.pos[1] > door.pos[1] + 1.2, 'arch sits above the door, not as the leaf')
  const step = out.find((p) => /Anak tangga/.test(p.label))
  assert.deepEqual(step.rot, [0, 0, 0])
  assert.ok(step.pos[1] < 0.15, 'step lies flat on the ground')
})

test('House prompt is the slim early prompt without roof recipes', () => {
  const system = taskMessages('rumah Tudor dua lantai dan mobil merah', { quality: 'Ultra' })[0].content
  assert.match(system, /Rancang siluet dan proporsi dahulu/)
  assert.match(system, /Untuk bangunan sertakan bukaan, kusen, ambang dan tepi atap/)
  assert.doesNotMatch(system, /ATAP WAJIB|PINTU WAJIB|gable/)
  assert.ok(system.length < 4000, system.length)
})

test('Non-building and asymmetric briefs are untouched', () => {
  const parts = badHouse()
  assert.equal(fitBuilding(parts, 'mobil merah'), parts)
  assert.equal(fitBuilding(parts, 'rumah asimetris modern'), parts)
})

test('A low roof and vertical ridge are detected independently of connected parts',()=>{
  const house=validateParts([
    {diy:'Cube',label:'Dinding atas',pos:[0,2.5,0],scale:[6,5,5]},
    {diy:'Regular prism',label:'Dinding segitiga atap',pos:[0,6,2.4],scale:[10,3,.1]},
    ...[-1,1].map(s=>({diy:'Square board',label:'Atap pelana',pos:[1.6*s,5,0],scale:[3.6,1,5.5],rot:[0,0,-30*s]})),
    {diy:'Cylinder',label:'Nok atap',pos:[0,6,0],scale:[.15,5,.15]}
  ])
  assert.ok(roofWarnings(house).some(w=>w.reason.includes('Dinding')))
  assert.ok(roofWarnings(house).some(w=>w.reason.includes('tegak')))
  const fitted=fitBuilding(house,'rumah atap biru')
  assert.deepEqual(roofWarnings(fitted),[])
  assert.equal(fitted[1].color,house[1].color)
  assert.equal(physicalSize(fitted[1])[0],6)
  assert.deepEqual(fitted[4].rot,[90,0,0])
  const roof=fitted[2], a=Math.PI/6
  const underside=roof.pos[1]+(-3-roof.pos[0])*Math.tan(a)-physicalSize(roof)[1]/2/Math.cos(a)
  assert.ok(Math.abs(underside-5)<.003)
})

test('Atap biru menyilang tiga bidang melayang jadi sepasang simetris menempel dinding', () => {
  const house = validateParts([
    { diy: 'Cube', label: 'Dinding depan', pos: [0, 3, 2.5], scale: [7, 6, 0.25], color: '#ffffff', step: 2 },
    { diy: 'Cube', label: 'Dinding belakang', pos: [0, 3, -2.5], scale: [7, 6, 0.25], color: '#ffffff', step: 2 },
    { diy: 'Cube', label: 'Dinding kiri', pos: [-3.5, 3, 0], scale: [0.25, 6, 5], color: '#ffffff', step: 2 },
    { diy: 'Cube', label: 'Dinding kanan', pos: [3.5, 3, 0], scale: [0.25, 6, 5], color: '#ffffff', step: 2 },
    // Menyilang melewati bubungan, melayang jauh di atas dinding (atas dinding y=6).
    { diy: 'Square board', label: 'Atap biru kiri', pos: [0.6, 8.6, 0], scale: [5.5, 0.14, 6], rot: [0, 0, -38], color: '#2b4c9b', step: 4 },
    { diy: 'Square board', label: 'Atap biru kanan', pos: [-0.4, 8.2, 0], scale: [5, 0.14, 6], rot: [0, 0, 44], color: '#2b4c9b', step: 4 },
    { diy: 'Square board', label: 'Atap biru duplikat', pos: [0, 9.2, 0], scale: [4, 0.14, 5], rot: [0, 0, 30], color: '#2b4c9b', step: 4 },
  ])
  const out = fitBuilding(house, 'rumah dua lantai atap biru')
  const roofs = out.filter((p) => /^Atap (kiri|kanan)$/.test(p.label))
  assert.equal(roofs.length, 2)
  assert.equal(out.some((p) => /duplikat/.test(p.label)), false)
  const [left, right] = roofs.sort((a, b) => a.pos[0] - b.pos[0])
  assert.equal(left.color, right.color)
  assert.equal(left.pos[0], -right.pos[0])
  assert.equal(left.rot[2], -right.rot[2])
  assert.ok(left.rot[2] > 0 && right.rot[2] < 0, 'tidak menyilang')
  const rad = (Math.abs(left.rot[2]) * Math.PI) / 180
  const half = physicalSize(left)[0] / 2
  assert.ok(Math.abs(left.pos[0] + half * Math.cos(rad)) < 0.01, 'bertemu di bubungan')
  const eaveY = left.pos[1] - half * Math.sin(rad)
  assert.ok(Math.abs(eaveY - 6) < 0.6, 'tepi atap menempel atas dinding, bukan melayang: ' + eaveY)
  assert.deepEqual(roofWarnings(out), [])
})

test('Pasangan Wedge pelana terbalik jadi bidang atap bertemu di bubungan', () => {
  const house = validateParts([
    { diy: 'Cube', label: 'Dinding lantai atas', pos: [0, 4.35, 0], scale: [6.9, 1.9, 5.7], color: '#e6d7b8', step: 3 },
    { diy: 'Cube', label: 'Dinding lantai bawah', pos: [0, 2.1, 0], scale: [6.2, 2.7, 5], color: '#e6d7b8', step: 2 },
    { diy: 'Wedge', label: 'Atap pelana kiri', pos: [-1.75, 5.3, 0], scale: [3.5, 1.4, 6.4], rot: [0, 0, 0], color: '#9e4539', step: 4 },
    { diy: 'Wedge', label: 'Atap pelana kanan', pos: [1.75, 5.3, 0], scale: [3.5, 1.4, 6.4], rot: [0, 180, 0], color: '#9e4539', step: 4 },
    { diy: 'Cube', label: 'Bubungan atap', pos: [0, 6.02, 0], scale: [0.28, 0.16, 6.5], color: '#694426', step: 4 },
  ])
  const out = fitBuilding(house, 'rumah cottage atap genteng merah')
  const roofs = out.filter((p) => /^Atap (kiri|kanan)$/.test(p.label))
  assert.equal(roofs.length, 2)
  const [left, right] = roofs.sort((a, b) => a.pos[0] - b.pos[0])
  assert.ok(left.rot[2] > 0 && right.rot[2] < 0, 'bidang naik ke bubungan, bukan lembah')
  assert.equal(left.pos[0], -right.pos[0])
  assert.deepEqual(roofWarnings(out), [])
})
