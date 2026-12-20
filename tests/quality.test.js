import test from 'node:test'
import assert from 'node:assert/strict'
import { parseModelReply, validateParts } from '../lib/build-core.js'
import { tracker } from '../lib/live.js'
import { DEFAULT_MODEL } from '../lib/model.js'
import { cleanJob, taskMessages, taskOptions } from '../lib/tasks.js'
import { measuredPlan } from '../lib/planner.js'
import { alignPairs, audit, corrected } from '../src/geometry.js'
import { build } from '../src/pipeline.js'

test('Auto and four explicit choices for all three quality levels', () => {
  for (const [quality, auto] of Object.entries({ Cepat: 'none', Detail: 'high', Ultra: 'max' })) {
    for (const effort of ['auto', 'none', 'low', 'high', 'max']) {
      const job = cleanJob({ quality, effort })
      assert.equal(taskOptions(DEFAULT_MODEL, job).reasoning_effort, effort === 'auto' ? auto : effort)
      const system = taskMessages('mobil merah', job)[0].content
      assert.match(system, /"car"/)
      assert.match(system, /attach/)
    }
    for (const brief of ['mobil F1', 'mobil polisi', 'mobil 10 bagian', 'mobil balap'])
      assert.doesNotMatch(taskMessages(brief, { quality })[0].content, /"car"/)
  }
})

test('Plan derives contact planes and excludes invalid or unbounded groups', () => {
  const data = { size: [4, 3, 6], groups: [
    ['Roof', [0, 2.5, 0], [4, 1, 6], 'Wall'],
    ['Bad', [0, 100, 0], [1, 1, 1]],
  ] }
  const plan = JSON.parse(measuredPlan(JSON.stringify(data)))
  assert.equal(plan.groups.length, 1)
  assert.deepEqual(plan.groups[0].min, [-2, 2, -3])
  assert.deepEqual(plan.groups[0].max, [2, 3, 3])
  assert.equal(measuredPlan('{"size":'), null)
})

function streamed(rows, mode) {
  const text = JSON.stringify({ parts: rows })
  const live = []
  const push = tracker(e => { if (e.part) live.push(e.part) }, mode)
  for (const chunk of text.match(/.{1,7}/g)) push(chunk)
  const parts = parseModelReply(text, mode).parts
  assert.deepEqual(parts, live)
  return parts
}

test('Attachment uses the correct support, sign and rotated physical width', () => {
  const p = streamed([
    ['group', 'wall'], [1, 'Wall', 0, 1, 0, 2, 2, 1, 1],
    [1, 'Remote', 10, 4, 0, 2, 8, 1, 1], ['end'],
    ['attach', 'wall', '+y', .01, [19, 'Top', 0, 0, 0, .4, 2, 1, 1, [0, 0, 90]]],
    ['attach', 0, '-x', .02, [1, 'Left', 0, 2.2, 0, .2, .2, .2, 1]],
  ])
  assert.equal(p[2].pos[1], 2.19)
  assert.equal(p[3].pos[0], -1.08)
  assert.deepEqual(audit(p), [])
})

test('Car design honors quality on the server, keeps axles level and glass connected', () => {
  for (const [mode, count] of Object.entries({ Cepat: 44, Detail: 200, Ultra: 248 })) {
    for (const [length, width, height] of [[4.5, 1.82, 1.43], [3.6, 1.6, 1.4], [4.8, 2, 1.8]]) {
      const parts = streamed([['car', { length, width, height, paint: 7, mode: 'Cepat' }]], mode)
      assert.equal(parts.length, count)
      assert.deepEqual(audit(parts), [])
      const tires = parts.filter(p => p.label.startsWith('Ban '))
      assert.equal(tires.length, 4)
      for (const tire of tires) assert.ok(Math.abs(tire.pos[1] * 2 - tire.scale[0]) < .00002)
      assert.equal(parts.find(p => p.label === 'Kaca depan').diy, 'Wedge')
      assert.equal(parts.find(p => p.label === 'Atap').color, '#cd2c37')
    }
  }
  assert.throws(() => parseModelReply('{"parts":[["car",{}]]}'))
})

test('Small placement errors are repaired without breaking locks or symmetry', () => {
  const parts = validateParts(['kiri', 'kanan'].map((name, i) => ({
    diy: 'Cube', label: 'Lampu ' + name, pos: [i ? 1.06 : -1, .5, 0],
  })))
  const aligned = alignPairs(parts, 'mobil')
  assert.deepEqual(aligned.map(p => p.pos[0]), [-1.03, 1.03])
  assert.equal(corrected(aligned, [{ id: 2, pos: [1.2, .5, 0] }]), aligned)
  assert.equal(alignPairs(parts, 'asimetris'), parts)
  parts[0].locked = true
  assert.equal(alignPairs(parts, 'mobil'), parts)
})

test('Only Ultra retries visual review after a safe but incomplete repair', async (t) => {
  const parts = validateParts([0, 2, 4].map((x) => ({ diy: 'Cube', pos: [x, x ? 1 : .5, 0] })))
  let reviews
  t.mock.method(globalThis, 'fetch', async (_, request) => {
    if (!JSON.parse(request.body).review) return Response.json({ parts })
    reviews++
    return Response.json({ changes: [{ id: reviews + 1, pos: [reviews * 2, .5, 0] }], usage: { output: 10 } })
  })
  const original = globalThis.document
  t.after(() => { if (original) globalThis.document = original; else delete globalThis.document })
  globalThis.document = { createElement: () => ({
    getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8Array(w*h*4) }), putImageData() {} }),
    toDataURL: () => 'data:image/jpeg;base64,/9j/test',
  }) }
  for (const [quality, expected] of Object.entries({ Cepat: 0, Detail: 1, Ultra: 2 })) {
    reviews = 0
    const { result } = await build({ brief: 'uji', quality, report() {}, preview() {}, signal: new AbortController().signal })
    assert.equal(reviews, expected)
    assert.equal(audit(result.parts).length, 2 - expected)
    if (expected === 2) assert.equal(result.followupUsage.output, 10)
  }
})
