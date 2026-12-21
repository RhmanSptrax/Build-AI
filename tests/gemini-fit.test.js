import test from 'node:test'
import assert from 'node:assert/strict'
import { fitGeminiLessons } from '../src/gemini-fit.js'
import { validateParts, buildSystemPrompt } from '../lib/build-core.js'
import { DIY_CATALOG } from '../lib/diy-catalog.js'
import { shapeGuide, shapeHints } from '../lib/diy-shapes.js'
import { parametricPrompt } from '../lib/program-prompt.js'

// Miniature of the DeepSeek robot (Build-AI.json) defects that Gemini
// fixed in code.json: Cube wheels, isolated bumper, buried screen,
// fan facing up.
const robot = () =>
  validateParts([
    { diy: 'Cube', label: 'Torso', pos: [0, 0.92, 0], scale: [0.66, 0.56, 0.42], step: 1 },
    { diy: 'Cube', label: 'Panggul', pos: [0, 0.64, 0], scale: [0.54, 0.16, 0.34], step: 1 },
    { diy: 'Square board', label: 'Panel dada', pos: [0, 0.96, 0.228], scale: [0.381, 0.4, 0.286], rot: [90, 0, 0], step: 2 },
    { diy: 'Square board', label: 'Layar dada', pos: [0, 0.98, 0.219], scale: [0.21, 0.2, 0.114], rot: [90, 0, 0], step: 2 },
    { diy: 'Cube', label: 'Punggung', pos: [0, 0.96, -0.248], scale: [0.4, 0.34, 0.08], step: 2 },
    { diy: 'Cylinder', label: 'Kipas punggung', pos: [0, 1.02, -0.29], scale: [0.18, 0.1, 0.18], step: 2 },
    { diy: 'Thin Hollow Cylinder', label: 'Bumper depan', pos: [0, 0.2, 0.22], scale: [0.4, 0.12, 0.12], step: 3 },
    { diy: 'Cube', label: 'Roda kiri', pos: [-0.3, 0.1, 0], scale: [0.1, 0.2, 0.2], step: 3 },
    { diy: 'Cube', label: 'Roda kanan', pos: [0.3, 0.1, 0], scale: [0.1, 0.2, 0.2], step: 3 },
  ])

test('Gemini lessons: cylinder wheels, attached bumper, surfaced screen, outward fan', () => {
  const fixed = fitGeminiLessons(robot())
  const byLabel = (name) => fixed.find((p) => p.label.startsWith(name))
  for (const side of ['Roda kiri', 'Roda kanan']) {
    assert.equal(byLabel(side).diy, 'Cylinder', side)
    assert.deepEqual(byLabel(side).rot, [0, 0, 90], side)
  }
  assert.ok(Math.abs(byLabel('Roda kiri').pos[0]) > 0.3)
  const bumper = byLabel('Bumper depan')
  assert.ok(bumper.pos[1] > 0.5 && bumper.pos[1] < 0.75, 'bumper naik ke panggul: ' + bumper.pos)
  assert.ok(bumper.pos[2] > 0.15 && bumper.pos[2] < 0.3, 'bumper menempel panggul: ' + bumper.pos)
  assert.deepEqual(bumper.rot, [0, 0, 90])
  assert.ok(byLabel('Layar dada').pos[2] > 0.219, 'layar dimajukan ke permukaan')
  assert.deepEqual(byLabel('Kipas punggung').rot, [90, 0, 0])
  // Idempotent: a second pass changes nothing.
  assert.equal(fitGeminiLessons(fixed), fixed)
})

test('All 54 catalog DIY are prompted, hinted, and accepted', () => {
  assert.equal(DIY_CATALOG.length, 54)
  const system = buildSystemPrompt()
  const guide = shapeGuide()
  const program = parametricPrompt({ quality: 'Detail', budget: 90, remaining: 90 })
  for (const name of DIY_CATALOG) {
    assert.ok(system.includes(name), 'system prompt: ' + name)
    assert.ok(shapeHints[name], 'hint: ' + name)
    assert.ok(guide.includes(name), 'shape guide: ' + name)
    assert.ok(program.includes(name), 'program prompt: ' + name)
    assert.equal(validateParts([{ diy: name, label: name }])[0].diy, name, 'validate: ' + name)
  }
  assert.doesNotMatch(program, /jangan pakai/)
})
