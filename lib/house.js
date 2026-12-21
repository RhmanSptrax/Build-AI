// Deterministic house assembly. The AI (or the prompt) only chooses the
// parameters; every position, rotation and contact is computed here.
const clamp = (v, lo, hi, d) => Number.isFinite(+v) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, +v)) : d
const hex = (v, d) => /^#[0-9a-f]{6}$/i.test(v) ? v : d

export function houseRows(o = {}) {
  const floors = Math.round(clamp(o.floors, 1, 4, 2))
  const W = clamp(o.width, 5, 14, 8), D = clamp(o.depth, 4, 10, 6), H = clamp(o.floorHeight, 2.6, 3.4, 3)
  const flat = o.roof === 'datar'
  const wall = hex(o.wall, '#ffffff'), roof = hex(o.roofColor, '#cd2c37'), trim = hex(o.trim, '#3c3c3c')
  const glass = hex(o.glass, '#89cbf5'), door = hex(o.door, '#6b3f23'), base = '#8f8f8f'
  const rows = []
  const steps = ['Fondasi', 'Dinding', 'Pintu', 'Jendela', 'Atap']
  const add = (t, l, c, p, size, d = 'Cube', r) =>
    rows.push({ d, l, c, p, size, ...(r ? { r } : {}), t, n: steps[t - 1] })
  const y0 = .3, top = y0 + floors * H, T = .2

  add(1, 'Fondasi', base, [0, y0 / 2, 0], [W + .3, y0, D + .3])
  add(1, 'Anak tangga depan', base, [0, .075, D / 2 + .4], [1.8, .15, .5])
  for (let f = 0; f < floors; f++) {
    const y = y0 + f * H + H / 2, n = ' lantai ' + (f + 1)
    add(2, 'Dinding depan' + n, wall, [0, y, (D - T) / 2], [W, H, T])
    add(2, 'Dinding belakang' + n, wall, [0, y, -(D - T) / 2], [W, H, T])
    for (const s of [-1, 1])
      add(2, 'Dinding ' + (s < 0 ? 'kiri' : 'kanan') + n, wall, [s * (W - T) / 2, y, 0], [T, H, D - 2 * T])
    if (f) add(2, 'Lis lantai ' + (f + 1), trim, [0, y0 + f * H, 0], [W + .1, .12, D + .1])
  }

  // face: 'z' front/back walls, 'x' side walls. u runs along the wall.
  function window_(label, face, s, u, y) {
    const w = 1.1, h = 1.3, plane = (face === 'z' ? D : W) / 2
    const put = (name, c, du, dy, a, b, out, thick) => {
      const n = s * (plane + out)
      add(4, name + ' ' + label, c,
        face === 'z' ? [u + du, y + dy, n] : [n, y + dy, u + du],
        face === 'z' ? [a, b, thick] : [thick, b, a])
    }
    put('Kaca', glass, 0, 0, w, h, .01, .06)
    put('Kusen atas', trim, 0, h / 2 + .04, w + .16, .08, .04, .1)
    put('Kusen bawah', trim, 0, -h / 2 - .04, w + .24, .08, .06, .16)
    for (const k of [-1, 1]) put('Kusen ' + (k < 0 ? 'A' : 'B'), trim, k * (w / 2 + .04), 0, .08, h, .04, .1)
    put('Palang', trim, 0, 0, .05, h, .045, .03)
  }
  const spread = (span, count) => Array.from({ length: count }, (_, i) => span * ((i + .5) / count - .5))
  const side = [W * .3]
  for (let f = 0; f < floors; f++) {
    const y = y0 + f * H + H * .52, n = ' lt' + (f + 1)
    const cols = [-side[0], side[0]]
    for (const x of f ? [...cols, 0] : cols) window_('depan' + n + ' ' + x.toFixed(1), 'z', 1, x, y)
    for (const x of spread(W, W >= 7.5 ? 3 : 2)) window_('belakang' + n + ' ' + x.toFixed(1), 'z', -1, x, y)
    for (const s of [-1, 1]) for (const z of spread(D, D >= 5.5 ? 2 : 1))
      window_((s < 0 ? 'kiri' : 'kanan') + n + ' ' + z.toFixed(1), 'x', s, z, y)
  }

  add(3, 'Daun pintu', door, [0, y0 + 1.1, D / 2 + .02], [1.1, 2.2, .08])
  for (const s of [-1, 1]) add(3, 'Kusen pintu ' + (s < 0 ? 'kiri' : 'kanan'), trim, [s * .61, y0 + 1.1, D / 2 + .05], [.12, 2.2, .14])
  add(3, 'Ambang pintu', trim, [0, y0 + 2.26, D / 2 + .05], [1.34, .12, .14])
  add(3, 'Gagang pintu', '#e5da4f', [.35, y0 + 1.05, D / 2 + .09], [.08, .08, .08], 'Sphere')

  if (flat) {
    add(5, 'Atap datar', roof, [0, top + .1, 0], [W + .5, .2, D + .5])
    for (const s of [-1, 1]) {
      add(5, 'Parapet ' + (s < 0 ? 'belakang' : 'depan'), wall, [0, top + .4, s * (D / 2 + .15)], [W + .5, .4, .2])
      add(5, 'Parapet ' + (s < 0 ? 'kiri' : 'kanan'), wall, [s * (W / 2 + .15), top + .4, 0], [.2, .4, D + .1])
    }
  } else {
    const rise = W * .24, over = .45, t = .14
    const a = Math.atan2(rise, W / 2), run = (W / 2 + over) / Math.cos(a)
    for (const s of [-1, 1])
      add(5, 'Atap ' + (s < 0 ? 'kiri' : 'kanan'), roof,
        [s * ((W / 2 + over) / 2 + Math.sin(a) * t / 2), top + rise - Math.sin(a) * run / 2 + Math.cos(a) * t / 2, 0],
        [run, t, D + .8], 'Square board', [0, 0, -s * a * 180 / Math.PI])
    for (const s of [-1, 1])
      add(5, 'Dinding segitiga ' + (s < 0 ? 'belakang' : 'depan'), wall, [0, top + rise / 2, s * (D - T) / 2], [W, rise, T], 'Regular prism')
    add(5, 'Bubungan', roof, [0, top + rise + t * .8, 0], [.24, D + .82, .24], 'Cylinder', [90, 0, 0])
  }
  return rows
}
