import { validateParts } from '../lib/build-core.js'

// Model F1 bawaan sangat detail skala meter asli: panjang 5,6 m,
// lebar 2,0 m, wheelbase 3,6 m, ban diameter 0,72 m lebar 0,40 m.
// Bentuknya membulat: badan, sidepod, hidung, dan penutup mesin dari
// silinder elips + Cone frustum bertahap + sambungan Sphere, sayap dari
// Thin Arch melengkung, halo dari Tube mengikuti bentuk Y aslinya.
// Cube hanya untuk angka kecil; bentuk hias yang tidak berkaitan
// dengan F1 (Heart/Moon/Pentagram/Picture/GIF/Text/Light/Invisible
// Wall) sengaja tidak dipaksakan. Brief khusus tetap lewat AI.
let n = 0
const P = (diy, label, pos, scale, color, step, stepName, rot = [0, 0, 0]) =>
  ({ id: ++n, diy, label, pos, scale, rot, color, step, stepName })

function buildF1(paint, darkPaint) {
  n = 0; const a = []
  const RED = paint, DARKRED = darkPaint, CARBON = '#14171c', TIRE = '#101114',
    WHITE = '#f5f5f5', YELLOW = '#ffd500', METAL = '#9aa3ad', GREY = '#2b2f36',
    BLUE = '#1d4ed8', ORANGE = '#f97316'
  const S1 = 'Lantai dan sasis', S2 = 'Sayap depan dan hidung', S3 = 'Kokpit dan halo',
    S4 = 'Sidepod', S5 = 'Airbox dan penutup mesin', S6 = 'Sayap belakang dan diffuser',
    S7 = 'Roda', S8 = 'Suspensi dan detail akhir'
  const sides = [-1, 1]

  // balok penghubung dua titik (suspensi, halo, pilar, stalk) dari Tube
  const beam = (p1, p2, r, color, step, stepName, label = 'Penghubung', diy = 'Tube') => {
    const dx = p2[0] - p1[0], dy = p2[1] - p1[1], dz = p2[2] - p1[2]
    const L = Math.hypot(dx, dy, dz)
    const yaw = Math.atan2(dz, -dx) * 180 / Math.PI
    const tilt = 90 - Math.asin(dy / L) * 180 / Math.PI
    a.push(P(diy, label, [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, (p1[2] + p2[2]) / 2],
      [r * 2, L, r * 2], color, step, stepName, [0, yaw, tilt]))
  }
  // silinder elips memanjang searah mobil (badan/sidepod/sasis membulat)
  const tubeX = (label, x, y, z, len, h, w, color, step, stepName) =>
    a.push(P('Cylinder', label, [x, y, z], [h, len, w], color, step, stepName, [0, 0, 90]))
  // Cone frustum memanjang: ujung kecil ke depan (dir=1) atau belakang (-1)
  const frustumX = (label, x, y, z, len, h, w, color, step, stepName, dir = 1) =>
    a.push(P('Cone frustum', label, [x, y, z], [h / 1.1, len / 0.9, w / 1.1], color, step, stepName, [0, 0, dir > 0 ? -90 : 90]))
  // sambungan bola elips supaya antar segmen tidak ada sudut kotak
  const joint = (label, x, y, z, sx, sy, sz, color, step, stepName) =>
    a.push(P('Sphere', label, [x, y, z], [sx / 1.1, sy / 1.1, sz / 1.1], color, step, stepName))
  // pelat horizontal bertepi membulat (lantai, sayap, plank)
  const plate = (label, x, y, z, len, w, t, color, step, stepName, rot = [90, 0, 0]) =>
    a.push(P('Round rectangle', label, [x, y, z], [len / 1.1, w / 0.8, t / 0.12], color, step, stepName, rot))
  // pelat vertikal bertepi membulat (endplate, deflektor, headrest)
  const panel = (label, x, y, z, len, h, t, color, step, stepName, rot = [0, 0, 0]) =>
    a.push(P('Round rectangle', label, [x, y, z], [len / 1.1, h / 0.8, t / 0.12], color, step, stepName, rot))
  // cangkang lengkung di atas badan, sumbu searah mobil
  const shell = (label, x, y, z, len, h, w, color, step, stepName, diy = 'Thick Arch') =>
    a.push(P(diy, label, [x, y, z], [w / 1.1, h / 0.55, len], color, step, stepName, [0, 90, 0]))
  // flap sayap melengkung, bentang melintang mobil
  const flap = (label, x, y, z, chord, h, span, color, step, stepName, tilt = -20) =>
    a.push(P('Thin Arch', label, [x, y, z], [chord / 1.1, h / 0.55, span], color, step, stepName, [0, 0, tilt]))

  // ---- Tahap 1: lantai membulat, plank, sasis elips ----
  plate('Lantai utama', -0.15, 0.085, 0, 3.9, 1.78, 0.04, CARBON, 1, S1)
  plate('Plank kayu', 0.1, 0.055, 0, 3.4, 0.30, 0.03, '#8b5e3c', 1, S1)
  plate('Blok skid depan', 1.9, 0.045, 0, 0.5, 0.2, 0.03, METAL, 1, S1)
  plate('Blok skid belakang', -1.5, 0.045, 0, 0.5, 0.2, 0.03, METAL, 1, S1)
  a.push(P('Wedge', 'Tea tray', [2.12, 0.14, 0], [0.85, 0.17, 0.70], CARBON, 1, S1))
  sides.forEach(s => {
    // bibir lantai melengkung ke atas
    shell('Floor edge wing', 0.1, 0.10, s * 0.90, 2.2, 0.09, 0.20, CARBON, 1, S1, 'Thin Arch')
    for (let i = 0; i < 1; i++)
      a.push(P('Regular prism', 'Strake lantai', [0.78 - i * 0.42, 0.15, s * (0.78 - i * 0.02)], [0.34, 0.10, 0.02], CARBON, 1, S1, [0, s * 10, 0]))
    // bargeboard melengkung (Semi tube tegak)
    a.push(P('Semi tube', 'Bargeboard', [1.04, 0.32, s * 0.58], [0.34, 0.46, 0.58], CARBON, 1, S1, [0, -s * 90, 0]))
    a.push(P('Arrowhead', 'Deflektor lantai', [0.70, 0.18, s * 0.84], [0.42, 0.16, 0.5], RED, 1, S1, [0, s > 0 ? 0 : 180, 0]))
    for (let i = 0; i < 1; i++)
      a.push(P('Pyramid', 'Vortex generator lantai', [0.52 - i * 0.52, 0.16, s * 0.86], [0.20, 0.13, 0.20], CARBON, 1, S1, [0, s * 20, 0]))
    a.push(P('Corner wedge', 'Sudut depan lantai', [1.50, 0.13, s * 0.48], [0.36, 0.10, 0.30], CARBON, 1, S1, [0, s > 0 ? 0 : 180, 0]))
  })
  // tub sasis elips bertahap + sambungan bola
  tubeX('Sasis depan', 1.12, 0.33, 0, 1.45, 0.38, 0.54, RED, 1, S1)
  tubeX('Sasis tengah', 0.22, 0.35, 0, 1.15, 0.46, 0.64, RED, 1, S1)
  tubeX('Sasis belakang', -0.72, 0.37, 0, 1.15, 0.50, 0.68, DARKRED, 1, S1)
  frustumX('Struktur tabrak belakang', -1.80, 0.38, 0, 0.95, 0.40, 0.46, CARBON, 1, S1, -1)
  shell('Cangkang atas sasis', 0.15, 0.50, 0, 2.3, 0.18, 0.60, RED, 1, S1, 'Arched')

  // ---- Tahap 2: sayap depan melengkung + hidung menirus membulat ----
  plate('Sayap depan bidang utama tengah', 2.62, 0.10, 0, 0.44, 0.92, 0.03, CARBON, 2, S2, [90, 0, -5])
  sides.forEach(s => {
    plate('Sayap depan bidang utama', 2.60, 0.11, s * 0.70, 0.46, 0.62, 0.03, CARBON, 2, S2, [90, s * -5, -5])
    // tiga flap melengkung bertumpuk
    const flaps = [[2.50, 0.16, -14], [2.40, 0.24, -24], [2.31, 0.32, -34]]
    flaps.forEach(([x, y, tilt], fi) => {
      flap('Flap sayap depan ' + (fi + 1), x, y, s * 0.63, 0.32, 0.09, 0.72, CARBON, 2, S2, tilt)
    })
    panel('Gurney flap depan', 2.18, 0.40, s * 0.66, 0.70, 0.08, 0.05, CARBON, 2, S2, [0, 90, 0])
    panel('Endplate sayap depan', 2.52, 0.20, s * 0.99, 0.60, 0.24, 0.03, RED, 2, S2)
    a.push(P('Semi tube', 'Curl endplate depan', [2.78, 0.22, s * 0.97], [0.16, 0.24, 0.30], RED, 2, S2, [0, -s * 90, 0]))
    plate('Footplate sayap depan', 2.58, 0.06, s * 0.95, 0.62, 0.14, 0.03, CARBON, 2, S2)
    a.push(P('Quarter disc', 'Cascade winglet', [2.40, 0.44, s * 0.88], [0.34, 0.35, 0.34], CARBON, 2, S2, [0, s > 0 ? 180 : 90, -18]))
    for (let i = 0; i < 2; i++)
      a.push(P('Regular prism', 'Strake bawah sayap depan', [2.56, 0.05, s * (0.44 + i * 0.22)], [0.4, 0.07, 0.02], CARBON, 2, S2))
    beam([2.40, 0.30, s * 0.10], [2.54, 0.13, s * 0.17], 0.028, CARBON, 2, S2, 'Pilar hidung ke sayap')
    // pod kamera hidung membulat
    frustumX('Pod kamera hidung', 1.74, 0.54, s * 0.25, 0.24, 0.13, 0.13, CARBON, 2, S2)
    joint('Lensa kamera hidung', 1.87, 0.54, s * 0.25, 0.08, 0.08, 0.08, GREY, 2, S2)
  })
  // hidung: Cone frustum elips bertahap, makin kecil dan rendah ke depan
  frustumX('Hidung pangkal', 0.92, 0.53, 0, 0.75, 0.38, 0.40, RED, 2, S2)
  frustumX('Hidung tengah', 1.52, 0.45, 0, 0.80, 0.30, 0.32, RED, 2, S2)
  frustumX('Hidung depan', 2.08, 0.38, 0, 0.75, 0.24, 0.26, RED, 2, S2)
  frustumX('Hidung ujung', 2.56, 0.325, 0, 0.55, 0.17, 0.20, DARKRED, 2, S2)
  joint('Sambungan hidung tengah', 1.84, 0.41, 0, 0.36, 0.27, 0.29, RED, 2, S2)
  a.push(P('Cone', 'Ujung runcing hidung', [2.80, 0.31, 0], [0.13, 0.12, 0.15], DARKRED, 2, S2, [0, 0, -90]))
  shell('Cangkang atas hidung', 1.55, 0.52, 0, 1.7, 0.14, 0.30, RED, 2, S2, 'Arched')
  // S-duct, stripe mengikuti lengkung hidung, nomor
  panel('Saluran S-duct', 1.04, 0.68, 0, 0.24, 0.05, 0.34, CARBON, 2, S2, [0, 90, -12])
  plate('Stripe hidung putih', 1.78, 0.545, 0, 0.95, 0.09, 0.02, WHITE, 2, S2, [90, 0, -8])
  plate('Stripe hidung kuning', 1.78, 0.535, 0, 0.95, 0.05, 0.02, YELLOW, 2, S2, [90, 0, -8])
  a.push(P('Circle', 'Lingkaran nomor hidung', [1.60, 0.585, 0], [0.24, 0.35, 0.24], WHITE, 2, S2, [0, 0, -8]))
  a.push(P('Cube', 'Angka 1 hidung', [1.60, 0.615, 0], [0.13, 0.02, 0.045], CARBON, 2, S2, [0, 0, -8]))
  beam([1.50, 0.62, 0], [1.50, 0.84, 0], 0.012, METAL, 2, S2, 'Pitot tube tegak')
  beam([1.50, 0.84, 0], [1.74, 0.84, 0], 0.012, METAL, 2, S2, 'Pitot tube maju')

  // ---- Tahap 3: kokpit membulat, pembalap, halo bentuk Y, setir, spion ----
  plate('Lubang kokpit', 0.42, 0.64, 0, 1.10, 0.54, 0.05, CARBON, 3, S3)
  sides.forEach(s => {
    // dinding kokpit cangkang melengkung
    a.push(P('Semi tube', 'Dinding kokpit', [0.52, 0.50, s * 0.31], [0.36, 1.18, 0.22], RED, 3, S3, [0, 0, 90]))
    panel('Headrest samping', 0.10, 0.74, s * 0.20, 0.36, 0.23, 0.09, '#20242b', 3, S3)
  })
  panel('Headrest belakang', -0.04, 0.74, 0, 0.42, 0.27, 0.10, '#20242b', 3, S3, [0, 90, 0])
  panel('Sandaran kursi', 0.02, 0.56, 0, 0.40, 0.44, 0.08, GREY, 3, S3, [0, 90, 14])
  a.push(P('Body', 'Bahu pembalap', [0.18, 0.62, 0], [0.55, 0.55, 0.55], BLUE, 3, S3, [0, 0, 72]))
  sides.forEach(s => {
    beam([0.34, 0.66, s * 0.20], [0.70, 0.70, s * 0.15], 0.055, BLUE, 3, S3, 'Lengan pembalap', 'Cylinder')
    a.push(P(s > 0 ? 'Right hand' : 'Left hand', 'Tangan pembalap', [0.73, 0.71, s * 0.155], [0.15, 0.17, 0.15], RED, 3, S3))
  })
  a.push(P('Head', 'Helm pembalap', [0.32, 0.87, 0], [0.37, 0.37, 0.37], YELLOW, 3, S3))
  joint('Visor helm', 0.415, 0.89, 0, 0.26, 0.22, 0.30, CARBON, 3, S3)
  shell('Stripe helm', 0.32, 0.97, 0, 0.34, 0.14, 0.16, RED, 3, S3, 'Thin Arch')
  panel('Spoiler helm', 0.165, 0.93, 0, 0.05, 0.06, 0.26, CARBON, 3, S3, [0, 90, 0])
  // setir
  a.push(P('Thick Ring', 'Setir', [0.74, 0.72, 0], [0.37, 0.34, 0.37], CARBON, 3, S3, [0, 0, 90]))
  a.push(P('Square board', 'Layar setir', [0.72, 0.75, 0], [0.17, 0.5, 0.21], '#0ea5e9', 3, S3, [0, 0, 90]))
  beam([0.72, 0.70, 0], [0.96, 0.61, 0], 0.03, CARBON, 3, S3, 'Kolom setir')
  // halo asli: pilar tengah depan, dua lengan melengkung mengelilingi
  // kokpit, dudukan belakang — bukan ring penuh
  beam([0.99, 0.58, 0], [0.95, 0.93, 0], 0.036, CARBON, 3, S3, 'Pilar depan halo')
  joint('Sendi halo depan', 0.95, 0.94, 0, 0.09, 0.09, 0.09, CARBON, 3, S3)
  sides.forEach(s => {
    const pts = [[0.95, 0.94, 0], [0.89, 0.965, s * 0.17], [0.71, 0.98, s * 0.31],
      [0.42, 0.98, s * 0.38], [0.10, 0.97, s * 0.39], [-0.18, 0.95, s * 0.33],
      [-0.34, 0.82, s * 0.23], [-0.41, 0.66, s * 0.18]]
    for (let i = 0; i < pts.length - 1; i++) {
      beam(pts[i], pts[i + 1], 0.034, CARBON, 3, S3, 'Lengan halo')
    }
    // spion membulat
    beam([0.82, 0.68, s * 0.34], [0.80, 0.84, s * 0.46], 0.016, CARBON, 3, S3, 'Stalk spion')
    panel('Rumah spion', 0.79, 0.87, s * 0.51, 0.17, 0.14, 0.11, RED, 3, S3, [0, 90, 0])
    a.push(P('Square board', 'Kaca spion', [0.73, 0.87, s * 0.51], [0.14, 0.4, 0.10], METAL, 3, S3, [0, 0, 90]))
  })

  // ---- Tahap 4: sidepod membulat bertahap (coke bottle) ----
  sides.forEach(s => {
    const zc = s * 0.52
    // inlet radiator: bingkai + bibir lengkung + lubang gelap
    a.push(P('Thick Square Frame', 'Bingkai inlet sidepod', [0.68, 0.48, zc], [0.46, 0.38, 0.9], RED, 4, S4, [0, 90, 0]))
    panel('Lubang inlet sidepod', 0.64, 0.48, zc, 0.40, 0.30, 0.06, CARBON, 4, S4, [0, 90, 0])
    a.push(P('Arched', 'Bibir atas inlet', [0.62, 0.58, zc], [0.42, 0.55, 0.34], RED, 4, S4, [0, 90, 0]))
    plate('Splitter inlet', 0.66, 0.48, zc, 0.14, 0.40, 0.025, CARBON, 4, S4)
    a.push(P('Semi tube', 'Deflektor vertikal sidepod', [0.80, 0.42, s * 0.74], [0.30, 0.54, 0.44], CARBON, 4, S4, [0, -s * 90, 0]))
    // badan sidepod: silinder elips menyempit ke belakang
    tubeX('Sidepod depan', 0.28, 0.46, zc, 0.88, 0.40, 0.60, RED, 4, S4)
    tubeX('Sidepod tengah', -0.46, 0.45, s * 0.48, 0.86, 0.38, 0.54, RED, 4, S4)
    tubeX('Sidepod belakang', -1.02, 0.44, s * 0.41, 0.58, 0.34, 0.44, DARKRED, 4, S4)
    frustumX('Coke bottle sidepod', -1.44, 0.43, s * 0.34, 0.68, 0.32, 0.38, DARKRED, 4, S4, -1)
    joint('Sambungan sidepod depan', -0.10, 0.455, s * 0.50, 0.50, 0.39, 0.57, RED, 4, S4)
    joint('Tutup depan sidepod', 0.66, 0.46, zc, 0.30, 0.39, 0.58, RED, 4, S4)
    // cangkang atas membulat + bahu melengkung
    shell('Cangkang atas sidepod', -0.28, 0.55, s * 0.48, 1.85, 0.19, 0.58, RED, 4, S4, 'Thick Arch')
    a.push(P('Semi tube', 'Bahu sidepod', [-0.28, 0.57, s * 0.68], [0.26, 1.70, 0.28], RED, 4, S4, [0, 0, 90]))
    tubeX('Undercut sidepod', -0.35, 0.25, s * 0.44, 1.65, 0.22, 0.44, CARBON, 4, S4)
    // stripe mengikuti taper sidepod, dua segmen miring
    panel('Stripe sidepod', -0.15, 0.52, s * 0.795, 1.35, 0.08, 0.02, WHITE, 4, S4, [0, s * 6, 0])
    panel('Stripe sidepod kuning', -0.15, 0.43, s * 0.805, 1.35, 0.04, 0.02, YELLOW, 4, S4, [0, s * 6, 0])
    // louver pendingin melengkung di atas belakang
    for (let i = 0; i < 2; i++)
      flap('Louver pendingin', -0.74 - i * 0.14, 0.685, s * 0.42, 0.14, 0.05, 0.32, CARBON, 4, S4, 26)
    flap('Sayap kecil sidepod', 0.56, 0.73, s * 0.58, 0.36, 0.07, 0.24, CARBON, 4, S4, -16)
    a.push(P('Equilateral triangle', 'Finlet sidepod', [-1.40, 0.60, s * 0.30], [0.34, 0.24, 0.5], CARBON, 4, S4))
  })

  // ---- Tahap 5: airbox, penutup mesin membulat, knalpot ----
  a.push(P('Half U-shaped table', 'Rangka airbox', [-0.32, 0.88, 0], [0.46, 0.36, 0.60], RED, 5, S5, [0, 90, 0]))
  a.push(P('Square frame', 'Bingkai airbox', [-0.01, 0.93, 0], [0.38, 0.30, 0.8], RED, 5, S5, [0, 90, 0]))
  panel('Lubang airbox', -0.04, 0.93, 0, 0.32, 0.25, 0.06, CARBON, 5, S5, [0, 90, 0])
  shell('Cangkang atas airbox', -0.32, 0.97, 0, 0.62, 0.20, 0.42, RED, 5, S5, 'Arched')
  tubeX('Roll hoop', -0.44, 0.80, 0, 0.34, 0.46, 0.38, DARKRED, 5, S5)
  panel('Palang T-cam', -0.32, 1.13, 0, 0.46, 0.05, 0.11, CARBON, 5, S5, [0, 90, 0])
  sides.forEach(s => panel('Pod T-cam', -0.32, 1.13, s * 0.25, 0.10, 0.08, 0.15, ORANGE, 5, S5, [0, 90, 0]))
  beam([-0.18, 1.03, 0.10], [-0.18, 1.26, 0.10], 0.008, CARBON, 5, S5, 'Antena airbox')
  beam([0.98, 0.66, -0.14], [0.98, 0.87, -0.14], 0.008, CARBON, 5, S5, 'Antena hidung')
  a.push(P('Gem', 'Sensor GPS', [-0.58, 1.03, 0], [0.12, 0.09, 0.12], GREY, 5, S5))
  a.push(P('Eighth ball', 'Sensor kokpit', [0.92, 0.70, 0.16], [0.18, 0.18, 0.18], CARBON, 5, S5, [0, 90, 0]))
  // penutup mesin: frustum elips menurun dan menyempit ke belakang
  frustumX('Penutup mesin depan', -0.82, 0.71, 0, 0.92, 0.46, 0.40, RED, 5, S5, -1)
  frustumX('Penutup mesin tengah', -1.52, 0.64, 0, 0.88, 0.37, 0.32, RED, 5, S5, -1)
  frustumX('Penutup mesin belakang', -2.08, 0.58, 0, 0.72, 0.28, 0.26, DARKRED, 5, S5, -1)
  joint('Sambungan penutup mesin depan', -1.20, 0.675, 0, 0.48, 0.42, 0.36, RED, 5, S5)
  shell('Cangkang tulang mesin', -1.35, 0.64, 0, 1.95, 0.22, 0.34, RED, 5, S5, 'Thick Arch')
  a.push(P('Right angle triangle', 'Sirip hiu', [-1.32, 0.87, 0], [1.70, 0.54, 0.45], RED, 5, S5, [0, 180, 0]))
  panel('Stripe tepi sirip hiu', -1.32, 0.89, 0, 1.35, 0.035, 0.05, WHITE, 5, S5, [0, 0, 11])
  sides.forEach(s => {
    a.push(P('Semi tube', 'Panel samping mesin', [-1.08, 0.56, s * 0.24], [0.34, 1.35, 0.16], DARKRED, 5, S5, [0, 0, 90]))
    panel('Lubang pendingin belakang', -1.78, 0.52, s * 0.21, 0.36, 0.17, 0.05, CARBON, 5, S5, [s * 10, 0, 0])
    for (let i = 0; i < 2; i++)
      flap('Louver mesin', -1.02 - i * 0.16, 0.78, s * 0.20, 0.14, 0.05, 0.20, CARBON, 5, S5, 24)
  })
  // knalpot + wastegate + lampu hujan
  a.push(P('Tube', 'Knalpot utama', [-2.36, 0.60, 0], [0.16, 0.32, 0.16], METAL, 5, S5, [0, 0, 90]))
  a.push(P('Hollow Frustum', 'Ujung knalpot', [-2.52, 0.60, 0], [0.18, 0.17, 0.18], GREY, 5, S5, [0, 0, 90]))
  a.push(P('Circle', 'Mulut knalpot', [-2.58, 0.60, 0], [0.12, 0.4, 0.12], CARBON, 5, S5, [0, 0, 90]))
  sides.forEach(s => {
    a.push(P('Tube', 'Pipa wastegate', [-2.34, 0.50, s * 0.14], [0.075, 0.28, 0.075], GREY, 5, S5, [0, 0, 90]))
    a.push(P('Thin Hollow Frustum', 'Ujung wastegate', [-2.50, 0.50, s * 0.14], [0.10, 0.13, 0.10], METAL, 5, S5, [0, 0, 90]))
    a.push(P('Semi tube', 'Pelindung knalpot samping', [-2.08, 0.60, s * 0.23], [0.32, 0.36, 0.32], GREY, 5, S5, [0, 0, 90]))
  })
  panel('Rumah lampu hujan', -2.44, 0.42, 0, 0.15, 0.21, 0.11, CARBON, 5, S5, [0, 90, 0])
  panel('Lampu hujan', -2.50, 0.42, 0, 0.10, 0.15, 0.05, '#ff2222', 5, S5, [0, 90, 0])
  a.push(P('Thin Square Frame', 'Bingkai lampu hujan', [-2.52, 0.42, 0], [0.18, 0.21, 0.7], CARBON, 5, S5, [0, 90, 0]))
  a.push(P('Thick Hollow Cylinder', 'Cincin pengisi bahan bakar', [-0.62, 0.88, 0.17], [0.13, 0.06, 0.13], METAL, 5, S5))
  a.push(P('Thin Hollow Cylinder', 'Cincin sensor airbox', [-0.32, 1.07, -0.17], [0.10, 0.05, 0.10], GREY, 5, S5))
  a.push(P('Hemisphere', 'Kubah sensor mesin', [-0.95, 0.90, -0.14], [0.16, 0.16, 0.16], CARBON, 5, S5, [180, 0, 0]))

  // ---- Tahap 6: sayap belakang melengkung + diffuser ----
  beam([-1.98, 0.64, 0], [-2.30, 0.84, 0], 0.042, CARBON, 6, S6, 'Pilar swan neck sayap belakang')
  beam([-2.30, 0.84, 0], [-2.52, 0.90, 0], 0.038, CARBON, 6, S6, 'Pilar swan neck atas')
  beam([-2.12, 0.56, 0], [-2.48, 0.82, 0], 0.032, CARBON, 6, S6, 'Pilar kedua sayap belakang')
  flap('Sayap belakang bidang utama', -2.54, 0.88, 0, 0.42, 0.11, 1.04, CARBON, 6, S6, -14)
  flap('Flap sayap belakang', -2.68, 0.99, 0, 0.36, 0.11, 1.04, RED, 6, S6, -30)
  flap('Flap DRS sayap belakang', -2.76, 1.03, 0, 0.28, 0.09, 0.98, CARBON, 6, S6, -38)
  panel('Gurney flap belakang', -2.84, 1.09, 0, 1.02, 0.09, 0.05, CARBON, 6, S6, [0, 90, 0])
  a.push(P('Square frustum', 'Pod aktuator DRS', [-2.62, 0.95, 0], [0.16, 0.34, 0.16], CARBON, 6, S6, [0, 0, 90]))
  flap('Beam wing atas', -2.52, 0.67, 0, 0.32, 0.09, 0.86, CARBON, 6, S6, -18)
  flap('Beam wing bawah', -2.44, 0.57, 0, 0.28, 0.09, 0.80, CARBON, 6, S6, -12)
  sides.forEach(s => {
    panel('Endplate sayap belakang', -2.62, 0.88, s * 0.53, 0.58, 0.42, 0.03, RED, 6, S6)
    panel('Stripe endplate belakang', -2.62, 1.05, s * 0.55, 0.56, 0.07, 0.02, WHITE, 6, S6)
    for (let i = 0; i < 2; i++)
      flap('Louver endplate belakang', -2.80, 0.72 + i * 0.11, s * 0.55, 0.22, 0.04, 0.03, CARBON, 6, S6, -24)
    a.push(P('Square board', 'Papan nomor endplate', [-2.50, 0.84, s * 0.555], [0.20, 0.3, 0.26], WHITE, 6, S6, [90, 0, 0]))
    a.push(P('Cube', 'Angka 1 endplate', [-2.50, 0.84, s * 0.575], [0.05, 0.20, 0.015], CARBON, 6, S6))
  })
  // diffuser
  plate('Ramp diffuser', -2.30, 0.20, 0, 0.88, 1.06, 0.04, CARBON, 6, S6, [90, 0, -20])
  for (let i = -1; i <= 1; i++)
    panel('Strake diffuser', -2.34, 0.24, i * 0.16, 0.82, 0.20, 0.02, CARBON, 6, S6, [0, 0, -20])
  sides.forEach(s => {
    a.push(P('Quarter prism', 'Sudut diffuser', [-2.56, 0.28, s * 0.52], [0.52, 0.36, 0.52], CARBON, 6, S6, [0, s > 0 ? 90 : 180, 0]))
    a.push(P('Semi tube', 'Dinding samping diffuser', [-2.36, 0.26, s * 0.56], [0.34, 0.80, 0.30], CARBON, 6, S6, [0, 0, 90]))
  })

  // ---- Tahap 7: roda detail (ban membulat, pelek, jari-jari, rem) ----
  const wheels = [[1.85, 'depan'], [-1.75, 'belakang']]
  wheels.forEach(([x, nama]) => sides.forEach(s => {
    const z = s * 0.80, zo = s * 1.005
    a.push(P('Cylinder', 'Ban ' + nama, [x, 0.36, z], [0.70, 0.40, 0.70], TIRE, 7, S7, [90, 0, 0]))
    // bahu ban membulat kedua sisi
    a.push(P('Ring', 'Bahu ban luar ' + nama, [x, 0.36, s * 0.95], [0.62, 0.62, 0.62], TIRE, 7, S7, [90, 0, 0]))
    // alur tapak
    ;[0].forEach(dz =>
      a.push(P('Thin Ring', 'Alur tapak ban ' + nama, [x, 0.36, z + s * dz], [0.705, 0.45, 0.705], GREY, 7, S7, [90, 0, 0])))
    a.push(P('Thin Ring', 'Stripe ban ' + nama, [x, 0.36, zo], [0.58, 0.60, 0.58], YELLOW, 7, S7, [90, 0, 0]))
    a.push(P('Circle', 'Penutup pelek ' + nama, [x, 0.36, s * 0.98], [0.44, 0.7, 0.44], GREY, 7, S7, [90, 0, 0]))
    a.push(P('Ring', 'Bibir pelek ' + nama, [x, 0.36, zo], [0.40, 0.40, 0.40], RED, 7, S7, [90, 0, 0]))
    a.push(P('Hexagonal', 'Hub roda ' + nama, [x, 0.36, zo], [0.16, 0.11, 0.16], METAL, 7, S7, [90, 0, 0]))
    a.push(P('Cone', 'Mur roda ' + nama, [x, 0.36, s * 1.05], [0.10, 0.11, 0.10], RED, 7, S7, [s > 0 ? 90 : -90, 0, 0]))
    a.push(P('Cylinder', 'Cakram rem ' + nama, [x, 0.36, s * 0.63], [0.35, 0.05, 0.35], METAL, 7, S7, [90, 0, 0]))
    panel('Kaliper rem ' + nama, x + 0.14, 0.45, s * 0.63, 0.11, 0.17, 0.10, YELLOW, 7, S7)
    a.push(P('Semi tube', 'Saluran rem ' + nama, [x + 0.06, 0.40, s * 0.58], [0.40, 0.36, 0.10], CARBON, 7, S7, [0, -s * 90, 0]))
    if (nama === 'depan') {
      a.push(P('Thick Hollow Frustum', 'Mulut saluran rem depan', [x + 0.30, 0.42, s * 0.58], [0.22, 0.24, 0.22], CARBON, 7, S7, [0, 0, 90]))
      flap('Deflektor bangun roda depan', x - 0.48, 0.42, s * 0.72, 0.30, 0.08, 0.30, CARBON, 7, S7, -20)
    }
  }))

  // ---- Tahap 8: suspensi wishbone Tube + detail akhir ----
  wheels.forEach(([x, nama], wi) => sides.forEach(s => {
    const up = [x, 0.50, s * 0.60], low = [x, 0.25, s * 0.60]
    beam([x - 0.30, 0.54, s * 0.24], up, 0.022, CARBON, 8, S8, 'Wishbone atas ' + nama + ' belakang')
    beam([x + 0.30, 0.54, s * 0.24], up, 0.022, CARBON, 8, S8, 'Wishbone atas ' + nama + ' depan')
    beam([x - 0.32, 0.24, s * 0.26], low, 0.024, CARBON, 8, S8, 'Wishbone bawah ' + nama + ' belakang')
    beam([x + 0.32, 0.24, s * 0.26], low, 0.024, CARBON, 8, S8, 'Wishbone bawah ' + nama + ' depan')
    beam([x + (wi ? 0.34 : -0.34), 0.38, s * 0.24], [x, 0.38, s * 0.60], 0.018, CARBON, 8, S8, 'Track rod ' + nama)
    if (wi === 0) beam([x - 0.28, 0.64, s * 0.18], [x, 0.28, s * 0.58], 0.020, CARBON, 8, S8, 'Pushrod depan')
    else beam([x + 0.28, 0.30, s * 0.20], [x, 0.56, s * 0.58], 0.020, CARBON, 8, S8, 'Pullrod belakang')
    frustumX('Upright roda ' + nama, x, 0.38, s * 0.60, 0.16, 0.36, 0.14, GREY, 8, S8)
  }))
  sides.forEach(s => {
    a.push(P('Eighth ball', 'Sensor suhu ban depan', [1.68, 0.55, s * 0.56], [0.20, 0.20, 0.20], CARBON, 8, S8, [0, s > 0 ? 0 : 90, 0]))
    a.push(P('Arrowhead', 'Deflektor roda belakang', [-1.28, 0.34, s * 0.70], [0.36, 0.20, 0.4], CARBON, 8, S8, [0, s > 0 ? 180 : 0, 0]))
  })
  return a
}

// Model dibangun dengan hidung +X, lalu diputar ke konvensi studio:
// depan +Z. Posisi [x,y,z] -> [-z,y,x], rotasi dikalikan Ry(-90).
function toStudio(p) {
  const [rx, ry, rz] = p.rot.map((d) => (d * Math.PI) / 180)
  const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry),
    cz = Math.cos(rz), sz = Math.sin(rz)
  // R = Rx*Ry*Rz (Euler XYZ three.js), lalu R' = Ry(-90)*R
  const R = [
    [cy * cz, -cy * sz, sy],
    [cx * sz + sx * sy * cz, cx * cz - sx * sy * sz, -sx * cy],
    [sx * sz - cx * sy * cz, sx * cz + cx * sy * sz, cx * cy],
  ]
  const Q = [R[2].map((v) => -v), R[1], R[0]]
  const ey = Math.asin(Math.max(-1, Math.min(1, Q[0][2])))
  // gimbal lock (ey = ±90): gabungan ex/ez diambil dari baris kedua
  const gimbal = Math.abs(Q[0][2]) > 0.9999
  const ex = gimbal ? Math.sign(Q[0][2]) * Math.atan2(Q[1][0], Q[1][1]) : Math.atan2(-Q[1][2], Q[2][2])
  const ez = gimbal ? 0 : Math.atan2(-Q[0][1], Q[0][0])
  return {
    ...p,
    pos: [-p.pos[2], p.pos[1], p.pos[0]],
    rot: [ex, ey, ez].map((r) => Math.round(((r * 180) / Math.PI) * 100) / 100),
  }
}

const DETAIL_DROP =
  /Strake|Louver|Vane|Vortex|Gurney|Cascade|Antena|Sensor|Stripe|Angka|Lingkaran|Pitot|kamera|Finlet|Deflektor|Winglet|Bibir|Mulut|Ujung wastegate|Kaliper|Cakram|Mur roda|Hub roda|Bibir pelek|Ring dinding|Alur tapak|Jari-jari|Sudut|Curl|Cincin|Kubah|Papan nomor|Sendi halo|Sendi suspensi/
const CEPAT_DROP =
  /Flap|Headrest|Padding|Spion|Setir|Grip|Visor|Splitter|Undercut|Panel samping|Lubang pendingin|Pod|Saluran rem|Upright|Track rod|Pushrod|Pullrod|Wishbone bawah|Saluran S-duct|Tea tray|Blok skid|Plank|Floor edge|Bargeboard|wastegate|Lampu hujan|T-cam|Roll hoop|Sirip hiu|Bahu|Sandaran|Spoiler helm|Kolom setir|Layar setir|Palang setir|Aktuator|Knalpot|Pelindung knalpot|Sayap kecil|Cangkang|Bibir|Tangan|Lengan pembalap|Bahu pembalap/

export function formula(prompt, quality) {
  const match = prompt
    .trim()
    .toLowerCase()
    .match(
      /^(?:(?:buatkan|buat|bikin) )?(?:mobil )?(?:f1|formula 1)(?: (?:warna )?(merah|biru|hitam|kuning|hijau|putih))?(?: (?:detail|ultra|cepat))?[.!]?$/,
    )
  if (!match) return null
  const paints = {
    merah: ['#e10600', '#a80400'],
    biru: ['#225ce0', '#173f9e'],
    hitam: ['#343743', '#1d2029'],
    kuning: ['#ffca1b', '#d9a400'],
    hijau: ['#00846c', '#00594a'],
    putih: ['#eff3ff', '#c3cbdd'],
  }
  const [paint, darkPaint] = paints[match[1]] || paints.merah
  let parts = buildF1(paint, darkPaint)
  if (quality !== 'Ultra') parts = parts.filter((p) => !DETAIL_DROP.test(p.label))
  if (quality === 'Cepat') parts = parts.filter((p) => !CEPAT_DROP.test(p.label))
  return { parts: validateParts(parts.map(toStudio)), title: 'Formula 1', source: 'formula' }
}
