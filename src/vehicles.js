import { validateParts } from '../lib/build-core.js'
const paints = {
  merah: '#cd2c37',
  hitam: '#1b1b1b',
  putih: '#ffffff',
  biru: '#3d4ad6',
  kuning: '#e5da4f',
  hijau: '#0b8a8f',
}
const tire = '#1b1b1b',
  metal = '#b7b7b7',
  windowTint = '#1b2d33',
  white = paints.putih,
  accent = '#e2aa3b',
  red = paints.merah
const sides = [-1, 1]
export function vehicle(prompt, quality) {
  const q = prompt.trim().toLowerCase()
  const match = q.match(
    /^(?:(?:buatkan|buat|bikin) )?(motor(?: sport| cbr)?|cbr|(?:mobil )?(?:porsche(?: 911)?|porsce|sport|sports car)|pesawat(?: jet| penumpang| terbang)?)(?: (?:warna )?(merah|hitam|putih|biru|kuning|hijau))?(?: (?:detail|ultra|cepat))?[.!]?$/,
  )
  if (!match) return
  const bike = /motor|cbr/.test(match[1]),
    plane = /pesawat/.test(match[1])
  const paint = paints[match[2]] || (plane ? white : red)
  const detail = quality !== 'Cepat',
    ultra = quality === 'Ultra',
    rows = []
  let step = 0,
    stepName
  const phase = (name) => {
    step++
    stepName = name
  }
  const put = (diy, label, pos, scale, color = paint, rot, texture) =>
    rows.push({ diy, label, pos, scale, color, rot, texture, step, stepName })
  const box = (...args) => put('Cube', ...args)
  const oval = (label, pos, size, ...args) =>
    put(
      'Sphere',
      label,
      pos,
      size.map((v) => v / 1.1),
      ...args,
    )
  const tube = (label, pos, d, h, color, rot = [90, 0, 0]) =>
    put('Cylinder', label, pos, [d, h, d], color, rot)
  phase('Roda dan sumbu')
  function wheel(x, z, d, w) {
    const y = d / 2
    tube('Ban', [x, y, z], d, w, tire)
    for (const s of bike ? sides : [Math.sign(z)]) {
      const side = z + s * (w / 2 + 0.018)
      tube('Pelek', [x, y, side], d * 0.68, 0.05, metal)
      if (!detail) continue
      tube('Cakram', [x, y, side + s * 0.04], d * 0.55, 0.05, '#3c3c3c')
      for (let i = 0; i < (ultra ? 5 : 3); i++) {
        const a = (i * 2 * Math.PI) / (ultra ? 5 : 3)
        box(
          'Jari-jari',
          [x + Math.cos(a) * d * 0.15, y + Math.sin(a) * d * 0.15, side + s * 0.08],
          [d * 0.29, 0.05, 0.05],
          metal,
          [0, 0, (a * 180) / Math.PI],
        )
      }
      put('Hexagonal', 'Mur pusat', [x, y, side + s * 0.11], [0.1, 0.06, 0.1], accent, [90, 0, 0])
    }
  }
  if (plane) {
    for (const s of sides) wheel(-0.6, s * 0.68, 0.42, 0.2)
    wheel(3.1, 0.1, 0.36, 0.16)
    for (const [x, z] of [
      [-0.6, -0.68],
      [-0.6, 0.68],
      [3.1, 0.1],
    ])
      tube('Kaki roda', [x, 0.76, z], 0.12, 1.14, metal, [0, 0, 0])
    phase('Badan dan kokpit')
    tube('Badan pesawat', [0, 1.86, 0], 1.45, 6.8, paint, [0, 0, 90])
    oval('Hidung', [3.38, 1.86, 0], [2, 1.45, 1.45])
    oval('Kaca kokpit', [3.76, 2.12, 0], [0.95, 0.56, 1.3], windowTint)
    put('Cone frustum', 'Ekor', [-4.25, 1.86, 0], [1.32, 1.9, 1.32], paint, [0, 0, 90])
    phase('Sayap dan stabilisator')
    put('Wedge', 'Sirip vertikal', [-4.43, 2.9, 0], [1.47, 1.9, 0.15], paints.biru)
    for (const s of sides) {
      box('Sayap', [-0.45, 1.58, s * 2.88], [1.38, 0.19, 5.1], metal, [0, -s * 19, 0])
      box('Stabilisator', [-4.45, 2, s * 1.26], [0.82, 0.1, 1.96], paints.biru, [0, -s * 18, 0])
      box('Tiang mesin', [0.25, 1.37, s * 2.1], [0.5, 0.48, 0.14], metal)
      tube('Mesin', [0.46, 1, s * 2.1], 0.7, 1.28, paints.biru, [0, 0, 90])
      tube('Intake', [1.12, 1, s * 2.1], 0.55, 0.06, tire, [0, 0, 90])
      if (ultra) tube('Pusat turbin', [1.17, 1, s * 2.1], 0.18, 0.06, metal, [0, 0, 90])
    }
    phase('Jendela kabin')
    for (const s of sides)
      for (let i = 0; i < (ultra ? 18 : detail ? 12 : 6); i++)
        tube('Jendela', [-3 + i * (ultra ? 0.35 : detail ? 0.52 : 1), 2.04, s * 0.71], 0.18, 0.07, windowTint)
  } else if (bike) {
    for (const x of [-1.46, 1.46]) wheel(x, 0, 1.21, 0.35)
    phase('Suspensi dan rangka')
    for (const s of sides) {
      tube('Garpu depan', [1.22, 1.21, s * 0.255], 0.094, 1.42, accent, [0, 0, 21])
      box('Lengan ayun', [-0.89, 0.72, s * 0.25], [1.18, 0.13, 0.11], metal, [0, 0, 12])
      tube('Rangka', [-0.37, 1.24, s * 0.26], 0.12, 2, tire, [0, 0, -61])
    }
    tube('Mesin', [0, 1, 0], 0.89, 0.64, '#3c3c3c')
    phase('Tangki, sadel dan ekor')
    oval('Tangki', [0.28, 1.72, 0], [1.35, 0.76, 0.97])
    oval('Jok', [-0.77, 1.68, 0], [1.2, 0.28, 0.71], tire, [0, 0, -10], 'Leather')
    put('Wedge', 'Buntut', [-1.36, 1.84, 0], [1.16, 0.43, 0.62], paint, [180, 180, 9])
    oval('Lampu belakang', [-1.77, 1.969, 0], [0.3, 0.12, 0.52], red)
    phase('Fairing aerodinamis')
    for (const s of sides) {
      put('Wedge', 'Panel samping', [0.35, 1.18, s * 0.39], [1.4, 1.25, 0.13], paint, [180, 0, 19])
      oval('Lis balap', [0.42, 1.24, s * 0.469], [1.25, 0.13, 0.07], white, [0, 0, 19])
      if (detail) oval('Ventilasi', [0.34, 1.06, s * 0.475], [0.54, 0.16, 0.06], tire, [0, 0, 19])
      oval('Lampu depan', [1.58, 1.73, s * 0.237], [0.28, 0.14, 0.34], white, [0, 0, 18])
    }
    oval('Moncong', [1.28, 1.78, 0], [1.05, 0.48, 0.94], paint, [0, 0, -10])
    oval('Windshield', [1.21, 2.02, 0], [0.94, 0.17, 0.69], windowTint, [0, 0, -33])
    oval('Spatbor', [1.45, 1.25, 0], [0.96, 0.14, 0.48])
    phase('Kendali dan knalpot')
    tube('Setang', [0.92, 1.93, 0], 0.08, 1.21, tire)
    tube('Knalpot', [-0.88, 0.71, 0.395], 0.2, 1.4, metal, [0, 0, 70])
    if (detail)
      for (const s of sides) {
        tube('Tangkai spion', [1.16, 2.04, s * 0.5], 0.05, 0.52, tire, [s * 50, 0, 0])
        oval('Spion', [1.16, 2.21, s * 0.71], [0.22, 0.15, 0.29], tire)
        tube('Tutup mesin', [0, 0.92, s * 0.34], 0.38, 0.08, metal)
        if (ultra)
          for (let k = 0; k < 3; k++)
            box(
              'Kisi pendingin',
              [0.12 + k * 0.15, 1.37 + k * 0.05, s * 0.486],
              [0.06, 0.16, 0.05],
              tire,
              [0, 0, 24],
            )
      }
  } else {
    for (const x of [-1.39, 1.39]) for (const s of sides) wheel(x, s * 0.91, 0.78, 0.29)
    phase('Sasis dan bodi')
    box('Sasis', [0, 0.43, 0], [4.35, 0.28, 1.55], tire)
    put('Round rectangle', 'Bodi', [0, 0.63, 0], [3.86, 0.64, 11.6], paint)
    oval('Kap depan', [1.35, 0.88, 0], [1.93, 0.35, 1.55], paint, [0, 0, -8])
    oval('Dek belakang', [-1.52, 0.89, 0], [1.45, 0.42, 1.82])
    for (const s of sides) {
      for (const x of [-1.39, 1.39]) oval('Spakbor', [x, 0.83, s * 0.81], [1.44, 0.48, 0.5])
      box('Ambang samping', [0, 0.38, s * 0.975], [1.98, 0.13, 0.15], paint)
    }
    phase('Kabin fastback')
    oval('Kaca kabin', [-0.31, 1.04, 0], [2.94, 0.91, 1.71], windowTint)
    oval('Atap', [-0.39, 1.43, 0], [1.36, 0.15, 1.29])
    for (const s of sides) {
      box('Pilar depan', [0.65, 1.195, s * 0.59], [0.085, 0.83, 0.09], paint, [0, 0, 58])
      box('Pilar tengah', [-0.42, 1.18, s * 0.77], [0.075, 0.48, 0.08], tire, [-s * 20, 0, 0])
      oval('Pilar belakang', [-1.17, 1.19, s * 0.55], [1.21, 0.23, 0.26], paint, [0, 0, 24])
      oval('Spion', [0.6, 1.03, s * 0.978], [0.29, 0.15, 0.25])
      oval('Rumah lampu', [2, 0.855, s * 0.739], [0.43, 0.34, 0.43], tire, [0, 0, -24])
      oval('Lampu', [2.15, 0.96, s * 0.739], [0.21, 0.21, 0.36], white, [0, 0, -24])
      if (detail) {
        box('Gagang pintu', [-0.48, 0.777, s * 0.95], [0.23, 0.05, 0.055], metal)
        tube('Knalpot', [-2.21, 0.38, s * 0.61], 0.15, 0.26, metal, [0, 0, 90])
        box('Intake', [2.21, 0.54, s * 0.68], [0.07, 0.19, 0.31], tire)
        if (ultra)
          for (const x of [-0.79, 0.79]) box('Garis pintu', [x, 0.642, s * 0.947], [0.05, 0.4, 0.05], tire)
      }
    }
    phase('Bumper dan lampu')
    box('Gril', [2.22, 0.53, 0], [0.06, 0.2, 0.86], tire)
    box('Lampu belakang', [-2.22, 0.75, 0], [0.07, 0.11, 1.59], red)
    if (ultra) for (let i = -3; i <= 3; i++) box('Kisi', [2.27, 0.53, i * 0.11], [0.05, 0.18, 0.05], metal)
  }
  return {
    parts: validateParts(rows),
    title: bike ? 'Motor sport · CBR' : plane ? 'Pesawat jet' : 'Coupé sport · 911',
    source: 'lokal',
  }
}
