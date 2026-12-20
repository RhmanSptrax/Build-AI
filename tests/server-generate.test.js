import test from 'node:test'
import assert from 'node:assert/strict'
import { createGenerateHandler, createRateLimiter } from '../lib/server-generate.js'
import { DIY_CATALOG } from '../lib/diy-catalog.js'

function mockRes() {
  return {
    statusCode: 0,
    headers: {},
    body: '',
    setHeader(k, v) {
      this.headers[k.toLowerCase()] = v
    },
    end(b) {
      this.body = b
    },
    json() {
      return JSON.parse(this.body)
    },
  }
}
const req = (over = {}) => ({
  method: 'POST',
  headers: { 'x-forwarded-for': '1.2.3.4' },
  body: { prompt: 'buatkan rumah' },
  socket: {},
  ...over,
})

test('katalog tepat 54 DIY', () => {
  assert.equal(DIY_CATALOG.length, 54)
  assert.equal(new Set(DIY_CATALOG).size, 54)
})

test('tanpa env key: 503 jujur key server belum dipasang', async () => {
  const handler = createGenerateHandler({ env: {} })
  const res = mockRes()
  await handler(req(), res)
  assert.equal(res.statusCode, 503)
  assert.equal(res.json().code, 'server_key_missing')
  assert.match(res.json().error, /belum dipasang/)
})

test('GET status tidak membocorkan key', async () => {
  const handler = createGenerateHandler({ env: { KELONTONG_API_KEY: 'rahasia' } })
  const res = mockRes()
  await handler(req({ method: 'GET', body: undefined }), res)
  assert.equal(res.statusCode, 200)
  assert.equal(res.json().configured, true)
  assert.equal(res.json().model, 'deepseek-v4.1-flash')
  assert.ok(!res.body.includes('rahasia'))
})

test('generate valid: nama DIY di luar katalog dibuang backend', async () => {
  let seen
  const fetchImpl = async (url, opts) => {
    seen = { url, opts }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                title: 'Rumah uji',
                parts: [
                  {
                    diy: 'Cube',
                    label: 'Lantai',
                    pos: [0, 0.15, 0],
                    scale: [8, 0.3, 6],
                    rot: [0, 0, 0],
                    color: '#b08968',
                    step: 1,
                    stepName: 'Fondasi',
                  },
                  {
                    diy: 'BentukKarangan',
                    label: 'Palsu',
                    pos: [0, 1, 0],
                    scale: [1, 1, 1],
                    rot: [0, 0, 0],
                    color: '#ffffff',
                    step: 1,
                    stepName: 'Fondasi',
                  },
                  {
                    diy: 'Arched',
                    label: 'Lengkung',
                    pos: [0, 2, 0],
                    scale: [2, 1, 0.5],
                    rot: [0, 0, 0],
                    color: '#e07a5f',
                    step: 2,
                    stepName: 'Detail',
                  },
                ],
              }),
            },
          },
        ],
      }),
    }
  }
  const handler = createGenerateHandler({ env: { KELONTONG_API_KEY: 'k' }, fetchImpl })
  const res = mockRes()
  await handler(req(), res)
  assert.equal(res.statusCode, 200)
  assert.equal(seen.url, 'https://api.kelontongai.id/v1/chat/completions')
  const instruction = JSON.parse(seen.opts.body).messages[0].content
  assert.match(instruction, /Cube adalah pilihan terakhir/)
  assert.match(instruction, /ramp cekung berujung runcing/)
  assert.doesNotMatch(instruction, /KELONTONG_API_KEY|npm test|push commit/)
  assert.equal(JSON.parse(seen.opts.body).model, 'deepseek-v4.1-flash')
  assert.equal(JSON.parse(seen.opts.body).reasoning_effort, 'none')
  assert.deepEqual(JSON.parse(seen.opts.body).thinking, { type: 'disabled' })
  assert.ok(!('temperature' in JSON.parse(seen.opts.body)))
  assert.equal(seen.opts.headers.Authorization, 'Bearer k')
  const body = res.json()
  assert.equal(body.source, 'server')
  assert.deepEqual(
    body.parts.map((p) => p.diy),
    ['Cube', 'Arched'],
  )
})

test('rate limit per IP: lewat batas kena 429', async () => {
  const fetchImpl = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      choices: [
        {
          message: {
            content:
              '{"title":"X","parts":[{"diy":"Cube","label":"A","pos":[0,0.5,0],"scale":[1,1,1],"rot":[0,0,0],"color":"#ffffff","step":1,"stepName":"A"}]}',
          },
        },
      ],
    }),
  })
  const handler = createGenerateHandler({
    env: { KELONTONG_API_KEY: 'k' },
    fetchImpl,
    rateLimiter: createRateLimiter({ max: 2, windowMs: 60000 }),
  })
  for (let i = 0; i < 2; i++) {
    const res = mockRes()
    await handler(req(), res)
    assert.equal(res.statusCode, 200)
  }
  const res = mockRes()
  await handler(req(), res)
  assert.equal(res.statusCode, 429)
  assert.equal(res.json().code, 'rate_limited')
  // IP lain tidak ikut kena
  const res2 = mockRes()
  await handler(req({ headers: { 'x-forwarded-for': '5.6.7.8' } }), res2)
  assert.equal(res2.statusCode, 200)
})

test('prompt kosong dan kepanjangan ditolak sebelum provider', async () => {
  let called = 0
  const handler = createGenerateHandler({
    env: { KELONTONG_API_KEY: 'k' },
    fetchImpl: async () => {
      called++
      throw new Error('tidak boleh dipanggil')
    },
  })
  const r1 = mockRes()
  await handler(req({ body: { prompt: '  ' } }), r1)
  assert.equal(r1.statusCode, 400)
  const r2 = mockRes()
  await handler(req({ body: { prompt: 'x'.repeat(501) } }), r2)
  assert.equal(r2.statusCode, 400)
  assert.equal(called, 0)
})

test('DeepSeek reserves 384K for geometry and limits planning separately', async () => {
  for (const [effort, cap] of [
    ['none', 0],
    ['low', 1024],
    ['high', 1536],
    ['max', 2048],
  ]) {
    const sent = []
    const handler = createGenerateHandler({
      env: { KELONTONG_API_KEY: 'k' },
      fetchImpl: async (_, opts) => {
        const body = JSON.parse(opts.body)
        sent.push(body)
        const content =
          body.max_tokens === 384000
            ? JSON.stringify({ parts: [[1, 'Panel', 0, 1, 0, 1, 2, 1, 6]] })
            : 'Kabin melengkung'
        return Response.json({
          choices: [{ message: { content, reasoning_content: 'PRIVATE' } }],
          usage: { completion_tokens: 52 },
        })
      },
    })
    const res = mockRes()
    await handler(req({ body: { prompt: 'Rumah', quality: 'Ultra', effort } }), res)
    assert.equal(res.statusCode, 200)
    assert.equal(sent.length, cap ? 2 : 1)
    if (cap) {
      assert.equal(sent[0].reasoning_effort, 'none')
      assert.equal(sent[0].thinking.type, 'disabled')
      assert.equal(sent[0].max_tokens, cap)
      assert.match(sent[1].messages[1].content, /Kabin melengkung/)
      assert.equal(res.json().planning.usage.output, 52)
    }
    assert.equal(sent.at(-1).max_tokens, 384000)
    assert.equal(sent.at(-1).reasoning_effort, effort)
    if (!cap) assert.equal(sent.at(-1).thinking.type, 'disabled')
    assert(!JSON.stringify(sent).includes('PRIVATE'))
    assert(!res.body.includes('PRIVATE'))
  }
})
test('Exhausted planning budget proceeds to streaming geometry without a second planning loop', async () => {
  let n = 0
  const handler = createGenerateHandler({
    env: { KELONTONG_API_KEY: 'k' },
    fetchImpl: async (_, opts) => {
      const b = JSON.parse(opts.body)
      n++
      if (n === 1)
        return Response.json({
          choices: [{ finish_reason: 'length', message: { content: 'incomplete' } }],
          usage: { completion_tokens: 1024 },
        })
      assert.equal(b.stream, true)
      assert(!JSON.stringify(b).includes('incomplete'))
      const content = JSON.stringify({ parts: [[1, 'Panel', 0, 1, 0, 1, 2, 1, 6]] })
      return new Response(
        'data: ' + JSON.stringify({ choices: [{ delta: { content } }] }) + '\n\ndata: [DONE]\n\n',
        { headers: { 'Content-Type': 'text/event-stream' } },
      )
    },
  })
  const events = []
  const res = {
    setHeader() {},
    write(s) {
      events.push(JSON.parse(s))
    },
    end() {},
  }
  await handler(req({ body: { prompt: 'Rumah', effort: 'low', stream: true } }), res)
  assert.equal(n, 2)
  assert.equal(events.at(-1).result.planning.state, 'limited')
  assert.equal(events.at(-1).result.parts.length, 1)
  assert(events.some((e) => e.type === 'part'))
})

test('Plan runs without reasoning and stalled thinking stops before direct assembly', async () => {
  const calls = [], events = []
  const handler = createGenerateHandler({
    env: { KELONTONG_API_KEY: 'k' },
    thinkingMs: { high: 10 },
    fetchImpl: async (_, { body, signal }) => {
      const options = JSON.parse(body)
      calls.push(options.reasoning_effort)
      if (calls.length === 1) return Response.json({ choices: [{ message: { content: 'Kabin landai' } }] })
      assert.equal(options.stream, true)
      if (calls.length === 2)
        return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
      const content = JSON.stringify({ parts: [[2, 'Ban', 1, .4, 0, .8, .3, .8, 6, [0, 0, 90]], ['mirror', 0, 'x']] })
      return Response.json({ choices: [{ message: { content } }] })
    },
  })
  const res = { setHeader() {}, write(s) { events.push(JSON.parse(s)) }, end() {} }
  await handler(req({ body: { prompt: 'mobil merah', quality: 'Detail', effort: 'auto', stream: true } }), res)
  assert.deepEqual(calls, ['none', 'high', 'none'])
  assert(events.some(e => e.type === 'direct'))
  assert.equal(events.at(-1).result.parts.length, 2)
  assert.equal(events.at(-1).result.directFallback, true)
})

test('Once the model starts, a slow stream never restarts or duplicates parts', async () => {
  let calls = 0
  const events = []
  const handler = createGenerateHandler({
    env: { KELONTONG_API_KEY: 'k' },
    thinkingMs: { max: 30 },
    fetchImpl: async (_, { signal, body }) => {
      if (!JSON.parse(body).stream) return Response.json({ choices: [{ message: { content: 'Plan' } }] })
      calls++
      const stream = new ReadableStream({
        async start(controller) {
          const delta = content => controller.enqueue(new TextEncoder().encode(
            'data: ' + JSON.stringify({ choices: [{ delta: { content } }] }) + '\n\n'))
          delta('{"parts":[')
          await new Promise(resolve => setTimeout(resolve, 65))
          if (signal.aborted) return controller.error(signal.reason)
          delta('[1,"Panel",0,1,0,1,2,1,6]]}')
          controller.close()
        },
      })
      return new Response(stream, { headers: { 'Content-Type': 'text/event-stream' } })
    },
  })
  const res = { setHeader() {}, write(s) { events.push(JSON.parse(s)) }, end() {} }
  await handler(req({ body: { prompt: 'mobil merah', quality: 'Ultra', stream: true } }), res)
  assert.equal(calls, 1)
  assert.equal(events.filter(e => e.type === 'part').length, 1)
  assert.equal(events.at(-1).result.parts.length, 1)
})

test('Identical new builds call the provider twice without replaying the active model', async (t) => {
  const { build } = await import('../src/pipeline.js')
  let calls = 0
  const handler = createGenerateHandler({
    env: { KELONTONG_API_KEY: 'k' },
    fetchImpl: async (_, options) => {
      assert.equal(options.cache, 'no-store')
      assert.equal(options.headers['Cache-Control'], 'no-store')
      assert.doesNotMatch(options.body, /OldRoof|FirstPanel|"car"/)
      const label = ++calls === 1 ? 'FirstPanel' : 'SecondPanel'
      const content = JSON.stringify({ parts: [[1, label, 0, .5, 0, calls, 1, 1, 7]] })
      return Response.json({ choices: [{ message: { content } }] })
    },
  })
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    const body = JSON.parse(options.body)
    assert.equal(options.cache, 'no-store')
    assert.equal(body.base, undefined)
    assert.equal(body.prompt, 'mobil merah')
    const res = mockRes()
    res.write = s => { res.body += s }
    res.end = () => {}
    await handler(req({ body }), res)
    assert.match(res.headers['cache-control'], /no-store/)
    return new Response(res.body, { headers: res.headers })
  })
  const fresh = base => build({
    base, brief: 'mobil merah', quality: 'Cepat', effort: 'none',
    signal: new AbortController().signal, report() {}, preview() {},
  })
  const first = await fresh({ parts: [{ label: 'OldRoof' }] })
  const second = await fresh(first.result)
  assert.equal(calls, 2)
  assert.equal(first.result.parts[0].label, 'FirstPanel')
  assert.equal(second.result.parts[0].label, 'SecondPanel')
  assert.equal(second.result.parts.length, 1)
})
