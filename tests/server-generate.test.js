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
  assert.equal(JSON.parse(seen.opts.body).reasoning_effort, 'high')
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

test('Reasoning goes straight into one assembly call', async () => {
  for (const effort of ['none', 'low', 'high', 'max']) {
    const sent = []
    const handler = createGenerateHandler({
      env: { KELONTONG_API_KEY: 'k' },
      fetchImpl: async (_, opts) => {
        sent.push(JSON.parse(opts.body))
        const content = JSON.stringify({ parts: [{ d: 'Cube', l: 'Panel', p: [0, 1, 0], s: [1, 2, 1], c: '#1b1b1b', t: 1, n: 'Panel' }] })
        return Response.json({ choices: [{ message: { content, reasoning_content: 'PRIVATE' } }], usage: { completion_tokens: 52 } })
      },
    })
    const res = mockRes()
    await handler(req({ body: { prompt: 'Rumah', quality: 'Ultra', effort } }), res)
    assert.equal(res.statusCode, 200)
    assert.equal(sent.length, 1)
    assert.equal(sent[0].max_tokens, 16384)
    assert.equal(sent[0].reasoning_effort, effort)
    assert.equal(sent[0].thinking?.type, effort==='none' ? 'disabled' : undefined)
    assert(!res.body.includes('PRIVATE'))
  }
})
test('High reasoning streams in one direct call without restart', async () => {
  const calls = [], events = []
  const handler = createGenerateHandler({
    env: { KELONTONG_API_KEY: 'k' },
    fetchImpl: async (_, { body }) => {
      calls.push(JSON.parse(body).reasoning_effort)
      const content = JSON.stringify({ parts: [
        { d: 'Cylinder', l: 'Ban kiri', p: [-1, .4, 0], s: [.8, .3, .8], r: [0, 0, 90], c: '#1b1b1b', t: 1, n: 'Roda' },
        { d: 'Cylinder', l: 'Ban kanan', p: [1, .4, 0], s: [.8, .3, .8], r: [0, 0, 90], c: '#1b1b1b', t: 1, n: 'Roda' },
      ] })
      return Response.json({ choices: [{ message: { content } }] })
    },
  })
  const res = { setHeader() {}, write(s) { events.push(JSON.parse(s)) }, end() {} }
  await handler(req({ body: { prompt: 'mobil merah', quality: 'Detail', effort: 'high', stream: true } }), res)
  assert.deepEqual(calls, ['high'])
  assert.equal(events.at(-1).result.parts.length, 2)
  assert.equal(events.at(-1).result.requestedTokens, 16384)
})
test('Once the model starts, a slow stream never restarts or duplicates parts', async () => {
  let calls = 0
  const events = []
  const handler = createGenerateHandler({
    env: { KELONTONG_API_KEY: 'k' },
    fetchImpl: async (_, { signal, body }) => {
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

test('Identical short builds get fresh design notes and geometry without replaying the active model', async (t) => {
  const { build } = await import('../src/pipeline.js')
  let calls = 0, expanded = 0
  const handler = createGenerateHandler({
    env: { KELONTONG_API_KEY: 'k' },
    fetchImpl: async (_, options) => {
      assert.equal(options.cache, 'no-store')
      assert.equal(options.headers['Cache-Control'], 'no-store')
      assert.doesNotMatch(options.body, /OldRoof|FirstPanel|"car"/)
      const messages = JSON.parse(options.body).messages
      if (messages[0].content.includes('penyunting brief')) {
        const content = JSON.stringify({detail:'Kontur kap landai dan halus versi '+ ++expanded})
        return Response.json({choices:[{message:{content}}],usage:{completion_tokens:45}})
      }
      assert.ok(messages[1].content.includes('mobil merah'))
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
  assert.equal(expanded, 0)
  assert.equal(first.result.brief,'mobil merah')
  assert.equal(first.result.parts[0].label, 'FirstPanel')
  assert.equal(second.result.parts[0].label, 'SecondPanel')
  assert.equal(second.result.parts.length, 1)
})

test('A provider length cutoff reports actual tokens separately from the requested ceiling', async () => {
  const handler = createGenerateHandler({
    env: { KELONTONG_API_KEY: 'k' },
    fetchImpl: async () => Response.json({
      choices: [{ finish_reason: 'length', message: { content: '' } }],
      usage: { completion_tokens: 32768, completion_tokens_details: { reasoning_tokens: 32768 } },
    }),
  })
  const res = mockRes()
  await handler(req(), res)
  const data = res.json()
  assert.equal(data.code, 'output_limit')
  assert.equal(data.requestedTokens, 16384)
  assert.equal(data.usage.output, 32768)
  assert.equal(data.usage.reasoning, 32768)
})

test('Visual review respects reasoning with a dedicated token budget', async () => {
  let options
  const handler = createGenerateHandler({
    env: { KELONTONG_API_KEY: 'k' },
    fetchImpl: async (_, req) => {
      options = JSON.parse(req.body)
      return Response.json({ choices: [{ message: { content: '{"changes":[]}' } }] })
    },
  })
  const res = mockRes()
  await handler(req({ body: { prompt: 'mobil', quality: 'Ultra', review: true,
    base: [{ diy: 'Cube' }], image: 'data:image/jpeg;base64,/9j/test' } }), res)
  assert.equal(res.statusCode, 200)
  assert.equal(options.max_tokens, 12288)
  assert.equal(options.reasoning_effort, 'high')
})

test('Removed models are rejected before contacting the provider', async () => {
  let calls = 0
  const handler = createGenerateHandler({
    env:{KELONTONG_API_KEY:'k'},
    fetchImpl:async()=>{ calls++ },
  })
  for (const model of ['gpt-6-luna','other','constructor']) {
    const res = mockRes()
    await handler(req({body:{prompt:'kapal',model}}),res)
    assert.equal(res.statusCode,400)
  }
  assert.equal(calls,0)
})

test('One call keeps explicit constraints and image reference', async () => {
  const sent = []
  const handler = createGenerateHandler({
    env: { KELONTONG_API_KEY:'k' },
    fetchImpl: async (_,opts) => {
      sent.push(JSON.parse(opts.body))
      return Response.json({choices:[{message:{content:JSON.stringify({parts:[{d:'Cube'}]})}}]})
    },
  })
  const prompt = 'Rumah putih 2 lantai tanpa balkon', reference = 'Atap pelana merah'
  const image = 'data:image/jpeg;base64,/9j/AAA='
  const res = mockRes()
  await handler(req({body:{prompt,enhance:true,model:'deepseek-v4.1-flash',quality:'Detail',effort:'high',image,reference}}),res)
  assert.equal(res.statusCode,200)
  assert.equal(sent.length,1)
  assert.equal(sent[0].model, 'deepseek-v4.1-flash')
  assert.equal(sent[0].reasoning_effort,'high')
  const [text,picture] = sent[0].messages[1].content
  for (const field of [prompt,reference]) assert.ok(text.text.includes(field))
  assert.equal(picture.image_url.url,image)
})
test('Enhance flag never adds extra calls', async () => {
  for (const extra of [{enhance:false},{prompt:'rumah '.repeat(13)},{retry:true},{base:[{diy:'Cube'}]},{}]) {
    const sent = []
    const handler = createGenerateHandler({
      env:{KELONTONG_API_KEY:'k'},
      fetchImpl:async (_,opts)=>{
        sent.push(JSON.parse(opts.body))
        return Response.json({choices:[{message:{content:'{"parts":[{"d":"Cube"}]}'}}]})
      },
    })
    const res = mockRes()
    await handler(req({body:{prompt:'kapal biru',enhance:true,...extra}}),res)
    assert.equal(res.statusCode,200)
    assert.equal(sent.length,1)
    assert.ok(sent[0].messages[1].content.startsWith((extra.prompt || 'kapal biru').trim()))
  }
})

test('503 before output retries the same payload once and can recover', async () => {
  const calls=[]
  const handler=createGenerateHandler({env:{KELONTONG_API_KEY:'test'},fetchImpl:async (_,init)=>{
    calls.push(init.body)
    if(calls.length===1)return new Response(null,{status:503,headers:{'Retry-After':'0'}})
    return Response.json({choices:[{message:{content:JSON.stringify({parts:[{diy:'Cube'}]})}}]})
  }})
  const res=mockRes()
  await handler(req(),res)
  assert.equal(res.statusCode,200)
  assert.equal(calls.length,2)
  assert.equal(calls[0],calls[1])
})
test('Persistent 503 stops, respects long Retry-After and never leaks upstream body',async()=>{
  for(const [delay,count] of [['0',2],['60',1]]){
    let calls=0
    const handler=createGenerateHandler({env:{KELONTONG_API_KEY:'test'},fetchImpl:async()=>{
      calls++
      return new Response('private',{status:503,headers:{'Retry-After':delay}})
    }})
    const res=mockRes()
    await handler(req(),res)
    assert.equal(calls,count)
    assert.equal(res.statusCode,503)
    assert.equal(res.headers['retry-after'],delay)
    assert.equal(res.json().code,'provider_unavailable')
    assert.doesNotMatch(res.body,/private/)
  }
})
test('Reasoning ceiling aborts thinking stream and retries without reasoning', async () => {
  const calls = [], events = []
  const handler = createGenerateHandler({
    env: { KELONTONG_API_KEY: 'k' },
    fetchImpl: async (_, { body }) => {
      const payload = JSON.parse(body)
      calls.push(payload)
      if (calls.length === 1) {
        // Low cap is 2048 tokens (~8192 chars): flood reasoning past it.
        const chunk = 'data: ' + JSON.stringify({ choices: [{ delta: { reasoning_content: 'x'.repeat(9000) } }] }) + '\n\n'
        return new Response(chunk, { headers: { 'Content-Type': 'text/event-stream' } })
      }
      const content = JSON.stringify({ parts: [{ d: 'Cube', l: 'Panel', p: [0, 1, 0], s: [1, 2, 1], c: '#1b1b1b', t: 1, n: 'Panel' }] })
      return Response.json({ choices: [{ message: { content } }] })
    },
  })
  const res = { setHeader() {}, write(s) { events.push(JSON.parse(s)) }, end() {} }
  await handler(req({ body: { prompt: 'rumah dua lantai atap biru', quality: 'Detail', effort: 'low', stream: true } }), res)
  assert.equal(calls.length, 2)
  assert.equal(calls[0].reasoning_effort, 'low')
  assert.equal(calls[0].max_tokens, 16384)
  assert.equal(calls[1].reasoning_effort, 'none')
  assert.equal(calls[1].thinking.type, 'disabled')
  assert.equal(events.at(-1).result.parts.length, 1)
  assert.equal(events.at(-1).result.directFallback, true)
})

test('Identical new briefs make independent provider calls and never reuse a design',async()=>{
  const calls=[]
  const handler=createGenerateHandler({
    env:{KELONTONG_API_KEY:'test'},
    fetchImpl:async(_,opts)=>{
      calls.push(JSON.parse(opts.body))
      const content=JSON.stringify({title:'Desain '+calls.length,parts:[{diy:'Cube',label:'Bagian '+calls.length}]})
      return {ok:true,status:200,json:async()=>({choices:[{message:{content}}]})}
    }
  })
  const prompt='rumah jepang tradisional'
  for(let i=1;i<=2;i++){
    const res=mockRes()
    await handler(req({body:{prompt,enhance:false}}),res)
    assert.equal(res.statusCode,200)
    assert.equal(res.json().parts[0].label,'Bagian '+i)
  }
  assert.equal(calls.length,2)
  assert.notEqual(calls[0].messages[0].content,calls[1].messages[0].content)
  for(const call of calls)assert.equal(call.messages[1].content,prompt)
})
