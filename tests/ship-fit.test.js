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

test('Prompt carries the sailing-ship orientation recipe', () => {
  const [system] = taskMessages('buatkan kapal layar', { quality: 'Ultra' })
  assert.match(system.content, /KAPAL LAYAR WAJIB NORMAL/)
  assert.match(system.content, /rotasi \[0,90,0\]/)
  assert.match(system.content, /rotasi \[0,-90,0\]/)
})

test('Mobile camera tools sit below the axis cube, fullscreen is an icon', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')
  const mobile = css.slice(css.indexOf('@media (max-width: 760px)'))
  assert.match(mobile, /\.tools \{\s*\/\*[^*]*\*\/\s*top: 102px;/)
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
  assert.match(app, /aria-label="Layar penuh"/)
  assert.doesNotMatch(app, />\s*Layar\s*<\/button>/)
})
