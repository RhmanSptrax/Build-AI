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
    if (!r) return
    if (!r.diy && r.d) r={diy:r.d,label:r.l,pos:r.p,scale:r.s,rot:r.r,color:r.c,step:r.t,stepName:r.n}
    if (!DIY_SET.has(r.diy)) return
    const num = (v, d) => Array.isArray(v) && v.length === 3 && v.every(x => isFinite(+x)) ? v.map(Number) : d
    parts.push({
      id: i + 1, diy: r.diy, label: String(r.label || r.diy).slice(0, 60),
      pos: num(r.pos, [0, 0.5, 0]).map(v => Math.min(60, Math.max(-60, v))),
      scale: num(r.scale, [1, 1, 1]).map(v => Math.min(30, Math.max(0.05, Math.abs(v)))),
      rot: num(r.rot, [0, 0, 0]).map(v => Math.min(360, Math.max(-360, v))),
      color: typeof r.color==='string' && /^#[0-9a-f]{6}$/i.test(r.color || '') ? r.color : '#ffffff',
      step: Math.max(1, Math.min(12, parseInt(r.step) || 1)),
      stepName: String(r.stepName || 'Tahap ' + (parseInt(r.step) || 1)).slice(0, 60),
    })
  })
  parts.sort((a, b) => a.step - b.step)
  parts.forEach((p, i) => { p.id = i + 1 })
  return parts.length ? parts : null
}

export function buildSystemPrompt() {
  return `Kamu Build AI untuk game Uni. Susun model 3D HANYA dari 54 DIY ini (nama persis): ${DIY_CATALOG.join(', ')}.
Satuan meter, y ke atas, tanah y=0, pos = pusat bagian. Balas HANYA JSON valid bentuk:
{"title":"nama model","totalParts":1,"parts":[{"d":"Cube","l":"Lantai","p":[0,0.15,0],"s":[8,0.3,6],"c":"#b08968","t":1,"n":"Fondasi"}]}
Kunci singkat wajib d=diy, l=label, p=pos, s=scale, r=rot (hilangkan jika nol), c=color, t=step, n=stepName. Tulis totalParts sebelum parts, sesuai jumlah komponen yang direncanakan. Contoh di atas hanya format.
Aturan: FOKUS MODEL UTAMA SAJA. Jangan tambah pohon, jalan, tanah, sungai, lampu jalan, atau dekorasi lingkungan kalau user tidak memintanya secara eksplisit. Ikuti objek, gaya, warna per komponen, jumlah dan ukuran eksplisit pengguna. Untuk revisi, pertahankan spesifikasi sebelumnya kecuali yang diubah.
Rancang siluet dan proporsi dahulu, kemudian titik sambung dan detail khas yang terlihat dari beberapa sisi. Untuk bangunan sertakan bukaan, kusen, ambang dan tepi atap sesuai gaya. Kendaraan perlu roda sejajar, kaca, lampu dan bumper jika sesuai jenisnya. Hindari detail berulang yang tidak relevan.
Depan +Z, kanan +X. Rotasi XYZ derajat. Cube berdimensi 1x1x1, Cylinder tegak sumbu Y, Square board 1x0.1x1, Wedge sisi tinggi di -X. Periksa alas menyentuh tanah, simetri, tidak ada permukaan bertumpuk atau detail terlepas.
Gunakan 4–10 tahap konstruksi berurutan dengan satu stepName deskriptif per tahap. Label tiap bagian dalam bahasa Indonesia dengan lokasi kiri/kanan/depan/belakang. Utamakan 30–75 bagian untuk model detail, lebih sedikit untuk objek sederhana, maksimal 120, step berurutan dari fondasi sampai detail, bagian menempel tidak mengambang, scale masuk akal, warna hex. Jangan pakai nama di luar daftar.`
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
