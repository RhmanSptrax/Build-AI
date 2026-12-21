import test from 'node:test'
import assert from 'node:assert/strict'
import { parseModelReply, validateParts } from '../lib/build-core.js'
import { tracker, readProvider } from '../lib/live.js'
import { DEFAULT_MODEL } from '../lib/model.js'
import { taskOptions, taskMessages } from '../lib/tasks.js'
import { UNI_TEXTURES } from '../lib/textures.js'
import { expandMap } from '../lib/grid.js'
import { copyGroups } from '../src/city.js'
import { build } from '../src/pipeline.js'

const first = [2, 'Ban', 1, 0.4, 0, 0.8, 0.3, 0.8, 6, [0, 0, 90]]
const raw = (rows) => JSON.stringify({ title: 'Test', parts: rows })
const decode = (rows) => parseModelReply(raw(rows)).parts
test('Compact design and live preview agree across split tokens, rotations and materials', () => {
  const stone = UNI_TEXTURES.filter((t) => t.name === 'Stone').at(-1)
  const rows = [
    ['step', 1, 'Roda'],
    ['group', 'wheel'],
    first,
    [
      1,
      'Panel [\"A\"]',
      1,
      0.4,
      0.2,
      0.1,
      0.1,
      0.1,
      1,
      0,
      stone.order,
      { tm: 'Manual', tx: 4, ty: 2, ox: 0.3 },
    ],
    ['end'],
    ['mirror', 'wheel', 'x'],
    ['copy', 'wheel', 0, 0, -2],
    ['repeat', 'wheel', 3, 0, 1, 0],
  ]
  const events = [],
    append = tracker((e) => events.push(e))
  for (const c of raw(rows)) append(c)
  const parts = decode(rows)
  assert.equal(parts.length, 10)
  assert.deepEqual(
    events.slice(1).map((e) => e.part),
    parts,
  )
  assert.equal(parts[0].diy, 'Cylinder')
  assert.equal(parts[1].textureSlug, stone.slug)
  assert.equal(parts[1].tilingX, 4)
  assert.equal(parts[1].offsetX, 0.3)
  assert.deepEqual(parts[2].pos, [-1, 0.4, 0])
  assert.equal(parts[2].rot[2], -90)
  assert.equal(parts.at(-1).stepName, 'Roda')
})
test('Array and radial commands include the source exactly once', () => {
  const p = [1, 'Mur', 1, 0, 0, 0.1, 0.1, 0.1, 1]
  const parts = decode([p, ['radial', 0, 'z', 4, 0, 0, 0]])
  assert.deepEqual(
    parts.map((r) => r.pos),
    [
      [1, 0, 0],
      [0, 1, 0],
      [-1, 0, 0],
      [0, -1, 0],
    ],
  )
  assert.equal(parts[1].rot[2], 90)
  assert.equal(decode([p, ['array', 0, 4, 5, 2, 3]]).length, 20)
  assert.equal(
    decode([p, ['repeat', 0, 1e9, 1, 0, 0], ['array', 0, 1e8, 1e8, 1, 1], ['mirror', 'missing', 'x']]).length,
    1,
  )
  assert.throws(() => decode([[999, 'Fake', 0, 0, 0, 1, 1, 1, 1]]))
})
test('Grid clones only approved AI data and respects bounds', () => {
  const tile = decode([first])
  const p = expandMap(tile, [10, 10, 6, 6])
  assert.equal(p.length, 100)
  assert.equal(copyGroups(p).size, 99)
  assert.equal(p[0].pos[0], -26)
  assert(!expandMap(tile, [1000, 1000, 1, 1]))
  assert(!expandMap(tile, [12, 12, 20, 20]))
})
test('All reasoning settings keep the same commands and fidelity across jobs', () => {
  const base = decode([first])
  for (const effort of ['none', 'low', 'high', 'max']) {
    for (const job of [
      {},
      { describe: true },
      { base, target: 1 },
      { base, review: true },
      { base, revise: true },
    ]) {
      assert.equal(taskOptions(DEFAULT_MODEL, { effort, ...job }).reasoning_effort,
        job.describe || job.review || job.target ? 'low' : effort)
    }
    const system = taskMessages('mobil', { quality: 'Ultra', effort })[0].content
    assert.match(system, /Maksimal 150/)
    assert.match(system, /FOKUS MODEL UTAMA/)
  }
})
test('Only relevant context is forwarded, leaving original IDs intact', () => {
  const base = validateParts(
    Array.from({ length: 80 }, (_, i) => ({ diy: 'Cube', label: 'part-' + i, pos: [0, 0, i / 2] })),
  )
  const text = taskMessages('warna', { base, target: 78 })[1].content
  assert.match(text, /\[78,"part-77"/)
  assert.doesNotMatch(text, /part-11"/)
  const review = taskMessages('test', { base, review: true, issues: '#76 melayang' })[1].content
  assert.match(review, /part-75"/)
  assert.doesNotMatch(review, /part-1"/)
})
test('Retry drops reasoning, usage is never estimated and limit signals are explicit, usage is never estimated and limit signals are explicit', async (t) => {
  const sent = []
  t.mock.method(globalThis, 'fetch', async (_, opts) => {
    sent.push(JSON.parse(opts.body).effort)
    if (sent.length === 1) return Response.json({ code: 'provider_timeout' }, { status: 502 })
    return Response.json({ parts: decode([first]) })
  })
  await build({
    brief: 'uji',
    effort: 'max',
    quality: 'Ultra',
    reviewEnabled: false,
    signal: new AbortController().signal,
    report() {},
    preview() {},
  })
  assert.deepEqual(sent, ['max', 'none'])
  const data = {
    choices: [{ message: { content: raw([first]) } }],
    usage: { prompt_tokens: 10, completion_tokens: 40, completion_tokens_details: { reasoning_tokens: 20 } },
  }
  assert.equal((await readProvider(Response.json(data), () => {})).usage.reasoning, 20)
  data.choices[0].finish_reason = 'length'
  // Bagian lengkap tetap diselamatkan walau finish length.
  assert.equal((await readProvider(Response.json(data), () => {})).parts.length, 1)
})

test('Declared total disambiguates the final repeat in both preview and saved result', () => {
  for (const n of [11, 12]) {
    const data = JSON.stringify({ totalParts: 12, parts: [first, ['repeat', 0, n, 1, 0, 0]] })
    const events = [],
      append = tracker((e) => events.push(e))
    for (const c of data) append(c)
    const { parts } = parseModelReply(data)
    assert.equal(parts.length, 12)
    assert.deepEqual(
      events.slice(1).map((e) => e.part),
      parts,
    )
  }
  const data = JSON.stringify({
    totalParts: 12,
    parts: [first, ['repeat', 0, 11, 1, 0, 0], [1, 'Atap', 0, 4, 0, 12, 1, 1, 3]],
  })
  assert.equal(parseModelReply(data).parts.at(-1).label, 'Atap')
  const events = []
  tracker((e) => events.push(e))(data)
  assert.equal(events.at(-1).count, 12)
})

test('Shorthand decimals and trailing commas recover without changing quoted labels', () => {
  const text = '{"parts":[[1,"a,.2",-.5,.5,1,1,1,1,6,],],}'
  const parts = parseModelReply(text).parts
  assert.equal(parts[0].label, 'a,.2')
  assert.deepEqual(parts[0].pos, [-0.5, 0.5, 1])
  const events = []
  tracker((e) => events.push(e))(text)
  assert.deepEqual(events.at(-1).part, parts[0])
})
test('Invalid model preserves measured output usage for the retry report', async () => {
  const data = { choices: [{ message: { content: '{}' } }], usage: { completion_tokens: 102 } }
  await assert.rejects(
    readProvider(Response.json(data), () => {}),
    (e) => e.usage?.output === 102,
  )
})

test('Thin catalog panels reach specified dimensions; stored scales remain unchanged', () => {
  const row = ['Round rectangle', 'Kabin', 0, 1, 0, 2.32, 0.88, 3.2, 1]
  const p = decode([row])[0]
  assert.deepEqual(p.scale, [2, 1, 20])
  assert.deepEqual(validateParts([p])[0].scale, p.scale)
  assert.deepEqual(decode([{ d: 'Round rectangle', s: [2, 1, 20] }])[0].scale, p.scale)
  const events = []
  tracker((e) => events.push(e))(raw([row]))
  assert.deepEqual(events.at(-1).part.scale, p.scale)
})
