import { DIY_CATALOG, DIY_SET } from './diy-catalog.js'

// Part: { diy, label, pos:[x,y,z], scale:[x,y,z], rot:[x,y,z] derajat,
//         color, step, stepName } — satuan meter, y = tinggi pusat dari tanah.
// Validasi ini jalan di backend DAN frontend: bagian dengan nama DIY di
// luar 54 katalog dibuang, angka di-clamp, jadi model tidak bisa
// mengarang bentuk di luar DIY Uni.
export function validateParts(raw) {
  if (!Array.isArray(raw)) return null
  const parts = []
  raw.slice(0, 300).forEach((r, i) => {
    if (!r || !DIY_SET.has(r.diy)) return
    const num = (v, d) => Array.isArray(v) && v.length === 3 && v.every(x => isFinite(+x)) ? v.map(Number) : d
    parts.push({
      id: i + 1, diy: r.diy, label: String(r.label || r.diy).slice(0, 60),
      pos: num(r.pos, [0, 0.5, 0]).map(v => Math.min(60, Math.max(-60, v))),
      scale: num(r.scale, [1, 1, 1]).map(v => Math.min(30, Math.max(0.05, Math.abs(v)))),
      rot: num(r.rot, [0, 0, 0]).map(v => Math.min(360, Math.max(-360, v))),
      color: /^#[0-9a-f]{6}$/i.test(r.color || '') ? r.color : '#ffffff',
      step: Math.max(1, Math.min(12, parseInt(r.step) || 1)),
      stepName: String(r.stepName || 'Tahap ' + (parseInt(r.step) || 1)).slice(0, 60),
    })
  })
  // id rapat ulang sesudah bagian tidak valid dibuang
  parts.forEach((p, i) => { p.id = i + 1 })
  return parts.length ? parts : null
}

export function buildSystemPrompt() {
  return `Kamu Build AI untuk game Uni. Susun model 3D HANYA dari 54 DIY ini (nama persis): ${DIY_CATALOG.join(', ')}.
Satuan meter, y ke atas, tanah y=0, pos = pusat bagian. Balas HANYA JSON valid bentuk:
{"title":"nama model","parts":[{"diy":"Cube","label":"Lantai","pos":[0,0.15,0],"scale":[8,0.3,6],"rot":[0,0,0],"color":"#b08968","step":1,"stepName":"Fondasi"}]}
Aturan: FOKUS MODEL UTAMA SAJA. Jangan tambah pohon, jalan, tanah, sungai, lampu jalan, atau dekorasi lingkungan kalau user tidak memintanya secara eksplisit. 20-160 bagian, step berurutan dari fondasi sampai detail, bagian menempel tidak mengambang, scale masuk akal, warna hex. Jangan pakai nama di luar daftar.`
}

export function parseModelReply(text) {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('AI tidak mengembalikan JSON model.')
  const parsed = JSON.parse(text.slice(start, end + 1))
  const parts = validateParts(parsed.parts)
  if (!parts) throw new Error('AI tidak mengembalikan bagian DIY yang valid.')
  return { title: String(parsed.title || 'Model AI').slice(0, 60), parts }
}
