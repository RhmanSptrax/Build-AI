import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from '../src/pipeline.js'
import { parseModelReply } from '../lib/build-core.js'
import { newBuildMessages } from '../lib/new-build.js'

const reply = JSON.stringify({ title: 'Mobil', totalParts: 7, rencana: { ukuran: { panjang: 4.4, lebar: 1.9, tinggi: 1.4 } }, parts: [
  ['vars', { L: 4.4, W: 1.8, r: 0.34, az: 'L*0.3' }],
  [1, 'Bodi', 0, 'r+0.2', 0, 'W-0.3', 0.5, 'L', '#cd2c37'],
  ['pair', [2, 'Ban kiri depan', '-(W/2-0.12)', 'r', 'az', 'r*2', 0.24, 'r*2', '#1b1b1b', [0, 0, 90]]],
  ['pair', [2, 'Ban kiri belakang', '-(W/2-0.12)', 'r', '-az', 'r*2', 0.24, 'r*2', '#1b1b1b', [0, 0, 90]]],
  [3, 'Kap mesin', 0, 'r+0.55', 'L*0.34', 1.3, 0.2, 1.5, '#cd2c37', [0, -90, 0]],
  [19, 'Atap', 0, 1.36, -0.3, 1.4, 0.07, 1.6, '#cd2c37'],
] })

test('Build renders the AI design unchanged apart from grounding', async () => {
  const ai = parseModelReply(reply)
  const old = globalThis.fetch
  globalThis.fetch = async () => new Response(JSON.stringify(ai), { headers: { 'content-type': 'application/json' } })
  try {
    const { result } = await build({ brief: 'buat mobil merah', quality: 'Detail', signal: new AbortController().signal, report() {}, preview() {} })
    const shape = p => [p.diy, p.pos[0], p.pos[2], p.rot, p.scale]
    assert.deepEqual(result.parts.map(shape), ai.parts.map(shape))
  } finally { globalThis.fetch = old }
})

test('New builds use the parametric assembly prompt', () => {
  const [system, user] = newBuildMessages('buat robot', { quality: 'Detail' })
  assert.match(system.content, /PROGRAM RAKITAN/)
  assert.match(system.content, /maksimal 90 bagian/)
  assert.equal(user.content, 'buat robot')
})

test('Houses and cars are free AI builds, no template frame', () => {
  for (const prompt of ['buatkan rumah dua lantai atap biru', 'buat mobil sedan merah']) {
    const system = newBuildMessages(prompt, { quality: 'Detail' })[0].content
    assert.match(system, /PROGRAM RAKITAN/)
    assert.doesNotMatch(system, /\["house"/)
    assert.doesNotMatch(system, /\["car"/)
  }
  assert.throws(() => parseModelReply(JSON.stringify({ parts: [['house', { floors: 2 }]] })))
  assert.throws(() => parseModelReply(JSON.stringify({ parts: [['car', { paint: '#cd2c37' }]] })))
})
