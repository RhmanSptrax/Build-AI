import test from 'node:test'
import assert from 'node:assert/strict'
import { parseModelReply } from '../lib/build-core.js'
import { readProvider } from '../lib/live.js'

const row = (l, x) => `{"d":"Cube","l":"${l}","p":[${x},1,0],"s":[2,2,2],"c":"#ffffff","t":1,"n":"Dinding"}`

test('Keluaran terpotong batas provider diselamatkan, bukan dibuang', () => {
  const text = `{"title":"Rumah Tudor","totalParts":90,"parts":[${row('Dinding kiri', -2)},${row('Dinding kanan', 2)},{"d":"Wedge","l":"Atap","p":[0,4,`
  const result = parseModelReply(text)
  assert.equal(result.title, 'Rumah Tudor')
  assert.equal(result.parts.length, 2)
})

test('Satu DIY tersembunyi tidak membatalkan seluruh model', () => {
  const text = `{"title":"Rumah","totalParts":2,"parts":[${row('Dinding', 0)},{"d":"Light","l":"Lentera","p":[1,2,1],"s":[0.3,0.3,0.3],"t":2,"n":"Detail"}]}`
  const result = parseModelReply(text)
  assert.equal(result.parts.length, 1)
  assert.equal(result.parts[0].diy, 'Cube')
})

test('finish length dengan bagian lengkap tetap jadi hasil', async () => {
  const res = Response.json({
    choices: [{ finish_reason: 'length', message: { content: `{"title":"Rumah","parts":[${row('Dinding', 0)},` } }],
    usage: { completion_tokens: 8192 },
  })
  const result = await readProvider(res, () => {})
  assert.equal(result.parts.length, 1)
  assert.equal(result.usage.output, 8192)
})
