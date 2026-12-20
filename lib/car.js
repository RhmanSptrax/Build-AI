import { snapColor, UNI_BASIC_PALETTE } from './palette.js'

// Parametric body surfaces, all dimensions in meters. The AI chooses the
// proportions and finish. No model is produced without a valid design row.
export function carRows(spec) {
  if (!spec || typeof spec !== 'object') return []
  const { length: L, width: W, height: H, paint } = spec
  if (![L, W, H].every(Number.isFinite) || L < 2 || L > 7 || W < 1 || W > 3 ||
      H < 0.8 || H > 2.8 || L < W * 1.5 || H > L * 0.75) return []
  const color = Number.isInteger(paint) ? UNI_BASIC_PALETTE[paint - 1] : paint
  if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) return []
  const body = snapColor(color)
  const detail = spec.mode === 'Detail' || spec.mode === 'Ultra'
  const ultra = spec.mode === 'Ultra'
  const clamp = (v, lo, hi, fallback) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : fallback))
  const r = clamp(spec.radius, L * .055, Math.min(H * .295, L * .105), Math.min(.25 * H, .078 * L))
  const axle = clamp(spec.wheelbase, .5 * L, .72 * L, .61 * L) / 2
  const belt = clamp(spec.belt, Math.max(2.09 * r, H * .53), .76 * H, .63 * H)
  const front = clamp(spec.front, .09 * L, .29 * L, .19 * L)
  const rear = clamp(spec.rear, -.44 * L, -.21 * L, -.34 * L)
  const runF = clamp(spec.windshield, .04 * L, .23 * L, .145 * L)
  const runR = clamp(spec.backlight, .025 * L, Math.min(.2 * L, front - rear - runF - .12 * L), .12 * L)
  const a = front - runF, b = rear + runR
  const glassH = H - belt - .045
  const glassW = W * .83
  const track = W * .448
  const tyre = W * .134
  const half = L / 2
  const rows = []
  let stage
  const step = (n, name) => { stage = { step: n, stepName: name } }
  const add = (diy, label, x, y, z, w, h, d, c, rot = 0) => {
    const dims = [x, y, z, w, h, d].map(v => +v.toFixed(5))
    rows.push({ stage, row: [diy, label, ...dims, c, rot] })
  }
  const panel = (...args) => add('Round rectangle', ...args)
  const slab = (label, y, z, w, h, d, c) => panel(label, 0, y, z, w, d, h, c, [90, 0, 0])
  const wheel = [0, 0, 90], side = [0, 90, 0]
  const glass = '#232c47'
  const sideName = s => s < 0 ? ' kiri' : ' kanan'
  const endName = s => s < 0 ? ' belakang' : ' depan'
  step(1, 'Roda dan gandar')
  for (const e of [-1, 1]) {
    add('Cylinder', 'Gandar' + endName(e), 0, r, e * axle, r * .38, 2 * track, r * .38, 5, wheel)
    for (const s of [-1, 1]) {
      const label = endName(e) + sideName(s)
      const face = track + tyre / 2
      add('Cylinder', 'Ban' + label, s * track, r, e * axle, 2 * r, tyre, 2 * r, 6, wheel)
      add('Circle', 'Pelek' + label, s * face, r, e * axle, 1.36 * r, .025, 1.36 * r, detail ? 5 : 3, wheel)
      add('Circle', 'Pusat roda' + label, s * (face + .018), r, e * axle, .42 * r, .035, .42 * r, 4, wheel)
    }
  }
  step(2, 'Sasis dan bodi')
  slab('Sasis', r * .7, 0, W * .77, r * .52, L * .94, 6)
  const base = Math.max(1.73 * r, belt - .19 * H)
  slab('Bodi bawah', (base + .675 * r) / 2, 0, W * .82, base - .60 * r, L * .98, body)
  slab('Bahu bodi', (base + belt) / 2, 0, W, belt - base, L, body)
  for (const s of [-1, 1]) {
    const name = sideName(s)
    panel('Pintu' + name, s * W * .435, (belt + r * .65) / 2, 0,
      2 * axle - 2.08 * r, belt - .65 * r, W * .116, body, side)
    for (const e of [-1, 1])
      add('Arched', 'Spakbor' + name + endName(e), s * W * .45, 1.755 * r, e * axle,
        2.34 * r, .77 * r, W * .12, body, side)
  }
  step(3, 'Kabin dan kaca')
  const mid = belt + glassH / 2
  add('Cube', 'Kaca samping', 0, mid, (a + b) / 2, glassW, glassH, a - b, glass)
  for (const e of [-1, 1]) {
    const run = e > 0 ? runF : runR
    const z = e > 0 ? a + run / 2 : b - run / 2
    add('Wedge', 'Kaca' + endName(e), 0, mid, z, run, glassH, glassW, glass, [0, -90 * e, 0])
    const angle = -e * Math.atan2(run, glassH) * 180 / Math.PI
    for (const s of [-1, 1])
      add('Cube', 'Pilar' + endName(e) + sideName(s), s * glassW * .492, mid, z,
        W * .044, Math.hypot(glassH, run), .075, body, [angle, 0, 0])
  }
  slab('Atap', H - .035, (a + b) / 2, glassW * 1.05, .07, a - b + .15, body)
  step(4, 'Bumper dan lampu')
  for (const e of [-1, 1]) {
    const name = endName(e)
    panel('Bumper' + name, 0, r * 1.19, e * (half - .115), W * .92, r * 1.16, .25, body)
    panel('Lis bawah' + name, 0, .61 * r, e * (half - .085), W * .93, .095, .25, 6)
    for (const s of [-1, 1])
      panel('Lampu' + name + sideName(s), s * W * .31, r * 1.59, e * (half + .029),
        W * .245, r * .34, .032, e > 0 ? 1 : 16)
  }
  panel('Kisi depan', 0, r * 1.17, half + .018, W * .44, r * .68, .05, 6)
  step(5, 'Panel dan bingkai')
  for (const s of [-1, 1]) {
    const name = sideName(s)
    panel('Dudukan spion' + name, s * W * .468, belt + .045, front - .095, W * .16, .065, .075, 6)
    add('Sphere', 'Spion' + name, s * W * .56, belt + .072, front - .095, W * .12, .105, .14, body)
    if (!detail) continue
    panel('Pilar tengah' + name, s * glassW / 2, mid, (a + b) / 2, .085, glassH, .055, 6, side)
    panel('Ambang' + name, s * W * .47, .65 * r, 0, 2 * axle - 2 * r, .085, .12, 6, side)
    panel('Lis kaca' + name, s * glassW / 2, belt, (front + rear) / 2, front - rear, .045, .07, 5, side)
    for (const e of [-1, 1]) {
      const z = e * (axle - 1.23 * r) * .65
      panel('Gagang' + name + endName(e), s * W * .509, belt * .83, z, .16, .048, .045, 4, side)
      panel('Reflektor' + name + endName(e), s * W * .35, r * .95, e > 0 ? half + .05 : -half - .01, .14, .04, .018, e > 0 ? 9 : 7)
    }
  }
  if (!detail) return rows
  step(6, 'Detail velg')
  for (const e of [-1, 1]) for (const s of [-1, 1]) {
    const label = endName(e) + sideName(s)
    const x = s * (track + tyre / 2 + .017)
    add('Ring', 'Bibir pelek' + label, x, r, e * axle, 1.39 * r, .032, 1.39 * r, 3, wheel)
    const count = ultra ? 10 : 7
    for (let i = 0; i < count; i++) {
      const t = i * Math.PI * 2 / count
      const spoke = (rad) => [x, r + rad * Math.cos(t), e * axle + rad * Math.sin(t)]
      add('Cube', 'Jari pelek' + label + ' ' + (i + 1), ...spoke(r * .4),
        .052, r * .48, .055, 3, [t * 180 / Math.PI, 0, 0])
      if (ultra && i % 2 === 0) {
        const [, y, z] = spoke(r * .136)
        add('Circle', 'Baut' + label + ' ' + (i / 2 + 1), x + s * .021, y, z, .032, .018, .032, 6, wheel)
      }
    }
  }
  step(7, 'Kisi dan detail lampu')
  for (let i = -5; i <= 5; i++)
    panel('Sirip kisi ' + (i + 6), i * W * .036, r * 1.17, half + .044, .025, .54 * r, .025, 5)
  for (const s of [-1, 1]) {
    add('Cylinder', 'Knalpot' + sideName(s), s * W * .32, .62 * r, -half, .125, .17, .125, 4, [90, 0, 0])
    add('Circle', 'Ujung knalpot' + sideName(s), s * W * .32, .62 * r, -half - .086, .093, .018, .093, 6, [90, 0, 0])
    for (const e of [-1, 1]) for (let i = 0; i < 3; i++)
      panel('Lensa' + endName(e) + sideName(s) + ' ' + (i + 1), s * W * (.24 + .07 * i),
        1.59 * r, e * (half + .047), W * .055, .22 * r, .022, e > 0 ? 2 : 7)
  }
  step(8, 'Lis pintu dan jendela')
  for (const s of [-1, 1]) {
    const label = sideName(s)
    const seam = (a + b) / 2
    panel('Batas pintu' + label, s * W * .494, (base + .85 * r) / 2, seam,
      .018, base - .85 * r, .018, 5, side)
    panel('Lis samping' + label, s * W * .494, .96 * r, 0,
      2 * axle - 2.42 * r, .045, .027, 5, side)
    panel('Rel atap' + label, s * glassW * .492, H - .059, seam, a - b, .036, .045, 5, side)
    panel('Cermin' + label, s * W * .56, belt + .072, front - .152, W * .085, .065, .018, 3)
    for (const e of [-1, 1]) {
      const z = e * (axle - 1.23 * r) * .65
      panel('Ceruk gagang' + label + endName(e), s * W * .494, belt * .83, z,
        .21, .078, .012, 5, side)
    }
  }
  step(9, 'Ventilasi dan fasia')
  for (const s of [-1, 1]) {
    const label = sideName(s)
    panel('Intake' + label, s * W * .337, 1.03 * r, half + .018, W * .16, .48 * r, .042, 6)
    for (let i = -1; i <= 1; i++)
      panel('Kisi udara' + label + ' ' + (i + 2), s * W * .337, (1.03 + i * .115) * r,
        half + .039, W * .132, .018, .012, 5)
    for (const e of [-1, 1]) {
      panel('Bingkai lampu' + label + endName(e), s * W * .31, r * 1.59, e * (half + .006),
        W * .264, r * .43, .022, 5)
      panel('Sein' + label + endName(e), s * W * .412, r * 1.59, e * (half + .044),
        W * .03, .24 * r, .022, 8)
    }
  }
  panel('Dudukan pelat belakang', 0, r * 1.24, -half - .011, .56, .17, .05, 6)
  panel('Pelat belakang', 0, r * 1.24, -half - .039, .48, .115, .018, 2)
  panel('Lampu rem tengah', 0, H - .047, b - .068, W * .19, .039, .025, 16)
  step(10, 'Dinding ban')
  for (const e of [-1, 1]) for (const s of [-1, 1]) {
    const x = s * (track + tyre / 2)
    const label = endName(e) + sideName(s)
    add('Thin Ring', 'Garis ban' + label, x + s * .014, r, e * axle, 1.64 * r, .012, 1.64 * r, 5, wheel)
    // Relief on the outer sidewall, inside the tire's rolling radius.
    const count = ultra ? 16 : 12
    for (let i = 0; i < count; i++) {
      const t = 2 * Math.PI * i / count
      panel('Alur ban' + label + ' ' + (i + 1), x, r + .91 * r * Math.cos(t),
        e * axle + .91 * r * Math.sin(t), .09 * r, .108 * r, .014, 5,
        [t * 180 / Math.PI + 25, 90, 0])
    }
  }
  return rows
}
