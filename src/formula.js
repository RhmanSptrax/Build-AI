import { validateParts } from '../lib/build-core.js'

// Model F1 bawaan sangat detail skala meter asli: panjang 5,6 m,
// lebar 2,0 m, wheelbase 3,6 m, ban diameter 0,72 m lebar 0,40 m.
// Disusun dari DIY Uni yang memang masuk akal untuk F1; bentuk hias
// seperti Heart/Moon/Pentagram sengaja tidak dipaksakan.
// Brief sederhana memakai model ini; brief khusus tetap lewat AI.
let n = 0
const P = (diy, label, pos, scale, color, step, stepName, rot = [0, 0, 0]) =>
  ({ id: ++n, diy, label, pos, scale, rot, color, step, stepName })

// Mobil F1 detail skala meter asli: panjang 5,6 m, lebar 2,0 m,
// wheelbase 3,6 m, ban diameter 0,72 m lebar 0,40 m. Hidung di +x.
// Memakai DIY yang memang masuk akal untuk F1 (bentuk hias seperti
// Heart/Moon/Pentagram sengaja tidak dipaksakan supaya tetap mirip F1).
function buildF1(paint, darkPaint) {
  n = 0; const a = []
  const RED = paint, DARKRED = darkPaint, CARBON = '#14171c', TIRE = '#101114',
    WHITE = '#f5f5f5', YELLOW = '#ffd500', METAL = '#9aa3ad', GREY = '#2b2f36'
  const S1 = 'Lantai dan sasis', S2 = 'Sayap depan dan hidung', S3 = 'Kokpit dan halo',
    S4 = 'Sidepod', S5 = 'Airbox dan penutup mesin', S6 = 'Sayap belakang dan diffuser',
    S7 = 'Roda', S8 = 'Suspensi dan detail akhir'
  // balok penghubung dua titik (suspensi, pilar, stalk) dari Cylinder/Tube
  const beam = (p1, p2, r, color, step, stepName, label = 'Penghubung', diy = 'Cylinder') => {
    const dx = p2[0] - p1[0], dy = p2[1] - p1[1], dz = p2[2] - p1[2]
    const L = Math.hypot(dx, dy, dz)
    const yaw = Math.atan2(dz, -dx) * 180 / Math.PI
    const tilt = 90 - Math.asin(dy / L) * 180 / Math.PI
    a.push(P(diy, label, [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, (p1[2] + p2[2]) / 2],
      [r * 2, L, r * 2], color, step, stepName, [0, yaw, tilt]))
  }
  const sides = [-1, 1]

  // ---- Tahap 1: lantai, plank, sasis bawah ----
  a.push(P('Cube','Lantai depan',[0.72,0.09,0],[1.75,0.05,1.15],CARBON,1,S1))
  a.push(P('Cube','Lantai tengah',[-0.35,0.09,0],[1.6,0.05,1.85],CARBON,1,S1))
  a.push(P('Cube','Lantai belakang',[-1.55,0.10,0],[1.1,0.05,1.7],CARBON,1,S1))
  a.push(P('Cube','Plank kayu',[0.1,0.055,0],[3.4,0.03,0.32],'#8b5e3c',1,S1))
  a.push(P('Wedge','Tea tray',[2.15,0.13,0],[0.85,0.16,0.72],CARBON,1,S1))
  a.push(P('Cube','Blok skid depan',[1.9,0.045,0],[0.5,0.03,0.2],METAL,1,S1))
  a.push(P('Cube','Blok skid belakang',[-1.5,0.045,0],[0.5,0.03,0.2],METAL,1,S1))
  sides.forEach(s => {
    // floor edge wing + strake lantai
    a.push(P('Cube','Floor edge wing',[0.15,0.14,s*0.94],[2.1,0.025,0.16],CARBON,1,S1,[s*14,0,0]))
    a.push(P('Cube','Floor edge wing belakang',[-1.35,0.16,s*0.88],[1.0,0.025,0.15],CARBON,1,S1,[s*18,0,-4]))
    for (let i = 0; i < 3; i++)
      a.push(P('Cube','Strake lantai',[0.75-i*0.42,0.15,s*(0.80-i*0.015)],[0.34,0.09,0.018],CARBON,1,S1,[0,s*10,0]))
    // bargeboard + vane
    a.push(P('Cube','Bargeboard',[1.05,0.30,s*0.62],[0.55,0.42,0.025],CARBON,1,S1,[0,s*-18,0]))
    for (let i = 0; i < 2; i++)
      a.push(P('Right angle triangle','Vane bargeboard',[1.22-i*0.16,0.24,s*(0.52+i*0.05)],[0.3,0.3,0.6],CARBON,1,S1,[0,s*-18,0]))
    a.push(P('Arrowhead','Deflektor lantai',[0.72,0.18,s*0.86],[0.42,0.16,0.5],RED,1,S1,[0,s>0?0:180,0]))
    for (let i = 0; i < 2; i++)
      a.push(P('Regular prism','Vortex generator lantai',[0.55-i*0.5,0.17,s*0.88],[0.22,0.13,0.35],CARBON,1,S1,[0,s*20,0]))
    a.push(P('Corner wedge','Sudut depan lantai',[1.52,0.13,s*0.50],[0.35,0.10,0.30],CARBON,1,S1,[0,s>0?0:180,0]))
  })
  // tub sasis bawah menirus
  a.push(P('Cube','Sasis bawah depan',[1.15,0.30,0],[1.5,0.38,0.52],RED,1,S1))
  a.push(P('Cube','Sasis bawah tengah',[0.25,0.32,0],[1.1,0.44,0.62],RED,1,S1))
  a.push(P('Cube','Sasis bawah belakang',[-0.75,0.34,0],[1.1,0.48,0.66],DARKRED,1,S1))
  a.push(P('Cube','Struktur tabrak belakang',[-1.85,0.36,0],[0.9,0.34,0.4],CARBON,1,S1))

  // ---- Tahap 2: sayap depan berlapis + hidung ----
  a.push(P('Cube','Sayap depan bidang utama tengah',[2.62,0.10,0],[0.42,0.03,0.9],CARBON,2,S2,[0,0,-5]))
  sides.forEach(s => {
    a.push(P('Cube','Sayap depan bidang utama',[2.60,0.11,s*0.70],[0.44,0.03,0.62],CARBON,2,S2,[0,0,-5]))
    // tiga flap bertumpuk, tiap flap dua segmen
    const flaps = [[2.50,0.17,-16],[2.40,0.25,-26],[2.31,0.33,-36]]
    flaps.forEach(([x,y,tilt],fi) => {
      a.push(P('Cube','Flap sayap depan '+(fi+1),[x,y,s*0.52],[0.30,0.022,0.44],CARBON,2,S2,[0,0,tilt]))
      a.push(P('Cube','Flap sayap depan luar '+(fi+1),[x-0.02,y+0.015,s*0.86],[0.28,0.022,0.30],fi===2?RED:CARBON,2,S2,[0,0,tilt-4]))
    })
    a.push(P('Cube','Gurney flap depan',[2.19,0.40,s*0.68],[0.05,0.07,0.72],CARBON,2,S2,[0,0,-36]))
    a.push(P('Cube','Endplate sayap depan',[2.52,0.19,s*0.995],[0.58,0.22,0.025],RED,2,S2))
    a.push(P('Cube','Footplate sayap depan',[2.58,0.06,s*0.97],[0.62,0.03,0.12],CARBON,2,S2))
    a.push(P('Cube','Cascade winglet',[2.38,0.44,s*0.90],[0.26,0.02,0.20],CARBON,2,S2,[0,s*-12,-22]))
    a.push(P('Cube','Cascade winglet kecil',[2.30,0.50,s*0.84],[0.18,0.02,0.14],CARBON,2,S2,[0,s*-12,-30]))
    for (let i = 0; i < 3; i++)
      a.push(P('Cube','Strake bawah sayap depan',[2.55,0.05,s*(0.45+i*0.22)],[0.4,0.06,0.018],CARBON,2,S2))
    beam([2.38,0.30,s*0.10],[2.52,0.13,s*0.16],0.028,CARBON,2,S2,'Pilar hidung ke sayap')
    // kamera hidung
    a.push(P('Cube','Pod kamera hidung',[1.72,0.52,s*0.24],[0.20,0.09,0.10],CARBON,2,S2))
    a.push(P('Sphere','Lensa kamera hidung',[1.83,0.52,s*0.24],[0.07,0.07,0.07],GREY,2,S2))
  })
  // hidung menirus bertahap dari kokpit ke ujung
  a.push(P('Thin Arch','Flap lengkung sayap depan',[2.26,0.34,0],[0.30,0.13,1.55],CARBON,2,S2,[0,0,-18]))
  a.push(P('Wedge','Hidung pangkal',[1.28,0.47,0],[0.85,0.34,0.40],RED,2,S2))
  a.push(P('Wedge','Hidung tengah',[1.95,0.40,0],[0.75,0.26,0.32],RED,2,S2))
  a.push(P('Wedge','Hidung depan',[2.42,0.335,0],[0.55,0.19,0.26],RED,2,S2))
  a.push(P('Square frustum','Ujung hidung',[2.68,0.29,0],[0.30,0.20,0.24],DARKRED,2,S2,[0,0,90]))
  a.push(P('Cube','Saluran S-duct',[1.05,0.60,0],[0.34,0.07,0.22],CARBON,2,S2,[0,0,-10]))
  a.push(P('Cube','Stripe hidung putih',[1.75,0.515,0],[0.9,0.025,0.08],WHITE,2,S2,[0,0,-7]))
  a.push(P('Cube','Stripe hidung kuning',[1.75,0.505,0],[0.9,0.02,0.045],YELLOW,2,S2,[0,0,-7]))
  a.push(P('Circle','Lingkaran nomor hidung',[1.62,0.565,0],[0.22,0.35,0.22],WHITE,2,S2,[0,0,-8]))
  a.push(P('Cube','Angka 1 hidung',[1.62,0.59,0],[0.12,0.02,0.04],CARBON,2,S2,[0,0,-8]))
  // pitot tube di hidung
  beam([1.55,0.56,0],[1.55,0.78,0],0.012,METAL,2,S2,'Pitot tube tegak')
  beam([1.55,0.78,0],[1.78,0.78,0],0.012,METAL,2,S2,'Pitot tube maju')

  // ---- Tahap 3: kokpit, pembalap, halo, setir, spion ----
  sides.forEach(s => {
    a.push(P('Cube','Dinding kokpit',[0.55,0.56,s*0.30],[1.15,0.30,0.10],RED,3,S3))
    a.push(P('Cube','Bahu kokpit',[0.95,0.60,s*0.26],[0.45,0.24,0.12],RED,3,S3,[0,s*8,0]))
    a.push(P('Round rectangle','Padding kokpit',[0.38,0.72,s*0.27],[0.55,0.20,0.8],CARBON,3,S3))
    a.push(P('Cube','Headrest samping',[0.12,0.74,s*0.20],[0.34,0.22,0.10],'#20242b',3,S3))
  })
  a.push(P('Cube','Headrest belakang',[-0.02,0.74,0],[0.16,0.26,0.42],'#20242b',3,S3))
  a.push(P('Cube','Sandaran kursi',[0.05,0.58,0],[0.14,0.42,0.40],GREY,3,S3,[0,0,14]))
  a.push(P('Body','Bahu pembalap',[0.20,0.64,0],[0.52,0.55,0.52],'#1d4ed8',3,S3,[0,0,90]))
  a.push(P('Head','Helm pembalap',[0.34,0.86,0],[0.36,0.36,0.36],YELLOW,3,S3))
  a.push(P('Sphere','Visor helm',[0.415,0.885,0],[0.30,0.24,0.31],CARBON,3,S3))
  a.push(P('Cube','Stripe helm',[0.34,1.025,0],[0.30,0.035,0.07],RED,3,S3))
  a.push(P('Cube','Spoiler helm',[0.185,0.92,0],[0.06,0.05,0.24],CARBON,3,S3))
  // setir
  a.push(P('Thick Ring','Setir',[0.74,0.72,0],[0.36,0.32,0.36],CARBON,3,S3,[0,0,90]))
  a.push(P('Cube','Palang setir',[0.74,0.72,0],[0.035,0.05,0.30],GREY,3,S3))
  a.push(P('Square board','Layar setir',[0.72,0.74,0],[0.16,0.5,0.20],'#0ea5e9',3,S3,[0,0,90]))
  sides.forEach(s => a.push(P('Cube','Grip setir',[0.74,0.72,s*0.155],[0.05,0.16,0.05],CARBON,3,S3)))
  beam([0.72,0.70,0],[0.95,0.62,0],0.03,CARBON,3,S3,'Kolom setir')
  // halo: ring pipih mengelilingi kokpit + pilar depan + dudukan belakang
  a.push(P('Thin Ring','Halo',[0.40,0.95,0],[1.16,0.85,0.74],CARBON,3,S3))
  a.push(P('Thin Ring','Stripe halo',[0.40,0.99,0],[1.16,0.45,0.74],RED,3,S3))
  beam([0.96,0.58,0],[0.97,0.94,0],0.035,CARBON,3,S3,'Pilar depan halo')
  sides.forEach(s => {
    beam([-0.12,0.93,s*0.24],[-0.30,0.72,s*0.20],0.032,CARBON,3,S3,'Dudukan belakang halo')
    // spion
    beam([0.82,0.68,s*0.34],[0.80,0.84,s*0.46],0.016,CARBON,3,S3,'Stalk spion')
    a.push(P('Round rectangle','Rumah spion',[0.79,0.87,s*0.50],[0.10,0.13,1.6],RED,3,S3,[0,90,0]))
    a.push(P('Square board','Kaca spion',[0.735,0.87,s*0.50],[0.13,0.4,0.09],METAL,3,S3,[0,0,90]))
    a.push(P('Cube','Winglet spion',[0.84,0.76,s*0.44],[0.24,0.02,0.16],CARBON,3,S3,[0,s*-10,-14]))
  })

  // ---- Tahap 4: sidepod ----
  sides.forEach(s => {
    // inlet radiator menghadap depan
    a.push(P('Square frame','Bingkai inlet sidepod',[0.62,0.48,s*0.50],[0.44,0.36,1],RED,4,S4,[0,90,0]))
    a.push(P('Round rectangle','Lubang inlet sidepod',[0.58,0.48,s*0.50],[0.38,0.30,0.7],CARBON,4,S4,[0,90,0]))
    a.push(P('Cube','Splitter inlet',[0.64,0.48,s*0.50],[0.10,0.025,0.38],CARBON,4,S4))
    a.push(P('Thick Square Frame','Bingkai dalam inlet',[0.655,0.48,s*0.50],[0.36,0.28,0.8],CARBON,4,S4,[0,90,0]))
    a.push(P('Arched','Bibir atas inlet',[0.60,0.63,s*0.50],[0.46,0.30,0.30],RED,4,S4,[0,90,0]))
    a.push(P('Cube','Deflektor vertikal sidepod',[0.78,0.42,s*0.72],[0.42,0.52,0.025],CARBON,4,S4,[0,s*14,0]))
    // badan sidepod menirus ke belakang (coke bottle)
    a.push(P('Cube','Sidepod depan',[0.28,0.47,s*0.52],[0.75,0.40,0.52],RED,4,S4))
    a.push(P('Cube','Sidepod tengah',[-0.45,0.46,s*0.47],[0.80,0.38,0.44],RED,4,S4))
    a.push(P('Cube','Sidepod belakang',[-1.12,0.45,s*0.34],[0.70,0.34,0.28],DARKRED,4,S4))
    a.push(P('Wedge','Bahu sidepod',[-0.10,0.69,s*0.46],[1.35,0.14,0.46],RED,4,S4,[0,180,0]))
    a.push(P('Cube','Undercut sidepod',[-0.35,0.24,s*0.42],[1.5,0.16,0.34],CARBON,4,S4))
    a.push(P('Cube','Stripe sidepod',[ -0.25,0.56,s*0.735],[1.55,0.07,0.02],WHITE,4,S4))
    a.push(P('Cube','Stripe sidepod kuning',[-0.25,0.475,s*0.735],[1.55,0.035,0.02],YELLOW,4,S4))
    // louver pendingin di atas sidepod belakang
    for (let i = 0; i < 4; i++)
      a.push(P('Cube','Louver pendingin',[-0.72-i*0.13,0.665,s*0.40],[0.09,0.018,0.30],CARBON,4,S4,[0,0,24]))
    a.push(P('Cube','Garis tepi sidepod',[-0.20,0.685,s*0.70],[1.7,0.03,0.03],CARBON,4,S4))
    a.push(P('Cube','Sayap kecil sidepod',[0.55,0.72,s*0.58],[0.34,0.02,0.22],CARBON,4,S4,[0,s*-8,-16]))
    a.push(P('Equilateral triangle','Finlet sidepod',[-1.38,0.62,s*0.30],[0.34,0.22,0.5],CARBON,4,S4))
  })

  // ---- Tahap 5: airbox, penutup mesin, knalpot ----
  a.push(P('Half U-shaped table','Rangka airbox',[-0.30,0.85,0],[0.44,0.34,0.58],RED,5,S5,[0,90,0]))
  a.push(P('Round rectangle','Lubang airbox',[-0.005,0.90,0],[0.36,0.28,0.7],CARBON,5,S5,[0,90,0]))
  a.push(P('Cube','Splitter airbox',[0.0,0.90,0],[0.08,0.26,0.03],CARBON,5,S5))
  a.push(P('Cube','Roll hoop',[-0.42,0.80,0],[0.30,0.42,0.34],DARKRED,5,S5))
  a.push(P('Cube','Palang T-cam',[-0.30,1.09,0],[0.10,0.045,0.44],CARBON,5,S5))
  sides.forEach(s => a.push(P('Cube','Pod T-cam',[-0.30,1.09,s*0.24],[0.14,0.07,0.09],'#f97316',5,S5)))
  beam([-0.18,1.02,0.10],[-0.18,1.24,0.10],0.008,CARBON,5,S5,'Antena airbox')
  beam([0.98,0.66,-0.14],[0.98,0.86,-0.14],0.008,CARBON,5,S5,'Antena hidung')
  a.push(P('Gem','Sensor GPS',[-0.55,1.02,0],[0.12,0.09,0.12],GREY,5,S5))
  // penutup mesin menurun ke belakang + sirip hiu
  a.push(P('Wedge','Penutup mesin depan',[-0.78,0.74,0],[0.85,0.40,0.40],RED,5,S5,[0,180,0]))
  a.push(P('Wedge','Penutup mesin tengah',[-1.45,0.64,0],[0.85,0.30,0.32],RED,5,S5,[0,180,0]))
  a.push(P('Wedge','Penutup mesin belakang',[-2.0,0.56,0],[0.70,0.22,0.26],DARKRED,5,S5,[0,180,0]))
  a.push(P('Right angle triangle','Sirip hiu',[-1.30,0.82,0],[1.65,0.44,0.45],RED,5,S5,[0,180,0]))
  a.push(P('Thick Arch','Penutup lengkung tulang mesin',[-1.25,0.63,0],[0.34,0.30,1.35],RED,5,S5,[0,90,0]))
  a.push(P('Cube','Stripe tepi sirip hiu',[-1.30,0.85,0],[1.55,0.03,0.07],WHITE,5,S5,[0,0,11]))
  sides.forEach(s => {
    a.push(P('Cube','Panel samping mesin',[-1.05,0.58,s*0.24],[1.3,0.30,0.06],DARKRED,5,S5,[s*10,0,4]))
    a.push(P('Cube','Lubang pendingin belakang',[-1.72,0.52,s*0.20],[0.34,0.16,0.05],CARBON,5,S5,[s*10,0,0]))
  })
  // knalpot utama + wastegate
  a.push(P('Tube','Knalpot utama',[-2.32,0.60,0],[0.15,0.30,0.15],METAL,5,S5,[0,0,90]))
  a.push(P('Circle','Mulut knalpot',[-2.48,0.60,0],[0.11,0.4,0.11],CARBON,5,S5,[0,0,90]))
  a.push(P('Hollow Frustum','Ujung knalpot',[-2.50,0.60,0],[0.17,0.16,0.17],GREY,5,S5,[0,0,90]))
  sides.forEach(s => a.push(P('Tube','Pipa wastegate',[-2.30,0.50,s*0.13],[0.07,0.26,0.07],GREY,5,S5,[0,0,90])))
  sides.forEach(s => a.push(P('Thick Hollow Frustum','Ujung wastegate',[-2.46,0.50,s*0.13],[0.09,0.12,0.09],METAL,5,S5,[0,0,90])))
  a.push(P('Cube','Rumah lampu hujan',[-2.42,0.42,0],[0.10,0.20,0.14],CARBON,5,S5))
  a.push(P('Cube','Lampu hujan',[-2.48,0.42,0],[0.04,0.14,0.09],'#ff2222',5,S5))
  a.push(P('Thin Square Frame','Bingkai lampu hujan',[-2.50,0.42,0],[0.17,0.20,0.7],CARBON,5,S5,[0,90,0]))

  // ---- Tahap 6: sayap belakang + diffuser ----
  beam([-1.95,0.62,0],[-2.42,0.86,0],0.045,CARBON,6,S6,'Pilar swan neck sayap belakang')
  beam([-2.10,0.55,0],[-2.48,0.82,0],0.035,CARBON,6,S6,'Pilar kedua sayap belakang')
  a.push(P('Cube','Sayap belakang bidang utama',[-2.52,0.88,0],[0.36,0.035,1.02],CARBON,6,S6,[0,0,-14]))
  a.push(P('Cube','Flap sayap belakang',[-2.66,0.99,0],[0.30,0.03,1.02],RED,6,S6,[0,0,-30]))
  a.push(P('Thin Arch','Flap lengkung sayap belakang',[-2.72,0.99,0],[0.26,0.12,0.98],CARBON,6,S6,[0,0,-24]))
  a.push(P('Cube','Gurney flap belakang',[-2.80,1.06,0],[0.04,0.08,1.02],CARBON,6,S6,[0,0,-30]))
  a.push(P('Cube','Pod aktuator DRS',[-2.62,0.94,0],[0.22,0.10,0.14],CARBON,6,S6))
  a.push(P('Cube','Beam wing atas',[-2.50,0.66,0],[0.28,0.03,0.84],CARBON,6,S6,[0,0,-18]))
  a.push(P('Cube','Beam wing bawah',[-2.42,0.56,0],[0.24,0.03,0.78],CARBON,6,S6,[0,0,-12]))
  sides.forEach(s => {
    a.push(P('Cube','Endplate sayap belakang',[-2.60,0.88,s*0.52],[0.60,0.44,0.03],RED,6,S6))
    a.push(P('Cube','Stripe endplate belakang',[-2.60,1.04,s*0.54],[0.55,0.07,0.015],WHITE,6,S6))
    for (let i = 0; i < 4; i++)
      a.push(P('Cube','Louver endplate belakang',[-2.78,0.72+i*0.11,s*0.54],[0.20,0.025,0.015],CARBON,6,S6,[0,0,-24]))
    a.push(P('Cube','Angka 1 endplate',[-2.52,0.84,s*0.545],[0.05,0.26,0.015],WHITE,6,S6))
  })
  // diffuser
  a.push(P('Cube','Ramp diffuser',[-2.28,0.20,0],[0.85,0.04,1.05],CARBON,6,S6,[0,0,-20]))
  for (let i = -2; i <= 2; i++)
    a.push(P('Cube','Strake diffuser',[-2.32,0.24,i*0.15],[0.80,0.19,0.02],CARBON,6,S6,[0,0,-20]))
  a.push(P('Cube','Gurney diffuser',[-2.68,0.36,0],[0.05,0.09,1.05],CARBON,6,S6,[0,0,-20]))
  sides.forEach(s => a.push(P('Quarter prism','Sudut diffuser',[-2.55,0.28,s*0.52],[0.5,0.34,0.5],CARBON,6,S6,[0,s>0?90:180,0])))

  // ---- Tahap 7: roda ----
  const wheels = [[1.85,'depan'],[-1.75,'belakang']]
  wheels.forEach(([x,nama]) => sides.forEach(s => {
    const z = s * 0.80, zo = s * 1.005
    a.push(P('Cylinder','Ban '+nama,[x,0.36,z],[0.70,0.40,0.70],TIRE,7,S7,[90,0,0]))
    a.push(P('Ring','Bahu ban '+nama,[x,0.36,z],[0.69,1.7,0.69],TIRE,7,S7,[90,0,0]))
    a.push(P('Thin Ring','Stripe ban '+nama,[x,0.36,zo],[0.60,0.60,0.6],YELLOW,7,S7,[90,0,0]))
    a.push(P('Circle','Penutup pelek '+nama,[x,0.36,s*0.985],[0.44,0.7,0.44],GREY,7,S7,[90,0,0]))
    a.push(P('Thin Ring','Ring pelek '+nama,[x,0.36,zo],[0.45,0.45,0.6],RED,7,S7,[90,0,0]))
    a.push(P('Hexagonal','Hub roda '+nama,[x,0.36,zo],[0.15,0.10,0.15],METAL,7,S7,[90,0,0]))
    a.push(P('Cone','Mur roda '+nama,[x,0.36,s*1.04],[0.09,0.10,0.09],RED,7,S7,[s>0?90:-90,0,0]))
    a.push(P('Cylinder','Cakram rem '+nama,[x,0.36,s*0.64],[0.34,0.05,0.34],METAL,7,S7,[90,0,0]))
    a.push(P('Cube','Kaliper rem '+nama,[x+0.13,0.44,s*0.64],[0.10,0.16,0.09],YELLOW,7,S7))
    a.push(P('Cube','Saluran rem '+nama,[x+0.05,0.40,s*0.585],[0.42,0.34,0.07],CARBON,7,S7))
    if (nama === 'depan') a.push(P('Cone frustum','Mulut saluran rem depan',[x+0.28,0.42,s*0.585],[0.20,0.22,0.20],CARBON,7,S7,[0,0,90]))
  }))

  // ---- Tahap 8: suspensi wishbone + detail akhir ----
  wheels.forEach(([x,nama],wi) => sides.forEach(s => {
    const up = [x,0.50,s*0.60], low = [x,0.25,s*0.60]
    beam([x-0.30,0.54,s*0.24],up,0.022,CARBON,8,S8,'Wishbone atas '+nama+' belakang')
    beam([x+0.30,0.54,s*0.24],up,0.022,CARBON,8,S8,'Wishbone atas '+nama+' depan')
    beam([x-0.32,0.24,s*0.26],low,0.024,CARBON,8,S8,'Wishbone bawah '+nama+' belakang')
    beam([x+0.32,0.24,s*0.26],low,0.024,CARBON,8,S8,'Wishbone bawah '+nama+' depan')
    beam([x+(wi?0.34:-0.34),0.38,s*0.24],[x,0.38,s*0.60],0.018,CARBON,8,S8,'Track rod '+nama)
    if (wi === 0) beam([x-0.28,0.64,s*0.18],[x,0.28,s*0.58],0.020,CARBON,8,S8,'Pushrod depan')
    else beam([x+0.28,0.30,s*0.20],[x,0.56,s*0.58],0.020,CARBON,8,S8,'Pullrod belakang')
    a.push(P('Cube','Upright roda '+nama,[x,0.38,s*0.60],[0.14,0.34,0.10],GREY,8,S8))
  }))
  sides.forEach(s => {
    a.push(P('Eighth ball','Sensor suhu ban depan',[1.62,0.62,s*0.52],[0.16,0.16,0.16],CARBON,8,S8,[0,s>0?0:90,0]))
    a.push(P('Cube','Winglet lantai belakang',[-1.95,0.30,s*0.78],[0.5,0.025,0.24],CARBON,8,S8,[s*16,0,-8]))
    a.push(P('Semi tube','Pelindung knalpot samping',[-2.05,0.60,s*0.22],[0.30,0.34,0.30],GREY,8,S8,[0,0,90]))
  })
  a.push(P('Hemisphere','Kubah sensor kokpit',[0.92,0.70,0],[0.20,0.20,0.20],CARBON,8,S8,[180,0,0]))
  a.push(P('Thick Hollow Cylinder','Cincin pengisi bahan bakar',[-0.62,0.86,0.16],[0.13,0.06,0.13],METAL,8,S8))
  a.push(P('Thin Hollow Cylinder','Cincin sensor airbox',[-0.30,1.06,-0.16],[0.10,0.05,0.10],GREY,8,S8))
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
    [cx * sz - sx * sy * cz, cx * cz + sx * sy * sz, -sx * cy],
    [sx * sz + cx * sy * cz, sx * cz - cx * sy * sz, cx * cy],
  ]
  const Q = [R[2].map((v) => -v), R[1], R[0]]
  const ey = Math.asin(Math.max(-1, Math.min(1, Q[0][2])))
  const ex = Math.atan2(-Q[1][2], Q[2][2])
  const ez = Math.atan2(-Q[0][1], Q[0][0])
  return {
    ...p,
    pos: [-p.pos[2], p.pos[1], p.pos[0]],
    rot: [ex, ey, ez].map((r) => Math.round(((r * 180) / Math.PI) * 100) / 100),
  }
}

const DETAIL_DROP =
  /Strake|Louver|Vane|Vortex|Gurney|Cascade|Antena|Sensor|Stripe|Angka|Lingkaran|Pitot|kamera|Finlet|Deflektor|Winglet|Garis tepi|Bibir|Bingkai dalam|Mulut|Ujung wastegate|Kaliper|Cakram|Mur roda|Hub roda|Ring pelek|Stripe ban|Sudut depan lantai|Cincin/
const CEPAT_DROP =
  /Flap|Headrest|Padding|Spion|Setir|Grip|Visor|Splitter|Undercut|Panel samping|Lubang pendingin|Pod|Saluran rem|Upright|Track rod|Pushrod|Pullrod|Wishbone bawah|Saluran S-duct|Tea tray|Blok skid|Plank|Floor edge|Bargeboard|wastegate|Lampu hujan|T-cam|Roll hoop|Sirip hiu|Bahu sidepod|Bahu kokpit|Sandaran|Spoiler helm|Kolom setir|Layar setir|Palang setir|Dudukan belakang halo|Aktuator|Knalpot|Pelindung knalpot|Sayap kecil/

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
