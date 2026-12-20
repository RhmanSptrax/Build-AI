import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { UNI_TEXTURES, UNI_TEXTURE_NAMES } from '../lib/textures.js'
import { validateParts, buildSystemPrompt, parseModelReply } from '../lib/build-core.js'

test('95 tekstur Uni urut panel, tiling kosong', () => {
  assert.equal(UNI_TEXTURES.length, 95)
  assert.equal(UNI_TEXTURES[0].name, 'No texture')
  assert.equal(UNI_TEXTURES.at(-1).name, 'Fossil')
  assert.ok(UNI_TEXTURE_NAMES.includes('Macadam'))
  assert.ok(UNI_TEXTURE_NAMES.includes('Magma'))
  assert.equal(UNI_TEXTURE_NAMES.filter(n => n === 'Concrete').length, 2)
  assert.equal(UNI_TEXTURE_NAMES.filter(n => n === 'Stone').length, 2)
  for (const t of UNI_TEXTURES) {
    assert.equal(t.tilingMode, null)
    assert.equal(t.tilingValue, null)
    assert.ok(fs.existsSync(new URL('../public/' + t.file, import.meta.url)), t.file)
  }
  assert.equal(new Set(UNI_TEXTURES.map(t => t.slug)).size, 95)
})

test('validateParts menerima tekstur panel, menolak karangan', () => {
  const [a] = validateParts([{ diy: 'Cube', texture: 'Wood grain' }])
  assert.equal(a.texture, 'Wood grain')
  assert.equal(a.tilingMode, null)
  assert.equal(a.tilingValue, null)
  const [b] = validateParts([{ diy: 'Cube', texture: 'Tekstur Karangan' }])
  assert.equal(b.texture, 'No texture')
  const model = parseModelReply('{"title":"x","parts":[{"d":"Cube","l":"Air","p":[0,0.5,0],"s":[2,1,2],"c":"#ffffff","x":"Water","t":1,"n":"Kolam"}]}')
  assert.equal(model.parts[0].texture, 'Water')
})

test('prompt memuat daftar tekstur dan larangan tiling', () => {
  const prompt = buildSystemPrompt()
  assert.ok(prompt.includes('Red brick wall-window'))
  assert.ok(prompt.includes('Jangan isi tilingMode/tilingValue'))
})
