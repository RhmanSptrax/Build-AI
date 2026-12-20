import { modelJson } from './model-json.js'
import { gridSpec } from './grid.js'
import { recipe, recipeHelp, maxScale } from './recipe.js'
import { DIY_CATALOG, DIY_SET } from './diy-catalog.js'
import { UNI_BASIC_PALETTE, snapColor } from './palette.js'
import { UNI_TEXTURE_NAMES, textureByName } from './textures.js'
import { normalizeTiling } from './tiling.js'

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
    if (!r.diy && r.d)
      r = {
        diy: r.d,
        label: r.l,
        pos: r.p,
        scale: r.s,
        rot: r.r,
        color: r.c,
        texture: r.x,
        textureSlug: r.textureSlug,
        tm: r.tm,
        tv: r.tv,
        tx: r.tx,
        ty: r.ty,
        ox: r.ox,
        oy: r.oy,
        step: r.t,
        stepName: r.n,
      }
    if (!DIY_SET.has(r.diy)) return
    const num = (v, d) =>
      Array.isArray(v) && v.length === 3 && v.every((x) => isFinite(+x)) ? v.map(Number) : d
    const texture = textureByName(r.texture, r.textureSlug) || textureByName('No texture')
    parts.push({
      ...(r.locked === true ? { locked: true } : {}),
      id: i + 1,
      diy: r.diy,
      label: String(r.label || r.diy).slice(0, 60),
      pos: num(r.pos, [0, 0.5, 0]).map((v) => Math.min(60, Math.max(-60, v))),
      scale: num(r.scale, [1, 1, 1]).map((v, axis) => Math.min(maxScale(r.diy, axis), Math.max(0.05, Math.abs(v)))),
      rot: num(r.rot, [0, 0, 0]).map((v) => Math.min(360, Math.max(-360, v))),
      // Hanya warna palet Basic Uni; warna lain digeser ke yang terdekat.
      color: snapColor(r.color),
      // Tekstur hanya dari panel Texture Uni; nama lain jadi No texture.
      // Tiling default Uni Auto + Tiling Value 2.00 (lib/tiling.js).
      texture: texture.name,
      textureSlug: texture.slug,
      ...normalizeTiling(r),
      step: Math.max(1, Math.min(12, parseInt(r.step) || 1)),
      stepName: String(r.stepName || 'Tahap ' + (parseInt(r.step) || 1)).slice(0, 60),
    })
  })
  parts.sort((a, b) => a.step - b.step)
  parts.forEach((p, i) => {
    p.id = i + 1
  })
  return parts.length ? parts : null
}

export function buildSystemPrompt() {
  return `Kamu Build AI untuk game Uni. Susun model 3D HANYA dari 54 DIY ini (nama persis): ${DIY_CATALOG.map((v, i) => i + 1 + ':' + v).join(', ')}.
Satuan meter, y ke atas, tanah y=0, pos = pusat bagian.
${recipeHelp}
Warna c HANYA boleh dari palet Basic Uni ini, jangan karang hex lain: ${UNI_BASIC_PALETTE.map((v, i) => i + 1 + ':' + v).join(' ')}
Tekstur x HANYA boleh dari panel Texture Uni ini, jangan karang nama lain: ${UNI_TEXTURE_NAMES.map((v, i) => i + 1 + ':' + v).join(', ')}. Pakai tekstur yang cocok dengan bahan permukaan, misal Wood grain untuk kayu, Water untuk air, Red brick wall untuk bata. Kalau pakai tekstur, warna c jadi tint: pakai #ffffff kecuali memang mau mewarnai teksturnya. Tiling tekstur Uni: default tm Auto dan tv 2.00, hilangkan kunci tiling kalau default. Auto berarti pola berulang tv kali per 1 meter ukuran bagian (tv 0.10 pola sangat besar, tv 20 pola sangat kecil rapat; rentang 0.10-20.00), cocok untuk bahan berulang seperti bata, kayu, lantai, air. Stretch berarti tekstur ditarik mengikuti wajah bagian dengan tv pengulangan, pakai untuk motif tunggal yang harus memenuhi wajah seperti Eyeball, Wooden box, gradient, atau papan nama. Manual hanya kalau pengulangan X dan Y harus beda atau pola harus digeser: tx dan ty pengulangan per wajah (default 1.00, rentang 0.10-20.00), ox dan oy geseran pola (default 0.00, rentang -1.00 sampai 1.00). Turunkan tv untuk permukaan besar supaya pola tidak terlalu rapat, naikkan untuk detail kecil. Jangan pakai Manual tanpa alasan.
Rancang siluet dulu. Pilih DIY berdasarkan kontur setiap komponen. Gunakan Round rectangle, Hemisphere, Wedge, Corner wedge, Cone frustum, Tube, Ring dan Thin Arch sesuai bentuk, bukan tumpukan Cube. Pasang dari tanah ke atas, setiap bagian wajib menyentuh penopang sebelumnya. Untuk rumah, buat lantai, dinding bersegmen dengan bukaan, sekat ruang dan akses pintu, baru atap. Jangan isi interior dengan balok padat. Kendaraan perlu simetri roda, ban menyentuh tanah, kabin dan kaca terpisah, panel miring mengikuti siluet acuan. Untuk properti game, tonjolkan profil melengkung dengan kombinasi DIY yang sesuai.
Untuk model detail, sisihkan sekitar sepertiga komponen untuk detail kecil khas objek, misalnya kisi, mur pelek, garis panel, engsel atau lis. Tempel ke permukaan induk, ketebalan minimal 0.05, jangan saling menutupi. Prioritaskan ciri yang terlihat. Jangan menambah komponen sekadar mengejar target.
Depan +Z, kanan +X. Rotasi XYZ derajat. Cylinder tegak sumbu Y, Square board tipis pada Y, Round rectangle tipis pada Z, Wedge sisi tinggi di -X, Corner wedge dan Quarter prism di +X. Arch dan segitiga berprofil XY, kedalaman Z. Ring, Tube dan Circle bersumbu Y. Batasi dimensi lokal hingga 30 m. Untuk setiap sambungan hitung pusat dari tepi penopang ditambah setengah ukuran setelah rotasi. Rotasi 90 derajat pada Z menukar lebar dan tinggi. Atap simetris harus bertemu tepat di bubungan. Periksa alas menyentuh tanah, simetri, tidak ada permukaan bertumpuk atau detail terlepas.
Gunakan 4–10 tahap konstruksi berurutan dengan satu stepName deskriptif per tahap. Label tiap bagian dalam bahasa Indonesia dengan lokasi kiri/kanan/depan/belakang. Utamakan 30–75 bagian untuk model detail, lebih sedikit untuk objek sederhana, maksimal 120, tahap berurutan dari fondasi sampai detail, bagian menempel tidak mengambang, scale masuk akal, warna dari katalog. Jangan pakai nama di luar daftar.`
}

// q lists extra absolute positions of identical parts. Expand only provider
// output so stored models, edits and continuations cannot duplicate parts.
export function expandRow(row) {
  const base = validateParts([row])?.[0]
  if (!base) return []
  const parts = [base]
  if (!Array.isArray(row.q)) return parts
  const seen = new Set([base.pos.join(',')])
  for (const pos of row.q.slice(0, 23)) {
    if (!Array.isArray(pos) || pos.length !== 3 || !pos.every((x) => Number.isFinite(x) && Math.abs(x) <= 60))
      continue
    const key = pos.join(',')
    if (seen.has(key)) continue
    seen.add(key)
    parts.push({ ...base, pos, label: base.label.slice(0, 54) + ' ' + (parts.length + 1) })
  }
  return parts
}

export function parseModelReply(text, quality) {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('AI tidak mengembalikan JSON model.')
  const parsed = modelJson(text.slice(start, end + 1))
  const expanded = []
  const append = recipe(expandRow, 300, quality)
  if (Array.isArray(parsed.parts))
    for (const [i, row] of parsed.parts.slice(0, 1200).entries()) {
      expanded.push(...append(row, i === parsed.parts.length - 1 ? parsed.totalParts : undefined))
      if (expanded.length >= 300) break
    }
  const parts = validateParts(expanded)
  if (!parts) throw new Error('AI tidak mengembalikan bagian DIY yang valid.')
  const grid = gridSpec(parsed.grid)
  return { ...(grid ? { grid } : {}), title: String(parsed.title || 'Model AI').slice(0, 60), parts }
}
