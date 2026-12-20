import test from 'node:test'
import assert from 'node:assert/strict'
import { createGenerateHandler, createRateLimiter } from '../lib/server-generate.js'
import { DIY_CATALOG } from '../lib/diy-catalog.js'

function mockRes() {
  return {
    statusCode: 0, headers: {}, body: '',
    setHeader(k, v) { this.headers[k.toLowerCase()] = v },
    end(b) { this.body = b },
    json() { return JSON.parse(this.body) },
  }
}
const req = (over = {}) => ({
  method: 'POST', headers: { 'x-forwarded-for': '1.2.3.4' },
  body: { prompt: 'buatkan rumah' }, socket: {}, ...over,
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
      ok: true, status: 200,
      json: async () => ({ choices: [{ message: { content: JSON.stringify({
        title: 'Rumah uji',
        parts: [
          { diy: 'Cube', label: 'Lantai', pos: [0, 0.15, 0], scale: [8, 0.3, 6], rot: [0, 0, 0], color: '#b08968', step: 1, stepName: 'Fondasi' },
          { diy: 'BentukKarangan', label: 'Palsu', pos: [0, 1, 0], scale: [1, 1, 1], rot: [0, 0, 0], color: '#ffffff', step: 1, stepName: 'Fondasi' },
          { diy: 'Arched', label: 'Lengkung', pos: [0, 2, 0], scale: [2, 1, 0.5], rot: [0, 0, 0], color: '#e07a5f', step: 2, stepName: 'Detail' },
        ],
      }) } }] }),
    }
  }
  const handler = createGenerateHandler({ env: { KELONTONG_API_KEY: 'k' }, fetchImpl })
  const res = mockRes()
  await handler(req(), res)
  assert.equal(res.statusCode, 200)
  assert.equal(seen.url, 'https://api.kelontongai.id/v1/chat/completions')
  const instruction=JSON.parse(seen.opts.body).messages[0].content
  assert.match(instruction,/Cube adalah pilihan terakhir/)
  assert.match(instruction,/ramp cekung berujung runcing/)
  assert.doesNotMatch(instruction,/KELONTONG_API_KEY|npm test|push commit/)
  assert.equal(JSON.parse(seen.opts.body).model, 'deepseek-v4.1-flash')
  assert.equal(JSON.parse(seen.opts.body).reasoning_effort, 'none')
  assert.deepEqual(JSON.parse(seen.opts.body).thinking,{type:'disabled'})
  assert.ok(!('temperature' in JSON.parse(seen.opts.body)))
  assert.equal(seen.opts.headers.Authorization, 'Bearer k')
  const body = res.json()
  assert.equal(body.source, 'server')
  assert.deepEqual(body.parts.map(p => p.diy), ['Cube', 'Arched'])
})

test('rate limit per IP: lewat batas kena 429', async () => {
  const fetchImpl = async () => ({
    ok: true, status: 200,
    json: async () => ({ choices: [{ message: { content: '{"title":"X","parts":[{"diy":"Cube","label":"A","pos":[0,0.5,0],"scale":[1,1,1],"rot":[0,0,0],"color":"#ffffff","step":1,"stepName":"A"}]}' } }] }),
  })
  const handler = createGenerateHandler({
    env: { KELONTONG_API_KEY: 'k' }, fetchImpl,
    rateLimiter: createRateLimiter({ max: 2, windowMs: 60000 }),
  })
  for (let i = 0; i < 2; i++) {
    const res = mockRes(); await handler(req(), res); assert.equal(res.statusCode, 200)
  }
  const res = mockRes(); await handler(req(), res)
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
    fetchImpl: async () => { called++; throw new Error('tidak boleh dipanggil') },
  })
  const r1 = mockRes(); await handler(req({ body: { prompt: '  ' } }), r1)
  assert.equal(r1.statusCode, 400)
  const r2 = mockRes(); await handler(req({ body: { prompt: 'x'.repeat(501) } }), r2)
  assert.equal(r2.statusCode, 400)
  assert.equal(called, 0)
})
