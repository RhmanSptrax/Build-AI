import { modelJson } from './model-json.js'
import { gridSpec } from './grid.js'
import { recipe, maxScale, unitSize } from './recipe.js'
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
  const units = DIY_CATALOG.map((v) => v + ' ' + unitSize(v).map((n) => +n.toFixed(2)).join('x')).join(', ')
  return `Kamu Build AI untuk game Uni. Susun model 3D HANYA dari 54 DIY ini (nama persis): ${DIY_CATALOG.join(', ')}.
Satuan meter, y ke atas, tanah y=0, pos = pusat bagian. Balas HANYA JSON valid bentuk:
{"title":"nama model","totalParts":1,"parts":[{"d":"Cube","l":"Lantai","p":[0,0.15,0],"s":[8,0.3,6],"c":"#ab947a","t":1,"n":"Fondasi"}]}
Kunci singkat wajib d=diy, l=label, p=pos, s=scale, r=rot (hilangkan jika nol), c=color, x=texture (hilangkan jika No texture), tm=tilingMode, tv=tilingValue, tx=tilingX, ty=tilingY, ox=offsetX, oy=offsetY (hilangkan semua tiling jika default), t=step, n=stepName. Tulis totalParts sebelum parts, sesuai jumlah komponen yang direncanakan. Contoh di atas hanya format.
s adalah pengali ukuran dasar DIY dalam meter. Ukuran dasar [lebar,tinggi,dalam] tiap DIY: ${units}. Jadi Cube s=[8,0.3,6] berarti 8x0.3x6 meter, Square board s=[2,1,2] berarti 2.1x0.1x2.1 meter. Hitung s = ukuran meter yang diinginkan dibagi ukuran dasar.
Warna c HANYA boleh dari palet Basic Uni ini, jangan karang hex lain: ${UNI_BASIC_PALETTE.join(' ')}
Tekstur x HANYA boleh dari panel Texture Uni ini, jangan karang nama lain: ${UNI_TEXTURE_NAMES.join(', ')}. Pakai tekstur yang cocok dengan bahan permukaan, misal Wood grain untuk kayu, Water untuk air, Red brick wall untuk bata. Kalau pakai tekstur, warna c jadi tint: pakai #ffffff kecuali memang mau mewarnai teksturnya. Tiling tekstur Uni: default tm Auto dan tv 2.00, hilangkan kunci tiling kalau default. Auto berarti pola berulang tv kali per 1 meter ukuran bagian (tv 0.10 pola sangat besar, tv 20 pola sangat kecil rapat; rentang 0.10-20.00), cocok untuk bahan berulang seperti bata, kayu, lantai, air. Stretch berarti tekstur ditarik mengikuti wajah bagian dengan tv pengulangan, pakai untuk motif tunggal yang harus memenuhi wajah seperti Eyeball, Wooden box, gradient, atau papan nama. Manual hanya kalau pengulangan X dan Y harus beda atau pola harus digeser: tx dan ty pengulangan per wajah (default 1.00, rentang 0.10-20.00), ox dan oy geseran pola (default 0.00, rentang -1.00 sampai 1.00). Jangan pakai Manual tanpa alasan.
Untuk komponen identik, tulis sekali. q opsional berisi hingga 23 posisi XYZ ABSOLUT tambahan, misal "p":[-1,1,0],"q":[[1,1,0]]. Jangan ulangi p. Gunakan nama netral untuk salinan. Hitung semua salinan dalam totalParts. Untuk pasangan simetris kiri kanan, tulis kedua sisi eksplisit dengan x berlawanan tanda dan label kiri atau kanan yang benar, atau pakai q dengan label netral.
Untuk model detail, sisihkan sekitar sepertiga komponen untuk detail kecil khas objek, misalnya kisi, mur pelek, garis panel, engsel atau lis. Tempel ke permukaan induk, ketebalan minimal 0.05, jangan saling menutupi. Prioritaskan ciri yang terlihat. Jangan menambah komponen sekadar mengejar target.
Aturan: FOKUS MODEL UTAMA SAJA. Jangan tambah pohon, jalan, tanah, sungai, lampu jalan, atau dekorasi lingkungan kalau user tidak memintanya secara eksplisit. Ikuti objek, gaya, warna per komponen, jumlah dan ukuran eksplisit pengguna. Untuk revisi, pertahankan spesifikasi sebelumnya kecuali yang diubah.
Rancang siluet dan proporsi dahulu, kemudian titik sambung dan detail khas yang terlihat dari beberapa sisi. Pilih DIY sesuai kontur: Round rectangle panel melengkung, Square board bidang datar, Wedge dan Corner wedge transisi miring, Quarter prism dan Semi tube lengkung sudut, Hemisphere dan Eighth ball sudut membulat, Tube Ring dan Cylinder roda dan pipa, Thin Arch dan Arched lengkung tipis, Cone frustum dan Square frustum penyempitan, Half U-shaped table ramp cekung berujung runcing dengan belakang tegak. Susun kontur dari panel kecil berlapis mengikuti siluet, bukan satu balok besar, Cube adalah pilihan terakhir, maksimal seperempat bagian. Untuk bangunan sertakan bukaan, kusen, ambang dan tepi atap sesuai gaya. Kendaraan perlu roda sejajar, kaca, lampu dan bumper jika sesuai jenisnya. Hindari detail berulang yang tidak relevan.
Depan +Z, kanan +X, kiri -X, belakang -Z. Label depan hanya untuk Z depan, belakang hanya Z belakang, kiri hanya X negatif, kanan hanya X positif. Rotasi XYZ derajat. Cylinder tegak sumbu Y, Square board tipis pada Y, Round rectangle tipis pada Z, Wedge sisi tinggi di -X, Corner wedge dan Quarter prism sisi tinggi di +X. Arch dan segitiga berprofil XY, kedalaman Z. Ring, Tube dan Circle bersumbu Y. Periksa alas menyentuh tanah, simetri kiri kanan, tidak ada permukaan bertumpuk atau detail terlepas.
Gunakan 4-10 tahap konstruksi berurutan dengan satu stepName deskriptif per tahap. Label tiap bagian dalam bahasa Indonesia dengan lokasi kiri/kanan/depan/belakang. Utamakan 30-75 bagian untuk model detail, maksimal 120, step berurutan dari fondasi sampai detail, bagian menempel tidak mengambang, scale masuk akal, warna hex. Jangan pakai nama di luar daftar.`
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

export function parseModelReply(text) {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('AI tidak mengembalikan JSON model.')
  const parsed = modelJson(text.slice(start, end + 1))
  const expanded = []
  const append = recipe(expandRow)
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
