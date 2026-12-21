import { positiveStyle } from '../lib/auto-build.js'
import { textureByName } from '../lib/textures.js'
import { expandRow } from '../lib/build-core.js'
import { caps } from '../lib/assembly.js'
import { halfExtents, physicalSize, diyScale } from '../lib/recipe.js'
import { inspection, looseParts } from './geometry.js'

const dark = '#1b1b1b',
  silver = '#b7b7b7',
  charcoal = '#3c3c3c'
const round = (x) => +x.toFixed(6)
const edge = (p, i, s = 1) => p.pos[i] + s * halfExtents(p)[i]
const flat = (p) => p.diy === 'Cube' && p.rot.every((n) => !n)
const match = (p, re) => re.test(p.label)
const side = (x) => (x < 0 ? ' kiri' : ' kanan')
const neutral = [0, 0, 0]
const axisX = [0, 0, 90],
  axisZ = [90, 0, 0]
const part = (parent, d, l, p, size, c = parent.color, r = neutral) =>
  expandRow({
    d,
    l,
    p: p.map(round),
    size,
    r,
    c,
    t: parent.step,
    n: parent.stepName,
  })[0]
const reshape = (p, diy, pos, dims, rot = neutral) => ({
  ...p,
  diy,
  pos: pos.map(round),
  rot,
  scale: diyScale(diy, dims),
})
const cylinder = (p, l, x, y, z, r, depth, c, rot) => part(p, 'Circle', l, [x, y, z], [r * 2, depth, r * 2], c, rot)

// Replace a rectangular nose with a lower deck and a sloped upper skin.
// Front and rear have opposite local X directions. Never rotate the body.
function car(parts, brief, commit) {
  const body = parts.find((p) => flat(p) && /^(bodi|body)( utama)?$/i.test(p.label))
  const tyres = parts.filter(
    (p) =>
      /^(ban|roda|tyre|wheel)\b/i.test(p.label) &&
      ['Cylinder', 'Tube'].includes(p.diy) &&
      Math.abs(p.pos[0]) > 0.2 &&
      Math.abs(p.rot[2]) === 90,
  )
  if (!body || tyres.length !== 4 || /formula|\bf1\b|truk|truck/i.test(brief)) return
  const [w, h, length] = physicalSize(body)
  if (w < 1 || length < w * 1.5 || Math.abs(body.pos[0]) > 0.01) return
  const roof = parts.find((p) => /^(kaca kabin )?atap$/i.test(p.label))
  const changed = new Map()
  const add = []
  for (const p of parts) {
    const [x, y, z] = p.pos,
      [a, b, d] = physicalSize(p)
    if (
      roof &&
      /^antena/i.test(p.label) &&
      Math.abs(x) < 0.15 &&
      b < 0.55 &&
      y > roof.pos[1] &&
      Math.abs(z - roof.pos[2]) < halfExtents(roof)[2] + 0.45 &&
      Math.abs(edge(roof, 1) - y) < 0.25
    ) {
      const at = Math.max(edge(roof, 2, -1) + 0.12, Math.min(edge(roof, 2) - 0.12, z))
      changed.set(p, reshape(p, 'Cylinder', [x, edge(roof, 1) + b / 2 - 0.015, at], [a, b, d]))
    }
    if (!flat(p)) continue
    if (
      /^(lampu|bumper|bemper|grille|spion|pegangan pintu|gagang pintu)/i.test(p.label) &&
      !/lengan|tangkai/i.test(p.label) &&
      Math.min(a, b, d) >= 0.049
    ) {
      if (/^(bumper|bemper)/i.test(p.label) && a > w * 0.75 && b > 0.18) {
        const depth = Math.max(0.26, d),
          sign = Math.sign(z)
        const center = edge(p, 2, sign) - (sign * depth) / 2
        changed.set(p, reshape(p, 'Round rectangle', [x, y, center], [a, depth, b], axisZ))
        const face = edge(p, 2, sign)
        add.push(
          part(
            p,
            'Round rectangle',
            'Intake bumper ' + p.id,
            [x, y, face + sign * 0.012],
            [a * 0.53, b * 0.61, 0.046],
            dark,
          ),
        )
        for (const s of [-1, 1])
          add.push(
            cylinder(
              p,
              'Reflektor bumper ' + p.id + side(s),
              s * a * 0.355,
              y,
              face + sign * 0.01,
              b * 0.18,
              0.052,
              sign > 0 ? '#ffffff' : '#cd2c37',
              axisZ,
            ),
          )
        continue
      }
      const sideways = Math.abs(x) > w * 0.48 && d > a
      changed.set(
        p,
        reshape(p, 'Round rectangle', p.pos, sideways ? [d, b, a] : [a, b, d], sideways ? [0, 90, 0] : neutral),
      )
    }
    if (
      !/^(kap( mesin| depan)?|bagasi|hood|trunk)$/i.test(p.label) ||
      a < w * 0.68 ||
      d < 0.4 ||
      Math.abs(x) > 0.05 ||
      b < 0.07 ||
      edge(p, 1) < edge(body, 1) - 0.005
    )
      continue
    const sign = z > body.pos[2] ? 1 : -1
    const pane = parts.find(
      (q) => q.diy === 'Square board' && (sign > 0 ? /^kaca kabin depan$/i : /^kaca kabin belakang$/i).test(q.label),
    )
    if (!pane || sign * pane.rot[0] <= 0) continue
    const theta = (Math.abs(pane.rot[0]) * Math.PI) / 180
    const run = (physicalSize(pane)[2] * Math.cos(theta)) / 2
    const base = pane.pos[1] - (physicalSize(pane)[2] * Math.sin(theta)) / 2
    if (Math.abs(base - edge(body, 1)) > 0.22 || theta < 0.35) continue
    const rise = Math.min(0.12, d * 0.105)
    const seam = pane.pos[2] + sign * (run - rise / Math.tan(theta))
    const tip = edge(p, 2, sign)
    const depth = sign * (tip - seam)
    if (depth < 0.3 || Math.abs(depth - d) > 0.6) continue
    const low = Math.max(edge(body, 1), base - 0.12)
    // The hood starts at the actual lower windshield joint. Taper the
    // outer corners in plan as well, rather than extending a square slab.
    const skin = base + rise - low
    changed.set(
      p,
      reshape(p, 'Wedge', [x, low + skin / 2 - 0.002, (tip + seam) / 2], [depth, skin, a], [0, -sign * 90, 0]),
    )
  }
  for (const p of parts.filter((p) => flat(p) && /^spion (kiri|kanan)/i.test(p.label))) {
    const [x, y, z] = p.pos,
      sign = Math.sign(x)
    if (
      Math.abs(x) - halfExtents(p)[0] < w / 2 + 0.2 &&
      !parts.some((q) => /lengan spion|tangkai spion/i.test(q.label))
    ) {
      const start = [sign * (w / 2 - 0.025), edge(body, 1) - 0.03, z - 0.055]
      add.push(
        ...expandRow({
          d: 'Cylinder',
          l: 'Tangkai spion' + side(x),
          size: [0.055, 1, 0.055],
          ends: [start, [x, y, z]],
          c: charcoal,
          t: p.step,
          n: p.stepName,
        }),
      )
    }
  }
  commit(changed, add)
  const cut = Math.min(w * 0.12, length * 0.08)
  const nose = w - 2 * cut * 0.58
  const shell = expandRow({
    d: 'Cube',
    l: 'Kontur bodi',
    p: body.pos,
    size: [w, h, length],
    outline: [
      [-length / 2, nose],
      [-length / 2 + cut, w],
      [length / 2 - cut, w],
      [length / 2, nose],
    ],
    c: body.color,
    t: body.step,
    n: body.stepName,
  })
  if (shell.length === 7 && body.texture === 'No texture' && !/kotak|boxy|klasik/i.test(brief)) {
    const [middle] = shell.splice(3, 1)
    commit(new Map([[body, { ...middle, label: body.label }]]), shell)
  }

  const rims = [],
    arches = []
  for (const tyre of tyres) {
    const [x, y, z] = tyre.pos,
      sign = Math.sign(x),
      [t, r] = halfExtents(tyre)
    const outer = Math.abs(x) + t
    if (r < 0.2 || r > 0.75 || Math.abs(outer - w / 2) > 0.28) return
    const name = (z > body.pos[2] ? ' depan' : ' belakang') + side(x)
    const rim = parts.find(
      (p) => /^(velg|pelek|rim)/i.test(p.label) && x * p.pos[0] > 0 && Math.abs(p.pos[2] - z) < 0.025,
    )
    const face = Math.max(outer, rim ? sign * edge(rim, 0, sign) : 0)
    const radius = rim ? halfExtents(rim)[1] : 0.59 * r
    if (radius > r * 0.86 || radius < 0.12) return
    if (!parts.some((p) => /jari.jari|spoke|dop roda/i.test(p.label))) {
      rims.push(cylinder(tyre, 'Cakram' + name, sign * (face + 0.004), y, z, radius, 0.018, charcoal, axisX))
      rims.push(
        part(
          tyre,
          'Thin Ring',
          'Bibir velg' + name,
          [sign * (face + 0.014), y, z],
          [2 * radius, 0.026, 2 * radius],
          silver,
          axisX,
        ),
      )
      rims.push(
        ...expandRow({
          d: 'Square board',
          l: 'Jari-jari' + name,
          p: [sign * (face + 0.016), y, z],
          spokes: [6, radius * 0.94, 0.035],
          c: silver,
          t: tyre.step,
          n: tyre.stepName,
        }),
      )
      rims.push(cylinder(tyre, 'Dop roda' + name, sign * (face + 0.042), y, z, radius * 0.28, 0.023, body.color, axisX))
    }
    if (!parts.some((p) => /spakbor|fender|lengkung roda/i.test(p.label) || p.diy === 'Thin Arch')) {
      const R = r * 1.1,
        depth = Math.max(0.064, outer - w / 2 + 0.028)
      if (y + R < edge(body, 1) + 0.12)
        arches.push(
          part(
            tyre,
            'Thin Arch',
            'Lengkung roda' + name,
            [sign * (outer + 0.008 - depth / 2), y + R / 2, z],
            [2 * R, R, depth],
            charcoal,
            [0, 90, 0],
          ),
        )
    }
  }
  commit(null, arches)
  commit(null, rims)
  const trim = []
  const back = Math.min(...tyres.map((p) => p.pos[2])),
    front = Math.max(...tyres.map((p) => p.pos[2]))
  const span = front - back - 2.35 * Math.max(...tyres.map((p) => halfExtents(p)[1]))
  if (span > 0.6 && !parts.some((p) => /lis samping/i.test(p.label))) {
    for (const sign of [-1, 1]) {
      const x = sign * (w / 2 + 0.012)
      trim.push(
        part(
          body,
          'Round rectangle',
          'Lis samping' + side(sign),
          [x, edge(body, 1, -1) + 0.065, (front + back) / 2],
          [span, 0.075, 0.038],
          charcoal,
          [0, 90, 0],
        ),
      )
      if (h > 0.32)
        trim.push(
          part(
            body,
            'Square board',
            'Garis pintu' + side(sign),
            [x, body.pos[1] + 0.055, (front + back) / 2],
            [h - 0.135, 0.018, 0.056],
            charcoal,
            [0, 0, 90],
          ),
        )
    }
  }
  const grille = parts.find((p) => flat(p) && /^grille/i.test(p.label))
  if (grille && physicalSize(grille)[1] >= 0.15) {
    const [x, y] = grille.pos,
      [a, b] = physicalSize(grille)
    for (const j of [-1, 0, 1])
      trim.push(
        part(
          grille,
          'Round rectangle',
          'Kisi grille ' + (j + 2),
          [x, y + j * b * 0.28, edge(grille, 2) + 0.005],
          [a * 0.77, 0.045, 0.018],
          j === 0 ? silver : charcoal,
        ),
      )
  }
  commit(null, trim)
}

function house(parts, brief, commit) {
  const walls = parts.filter((p) => flat(p) && /^dinding( depan.*)?$/i.test(p.label))
  const panes = parts.filter((p) => /^kaca jendela/i.test(p.label) && !/samping/i.test(p.label))
  const changes = new Map(),
    windows = []
  for (const pane of panes) {
    const [x, y, z] = pane.pos,
      [a, b, d] = halfExtents(pane)
    const wall = walls.find(
      (p) =>
        Math.abs(p.pos[0] - x) + a <= halfExtents(p)[0] + 0.005 &&
        Math.abs(p.pos[1] - y) + b <= halfExtents(p)[1] &&
        Math.abs(edge(p, 2) - z) < 0.18,
    )
    if (!wall || a < 0.2 || b < 0.2 || d > 0.08) continue
    const face = edge(wall, 2),
      front = Math.max(z + d, face + 2 * d - 0.003)
    if (front > z + d + 0.001) changes.set(pane, { ...pane, pos: [x, y, round(front - d)] })
    const bars = parts.filter(
      (p) =>
        /palang|mullion/i.test(p.label) &&
        Math.abs(p.pos[0] - x) < 0.03 &&
        Math.abs(p.pos[1] - y) < 0.04 &&
        Math.abs(p.pos[2] - z) < 0.16,
    )
    for (const bar of bars) {
      const depth = halfExtents(bar)[2]
      if (edge(bar, 2) < front + 0.005) changes.set(bar, { ...bar, pos: [x, y, round(front + depth - 0.005)] })
    }
    if (!bars.some((p) => halfExtents(p)[0] > a * 0.7))
      windows.push(
        part(pane, 'Cube', 'Palang horizontal' + side(x), [x, y, front + 0.017], [a * 2, 0.05, 0.05], '#ffffff'),
      )
    if (!bars.some((p) => halfExtents(p)[1] > b * 0.7))
      windows.push(
        part(pane, 'Cube', 'Palang vertikal' + side(x), [x, y, front + 0.011], [0.05, b * 2, 0.05], '#ffffff'),
      )
    if (!parts.some((p) => /ambang jendela|sill/i.test(p.label)))
      windows.push(
        part(
          pane,
          'Round rectangle',
          'Ambang jendela' + side(x),
          [x, y - b - 0.081, face + 0.072],
          [a * 2 + 0.29, 0.105, 0.18],
          '#e6e6e6',
        ),
      )
  }
  const sides = parts.filter((p) => flat(p) && /^dinding (kiri|kanan)$/i.test(p.label))
  if (
    sides.length === 2 &&
    panes.length === 2 &&
    !/tanpa|hanya|polos|only|(?:\d+|dua|two)\s*(?:buah )?(jendela|window)/i.test(brief)
  ) {
    const pane = panes[0],
      [a, b] = halfExtents(pane)
    if (
      sides.every(
        (q) =>
          physicalSize(q)[2] > 3 * a &&
          edge(q, 1) > pane.pos[1] + b + 0.15 &&
          edge(q, 1, -1) < pane.pos[1] - b - 0.15 &&
          !parts.some(
            (p) =>
              p !== q &&
              Math.abs(p.pos[0] - q.pos[0]) < 0.3 &&
              Math.abs(p.pos[2] - q.pos[2]) < a + halfExtents(p)[2] + 0.15 &&
              Math.abs(p.pos[1] - pane.pos[1]) < b + halfExtents(p)[1] + 0.15,
          ),
      )
    ) {
      for (const wall of sides) {
        const s = Math.sign(wall.pos[0]),
          x = edge(wall, 0, s),
          y = pane.pos[1],
          z = wall.pos[2]
        windows.push(
          part(
            pane,
            'Cube',
            'Kusen samping' + side(s),
            [x + s * 0.025, y, z],
            [0.06, 2 * b + 0.17, 2 * a + 0.17],
            charcoal,
          ),
        )
        windows.push(
          part(
            pane,
            'Square board',
            'Kaca samping' + side(s),
            [x + s * 0.072, y, z],
            [2 * b, 0.04, 2 * a],
            pane.color,
            axisX,
          ),
        )
        windows.push(
          part(pane, 'Cube', 'Palang samping' + side(s), [x + s * 0.11, y, z], [0.05, 2 * b, 0.06], charcoal),
        )
      }
    }
  }
  commit(changes, windows)

  const slopes = parts.filter(
    (p) =>
      p.diy === 'Square board' &&
      /^atap (kiri|kanan)$/i.test(p.label) &&
      !p.rot[0] &&
      !p.rot[1] &&
      Math.abs(p.rot[2]) > 10,
  )
  const roofTrim = []
  if (slopes.length === 2 && !parts.some((p) => /lisplang miring/i.test(p.label))) {
    for (const slope of slopes) {
      const [x, y, z] = slope.pos,
        [w, h, d] = physicalSize(slope)
      for (const sign of [-1, 1])
        roofTrim.push(
          part(
            slope,
            'Square board',
            'Lisplang miring' + side(x) + (sign > 0 ? ' depan' : ' belakang'),
            [x, y, z + sign * (d / 2 + 0.03)],
            [w, h + 0.085, 0.075],
            '#e6e6e6',
            slope.rot,
          ),
        )
      const angle = (slope.rot[2] * Math.PI) / 180
      roofTrim.push(
        part(
          slope,
          'Cylinder',
          'Talang bundar' + side(x),
          [x + (Math.sign(x) * Math.cos(angle) * w) / 2, y - (Math.abs(Math.sin(angle)) * w) / 2 - 0.04, z],
          [0.13, d, 0.13],
          charcoal,
          axisZ,
        ),
      )
    }
    for (const g of parts.filter((p) => p.diy === 'Regular prism' && /dinding segitiga/i.test(p.label))) {
      const [x, y, z] = g.pos,
        sign = Math.sign(z),
        [w, h] = physicalSize(g)
      if (!sign || h < 0.7 || w < 1.8 || /tanpa (ventilasi|jendela)/i.test(brief)) continue
      const radius = Math.min(h * 0.19, w * 0.09)
      const face = edge(g, 2, sign)
      roofTrim.push(cylinder(g, 'Ventilasi loteng ' + g.id, x, y, face + sign * 0.02, radius, 0.052, charcoal, axisZ))
      roofTrim.push(
        part(
          g,
          'Ring',
          'Bingkai ventilasi ' + g.id,
          [x, y, face + sign * 0.047],
          [radius * 2.12, 0.09, radius * 2.12],
          '#ffffff',
          axisZ,
        ),
      )
      for (const j of [-1, 0, 1])
        roofTrim.push(
          part(
            g,
            'Cube',
            'Kisi loteng ' + g.id + ' ' + (j + 2),
            [x, y + j * radius * 0.39, face + sign * 0.065],
            [radius * 1.65, 0.05, 0.05],
            silver,
          ),
        )
    }
    commit(null, roofTrim)
  }
  const door = parts.find((p) => flat(p) && /^daun pintu/i.test(p.label))
  if (door && !/tanpa panel|pintu kaca/i.test(brief) && !parts.some((p) => /panel pintu/i.test(p.label))) {
    const [x, y] = door.pos,
      [w, h] = physicalSize(door)
    const face = edge(door, 2)
    if (w > 0.6 && h > 1.3)
      commit(
        null,
        [-1, 1].map((sign) =>
          part(
            door,
            'Thin Square Frame',
            'Panel pintu ' + (sign > 0 ? 'atas' : 'bawah'),
            [x, y + sign * h * 0.225, face + 0.014],
            [w * 0.74, h * 0.34, 0.04],
            sign > 0 ? '#ab947a' : '#966c6c',
          ),
        ),
      )
  }
  const terrace = parts.find((p) => flat(p) && /^lantai teras/i.test(p.label))
  const posts = parts.filter((p) => flat(p) && /^tiang teras (kiri|kanan)/i.test(p.label))
  const beam = parts.find((p) => flat(p) && /^balok teras/i.test(p.label))
  if (!terrace || posts.length !== 2 || !beam) return
  const porch = [],
    revise = new Map()
  // A solid rail spanning a doorway and stair must leave a clear path.
  const barrier = parts.find((p) => flat(p) && /^pagar teras depan$/i.test(p.label))
  if (barrier && door && !/tertutup|pagar penuh|tanpa akses/i.test(brief)) {
    const [x, y, z] = barrier.pos,
      [w, h, d] = physicalSize(barrier)
    const start = edge(terrace, 1),
      end = edge(barrier, 1)
    const opening = halfExtents(door)[0] + 0.13
    if (
      Math.abs(door.pos[0] - x) < 0.05 &&
      Math.abs(z - edge(terrace, 2)) < 0.25 &&
      w > opening * 2 + 0.65 &&
      h > 0.3 &&
      end - start < 1.5 &&
      end - start > 0.45
    ) {
      for (const sign of [-1, 1]) {
        const width = w / 2 - opening
        const center = x + sign * (opening + width / 2)
        const rail = part(
          barrier,
          'Round rectangle',
          'Pegangan teras' + side(sign),
          [center, end - 0.05, z],
          [width, 0.1, d],
        )
        if (sign < 0) revise.set(barrier, rail)
        else porch.push(rail)
        const n = Math.min(8, Math.max(3, Math.ceil(width / 0.26)))
        for (let i = 0; i < n; i++) {
          const px = x + sign * (opening + 0.06 + (i * (width - 0.18)) / n)
          porch.push(
            part(
              barrier,
              'Cylinder',
              'Jeruji teras' + side(sign) + ' ' + (i + 1),
              [px, (start + end - 0.08) / 2, z],
              [i ? 0.065 : 0.105, end - start - 0.08, i ? 0.065 : 0.105],
            ),
          )
        }
      }
    }
  }
  const top = Math.max(edge(beam, 1), door ? edge(door, 1) + 0.15 : 0)
  const floor = edge(terrace, 1)
  const reach = beam.pos[2] - edge(terrace, 2, -1)
  if (reach < 0.45 || top - floor < 1.8) return
  const bh = physicalSize(beam)[1]
  revise.set(beam, { ...beam, pos: [beam.pos[0], top - bh / 2, beam.pos[2]] })
  for (const post of posts) {
    const [x, , z] = post.pos,
      [a, , d] = physicalSize(post)
    revise.set(post, reshape(post, 'Cylinder', [x, (floor + top - bh) / 2, z], [a, top - bh - floor, d]))
    for (const sign of [-1, 1]) {
      const y = sign > 0 ? top - bh - 0.07 : floor + 0.07
      porch.push(
        part(
          post,
          'Square frustum',
          'Kaki dan kepala tiang' + side(x) + ' ' + sign,
          [x, y, z],
          [a * 1.6, 0.14, d * 1.6],
          post.color,
          sign > 0 ? [180, 0, 0] : neutral,
        ),
      )
    }
  }
  if (
    !parts.some((p) => /kanopi|atap teras/i.test(p.label)) &&
    slopes.length === 2 &&
    !/tanpa (atap teras|kanopi)/i.test(brief)
  ) {
    const front = beam.pos[2] + 0.21,
      back = edge(terrace, 2, -1) - 0.2
    const rise = Math.min(0.37, Math.max(0.12, edge(slopes[0], 1, -1) - top + 0.09))
    const angle = Math.atan2(rise, front - back)
    porch.push(
      part(
        beam,
        'Square board',
        'Kanopi teras',
        [beam.pos[0], top + rise / 2 - 0.014, (front + back) / 2],
        [physicalSize(beam)[0] + 0.35, 0.1, Math.hypot(front - back, rise)],
        slopes[0].color,
        [(angle * 180) / Math.PI, 0, 0],
      ),
    )
  }
  commit(revise, porch)
}

function ship(parts, brief, commit) {
  const hull = parts
    .filter((p) => flat(p) && /^(lambung|hull)/i.test(p.label))
    .sort((a, b) => physicalSize(b)[0] - physicalSize(a)[0])[0]
  if (!hull || Math.abs(hull.pos[0]) > 0.01) return
  const [w, h, d] = physicalSize(hull)
  const lights = []
  if (
    h > 0.45 &&
    d > 1.1 &&
    !/tanpa jendela/i.test(brief) &&
    !parts.some((p) => /jendela lambung|porthole/i.test(p.label))
  ) {
    const r = Math.min(0.16, h * 0.14, d * 0.08)
    for (const sign of [-1, 1])
      for (const j of [-1, 0, 1]) {
        const x = (sign * w) / 2,
          y = hull.pos[1] + h * 0.14,
          z = hull.pos[2] + j * d * 0.29
        const name = side(x) + ' ' + (j + 2)
        lights.push(cylinder(hull, 'Jendela lambung' + name, x + sign * 0.012, y, z, r, 0.032, '#236d8f', axisX))
        lights.push(
          part(
            hull,
            'Ring',
            'Cincin jendela' + name,
            [x + sign * 0.025, y, z],
            [r * 2.2, 0.055, r * 2.2],
            '#e3c896',
            axisX,
          ),
        )
      }
    commit(null, lights)
  }
  const rig = []
  for (const sail of parts.filter((p) => p.diy === 'Right angle triangle' && /layar|jib|sail/i.test(p.label))) {
    if (Math.abs(sail.rot[1]) !== 90 || parts.some((p) => /boom|palang layar/i.test(p.label))) continue
    const [width, height] = physicalSize(sail),
      sign = Math.sign(sail.rot[1])
    const [x, y, z] = sail.pos
    const mast = parts.find(
      (p) =>
        p.diy === 'Cylinder' &&
        /tiang|mast/i.test(p.label) &&
        Math.abs(p.pos[2] - (z + (sign * width) / 2)) < 0.05 &&
        Math.abs(x - p.pos[0]) < 0.05,
    )
    if (!mast) continue
    rig.push(
      part(
        sail,
        'Cylinder',
        'Boom ' + sail.label,
        [x, y - height / 2, z],
        [0.065, width + 0.07, 0.065],
        mast.color,
        axisZ,
      ),
    )
    rig.push(
      ...expandRow({
        d: 'Cylinder',
        l: 'Tepi ' + sail.label,
        size: [0.05, 1, 0.05],
        ends: [
          [x, y - height / 2, z - (sign * width) / 2],
          [x, y + height / 2, mast.pos[2]],
        ],
        c: '#ab947a',
        t: sail.step,
        n: sail.stepName,
      }),
    )
  }
  commit(null, rig)
}

function sword(parts, brief, commit) {
  const grip = parts.find((p) => p.diy === 'Cylinder' && /^gagang/i.test(p.label) && p.rot.every((v) => !v))
  const core = parts.find((p) => /^bilah utama/i.test(p.label) && p.rot.every((v) => !v))
  const changes = new Map(),
    trim = []
  for (const p of parts) {
    if (p.diy === 'Sphere' && /permata/i.test(p.label))
      changes.set(p, reshape(p, 'Gem', p.pos, physicalSize(p), [0, 18, 0]))
    if (p.diy === 'Square board' && /pelindung tengah/i.test(p.label) && !p.rot.some(Boolean))
      changes.set(p, reshape(p, 'Round rectangle', p.pos, physicalSize(p)))
  }
  if (grip && !parts.some((p) => /lilit/i.test(p.label))) {
    const [a, h, d] = physicalSize(grip)
    if (h > 0.3)
      for (let i = 1; i <= 7; i++) {
        const y = edge(grip, 1, -1) + (i * h) / 8
        if (parts.some((p) => p.diy === 'Ring' && Math.abs(p.pos[1] - y) < 0.05)) continue
        trim.push(
          part(grip, 'Ring', 'Lilitan ' + i, [grip.pos[0], y, grip.pos[2]], [a * 1.12, 0.022, d * 1.12], charcoal),
        )
      }
  }
  if (core && !parts.some((p) => /faset bilah/i.test(p.label))) {
    const [w, h, d] = physicalSize(core)
    if (w > 0.16 && h > 0.5 && d > 0.045)
      for (const sign of [-1, 1]) {
        trim.push(
          part(
            core,
            'Wedge',
            'Faset bilah' + side(sign),
            [core.pos[0] + sign * w * 0.275, core.pos[1], edge(core, 2) + 0.014],
            [w * 0.45, 0.044, h],
            '#89cbf5',
            [90, sign > 0 ? 0 : 180, 0],
          ),
        )
      }
  }
  commit(changes, trim)
}

// Use Uni texture names and keep the model's tint and authored materials.
function material(p, brief) {
  if (p.texture !== 'No texture' || /tanpa tekstur|polos|no texture/i.test(brief)) return p
  const name =
    /^(daun pintu|tiang teras|pegangan teras|geladak|lambung|kabin$)/i.test(p.label) && /kayu|wood/i.test(brief)
      ? 'Wood grain'
      : /^(fondasi|tangga teras)/i.test(p.label)
        ? 'Stone bricks'
        : /^(atap kiri|atap kanan|kanopi teras)/i.test(p.label)
          ? 'Tile'
          : /^(dinding|plafon)/i.test(p.label)
            ? 'White walls'
            : /^(gagang kayu|lilitan)/i.test(p.label)
              ? 'Leather'
              : /^(velg|pelek|jari-jari|bibir velg|faset bilah|cincin jendela|kisi grille)/i.test(p.label)
                ? 'Alloy'
                : /^(layar utama|jib)\b/i.test(p.label)
                  ? 'Flax'
                  : null
  if (!name) return p
  const t = textureByName(name)
  return t ? { ...p, texture: name, textureSlug: t.slug, tilingValue: name === 'Tile' ? 1.1 : 0.75 } : p
}

// Every batch is atomic. Keep the last accepted version when a batch
// would leave a support floating, introduce collisions or exceed budget.
export function ultraFit(parts, brief) {
  if (
    /\b(low[ -]?poly|voxel|kotak[ -]?kotak)\b/.test(positiveStyle(brief)) ||
    !parts.length ||
    parts.length >= caps.Ultra ||
    parts.some((p) => p.locked || p.joint || p.module || p.copyOf || p.nodeKey) ||
    /\b(map|peta|kota|city)\b|tanpa detail|exploded|terpisah|asimetris|\d+\s*(part|bagian|diy|komponen)/i.test(brief)
  )
    return parts
  if (
    parts.some(
      (p) =>
        p.ultraDetail ||
        /^(bibir velg|lisplang miring|bingkai ventilasi|dop roda|jeruji teras|kontur bodi|cincin jendela|faset bilah|lilitan)\b/i.test(
          p.label,
        ),
    )
  )
    return parts
  let best = parts
  let warnings
  function commit(replace, add) {
    if (!replace?.size && !add.length) return
    if (best.length + add.length > caps.Ultra || add.some((p) => !p)) return
    const trial = best.map((p) => replace?.get(p) ?? p).concat(add)
    if (trial.some((p) => p.pos.some((n) => !Number.isFinite(n) || Math.abs(n) > 60))) return
    const candidate = trial.map((p, i) => (p.id === i + 1 ? p : { ...p, id: i + 1 }))
    warnings ??= inspection(best)
    const next = inspection(candidate)
    if (next.some((w) => !warnings.some((v) => v.id === w.id && v.reason === w.reason && v.other === w.other))) return
    const old = new Set(looseParts(best).map((p) => p.id))
    if (looseParts(candidate).some((p) => !old.has(p.id))) return
    best = candidate
    warnings = next
  }
  if (/mobil|sedan|suv|\bcar\b|coupe/i.test(brief)) car(parts, brief, commit)
  if (/rumah|house|villa|pondok/i.test(brief)) house(parts, brief, commit)
  if (/kapal|perahu|boat|ship/i.test(brief)) ship(parts, brief, commit)
  if (/pedang|sword|belati/i.test(brief)) sword(parts, brief, commit)
  const finished = best.map((p) => material(p, brief))
  if (best === parts && finished.every((p, i) => p === parts[i])) return parts
  return finished.sort((a, b) => a.step - b.step).map((p, i) => ({ ...p, id: i + 1, ultraDetail: true }))
}
