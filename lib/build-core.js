import {validKey,validJoint} from './joints.js'
import { contour } from './contours.js'
import { isProfile, profileRows } from './profiles.js'
import { spanTransform, thinBox } from './placement.js'
import { curvedPanels, outlinePanels } from './curve.js'
import { modelJson } from './model-json.js'
import { gridSpec } from './grid.js'
import { recipe, maxScale, diyScale } from './recipe.js'
import { DIY_CATALOG, DIY_SET } from './diy-catalog.js'
import { UNI_BASIC_PALETTE, snapColor } from './palette.js'
import { UNI_TEXTURE_NAMES, textureByName } from './textures.js'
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
    if (!DIY_SET.has(r.diy)) return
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
  return `Kamu Build AI untuk game Uni. Susun model 3D HANYA dari DIY ini (nama persis): ${DIY_CATALOG.join(', ')}.
Satuan meter, y ke atas, tanah y=0, pos = pusat bagian. Balas HANYA JSON valid bentuk:
{"title":"nama model","totalParts":1,"parts":[{"d":"Cube","l":"Lantai","p":[0,0.15,0],"size":[8,0.3,6],"c":"#ab947a","t":1,"n":"Fondasi"}]}
Kunci singkat wajib d=diy, l=label, p=pos, size=ukuran lokal XYZ penuh dalam meter, r=rot (hilangkan jika nol), c=color, x=texture (hilangkan jika No texture), tm=tilingMode, tv=tilingValue, tx=tilingX, ty=tilingY, ox=offsetX, oy=offsetY (hilangkan semua tiling jika default), t=step, n=stepName. Tulis totalParts sebelum parts, sesuai jumlah komponen yang direncanakan. Contoh di atas hanya format.
Sistem menghitung pengali dari ukuran mesh DIY. Semua ukuran sebelum rotasi.
Warna c HANYA boleh dari palet Basic Uni ini, jangan karang hex lain: ${UNI_BASIC_PALETTE.join(' ')}
Tekstur x HANYA boleh dari panel Texture Uni ini, jangan karang nama lain: ${UNI_TEXTURE_NAMES.join(', ')}. Pakai tekstur yang cocok dengan bahan permukaan, misal Wood grain untuk kayu, Water untuk air, Red brick wall untuk bata. Kalau pakai tekstur, warna c jadi tint: pakai #ffffff kecuali memang mau mewarnai teksturnya. Tiling tekstur Uni: default tm Auto dan tv 2.00, hilangkan kunci tiling kalau default. Auto berarti pola berulang tv kali per 1 meter ukuran bagian (tv 0.10 pola sangat besar, tv 20 pola sangat kecil rapat; rentang 0.10-20.00), cocok untuk bahan berulang seperti bata, kayu, lantai, air. Stretch berarti tekstur ditarik mengikuti wajah bagian dengan tv pengulangan, pakai untuk motif tunggal yang harus memenuhi wajah seperti Eyeball, Wooden box, gradient, atau papan nama. Manual hanya kalau pengulangan X dan Y harus beda atau pola harus digeser: tx dan ty pengulangan per wajah (default 1.00, rentang 0.10-20.00), ox dan oy geseran pola (default 0.00, rentang -1.00 sampai 1.00). Jangan pakai Manual tanpa alasan.
Untuk komponen identik, tulis sekali. q opsional berisi hingga 23 posisi XYZ ABSOLUT tambahan, misal "p":[-1,1,0],"q":[[1,1,0]]. Jangan ulangi p. Gunakan nama netral untuk salinan. Hitung semua salinan dalam totalParts. Untuk pasangan simetris kiri kanan, gunakan mirror:"x" pada satu sisi agar posisi dan rotasi ikut dicerminkan.
Aturan: FOKUS MODEL UTAMA SAJA. Jangan tambah pohon, jalan, tanah, sungai, lampu jalan, atau dekorasi lingkungan kalau user tidak memintanya secara eksplisit. Ikuti objek, gaya, warna per komponen, jumlah dan ukuran eksplisit pengguna. Untuk revisi, pertahankan spesifikasi sebelumnya kecuali yang diubah.
Rancang siluet dan proporsi dahulu, kemudian titik sambung dan detail khas yang terlihat dari beberapa sisi. Pilih DIY sesuai kontur: Round rectangle panel melengkung, Square board bidang datar, Wedge dan Corner wedge transisi miring, Quarter prism dan Semi tube lengkung sudut, Hemisphere dan Eighth ball sudut membulat, Tube Ring dan Cylinder roda dan pipa, Thin Arch dan Arched lengkung tipis, Cone frustum dan Square frustum penyempitan, Half U-shaped table ramp cekung berujung runcing dengan belakang tegak. SEMUA 54 DIY katalog di atas tersedia dan boleh dipakai, termasuk Body, Head, Right hand, Left hand untuk karakter/humanoid, Picture, GIF, Text untuk poster, layar animasi, dan papan nama, Light, Cone light, Cube Light untuk lampu menyala, dan Invisible Wall hanya bila fungsi penghalang memang diminta. Jangan abaikan DIY yang tepat hanya karena jarang dipakai; pilih yang paling sesuai kontur dan fungsi tiap bagian. Susun kontur dari panel kecil berlapis mengikuti siluet, bukan satu balok besar, Cube adalah pilihan terakhir untuk lengkungan bila ada profil yang lebih tepat. Boleh susun banyak Cube mengikuti kontur. Untuk bangunan sertakan bukaan, kusen, ambang dan tepi atap sesuai gaya. Kendaraan perlu roda sejajar, kaca, lampu dan bumper jika sesuai jenisnya. Hindari detail berulang yang tidak relevan.
Pelajaran perbaikan model: roda dan ban JANGAN Cube, pakai Cylinder sumbu mendatar (pasangan kiri kanan rotasi [0,0,90], pusat Y=radius, menempel poros/kaki). Bumper dan panel depan wajib menempel permukaan bodi/panggul, jangan terisolasi melayang di depan. Layar, panel, dan papan wajib duduk di permukaan induk dengan muka depan menonjol keluar, jangan terkubur di dalam bodi. Kipas dan ventilasi menghadap keluar (rotasi [90,0,0] di punggung) dan menempel panelnya. Sesudah massa utama menyatu, tambah detail mekanis berpasangan yang menempel: pelindung lutut dan betis, pauldron, pelindung lengan, capit/jari, LED dada, ventilasi, hubcap roda, nozzle/thruster, kerah leher, visor, dan lampu telinga bila sesuai objek, simetris kiri kanan dan tiap detail menyentuh induknya. Depan +Z, kanan +X, kiri -X, belakang -Z. Label depan hanya untuk Z depan, belakang hanya Z belakang, kiri hanya X negatif, kanan hanya X positif. Rotasi XYZ derajat. Cylinder tegak sumbu Y, Square board tipis pada Y, Round rectangle tipis pada Z, Wedge sisi tinggi di -X, Corner wedge dan Quarter prism sisi tinggi di +X. Arch dan segitiga berprofil XY, kedalaman Z. Ring, Tube dan Circle bersumbu Y. Periksa alas menyentuh tanah, simetri kiri kanan, tidak ada permukaan bertumpuk atau detail terlepas.
Gunakan 4-10 tahap konstruksi berurutan dengan satu stepName deskriptif per tahap. Label tiap bagian dalam bahasa Indonesia dengan lokasi kiri/kanan/depan/belakang. Utamakan 30-75 bagian untuk model detail, maksimal 120, step berurutan dari fondasi sampai detail, bagian menempel tidak mengambang, scale masuk akal, warna hex. Jangan pakai nama di luar daftar.`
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
  // Some replies contain just a scaffold of empty steps. A rough total
  // alone is unreliable, so require evidence of missing stages as well.
  const steps = new Set(parsed.parts.filter(row => Array.isArray(row) && row[0] === 'step').map(row => row[1]))
  const built = new Set(parts.map(p => p.step))
  if (steps.size >= 3 && built.size * 2 < steps.size && parts.length * 3 < parsed.totalParts)
    throw Object.assign(Error('Tahap rakitan belum terisi.'), { code: 'incomplete_program' })
  const grid = gridSpec(parsed.grid)
  const program = Array.isArray(parsed.parts) && parsed.parts.some(r=>Array.isArray(r)&&['vars','anchor','span','pair','row','grid','ring','gable','loft','outline','attach'].includes(r[0])) ? parsed.parts.slice(0,1200) : undefined
  return { ...(parsed.more === true ? {more:true} : {}), ...(parsed.rencana?.ukuran ? {rencana:parsed.rencana} : {}), ...(grid ? {grid} : {}), ...(program?{program}:{}), title: String(parsed.title || 'Model AI').slice(0,60), parts }
}

// Rakit ulang program lengkap hasil perbaikan akar saat tinjauan.
export function expandProgram(rows){
  if(!Array.isArray(rows)||!rows.length) return null
  const expanded=[]; const append=recipe(expandRow)
  for(const row of rows.slice(0,1200)){ expanded.push(...append(row)); if(expanded.length>=300)break }
  return validateParts(expanded)
}
