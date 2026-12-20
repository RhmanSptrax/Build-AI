import { validateParts } from '../lib/build-core.js'

// Each block owns its south/east road and intersection. All coordinates are
// relative to its centre so copies can share the exact same assembly guide.
export function city(prompt, quality) {
  const q = prompt.toLowerCase().replace(/[.!]/g, '').trim()
  if (
    !/\b(kota|city)\b/.test(q) ||
    q
      .replace(
        /\b(buatkan|bikin|buat|map|peta|full|kota|city|kecil|besar|detail|ultra|modern|lengkap|luas|yang|sangat|mini|ramai|padat)\b/g,
        '',
      )
      .trim()
  )
    return
  const n = /kecil|mini/.test(q) ? 3 : /full|besar|luas/.test(q) ? 10 : quality === 'Cepat' ? 4 : 6
  const templates = new Map(),
    parts = []
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 11,
        z = (j - (n - 1) / 2) * 11
      const center = Math.hypot(i - (n - 1) / 2, j - (n - 1) / 2)
      const kind =
        (i * 3 + j * 7) % 9 === 2
          ? 'Taman'
          : center < n * 0.28
            ? (i + j) % 2
              ? 'Menara'
              : 'Hotel'
            : ['Hunian', 'Ruko', 'Apartemen', 'Kantor'][(i + 3 * j) % 4]
      const start = parts.length + 1
      const first = templates.get(kind)
      const template = first?.rows || block(kind, quality)
      if (!first) templates.set(kind, { rows: template, start })
      for (const p of template) {
        const [a, b, c] = p.pos
        parts.push({
          ...p,
          id: parts.length + 1,
          step: 1,
          stepName: kind,
          module: kind + ' ' + start,
          pos: [a + x, b, c + z],
          ...(first ? { copyOf: first.start } : {}),
        })
      }
    }
  return { title: 'Peta kota · ' + n + ' × ' + n + ' blok', parts, source: 'lokal' }
}
function block(kind, quality) {
  const rows = []
  const dark = '#3c3c3c',
    white = '#ffffff',
    glass = '#2252a1',
    green = '#277b5e'
  const put = (label, pos, scale, color, diy = 'Cube', texture) =>
    rows.push({ label, pos, scale, color, diy, texture })
  put('Trotoar', [-1, 0.1, -1], [9, 0.2, 9], '#b7b7b7', 'Cube', 'Concrete')
  put('Jalan timur', [4.5, 0.06, 0], [2, 0.12, 11], dark)
  put('Jalan selatan', [-1, 0.06, 4.5], [9, 0.12, 2], dark)
  for (const v of [-4, -2, 0, 2]) {
    put('Marka timur', [4.5, 0.145, v], [0.06, 0.05, 1], white)
    put('Marka selatan', [v, 0.145, 4.5], [1, 0.05, 0.06], white)
  }
  if (kind === 'Taman') {
    put('Rumput', [-1, 0.25, -1], [8, 0.1, 8], green)
    put('Kolam', [-1, 0.36, -1], [3, 0.12, 3], glass, 'Cylinder', 'Water')
    put('Pilar air', [-1, 0.8, -1], [0.3, 0.76, 0.3], white, 'Cylinder')
    put('Baskom', [-1, 1.24, -1], [1.5, 0.15, 1.5], white, 'Cone frustum')
  } else {
    const floors = { Hunian: 1, Ruko: 2, Apartemen: 4, Kantor: 3, Hotel: 6, Menara: 8 }[kind]
    const wall = {
      Hunian: '#ffffff',
      Ruko: '#e2aa3b',
      Apartemen: '#e6e6e6',
      Kantor: '#bfdcdc',
      Hotel: '#b7b7b7',
      Menara: '#3c3c3c',
    }[kind]
    for (let f = 0; f < floors; f++) {
      const y = 0.2 + f * 2.5
      put('Lantai ' + (f + 1), [-1, y + 0.075, -1], [6.4, 0.15, 6.4], white)
      put('Dinding belakang', [-1, y + 1.325, -3.9], [6, 2.35, 0.2], wall)
      for (const s of [-1, 1]) {
        put('Dinding samping', [-1 + s * 2.9, y + 1.325, -1], [0.2, 2.35, 5.6], wall)
        put('Fasad', [-1 + s * 1.8, y + 1.325, 1.9], [2.4, 2.35, 0.2], wall)
        put('Jendela', [-1 + s * 1.8, y + 1.45, 2.04], [1.7, 1.25, 0.08], glass)
        if (quality !== 'Cepat') {
          put('Ambang', [-1 + s * 1.8, y + 0.77, 2.09], [1.88, 0.11, 0.18], white)
          put('Kusen', [-1 + s * 1.8, y + 1.45, 2.11], [0.07, 1.25, 0.06], white)
          for (const k of [-2.4, 0])
            put('Jendela samping', [-1 + s * 3.04, y + 1.45, k], [0.08, 1.25, 1.8], glass)
        }
        if (quality === 'Ultra')
          put('Jendela belakang', [-1 + s * 1.3, y + 1.45, -4.04], [1.6, 1.25, 0.08], glass)
      }
      put(f ? 'Kaca tengah' : 'Pintu', [-1, y + 1.325, 1.9], [1.2, 2.35, 0.12], f ? glass : dark)
    }
    const top = 0.2 + floors * 2.5
    put('Atap', [-1, top + 0.1, -1], [6.5, 0.2, 6.5], dark)
    if (floors === 1) put('Atap limas', [-1, top + 1, -1], [6.4, 1.6, 6.4], '#cd2c37', 'Pyramid')
    else put('Rumah lift', [-2, top + 0.7, -2], [2, 1, 2], white)
  }
  for (const a of kind === 'Taman' ? [-4, 2] : [-4.65, 2.65])
    for (const c of kind === 'Taman' ? [-4, 2] : [2.7]) {
      const y = kind === 'Taman' ? 0.3 : 0.2
      put('Batang', [a, y + 0.65, c], [0.18, 1.3, 0.18], '#7d2a26', 'Cylinder')
      put('Tajuk', [a, y + 1.82, c], [1.05, 1.3, 1.05], green, 'Sphere')
    }
  return validateParts(rows)
}

// Recheck copies after any manual edit. A changed block must never be
// represented as an identical copy of its former master.
export function copyGroups(parts) {
  const groups = new Map(),
    copies = new Map()
  for (const p of parts)
    if (p.module) {
      if (!groups.has(p.module)) groups.set(p.module, [])
      groups.get(p.module).push(p)
    }
  for (const group of groups.values()) {
    const p = group[0],
      base = parts[p.copyOf - 1]
    if (!base || groups.get(base.module)?.length !== group.length) continue
    const delta = p.pos.map((v, k) => v - base.pos[k])
    if (
      group.every((r, i) => {
        const b = parts[base.id - 1 + i]
        return (
          b &&
          !r.locked &&
          r.copyOf === base.id &&
          r.pos.every((v, k) => Math.abs(v - b.pos[k] - delta[k]) < 1e-6) &&
          [
            'diy',
            'scale',
            'rot',
            'color',
            'textureSlug',
            'tilingMode',
            'tilingValue',
            'tilingX',
            'tilingY',
            'offsetX',
            'offsetY',
          ].every((k) => String(r[k]) === String(b[k]))
        )
      })
    )
      copies.set(p.id, { base: base.id, end: p.id + group.length - 1, delta })
  }
  return copies
}
