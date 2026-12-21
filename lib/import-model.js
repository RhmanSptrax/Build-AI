import { expandRow, validateParts } from './build-core.js'
import { recipe } from './recipe.js'

// Impor model JSON dari file pengguna. Format yang diterima:
// 1. Hasil Ekspor JSON Build AI: { title, brief, parts: [...] }
// 2. Model rakitan workspace:    { title, totalParts, note, parts: [...] }
// 3. Array bagian langsung:      [ { diy, label, pos, scale, rot, ... }, ... ]
// 4. Bungkus umum:               { model: {...} } / { result: {...} } / { data: {...} }
// 5. Baris ringkas AI:           { parts: [{ d, l, p, size, c, t, n }, ...] }
// Bagian tersimpan memakai scale pengali DIY; baris AI memakai size meter
// dan dikonversi lewat expandRow/recipe yang sama dengan hasil generate.
export const MAX_IMPORT_BYTES = 10_000_000
export const MAX_IMPORT_PARTS = 20_000

function isAiRow(row) {
  return (
    Array.isArray(row) ||
    (row && typeof row === 'object' &&
      (row.size !== undefined || Array.isArray(row.q) || row.mirror !== undefined ||
        row.ends !== undefined || row.outline !== undefined || row.curve !== undefined ||
        row.orbit !== undefined || row.sweep !== undefined))
  )
}

// Pulihkan daftar bagian tersimpan (riwayat lokal + impor) menjadi bagian
// tervalidasi. DIY tersembunyi lama tetap diterima (legacy), nama DIY di
// luar katalog 54 ditolak dengan menyebut bagiannya, bukan diam-diam dibuang.
export function restoreParts(rows) {
  if (!Array.isArray(rows) || !rows.length || rows.length > MAX_IMPORT_PARTS)
    throw Error('Jumlah bagian di file JSON tidak valid.')
  const append = recipe(expandRow)
  const parts = []
  const firstIdOfRow = new Map()
  rows.forEach((row, i) => {
    firstIdOfRow.set(i + 1, parts.length + 1)
    if (isAiRow(row)) {
      const expanded = append(row)
      if (!expanded.length)
        throw Error('Bagian ke-' + (i + 1) + ' di file JSON tidak valid atau DIY-nya tidak terdaftar.')
      for (const part of expanded) parts.push({ ...part })
      return
    }
    const part = validateParts([row], { legacy: true })?.[0]
    if (!part) {
      const name = row?.diy || row?.d
      throw Error(
        name
          ? 'Bagian ke-' + (i + 1) + ' memakai DIY yang tidak terdaftar: ' + String(name).slice(0, 60) + '.'
          : 'Bagian ke-' + (i + 1) + ' di file JSON tidak punya nama DIY.',
      )
    }
    parts.push({
      ...part,
      uid: Number.isSafeInteger(row.uid) && row.uid > 0 ? row.uid : parts.length + 1,
      ...(typeof row.module === 'string' ? { module: row.module.slice(0, 50) } : {}),
      _anchor: Number.isInteger(row.anchor) ? row.anchor : null,
      _copyOf: Number.isInteger(row.copyOf) ? row.copyOf : null,
    })
  })
  if (parts.length > MAX_IMPORT_PARTS) throw Error('Jumlah bagian di file JSON terlalu banyak.')
  return parts.map((part, i) => {
    const { _anchor, _copyOf, ...rest } = part
    const anchor = _anchor != null ? firstIdOfRow.get(_anchor) : null
    const copyOf = _copyOf != null ? firstIdOfRow.get(_copyOf) : null
    return {
      ...rest,
      id: i + 1,
      uid: Number.isSafeInteger(rest.uid) && rest.uid > 0 ? rest.uid : i + 1,
      ...(anchor && anchor !== i + 1 ? { anchor } : {}),
      ...(copyOf && copyOf <= i ? { copyOf } : {}),
    }
  })
}

function unwrap(data) {
  if (Array.isArray(data)) return { parts: data }
  if (!data || typeof data !== 'object') return null
  if (Array.isArray(data.parts)) return data
  for (const key of ['model', 'result', 'data']) {
    const inner = data[key]
    if (inner && typeof inner === 'object' && Array.isArray(inner.parts))
      return { title: data.title, brief: data.brief, ...inner }
  }
  return null
}

function titleFromFileName(fileName) {
  const base = String(fileName || '').split(/[\\/]/).pop().replace(/\.json$/i, '').trim()
  return base ? base.slice(0, 100) : 'Model impor'
}

export function parseImportedModel(data, fileName = '') {
  const model = unwrap(data)
  if (!model)
    throw Error('File JSON tidak berisi daftar bagian model (parts). Ekspor JSON dari Build AI atau file model DIY bisa diimpor.')
  const title = String(model.title || model.name || titleFromFileName(fileName)).slice(0, 100)
  return {
    title,
    brief: String(model.brief || model.note || model.description || title).slice(0, 500),
    parts: restoreParts(model.parts),
    source: 'manual',
  }
}

export function parseImportedJsonText(text, fileName = '') {
  let data
  try {
    data = JSON.parse(String(text).replace(/^\uFEFF/, ''))
  } catch {
    throw Error('File bukan JSON yang valid. Periksa isi filenya lalu coba lagi.')
  }
  return parseImportedModel(data, fileName)
}
