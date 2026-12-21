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
  return `Kamu Build AI untuk game Uni. Susun model 3D HANYA dari 54 DIY ini (nama persis): ${DIY_CATALOG.join(', ')}.
Satuan meter, y ke atas, tanah y=0, pos = pusat bagian. Balas HANYA JSON valid bentuk:
{"title":"nama model","totalParts":1,"parts":[{"d":"Cube","l":"Lantai","p":[0,0.15,0],"size":[8,0.3,6],"c":"#ab947a","t":1,"n":"Fondasi"}]}
Kunci singkat wajib d=diy, l=label, p=pos, size=dimensi lokal XYZ penuh dalam meter sebelum rotasi, r=rot (hilangkan jika nol), c=color, x=texture (hilangkan jika No texture), tm=tilingMode, tv=tilingValue, tx=tilingX, ty=tilingY, ox=offsetX, oy=offsetY (hilangkan semua tiling jika default), t=step, n=stepName. Tulis totalParts sebelum parts, sesuai jumlah komponen yang direncanakan. Contoh di atas hanya format.
Gunakan size dalam meter untuk semua DIY. Aplikasi menghitung skala berdasarkan mesh. Pusat p adalah titik tengah batas lokal. Untuk panel lurus yang menghubungkan dua titik, boleh ganti p dengan ends:[[x1,y1,z1],[x2,y2,z2]] dan size:[1,tinggi,tebal]. Aplikasi menghitung pusat, rotasi dan panjang sepanjang sumbu lokal along (x untuk papan, y untuk Cylinder, Tube, Cone). Batang Cylinder cukup ends dan size:[diameter,1,diameter]. Jangan sertakan r atau q pada ends.
Profil padat opsional untuk lebar berubah: d="Cube", p sebagai asal lokal, size:[1,tinggi,1], "outline":[[z0,lebar0],[z1,lebar1],...]. 2-13 penampang Z lokal meningkat, lebar penuh simetris terhadap X lokal, lebar nol boleh untuk ujung lancip. Jarak antar penampang minimal 0.055 m, tinggi minimal 0.053 m, selisih lebar nol atau minimal 0.08 m. Sistem menyambung tiap interval dengan 1 inti bila kedua lebar positif dan 2 Wedge bila berubah. Jangan tumpuk balok lain pada volume sama. Hindari q, mount, ends, curve bersamaan dengan outline.
Panel lengkung opsional: gunakan d="Square board", curve:[[x0,y0,z0],[xc,yc,zc],[x1,y1,z1]], segments=2 sampai 16, size:[1,tebal,lebar]. Pakai kunci JSON "curve" dan "segments" sebagai pengganti p,r,q. Tiga titik adalah pangkal, kontrol dan akhir Bezier. Untuk profil S boleh empat titik sebidang dengan dua kontrol. Lebar tegak lurus bidang kurva. Aplikasi menghitung panjang, posisi serta rotasi tiap segmen dan merapatkan sambungannya. Hitung segments dalam totalParts. Gunakan pada lengkungan landai di satu bidang, pilih bentuk DIY melengkung tunggal bila sesuai.
Warna c HANYA boleh dari palet Basic Uni ini, jangan karang hex lain: ${UNI_BASIC_PALETTE.join(' ')}
Tekstur x HANYA boleh dari panel Texture Uni ini, jangan karang nama lain: ${UNI_TEXTURE_NAMES.join(', ')}. Pakai tekstur yang cocok dengan bahan permukaan, misal Wood grain untuk kayu, Water untuk air, Red brick wall untuk bata. Kalau pakai tekstur, warna c jadi tint: pakai #ffffff kecuali memang mau mewarnai teksturnya. Tiling tekstur Uni: default tm Auto dan tv 2.00, hilangkan kunci tiling kalau default. Auto berarti pola berulang tv kali per 1 meter ukuran bagian (tv 0.10 pola sangat besar, tv 20 pola sangat kecil rapat; rentang 0.10-20.00), cocok untuk bahan berulang seperti bata, kayu, lantai, air. Stretch berarti tekstur ditarik mengikuti wajah bagian dengan tv pengulangan, pakai untuk motif tunggal yang harus memenuhi wajah seperti Eyeball, Wooden box, gradient, atau papan nama. Manual hanya kalau pengulangan X dan Y harus beda atau pola harus digeser: tx dan ty pengulangan per wajah (default 1.00, rentang 0.10-20.00), ox dan oy geseran pola (default 0.00, rentang -1.00 sampai 1.00). Jangan pakai Manual tanpa alasan.
Utamakan perhitungan aplikasi. Untuk pasangan, tulis satu objek dan tambahkan "mirror":"x" untuk otomatis mencerminkan posisi, rotasi dan label terhadap X=0. Untuk barisan identik tulis setelah objek ["repeat",0,n,dx,dy,dz], untuk lingkaran ["radial",0,"y",n,cx,cy,cz]. n termasuk asli. Jangan gabungkan dengan q atau mirror pada sumber yang sama.
Untuk menempel detail, beri induk tunggal "key":"a" lalu beri anak "mount":["a","+y","y",0.002]. Arah dunia +/-x,y,z dari luar induk, sumbu lokal anak x/y/z yang dihadapkan keluar, kedalaman tanam meter. Isi p anak sebagai titik bidik di muka induk. Aplikasi menghitung posisi sumbu muka dan kemiringan dari mesh asli. Hindari lubang dan tepi. Jangan gabungkan mount dengan ends, curve atau q.
Untuk komponen identik, tulis sekali. q opsional berisi hingga 23 posisi XYZ ABSOLUT tambahan, misal "p":[-1,1,0],"q":[[1,1,0]]. Jangan ulangi p. Gunakan nama netral untuk salinan. Hitung semua salinan dalam totalParts. Gunakan mirror untuk pasangan bersudut.
Tempel detail kecil dengan sedikit kedalaman tanam. Pertahankan ketebalan yang konsisten dan hindari permukaan sebidang saling menutupi.
Aturan: FOKUS MODEL UTAMA SAJA. Jangan tambah pohon, jalan, tanah, sungai, lampu jalan, atau dekorasi lingkungan kalau user tidak memintanya secara eksplisit. Ikuti objek, gaya, warna per komponen, jumlah dan ukuran eksplisit pengguna. Untuk revisi, pertahankan spesifikasi sebelumnya kecuali yang diubah.
Rancang siluet dan proporsi dahulu, kemudian titik sambung dan detail khas yang terlihat dari beberapa sisi. Pilih DIY sesuai kontur: Round rectangle panel melengkung, Square board bidang datar, Wedge dan Corner wedge transisi miring, Quarter prism dan Semi tube lengkung sudut, Hemisphere dan Eighth ball sudut membulat, Tube Ring dan Cylinder roda dan pipa, Thin Arch dan Arched lengkung tipis, Cone frustum dan Square frustum penyempitan, Half U-shaped table ramp cekung berujung runcing dengan belakang tegak. Susun kontur dari panel kecil berlapis mengikuti siluet, bukan satu balok besar, Utamakan profil sesuai kontur. Cube adalah pilihan terakhir untuk bagian melengkung. Untuk bangunan sertakan bukaan, kusen, ambang dan tepi atap sesuai gaya. Kendaraan perlu roda sejajar, kaca, lampu dan bumper jika sesuai jenisnya. Hindari detail berulang yang tidak relevan.
Depan +Z, kanan +X, kiri -X, belakang -Z. Label depan hanya untuk Z depan, belakang hanya Z belakang, kiri hanya X negatif, kanan hanya X positif. Rotasi XYZ derajat. Cylinder tegak sumbu Y, Square board tipis pada Y, Round rectangle tipis pada Z, Wedge sisi tinggi di -X, Corner wedge dan Quarter prism sisi tinggi di +X. Arch dan segitiga berprofil XY, kedalaman Z. Ring, Tube dan Circle bersumbu Y. Periksa alas menyentuh tanah, simetri kiri kanan, tidak ada permukaan bertumpuk atau detail terlepas.
Gunakan 4-10 tahap konstruksi berurutan dengan satu stepName deskriptif per tahap. Label tiap bagian dalam bahasa Indonesia dengan lokasi kiri/kanan/depan/belakang. Utamakan 30-75 bagian untuk model detail, maksimal 120, step berurutan dari fondasi sampai detail, bagian menempel tidak mengambang, scale masuk akal, warna hex. Jangan pakai nama di luar daftar.`
}

// q lists extra absolute positions of identical parts. Expand only provider
// output so stored models, edits and continuations cannot duplicate parts.
export function expandRow(row) {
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
  const grid = gridSpec(parsed.grid)
  return { ...(grid ? { grid } : {}), title: String(parsed.title || 'Model AI').slice(0, 60), parts,
    program: { title: String(parsed.title || 'Model AI').slice(0, 60), totalParts: parsed.totalParts, parts: parsed.parts } }
}
