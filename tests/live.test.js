import test from 'node:test'
import assert from 'node:assert/strict'
import { tracker, lines } from '../lib/live.js'
import { createGenerateHandler } from '../lib/server-generate.js'
import { generateWithBackend } from '../src/generator.js'

const part = { diy: 'Cube', label: 'Pintu "A" } 🏠', stepName: 'Dinding' }
const reply = JSON.stringify({ title: 'Rumah', totalParts: 2, parts: [part, { diy: 'fake' }, part] })

test('Tracker handles split escapes, invalid parts and underestimated plans', () => {
  const events = []
  const append = tracker((e) => events.push(e))
  for (const c of reply.replace('Parts":2', 'Parts":1')) append(c)
  assert.deepEqual(
    events.map((e) => [e.count, e.total]),
    [
      [0, 1],
      [1, 1],
      [2, null],
    ],
  )
  assert.equal(events[1].label, part.label)
})
test('Split UTF8 and trailing line without newline', async () => {
  const input = new TextEncoder().encode('🏠\r\nabc')
  const body = new ReadableStream({
    start(c) {
      for (const byte of input) c.enqueue(Uint8Array.of(byte))
      c.close()
    },
  })
  const out = []
  for await (const line of lines(body)) out.push(line)
  assert.deepEqual(out, ['🏠', 'abc'])
})
function handlerFor(data) {
  return createGenerateHandler({
    env: { KELONTONG_API_KEY: 'key' },
    fetchImpl: async (_, opts) => {
      assert.equal(JSON.parse(opts.body).stream, true)
      const deltas = [{ reasoning_content: 'private-token' }, ...data.map((content) => ({ content }))]
      const sse = deltas.map((delta) => 'data: ' + JSON.stringify({ choices: [{ delta }] }) + '\n\n').join('')
      return new Response(sse + 'data: [DONE]\n\n', { headers: { 'Content-Type': 'text/event-stream' } })
    },
  })
}
async function simulate(data) {
  let raw = ''
  const res = {
    setHeader() {},
    write(chunk) {
      raw += chunk
    },
    end() {},
  }
  await handlerFor(data)({ method: 'POST', body: { prompt: 'test', stream: true } }, res)
  assert.ok(!raw.includes('private-token'))
  const activity = raw
    .trim()
    .split('\n')
    .map((s) => JSON.parse(s))
    .filter((e) => e.type === 'activity')
  assert.equal(activity[0].providerStage, 'thinking')
  assert.equal(activity[0].outputChars, 0)
  assert.equal(activity[1].providerStage, 'output')
  assert.ok(activity[1].outputChars > 0)
  return raw
}
test('End to end events exclude reasoning and validate parts before completion', async (t) => {
  const raw = await simulate([reply.slice(0, 60), reply.slice(60)])
  t.mock.method(
    globalThis,
    'fetch',
    async () => new Response(raw, { headers: { 'Content-Type': 'application/x-ndjson' } }),
  )
  const events = []
  const result = await generateWithBackend('test', (e) => events.push(e.type))
  assert.deepEqual(events, ['accepted', 'assembling', 'activity', 'activity', 'plan', 'part', 'part', 'validate'])
  assert.equal(result.parts.length, 2)
})
test('Incomplete output salvages complete parts instead of failing', async () => {
  const raw = await simulate([reply.slice(0, -2)])
  assert.doesNotMatch(raw, /invalid_model/)
  assert.match(raw, /"type":"result"/)
})
