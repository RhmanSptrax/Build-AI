import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { validateParts } from '../lib/build-core.js'
import { physicalSize } from '../lib/recipe.js'
import { taskMessages } from '../lib/tasks.js'
import { fitShip } from '../src/ship-fit.js'
import { audit } from '../src/geometry.js'

// Reproduce the user's Kapal Layar screenshot: leaning mast, sails
// rotated out of the YZ plane, floating rigging, off-centre hull.
function badShip() {
  return validateParts([
    { diy: 'Cube', label: 'Lambung utama', pos: [0.3, 0.6, 0], scale: [2.2, 1.1, 8], color: '#6b4632', step: 1 },
    { diy: 'Cube', label: 'Geladak', pos: [0.25, 1.2, 0], scale: [2, 0.15, 7.6], color: '#a97c50', step: 2 },
    { diy: 'Cylinder', label: 'Tiang utama', pos: [0.4, 5, 0.5], scale: [0.16, 7.6, 0.16], rot: [6, 0, -9], color: '#8a6a45', step: 3 },
    { diy: 'Right angle triangle', label: 'Layar utama', pos: [0.5, 4.6, -1.2], scale: [3.2, 5.6, 0.06], rot: [14, 38, 11], color: '#f2ead8', step: 4 },
    { diy: 'Right angle triangle', label: 'Layar depan', pos: [-0.4, 4.2, 2.2], scale: [2.6, 4.8, 0.06], rot: [-10, -52, 8], color: '#f2ead8', step: 4 },
    { diy: 'Cylinder', label: 'Boom layar', pos: [0.3, 1.9, -1.1], scale: [0.1, 3.4, 0.1], rot: [72, 12, 20], color: '#8a6a45', step: 5 },
    { diy: 'Cylinder', label: 'Tali penopang depan', pos: [0.45, 5.6, 2.4], scale: [0.04, 5.4, 0.04], rot: [-38, 0, 4], color: '#3c3c3c', step: 6 },
    { diy: 'Cylinder', label: 'Tali penopang belakang', pos: [-0.4, 5.6, -1.6], scale: [0.04, 5.2, 0.04], rot: [40, 0, -5], color: '#3c3c3c', step: 6 },
  ])
}

test('Mast stands vertical at X=0, sails flat in YZ plane against mast', () => {
  const out = fitShip(badShip(), 'kapal layar')
  const mast = out.find((p) => /Tiang/.test(p.label))
  assert.deepEqual(mast.rot, [0, 0, 0])
  assert.equal(mast.pos[0], 0)
  const main = out.find((p) => p.label === 'Layar utama')
  const jib = out.find((p) => p.label === 'Layar depan')
  assert.deepEqual(main.rot, [0, 90, 0])
  assert.deepEqual(jib.rot, [0, -90, 0])
  assert.equal(main.pos[0], 0)
  assert.equal(jib.pos[0], 0)
  // Vertical edge of each sail sits on the mast line.
  const mainWidth = physicalSize(main)[0]
  assert.ok(Math.abs(main.pos[2] + mainWidth / 2 - mast.pos[2]) < 0.01, 'main edge on mast')
  const jibWidth = physicalSize(jib)[0]
  assert.ok(Math.abs(jib.pos[2] - jibWidth / 2 - mast.pos[2]) < 0.01, 'jib edge on mast')
  const boom = out.find((p) => /Boom/.test(p.label))
  assert.deepEqual(boom.rot, [90, 0, 0])
  assert.equal(boom.pos[0], 0)
  const hull = out.find((p) => /Lambung/.test(p.label))
  assert.equal(hull.pos[0], 0)
})

test('Rigging endpoints snap onto mast top and warnings drop', () => {
  const before = audit(badShip())
  const out = fitShip(badShip(), 'kapal layar')
  const after = audit(out)
  assert.ok(after.length < before.length, `warnings ${before.length} -> ${after.length}`)
  assert.equal(after.filter((x) => /melayang/.test(x.reason)).length, 0)
})

test('fitShip is idempotent and ignores non-ships', () => {
  const once = fitShip(badShip(), 'kapal layar')
  assert.equal(fitShip(once, 'kapal layar'), once)
  const ship = badShip()
  assert.equal(fitShip(ship, 'rumah Tudor'), ship)
})

test('Prompt is the slim early prompt without ship recipes', () => {
  const [system] = taskMessages('buatkan kapal layar', { quality: 'Ultra' })
  assert.match(system.content, /Rancang siluet dan proporsi dahulu/)
  assert.doesNotMatch(system.content, /KAPAL LAYAR WAJIB/)
  assert.ok(system.content.length < 4000, system.content.length)
})

test('Mobile camera tools sit below the axis cube, fullscreen is an icon', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')
  const mobile = css.slice(css.indexOf('@media (max-width: 760px)'))
  assert.match(mobile, /\.tools \{\s*\/\*[^*]*\*\/\s*top: 102px;/)
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
  assert.match(app, /aria-label="Layar penuh"/)
  assert.doesNotMatch(app, />\s*Layar\s*<\/button>/)
})

test('Duplicate centreline sails drop, railing posts stay, missing hull is bridged', () => {
  const parts = validateParts([
    { diy: 'Cube', label: 'Lunas', pos: [0, 0.12, 0], scale: [0.28, 0.55, 13.2], color: '#6b4632', step: 1 },
    { diy: 'Cube', label: 'Geladak utama', pos: [0, 1.72, 0], scale: [1.62, 0.16, 9.6], color: '#a97c50', step: 2 },
    { diy: 'Cylinder', label: 'Tiang utama', pos: [0, 6.9, 1.1], scale: [0.24, 10.2, 0.24], color: '#8a6a45', step: 3 },
    { diy: 'Cylinder', label: 'Tiang pagar kanan', pos: [0.8, 2.25, -3], scale: [0.06, 0.9, 0.06], color: '#8a6a45', step: 4 },
    { diy: 'Right angle triangle', label: 'Layar utama kanan', pos: [0.2, 8.65, 4.35], scale: [2.45, 9.25, 0.6], rot: [0, -90, 0], color: '#f2ead8', step: 5 },
    { diy: 'Right angle triangle', label: 'Layar utama kiri', pos: [0.2, 8.65, 4.35], scale: [2.45, 9.25, 0.6], rot: [0, -90, 0], color: '#f2ead8', step: 5 },
  ])
  const out = fitShip(parts, 'kapal layar')
  assert.equal(out.filter((p) => /^Layar/.test(p.label)).length, 1)
  const sail = out.find((p) => /^Layar/.test(p.label))
  assert.deepEqual(sail.rot, [0, 90, 0])
  assert.ok(sail.pos[2] < 1.1, 'main sail behind main mast')
  assert.equal(out.find((p) => /pagar/.test(p.label)).pos[0], 0.8)
  assert.ok(out.some((p) => p.label === 'Lambung utama'))
  assert.equal(audit(out).filter((x) => /melayang/.test(x.reason)).length, 0)
})

test('Hollow hull shell is filled and exact duplicates drop', async () => {
  const { dedupeParts } = await import('../src/geometry.js')
  const side = { diy: 'Cube', label: 'Lambung kiri bawah', pos: [-1.5, 1.2, -1], scale: [0.3, 1.4, 17], color: '#7a3045', step: 1 }
  const parts = validateParts([
    { diy: 'Cube', label: 'Lunas tengah', pos: [0, 0.5, -1], scale: [0.5, 1, 17], color: '#625565', step: 1 },
    side,
    { ...side, label: 'Lambung kanan bawah', pos: [1.5, 1.2, -1] },
    { ...side },
    { diy: 'Cube', label: 'Geladak utama', pos: [0, 3.5, -1], scale: [4.8, 0.25, 15], color: '#d2c797', step: 2 },
    { diy: 'Cylinder', label: 'Tiang utama', pos: [0, 7.5, 1], scale: [0.35, 8, 0.35], color: '#8a6a45', step: 3 },
    { diy: 'Right angle triangle', label: 'Layar utama', pos: [0, 8.5, -1.5], scale: [4.5, 6.25, 0.6], rot: [0, 90, 0], color: '#f2ead8', step: 4 },
  ])
  const deduped = dedupeParts(parts)
  assert.equal(deduped.length, parts.length - 1)
  const out = fitShip(deduped, 'kapal layar')
  assert.ok(out.some((p) => p.label === 'Lambung utama'))
  assert.equal(audit(out).filter((x) => /melayang/.test(x.reason)).length, 0)
  assert.equal(fitShip(out, 'kapal layar').length, out.length)
})
