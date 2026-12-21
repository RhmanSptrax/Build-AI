import {validKey,validJoint} from './joints.js'
import { contour } from './contours.js'
import { isProfile, profileRows } from './profiles.js'
import { spanTransform, thinBox } from './placement.js'
import { curvedPanels, outlinePanels } from './curve.js'
import { modelJson } from './model-json.js'
import { recipe, maxScale, diyScale } from './recipe.js'
import { DIY_DISPLAY_CATALOG as DIY_CATALOG, DIY_SET, DIY_HIDDEN } from './diy-catalog.js'
import { snapColor } from './palette.js'
import { textureByName } from './textures.js'
import { normalizeTiling } from './tiling.js'

// Part: { diy, label, pos:[x,y,z], scale:[x,y,z], rot:[x,y,z] derajat,
//         color, step, stepName } — satuan meter, y = tinggi pusat dari tanah.
// Validasi ini jalan di backend DAN frontend: bagian dengan nama DIY di
// luar 54 katalog dibuang, angka di-clamp, jadi model tidak bisa
// mengarang bentuk di luar DIY Uni.
export function validateParts(raw, {legacy=false}={}) {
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
    if ((!legacy && DIY_HIDDEN.includes(r.diy)) || !DIY_SET.has(r.diy)) return
    const num = (v, d) =>
      Array.isArray(v) && v.length === 3 && v.every((x) => isFinite(+x)) ? v.map(Number) : d
    const texture = textureByName(r.texture, r.textureSlug) || textureByName('No texture')
    parts.push({
      ...(validKey(r.nodeKey)?{nodeKey:r.nodeKey}:{}),
      ...(validJoint(r.joint)?{joint:r.joint}:{}),
      ...(r.locked === true ? { locked: true } : {}),
      id: i + 1,
      diy: r.diy,
      label: String(r.label || r.diy).slice(0, 60),
      pos: num(r.pos, [0, 0.5, 0]).map((v) => Math.min(60, Math.max(-60, v))),
      scale: num(r.scale, [1, 1, 1]).map((v, axis) => Math.min(maxScale(r.diy, axis), Math.max(0.05, Math.abs(v)))),
      rot: num(r.rot, [0, 0, 0]).map((v) => Math.abs(v) <= 360 ? v : v % 360),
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
  // Prompt sistem awal (commit a82add2): ramping, satu panggilan,
  // format baris objek bernama d/l/p/s/c/t/n, siluet dulu. Jangan
  // ditambah katalog warna/tekstur/resep subjek ke sini — prompt
  // gemuk terbukti bikin susunan DeepSeek berantakan. Warna tetap
  // di-snap ke palet Basic Uni oleh validateParts.
  return `Kamu Build AI untuk game Uni. Susun model 3D HANYA dari DIY ini (nama persis): ${DIY_CATALOG.join(', ')}.
Satuan meter, y ke atas, tanah y=0, pos = pusat bagian. Balas HANYA JSON valid bentuk:
{"title":"nama model","totalParts":1,"parts":[{"d":"Cube","l":"Lantai","p":[0,0.15,0],"s":[8,0.3,6],"c":"#b08968","t":1,"n":"Fondasi"}]}
Kunci singkat wajib d=diy, l=label, p=pos, s=scale, r=rot (hilangkan jika nol), c=color, t=step, n=stepName. Tulis totalParts sebelum parts, sesuai jumlah komponen yang direncanakan. Contoh di atas hanya format.
Untuk komponen identik, tulis sekali. q opsional berisi hingga 23 posisi XYZ ABSOLUT tambahan, misal "p":[-1,1,0],"q":[[1,1,0]]. Jangan ulangi p. Gunakan nama netral untuk salinan. Hitung semua salinan dalam totalParts.
Untuk model detail, sisihkan sekitar sepertiga komponen untuk detail kecil khas objek, misalnya kisi, mur pelek, garis panel, engsel atau lis. Tempel ke permukaan induk, ketebalan minimal 0.05, jangan saling menutupi. Prioritaskan ciri yang terlihat. Jangan menambah komponen sekadar mengejar target.
Aturan: FOKUS MODEL UTAMA SAJA. Jangan tambah pohon, jalan, tanah, sungai, lampu jalan, atau dekorasi lingkungan kalau user tidak memintanya secara eksplisit. Ikuti objek, gaya, warna per komponen, jumlah dan ukuran eksplisit pengguna. Untuk revisi, pertahankan spesifikasi sebelumnya kecuali yang diubah.
Rancang siluet dan proporsi dahulu, kemudian titik sambung dan detail khas yang terlihat dari beberapa sisi. Untuk bangunan sertakan bukaan, kusen, ambang dan tepi atap sesuai gaya. Kendaraan perlu roda sejajar, kaca, lampu dan bumper jika sesuai jenisnya. Hindari detail berulang yang tidak relevan.
Depan +Z, kanan +X. Rotasi XYZ derajat. Cube berdimensi 1x1x1, Cylinder tegak sumbu Y, Square board 1x0.1x1, Wedge sisi tinggi di -X. Periksa alas menyentuh tanah, simetri, tidak ada permukaan bertumpuk atau detail terlepas.
Gunakan 4–10 tahap konstruksi berurutan dengan satu stepName deskriptif per tahap. Label tiap bagian dalam bahasa Indonesia dengan lokasi kiri/kanan/depan/belakang. Utamakan 30–75 bagian untuk model detail, lebih sedikit untuk objek sederhana, maksimal 120, step berurutan dari fondasi sampai detail, bagian menempel tidak mengambang, scale masuk akal, warna hex. Jangan pakai nama di luar daftar.`
}

// q lists extra absolute positions of identical parts. Expand only provider
// output so stored models, edits and continuations cannot duplicate parts.
export function expandRow(row) {
  if(row?.orbit || row?.sweep) return contour(row).flatMap(expandRow)
  if (isProfile(row)) return profileRows(row).flatMap(expandRow)
  // Only provider rows use physical dimensions. Keep legacy s and stored
  // scale as multipliers, including when continuing an old draft.
  if (row?.size !== undefined) {
    const diy = row.diy || row.d
    const vector = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite)
    if (!DIY_SET.has(diy) || !vector(row.size) || row.size.some(v => v <= 0)) return []
    if (row.outline !== undefined) return outlinePanels(row).flatMap(expandRow)
    if (row.curve !== undefined) return curvedPanels(row).flatMap(expandRow)
    const size = [...row.size]
    if (row.ends !== undefined) {
      if (!Array.isArray(row.ends) || row.ends.length !== 2 ||
          !row.ends.every(v => vector(v) && v.every(n => Math.abs(n) <= 60))) return []
      const [start, end] = row.ends
      const [dx, dy, dz] = end.map((v, i) => v - start[i])
      size[0] = Math.hypot(dx, dy, dz)
      if (size[0] < .05 || size[0] > 30) return []
      const pos = start.map((v, i) => (v + end[i]) / 2)
      let rot = [0, -Math.atan2(dz, dx), Math.atan2(dy, Math.hypot(dx, dz))]
        .map(v => +(v * 180 / Math.PI).toFixed(6))
      // A narrow strut can specify its longitudinal placeholder in Y.
      // Never infer this from a broad panel or override an explicit axis.
      const uprightRod = diy === 'Cube' && row.size[1] === 1 && row.size[0] <= .2 && row.size[2] <= .2 &&
        /tiang|pilar|pylon|strut|suspensi|batang|penyangga|support|rod\b/i.test(row.l || row.label || '')
      const along = row.along ?? (uprightRod || /Cylinder|Tube|Frustum|Cone|Circle/i.test(diy) ? 'y' : 'x')
      if (along !== 'x') {
        const span = spanTransform(start, end, along)
        if (!span) return []
        size[0] = row.size[0]
        size[span.index] = span.length
        rot = span.rotation
      }
      row = { ...row, p: pos, pos, r: rot, rot, q: undefined }
    }
    const board = (diy === 'Cube' || diy === 'Square board') && thinBox(row, size)
    if (board) row = board
    const scale = diyScale(row.diy || row.d, board ? board.size : size)
    row = { ...row, s: scale, scale }
  }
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

// Provider bisa memotong keluaran di tengah JSON (terbukti 8.192
// token walau diminta 32.768). Baris bagian yang sudah lengkap
// diselamatkan, bukan dibuang semua.
function salvageRows(text) {
  const at = text.search(/"parts"\s*:\s*\[/)
  if (at < 0) return []
  const rows = []
  let depth = 0, start = -1, quoted = false, escape = false
  for (let i = text.indexOf('[', at) + 1; i < text.length; i++) {
    const c = text[i]
    if (escape) { escape = false; continue }
    if (quoted && c === '\\') { escape = true; continue }
    if (c === '"') { quoted = !quoted; continue }
    if (quoted) continue
    if (c === '{' && depth++ === 0) start = i
    else if (c === '[') depth++
    else if (c === '}' && --depth === 0 && start >= 0) {
      try {
        const row = modelJson(text.slice(start, i + 1))
        if (row && (row.d || row.diy)) rows.push(row)
      } catch {}
      start = -1
    } else if (c === ']') {
      if (depth === 0) break
      depth--
    }
  }
  return rows
}

export function parseModelReply(text) {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  let parsed = null
  if (start >= 0 && end > start) {
    try { parsed = modelJson(text.slice(start, end + 1)) } catch {}
  }
  // DIY tersembunyi dibuang validateParts, bukan membatalkan model.
  const rows = Array.isArray(parsed?.parts) ? parsed.parts : salvageRows(text)
  // Baris polos sistem awal lewat apa adanya; recipe hanya menjaga
  // kompatibilitas draf/program lama, prompt tidak mengajarkannya.
  const expanded = []
  const append = recipe(expandRow)
  for (const [i, row] of rows.slice(0, 1200).entries()) {
    expanded.push(...append(row, i === rows.length - 1 ? parsed?.totalParts : undefined))
    if (expanded.length >= 300) break
  }
  const parts = validateParts(expanded)
  if (!parts) throw new Error('AI tidak mengembalikan bagian DIY yang valid.')
  const title = parsed?.title || /"title"\s*:\s*"([^"]{1,60})"/.exec(text)?.[1]
  return { title: String(title || 'Model AI').slice(0, 60), parts }
}

// Rakit ulang program lengkap hasil perbaikan akar saat tinjauan.
export function expandProgram(rows){
  if(!Array.isArray(rows)||!rows.length) return null
  const expanded=[]; const append=recipe(expandRow)
  for(const row of rows.slice(0,1200)){ expanded.push(...append(row)); if(expanded.length>=300)break }
  return validateParts(expanded)
}
