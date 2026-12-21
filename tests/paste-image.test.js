import assert from 'node:assert/strict'
import test from 'node:test'
import { clipboardImageFile } from '../lib/clipboard-image.js'

const png = { type: 'image/png', name: 'image.png' }

test('paste gambar dari clipboard diambil sebagai file', () => {
  const data = {
    items: [
      { kind: 'string', type: 'text/html', getAsFile: () => null },
      { kind: 'file', type: 'image/png', getAsFile: () => png },
    ],
    files: [png],
  }
  assert.equal(clipboardImageFile(data), png)
})

test('paste teks biasa tidak dianggap gambar', () => {
  const data = {
    items: [{ kind: 'string', type: 'text/plain', getAsFile: () => null }],
    files: [],
  }
  assert.equal(clipboardImageFile(data), null)
  assert.equal(clipboardImageFile(null), null)
  assert.equal(clipboardImageFile({}), null)
})

test('file gambar di data.files tetap ketemu walau items kosong', () => {
  assert.equal(clipboardImageFile({ items: [], files: [{ type: 'text/plain' }, png] }), png)
})
