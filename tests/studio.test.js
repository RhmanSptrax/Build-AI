import test from 'node:test'
import assert from 'node:assert/strict'
import { audit, corrected, groundVehicle } from '../src/geometry.js'
import { cleanJob, taskMessages, parseChanges, applyChanges, taskOptions } from '../lib/tasks.js'
import { validateParts } from '../lib/build-core.js'
import { DEFAULT_MODEL } from '../lib/model.js'
import { build } from '../src/pipeline.js'
import { tracker } from '../lib/live.js'

const cube = (x, y) => ({ diy: 'Cube', pos: [x, y, 0] })
const parts = validateParts([cube(0, 0.5), cube(0, 1.5), cube(1, 1.5)])
test('Contact chains, hanging groups, deep intersections and rotations', () => {
  assert.deepEqual(audit(parts), [])
  assert.equal(audit(validateParts([cube(0, 3), cube(0, 4)])).length, 2)
  assert.equal(audit(validateParts([cube(0, 0.5), cube(0.1, 0.5)]))[0].other, 1)
  assert.equal(audit(validateParts([{ ...cube(0, 1), scale: [2, 1, 1], rot: [0, 0, 90] }])).length, 0)
  assert.equal(corrected(parts, [{ id: 3, pos: [21, 1, 0] }]), parts)
  assert.equal(corrected(parts, [{ id: 3, pos: [1.3, 2.1, 0] }]), parts)
  assert.equal(corrected(parts, [{ id: 1, color: '#f7a142' }])[0].color, '#f7a142')
})
test('Target edit locks every other part and rejects invalid geometry', () => {
  const changes = parseChanges(
    '{"changes":[{"id":2,"scale":[2,1,1],"diy":"Sphere"},{"id":3,"color":"#123456"}]}',
    { base: parts, target: 2 },
  ).changes
  const after = applyChanges(parts, changes, 2)
  assert.equal(after[1].diy, 'Sphere')
  assert.equal(after[2], parts[2])
  assert.equal(after[0], parts[0])
  assert.throws(() => cleanJob({ base: parts, target: 4 }))
})
test('References are inline JPEG only, no remote URLs', () => {
  assert.throws(() => cleanJob({ image: 'https://example.org/image.jpg' }))
  const job = cleanJob({ image: 'data:image/jpeg;base64,/9j/AAA=' })
  assert.equal(taskMessages('model', job)[1].content[1].image_url.url, job.image)
  assert.throws(() => cleanJob({ review: true, base: parts }))
})
test('Quality controls the server generation budget', () => {
  assert.equal(taskOptions(DEFAULT_MODEL, { quality: 'Detail' }).reasoning_effort, 'low')
  assert.equal(taskOptions(DEFAULT_MODEL, { quality: 'Cepat' }).reasoning_effort, 'low')
  assert.match(taskMessages('rumah', { quality: 'Ultra' })[0].content, /Maksimal 150/)
})
test('Compact output streams validated geometry', () => {
  const events = []
  tracker((e) => events.push(e))('{"parts":[{"d":"Cube","l":"Bodi","p":[1,2,3],"s":[2,1,2],"t":1}]}')
  assert.deepEqual(events.at(-1).part.pos, [1, 2, 3])
})
test('Dropped stream resumes once with existing geometry', async (t) => {
  let n = 0
  t.mock.method(globalThis, 'fetch', async (_, req) => {
    n++
    if (n === 2) {
      assert.equal(JSON.parse(req.body).base.length, 1)
      return Response.json({ title: 'Test', parts: parts.slice(1) })
    }
    return new Response(JSON.stringify({ type: 'part', part: parts[0], count: 1 }), {
      headers: { 'Content-Type': 'application/x-ndjson' },
    })
  })
  const { result } = await build({
    brief: 'test',
    quality: 'Cepat',
    signal: new AbortController().signal,
    report() {},
    preview() {},
  })
  assert.deepEqual(result.parts.map(({anchor,...p})=>p), parts)
  assert.equal(n, 2)
})
test('Manual resume from stored draft previews saved parts before fetch', async (t) => {
  const seen = []
  t.mock.method(globalThis, 'fetch', async (_, req) => {
    assert.deepEqual(seen, [1])
    assert.equal(JSON.parse(req.body).base.length, 1)
    return Response.json({ title: 'Test', parts: parts.slice(1) })
  })
  const { result } = await build({
    brief: 'test',
    quality: 'Cepat',
    signal: new AbortController().signal,
    report() {},
    preview(p) {
      seen.push(p.length)
    },
    resume: { parts: parts.slice(0, 1) },
  })
  assert.deepEqual(result.parts.map(({anchor,...p})=>p), parts)
  assert.deepEqual(seen, [1, 3])
})
test('Initial timeout before geometry retries once without downgrading quality', async (t) => {
  const modes = []
  t.mock.method(globalThis, 'fetch', async (_, req) => {
    modes.push(JSON.parse(req.body).quality)
    if (modes.length === 1)
      return Response.json({ code: 'provider_timeout', error: 'timeout' }, { status: 502 })
    return Response.json({ parts })
  })
  const { result } = await build({
    brief: 'test',
    quality: 'Ultra',
    signal: new AbortController().signal,
    report() {},
    preview() {},
  })
  assert.equal(result.quality, 'Ultra')
  assert.deepEqual(modes, ['Ultra', 'Ultra'])
})
test('Length cutoff before geometry retries once without reasoning at same quality', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (_, req) => {
    const body = JSON.parse(req.body)
    calls.push([body.quality, body.effort])
    if (calls.length === 1)
      return Response.json({ code: 'output_limit', error: 'cutoff' }, { status: 502 })
    return Response.json({ parts })
  })
  const { result } = await build({
    brief: 'rumah tudor',
    quality: 'Ultra',
    effort: 'high',
    reviewEnabled: false,
    signal: new AbortController().signal,
    report() {},
    preview() {},
  })
  assert.equal(result.quality, 'Ultra')
  assert.equal(result.effort,'none')
  assert.deepEqual(calls, [['Ultra', 'high'], ['Ultra', 'none']])
})
test('Image builds receive the original alongside the visual description', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (_, req) => {
    const body = JSON.parse(req.body)
    calls.push(body)
    return Response.json(body.describe ? { description: 'Mobil merah', usage: {output: 321} } : { parts })
  })
  const { result } = await build({
    brief: 'test',
    image: 'data:image/jpeg;base64,/9j/test',
    quality: 'Cepat',
    signal: new AbortController().signal,
    report() {},
    preview() {},
  })
  assert.equal(calls[1].reference, 'Mobil merah')
  assert.equal(calls[1].image, calls[0].image)
  assert.equal(result.image, undefined)
  assert.equal(result.imageUsage.output,321)
  assert.equal(result.reference, 'Mobil merah')
})
test('Floating vehicle is grounded as a unit, preserving intentional flight', () => {
  const floating = validateParts([cube(0, 1.1), cube(0, 2.1)])
  const landed = groundVehicle(floating, 'Mobil balap F1')
  assert.deepEqual(
    landed.map((p) => p.pos[1]),
    [0.5, 1.5],
  )
  assert.equal(audit(landed).length, 0)
  assert.equal(groundVehicle(floating, 'mobil terbang'), floating)
})

test('DeepSeek quality and reasoning are independent', () => {
  for (const effort of ['low', 'high', 'max', 'none']) {
    const job = cleanJob({ quality: 'Ultra', effort })
    assert.equal(job.effort, effort==='none'?'high':effort)
    assert.match(taskMessages('roda', job)[0].content, /Maksimal 150/)
  }
  assert.equal(taskOptions(DEFAULT_MODEL, { quality: 'Ultra' }).reasoning_effort, 'high')
  assert.throws(() => cleanJob({ effort: 'unsupported' }))
})
test('Repeated detail positions match between streaming and finished build', async () => {
  const { parseModelReply } = await import('../lib/build-core.js')
  const data = JSON.stringify({
    title: 'Roda',
    totalParts: 3,
    parts: [
      {
        d: 'Cylinder',
        l: 'Mur',
        p: [1, 1, 1],
        s: [0.08, 0.05, 0.08],
        q: [
          [2, 1, 1],
          [1, 1, 1],
          [3, 1, 1],
          [1000, 0, 0],
        ],
      },
    ],
  })
  const incoming = []
  const add = tracker((e) => {
    if (e.part) incoming.push(e.part)
  })
  for (const char of data) add(char)
  assert.equal(incoming.length, 3)
  assert.deepEqual(parseModelReply(data).parts, incoming)
})

test('Design rules apply to every generation path without expanding small edits', () => {
  const instruction = (job) => taskMessages('tes', job)[0].content
  for (const job of [
    { quality: 'Cepat' },
    { base: parts, revise: true },
    { base: parts, target: 1 },
    { base: parts, review: true },
    { base: parts },
  ]) {
    const s = instruction(job)
    if (job.review) assert.match(s, /Periksa sambungan/)
    else {
      assert.match(s, /FOKUS MODEL UTAMA|pemeriksa model/)
      assert.match(s, /tiling/i)
    }
    assert.doesNotMatch(s, /240-298|Isi detail sampai/)
  }
  assert.match(instruction({ describe: true }), /Analisis gambar/)
  assert.match(instruction({ quality: 'Detail' }), /Maksimal 90/)
  assert.match(instruction({ quality: 'Ultra' }), /Maksimal 150/)
  assert.match(instruction({ base: parts }), /sisa kapasitas 297/)
})

test('Every build including previously preset prompts uses the server', async (t) => {
  const sent = []
  t.mock.method(globalThis, 'fetch', async (url, request) => {
    assert.equal(url, '/api/generate')
    assert.equal(request.method, 'POST')
    sent.push(JSON.parse(request.body).prompt)
    return Response.json({ title: 'Hasil uji server', parts })
  })
  const prompts = [
    'motor cbr',
    'mobil porsche detail',
    'buatkan mobil F1 detail',
    'pesawat',
    'full map kota',
    'rumah',
  ]
  for (const brief of prompts) {
    const { result } = await build({
      brief,
      quality: 'Ultra',
      reviewEnabled: false,
      signal: new AbortController().signal,
      report() {},
      preview() {},
    })
    assert.equal(result.source, 'server')
    assert.equal(result.title, 'Hasil uji server')
  }
  assert.deepEqual(sent, prompts)
})
test('Unavailable AI never substitutes a generated example', async (t) => {
  let calls = 0
  t.mock.method(globalThis, 'fetch', async () => {
    calls++
    if (calls === 1) throw Error('offline')
    return Response.json({ error: 'Tidak tersedia', code: 'server_key_missing' }, { status: 503 })
  })
  for (const brief of ['rumah', 'mobil F1']) {
    await assert.rejects(
      build({
        brief,
        quality: 'Ultra',
        signal: new AbortController().signal,
        report() {},
        preview() {
          assert.fail('unexpected preview')
        },
      }),
      (e) => ['server_key_missing', 'backend_unreachable'].includes(e.code),
    )
  }
  assert.equal(calls, 2)
})

test('Subject guidance follows the request and visual description independently of reasoning', () => {
  for (const quality of ['Cepat','Detail','Ultra']) {
    const systems = ['none','low','high','max'].map(effort =>
      taskMessages('ikuti gambar', { quality, effort, reference:'motor sport' })[0].content)
    assert.equal(new Set(systems).size,1)
    for (const system of systems) {
      assert.match(system,/kedua roda di X=0/)
      assert.doesNotMatch(system,/kaca depan belakang dan samping/)
    }
    assert.match(taskMessages('pedang',{quality})[0].content,/model pajangan/)
    assert.match(taskMessages('kursi',{quality})[0].content,/sandaran/)
    assert.doesNotMatch(taskMessages('gedung kantor',{quality})[0].content,/Rumah Tudor/)
  }
})

test('Visual review receives render then source, rejects invalid sources, and retains longer proportions', () => {
  const image = 'data:image/jpeg;base64,/9j/AAA='
  const sourceImage = 'data:image/jpeg;base64,/9j/BBB='
  const job = cleanJob({ image,sourceImage,review:true,base:parts,reference:'a'.repeat(1100) })
  const messages = taskMessages('bangunan',job)
  assert.deepEqual(messages[1].content.slice(1).map(x=>x.image_url.url),[image,sourceImage])
  assert.match(messages[0].content,/gambar kedua/)
  assert.equal(job.reference.length,1100)
  assert.throws(()=>cleanJob({ image,sourceImage }))
  assert.throws(()=>cleanJob({ image,sourceImage:'https://example.org/x.jpg',review:true,base:parts }))
})
