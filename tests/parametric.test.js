import test from 'node:test'
import assert from 'node:assert/strict'
import { parseModelReply } from '../lib/build-core.js'
import { evalExpr } from '../lib/recipe.js'
import { taskMessages, cleanJob } from '../lib/tasks.js'
import { build } from '../src/pipeline.js'

const program = {
  title: 'Mobil',
  totalParts: 11,
  parts: [
    ['vars', { L: 4.6, W: 1.82, wheelR: 0.33, axleZ: 'L*0.32', floorY: 'wheelR+0.18' }],
    ['step', 1, 'Rangka'],
    [1, 'Lantai', 0, 'floorY', 0, 'W-0.1', 0.14, 'L-0.2', '#3c3c3c'],
    ['anchor', 'atapDepan', [0, 1.42, 'L*0.16']],
    ['anchor', 'atapBelakang', [0, 1.42, '-L*0.24']],
    ['span', 'Atap', 19, 'atapBelakang', 'atapDepan', ['W-0.34', 0.07], '#8f8f8f'],
    ['step', 2, 'Roda'],
    ['pair', [2, 'Ban kiri depan', '-(W/2-0.13)', 'wheelR', 'axleZ', 'wheelR*2', 0.26, 'wheelR*2', '#1b1b1b', [0, 0, 90]]],
    ['pair', [2, 'Ban kiri belakang', '-(W/2-0.13)', 'wheelR', '-axleZ', 'wheelR*2', 0.26, 'wheelR*2', '#1b1b1b', [0, 0, 90]]],
    ['row', 5, '(W-0.4)/4', 0, 0, [1, 'Lis depan', '-(W-0.4)/2', 0.62, 'L/2', 0.07, 0.07, 0.05, '#ffffff']],
  ],
}

test('Parametric program: vars, expressions, pair, row and span expand exactly', () => {
  const { parts, program: returned } = parseModelReply(JSON.stringify(program))
  assert.equal(parts.length, 11)
  assert.deepEqual(returned.parts, program.parts)
  const wheels = parts.filter((p) => p.label.startsWith('Ban'))
  assert.equal(wheels.length, 4)
  for (const w of wheels) {
    assert.equal(Math.abs(w.pos[0]), 0.78)
    assert.equal(w.pos[1], 0.33)
    assert.equal(Math.abs(w.pos[2]), 1.472)
  }
  assert.ok(wheels.some((w) => w.label === 'Ban kanan depan'))
  const roof = parts.find((p) => p.label === 'Atap')
  assert.equal(roof.pos[1], 1.42)
  const lis = parts.filter((p) => p.label.startsWith('Lis'))
  assert.equal(lis.length, 5)
  assert.ok(Math.abs(lis[0].pos[0] + lis[4].pos[0]) < 1e-6)
})

test('Expression parser is arithmetic only', () => {
  assert.equal(evalExpr('W/2-0.09', { W: 1.82 }), 0.82)
  assert.equal(evalExpr('-(L*0.32)', { L: 4.6 }), -1.472)
  assert.equal(evalExpr('max(1,2)+abs(-3)', {}), 5)
  assert.equal(evalExpr('process.exit()', {}), null)
  assert.equal(evalExpr('unknown+1', {}), null)
  assert.equal(evalExpr('1/0', {}), null)
  assert.equal(evalExpr('W;evil', { W: 1 }), null)
})

test('Generation prompt teaches named object rows, silhouette first', () => {
  const system = taskMessages('mobil merah', { quality: 'Ultra' })[0].content
  assert.match(system, /75-125/)
  assert.match(system, /Siluet dulu/)
  assert.match(system, /"d":"Cube","l":"Lantai","p":/)
  assert.match(system, /q opsional/)
  assert.doesNotMatch(system, /PROGRAM RAKITAN|\["vars"/)
})

test('One direct assembly call, no planner or repair program job', async (t) => {
  const jobs = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const job = JSON.parse(options.body)
    jobs.push(job)
    const parsed = parseModelReply(JSON.stringify(program))
    return Response.json({ title: parsed.title, parts: parsed.parts })
  })
  const { result } = await build({
    brief: 'mobil merah', quality: 'Cepat', effort: 'none', enhance: false,
    reviewEnabled: false, signal: new AbortController().signal,
    report: () => {}, preview: () => {},
  })
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].repair, undefined)
  assert.ok(result.parts.length >= 10)
})
