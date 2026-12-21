import { expandRow, expandProgram } from '../lib/build-core.js'
import { caps } from '../lib/assembly.js'
import { diyScale, physicalSize, halfExtents } from '../lib/recipe.js'
import { dedupeParts, looseParts, inspection } from './geometry.js'

const round = (n) => +n.toFixed(6)
const box = (p) => p.diy === 'Cube' && p.rot.every((n) => n === 0)
const edge = (p, k, sign = 1) => p.pos[k] + sign * halfExtents(p)[k]
const near = (a, b, t = 0.002) => Math.abs(a - b) <= t
const size = (p, pos, dims) => ({ ...p, pos: pos.map(round), scale: diyScale(p.diy, dims) })
const has = (p, re) => re.test(p.label)
const single = (rows) => (rows.length === 1 ? rows[0] : null)
const piece = (host, l, p, size, d = 'Cube', r = [0, 0, 0], c = host.color) =>
  expandRow({ d, l, p: p.map(round), size, r, c, t: host.step, n: host.stepName })[0]

// Match the local opening, not just the word "kusen": door and window
// rails often share a label and elevation on the same facade.
function frameWindows(parts, limit) {
  const out = parts.slice()
  for (const glass of parts.filter((p) => box(p) && has(p, /kaca jendela|window glass/i))) {
    const [x, y, z] = glass.pos,
      [w, h, d] = physicalSize(glass)
    if (d > 0.16 || w < 0.3 || h < 0.3) continue
    const rails = parts.filter(
      (p) =>
        box(p) &&
        has(p, /kusen|bingkai|frame/i) &&
        near(p.pos[0], x, 0.025) &&
        near(p.pos[2], z, 0.12) &&
        physicalSize(p)[0] > w &&
        near(Math.abs(p.pos[1] - y), h / 2, 0.18),
    )
    const top = single(rails.filter((p) => p.pos[1] > y))
    const bottom = single(rails.filter((p) => p.pos[1] < y))
    if (!top || !bottom || !near(physicalSize(top)[0], physicalSize(bottom)[0])) continue
    const width = (physicalSize(top)[0] - w) / 2
    const low = edge(bottom, 1),
      high = edge(top, 1, -1)
    const post = single(
      parts.filter(
        (p) =>
          box(p) &&
          has(p, /kusen samping|side frame/i) &&
          near(p.pos[0], x, 0.02) &&
          near(p.pos[1], y, 0.05) &&
          near(p.pos[2], top.pos[2], 0.02),
      ),
    )
    if (
      !post ||
      !out.includes(post) ||
      width < 0.05 ||
      width > 0.18 ||
      !near(physicalSize(post)[0], width, 0.025) ||
      !near(high - low, h, 0.16) ||
      high - low < h - 0.005 ||
      out.length >= limit
    )
      continue
    if (
      parts.some(
        (p) =>
          p !== post &&
          has(p, /kusen|frame/i) &&
          near(p.pos[1], y, 0.03) &&
          near(p.pos[2], z, 0.12) &&
          near(Math.abs(p.pos[0] - x), (w + width) / 2, 0.05),
      )
    )
      continue
    const mid = (high + low) / 2
    const upright = (sign) => ({
      ...size(post, [x + (sign * (w + width)) / 2, mid, post.pos[2]], [width, high - low, physicalSize(post)[2]]),
      label: 'Kusen jendela ' + (x < 0 ? 'kiri' : 'kanan') + ' · ' + (sign < 0 ? 'kiri' : 'kanan'),
    })
    out[out.indexOf(post)] = upright(-1)
    out.push({ ...upright(1), uid: undefined })
    out[out.indexOf(glass)] = size(glass, [x, mid, z], [w, high - low, d])
    for (const bar of parts.filter(
      (p) =>
        has(p, /palang jendela|mullion/i) &&
        near(p.pos[0], x) &&
        near(p.pos[1], y) &&
        near(p.pos[2], z, 0.1) &&
        near(halfExtents(p)[1] * 2, h),
    )) {
      const dims = physicalSize(bar)
      const axis = dims.findIndex((v) => near(v, h))
      if (axis >= 0) {
        dims[axis] = high - low
        out[out.indexOf(bar)] = size(bar, [x, mid, bar.pos[2]], dims)
      }
    }
  }
  return out.every((p, i) => p === parts[i]) ? parts : out
}

// Only reuse the facade dimensions when both plain side walls are free.
function sideWindows(parts, limit, brief) {
  if (
    limit - parts.length < 4 ||
    /tanpa|polos|kosong|hanya|only|blank|(?:\d+|satu|dua|tiga|empat|lima|enam|two|one)\s*(?:buah )?(?:jendela|window)/i.test(
      brief,
    )
  )
    return parts
  const walls = parts.filter((p) => box(p) && /^dinding samping/i.test(p.label))
  const frame = parts.find((p) => box(p) && /^kusen jendela/i.test(p.label) && physicalSize(p)[0] > 0.5)
  if (walls.length !== 2 || !frame || !near(walls[0].pos[0], -walls[1].pos[0])) return parts
  const glass = parts.find(
    (p) =>
      /^kaca jendela/i.test(p.label) &&
      near(p.pos[0], frame.pos[0]) &&
      near(p.pos[1], frame.pos[1]) &&
      near(p.pos[2], frame.pos[2], 0.1),
  )
  if (!glass) return parts
  const [w, h] = physicalSize(frame),
    [gw, gh] = halfExtents(glass).map((v) => v * 2)
  if (gw >= w || gh >= h || gw < 0.3 || gh < 0.3) return parts
  const out = parts.slice()
  for (const wall of walls) {
    const sign = Math.sign(wall.pos[0]),
      x = edge(wall, 0, sign),
      y = glass.pos[1],
      z = wall.pos[2]
    if (
      w > physicalSize(wall)[2] * 0.65 ||
      y - h / 2 < edge(wall, 1, -1) ||
      y + h / 2 > edge(wall, 1) ||
      parts.some(
        (p) =>
          p !== wall &&
          near(p.pos[0], x, 0.25) &&
          near(p.pos[2], z, halfExtents(p)[2] + w / 2) &&
          near(p.pos[1], y, halfExtents(p)[1] + h / 2),
      )
    )
      return parts
    const side = sign < 0 ? ' kiri' : ' kanan'
    out.push(piece(frame, 'Kusen jendela samping' + side, [x + sign * 0.028, y, z], [0.06, h, w]))
    out.push(
      piece(glass, 'Kaca jendela samping' + side, [x + sign * 0.076, y, z], [gh, 0.04, gw], 'Square board', [0, 0, 90]),
    )
  }
  return out
}

// A single uninterrupted porch rail across the only entrance needs an
// opening. Keep both outside ends and support the two new inside ends.
function entrance(parts, terrace, limit, brief) {
  if (!terrace || limit - parts.length < 3 || /tertutup|pagar penuh|tanpa akses|balkon/i.test(brief)) return parts
  const rail = single(parts.filter((p) => box(p) && /^pagar depan teras$/i.test(p.label)))
  const door = single(parts.filter((p) => box(p) && /^daun pintu/i.test(p.label)))
  if (!rail || !door) return parts
  const [x, y, z] = rail.pos,
    [w, h, d] = physicalSize(rail)
  const floor = edge(terrace, 1),
    clearance = halfExtents(door)[0] + 0.12
  if (
    !near(x, door.pos[0], 0.05) ||
    !near(z, edge(terrace, 2), 0.25) ||
    !near(edge(terrace, 2, -1), door.pos[2], 0.25) ||
    y - floor < 0.4 ||
    y - floor > 1.4 ||
    h > 0.15 ||
    d > 0.2 ||
    w / 2 < clearance + 0.3 ||
    edge(door, 1) < y ||
    !near(edge(door, 1, -1), floor, 0.15)
  )
    return parts
  const beam = single(parts.filter((p) => box(p) && /^balok teras$/i.test(p.label) && near(p.pos[2], z, 0.05)))
  const posts = parts.filter((p) => box(p) && /^tiang teras/i.test(p.label) && near(p.pos[2], z, 0.05))
  const lift = beam ? edge(door, 1) + 0.12 - edge(beam, 1, -1) : 0
  const raise = lift > 0 && lift < 0.7 && posts.length === 2 && posts.every((p) => near(edge(p, 1), beam.pos[1], 0.1))
  const out = parts
    .filter((p) => p !== rail)
    .map((p) => {
      if (raise && p === beam) return { ...p, pos: [p.pos[0], round(p.pos[1] + lift), p.pos[2]] }
      if (raise && posts.includes(p)) {
        const [width, height, depth] = physicalSize(p)
        return size(p, [p.pos[0], p.pos[1] + lift / 2, p.pos[2]], [width, height + lift, depth])
      }
      if (box(p) && /^pagar teras (kiri|kanan)$/i.test(p.label) && near(p.pos[1], y) && near(edge(p, 2), z, 0.1)) {
        const gap = edge(p, 2, -1) - edge(terrace, 2, -1)
        if (gap > 0.001 && gap < 0.4) {
          const [width, height, depth] = physicalSize(p)
          return size(p, [p.pos[0], y, p.pos[2] - gap / 2], [width, height, depth + gap])
        }
      }
      return p
    })
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? ' kiri' : ' kanan'
    const inner = door.pos[0] + sign * clearance,
      outer = x + (sign * w) / 2
    out.push(piece(rail, 'Pagar depan teras' + side, [(inner + outer) / 2, y, z], [Math.abs(outer - inner), h, d]))
    const thick = Math.max(0.08, d)
    out.push(
      piece(
        rail,
        'Tiang akses teras' + side,
        [inner + (sign * thick) / 2, (floor + y - h / 2) / 2, z],
        [thick, y - h / 2 - floor, thick],
      ),
    )
  }
  return out
}

// A valid connected model can still be missing an explicitly requested feature.
// Only infer dimensions when there is one unambiguous solid exterior volume.
function completeShell(parts, limit, brief) {
  const wall = single(parts.filter((p) => box(p) && /^dinding( rumah| utama)?$/i.test(p.label)))
  if (!wall || /tanpa|jangan (buat|tambahkan)|terbuka|open roof|hanya|only/i.test(brief)) return parts
  const [w, h, d] = physicalSize(wall)
  if (w < 3 || h < 1.8 || d < 1.5) return parts
  const [x, y, z] = wall.pos
  const out = parts.slice()
  if (
    /atap pelana|gable roof/i.test(brief) &&
    !parts.some((p) => /atap|plafon|roof|bubungan/i.test(p.label) || edge(p, 1) > edge(wall, 1) + 0.01) &&
    limit - out.length >= 5
  ) {
    const color = /(?:atap (?:pelana )?(?:warna )?merah|red (?:gable )?roof)/i.test(brief) ? '#cd2c37' : wall.color
    let roof
    try {
      roof = expandProgram([
        ['Cube', wall.label, x, y, z, w, h, d, wall.color],
        ['gable', 0, 30, Math.min(0.3, w * 0.05), 0.1, color],
      ])
    } catch {
      return parts
    }
    if (roof?.length === 6) out.push(...roof.slice(1).map((p) => ({ ...p, step: wall.step, stepName: wall.stepName })))
  }
  const door = single(parts.filter((p) => box(p) && /^(daun )?pintu( utama)?$/i.test(p.label)))
  if (
    door &&
    near(door.pos[0], x, 0.05) &&
    near(edge(door, 2, -1), edge(wall, 2), 0.08) &&
    /\b(2|dua|two) (buah )?(jendela|windows)\b/i.test(brief) &&
    !/samping|belakang|side|rear/i.test(brief) &&
    !parts.some((p) => /kaca|jendela|window/i.test(p.label)) &&
    limit - out.length >= 2
  ) {
    const free = (w - physicalSize(door)[0]) / 2
    if (free >= 0.8)
      for (const sign of [-1, 1]) {
        out.push(
          piece(
            wall,
            'Kaca jendela ' + (sign < 0 ? 'kiri' : 'kanan'),
            [x + (sign * (w - free)) / 2, y, edge(wall, 2) + 0.03],
            [Math.min(1.3, free * 0.55), Math.min(h * 0.42, 1.4), 0.06],
            'Cube',
            [0, 0, 0],
            '#89cbf5',
          ),
        )
      }
  }
  return out
}

// Close only a symmetric unfilled interval between solid facade panels
// and a framed door underneath a matching lintel.
function closeDoorGaps(parts, brief) {
  if (/terbuka|celah|open|sidelight|kaca samping pintu/i.test(brief)) return parts
  const find = (name) => single(parts.filter((p) => box(p) && p.label.toLowerCase() === name))
  const lintel = find('dinding atas pintu'),
    door = find('daun pintu')
  if (!lintel || !door || !near(door.pos[0], lintel.pos[0])) return parts
  const changes = new Map()
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? ' kiri' : ' kanan'
    const wall = find('dinding depan' + side),
      frame = find('kusen pintu vertikal' + side)
    if (
      !wall ||
      !frame ||
      !near(edge(wall, 0, -sign), edge(lintel, 0, sign)) ||
      !near(wall.pos[2], lintel.pos[2]) ||
      !near(edge(wall, 1), edge(lintel, 1)) ||
      !near(edge(frame, 0, -sign), edge(door, 0, sign), 0.05) ||
      !near(edge(frame, 2, -1), edge(wall, 2), 0.1)
    )
      return parts
    const gap = (edge(wall, 0, -sign) - edge(door, 0, sign)) * sign
    if (gap <= 0.05 || gap > 1.5) return parts
    const [x, y, z] = wall.pos,
      [w, h, d] = physicalSize(wall)
    if (
      parts.some(
        (p) =>
          p !== wall &&
          p !== frame &&
          p !== lintel &&
          p !== door &&
          Math.abs(p.pos[2] - z) < 0.16 &&
          Math.abs(p.pos[0] - (edge(door, 0, sign) + (sign * gap) / 2)) < gap / 2 &&
          p.pos[1] > edge(wall, 1, -1) &&
          p.pos[1] < edge(lintel, 1, -1),
      )
    )
      return parts
    changes.set(wall, size(wall, [x - (sign * gap) / 2, y, z], [w + gap, h, d]))
  }
  changes.set(lintel, size(lintel, lintel.pos, [physicalSize(door)[0], ...physicalSize(lintel).slice(1)]))
  return parts.map((p) => changes.get(p) ?? p)
}

function building(parts, limit, brief, simple) {
  parts = closeDoorGaps(completeShell(parts, limit, brief), brief)
  const floor = single(parts.filter((p) => box(p) && /^lantai( rumah| dasar)?$/i.test(p.label)))
  const roof = single(parts.filter((p) => p.diy === 'Cylinder' && has(p, /bubungan|ridge/i)))
  let out = parts
  // A gable already has a ridge along Z. Reject only a redundant
  // transverse bar through both roof panels, never structural rafters.
  if (
    roof &&
    halfExtents(roof)[2] > 1 &&
    parts.filter((p) => p.diy === 'Square board' && has(p, /atap|roof/i) && Math.abs(p.rot[2]) > 8).length === 2
  ) {
    const bad = parts.filter(
      (p) =>
        box(p) &&
        /^(bubungan|ridge)$/i.test(p.label) &&
        halfExtents(p)[0] > 1 &&
        halfExtents(p)[2] < 0.15 &&
        near(p.pos[0], roof.pos[0]) &&
        near(p.pos[2], roof.pos[2]) &&
        p.pos[1] < roof.pos[1] &&
        p.pos[1] > roof.pos[1] - 1,
    )
    if (bad.length === 1) out = parts.filter((p) => p !== bad[0])
  }
  if (floor)
    out = out.map((p) => {
      if (!box(p)) return p
      const [x, y, z] = p.pos,
        [w, h, d] = physicalSize(p)
      if (
        /^dinding\b/i.test(p.label) &&
        h > 1 &&
        near(x, floor.pos[0], halfExtents(floor)[0]) &&
        near(z, floor.pos[2], halfExtents(floor)[2])
      ) {
        const gap = edge(p, 1, -1) - edge(floor, 1)
        if (Math.abs(gap) > 0.0005 && Math.abs(gap) <= 0.08) return size(p, [x, y - gap / 2, z], [w, h + gap, d])
      }
      if (/^lantai teras/i.test(p.label) && near(edge(p, 1), edge(floor, 1)) && near(x, floor.pos[0], 0.1)) {
        const gap = edge(p, 2, -1) - edge(floor, 2)
        if (gap > 0.0005 && gap <= Math.min(0.35, d * 0.2)) return size(p, [x, y, z - gap / 2], [w, h, d + gap])
      }
      return p
    })
  const terrace = single(out.filter((p) => box(p) && /^lantai teras/i.test(p.label)))
  const base = single(out.filter((p) => box(p) && /^(fondasi|pondasi)$/i.test(p.label)))
  if (terrace && base && out.length < limit && !parts.some((p) => /kaki teras|fondasi teras|kolong/i.test(p.label))) {
    const start = edge(base, 2),
      end = edge(terrace, 2)
    const height = edge(terrace, 1, -1) - edge(base, 1, -1)
    if (
      end - start > 0.2 &&
      height > 0.05 &&
      height <= 0.5 &&
      near(edge(terrace, 1, -1), edge(base, 1), 0.01) &&
      edge(terrace, 2, -1) <= start &&
      near(base.pos[0], terrace.pos[0], 0.1)
    ) {
      out = [
        ...out,
        piece(
          base,
          'Fondasi teras',
          [terrace.pos[0], edge(base, 1, -1) + height / 2, (start + end) / 2],
          [physicalSize(terrace)[0], height, end - start],
        ),
      ]
    }
  }
  out = entrance(out, terrace, limit, brief)
  const framed = frameWindows(out, limit)
  return simple ? framed : sideWindows(framed, limit, brief)
}

function vehicle(parts, limit, brief, simple) {
  const body = single(parts.filter((p) => box(p) && /^(bodi|body)( utama)?$/i.test(p.label)))
  const glass = parts.filter(
    (p) => p.diy === 'Square board' && /^(kaca|glass) (kabin|cabin) (kiri|kanan|left|right)$/i.test(p.label),
  )
  if (
    !body ||
    glass.length !== 2 ||
    glass[0].pos[0] * glass[1].pos[0] >= 0 ||
    !glass.every((p) => !p.rot[0] && !p.rot[1] && near(Math.abs(p.rot[2]), 90, 30))
  )
    return parts
  const [x, y, z] = body.pos,
    [w, h, d] = physicalSize(body)
  const base = glass.map((p) => p.pos[1] - (physicalSize(p)[0] * Math.abs(Math.sin((p.rot[2] * Math.PI) / 180))) / 2)
  if (
    !near(...base) ||
    !near(x, 0) ||
    !near(glass[0].pos[2], glass[1].pos[2]) ||
    glass.some((p) => Math.abs(p.pos[0]) > w / 2 + 0.015 || Math.abs(p.pos[2] - z) > d / 2)
  )
    return parts
  let out = parts.slice()
  const gap = base[0] - edge(body, 1)
  if (gap > 0.0005 && gap < 0.05) {
    out[out.indexOf(body)] = size(body, [x, y + gap / 2, z], [w, h + gap, d])
  } else if (gap >= 0.05 && gap <= Math.min(0.2, h * 0.4)) {
    // The sloping glass extends past the vertical side panels. Project
    // the lower endpoints, then trim hood and trunk to share those seams.
    const ends = []
    for (const sign of [-1, 1]) {
      const pane = single(
        parts.filter(
          (p) =>
            p.diy === 'Square board' && (sign > 0 ? /^kaca kabin depan$/i : /^kaca kabin belakang$/i).test(p.label),
        ),
      )
      const cover = single(parts.filter((p) => box(p) && (sign > 0 ? /^kap( mesin)?$/i : /^bagasi$/i).test(p.label)))
      if (!pane || !cover || sign * pane.rot[0] <= 0 || !near(cover.pos[0], x, 0.04)) continue
      const seam = pane.pos[2] + (sign * physicalSize(pane)[2] * Math.cos((pane.rot[0] * Math.PI) / 180)) / 2
      const outside = edge(cover, 2, sign),
        length = sign * (outside - seam)
      if (
        length < 0.25 ||
        !near(seam, edge(cover, 2, -sign), 0.5) ||
        edge(cover, 1) > base[0] + 0.01 ||
        Math.abs(seam - z) >= d / 2
      )
        continue
      ends.push({ cover, seam, outside, length })
    }
    if (ends.length === 2 && out.length < limit && !parts.some((p) => has(p, /sabuk kabin/i))) {
      const back = ends[0].seam,
        front = ends[1].seam
      if (front > glass[0].pos[2] && back < glass[0].pos[2]) {
        for (const { cover, seam, outside, length } of ends) {
          const [cw, ch] = physicalSize(cover)
          out[out.indexOf(cover)] = size(cover, [cover.pos[0], cover.pos[1], (seam + outside) / 2], [cw, ch, length])
        }
        const rise = Math.max(0.05, gap)
        out.push(piece(body, 'Sabuk kabin', [x, base[0] - rise / 2, (back + front) / 2], [w, rise, front - back]))
      }
    }
  }
  if (
    !simple &&
    limit - out.length >= 2 &&
    !/tanpa pilar|pillarless|coupe|kaca utuh/i.test(brief) &&
    !parts.some((p) => has(p, /pilar (tengah|b\b)|b.pillar/i)) &&
    glass.every((p) => physicalSize(p)[2] > 0.95 && physicalSize(p)[1] < 0.09)
  ) {
    for (const p of glass) {
      const [length, thick] = physicalSize(p)
      out.push(
        piece(
          p,
          'Pilar tengah ' + (p.pos[0] < 0 ? 'kiri' : 'kanan'),
          p.pos,
          [length, thick + 0.018, 0.078],
          'Square board',
          p.rot,
          '#1b1b1b',
        ),
      )
    }
  }
  if (
    !simple &&
    limit - out.length >= 2 &&
    !/tanpa (gagang|handle)|minimalis/i.test(brief) &&
    !parts.some((p) => /gagang|handle|pegangan/i.test(p.label)) &&
    h > 0.25
  ) {
    const center = glass[0].pos[2]
    for (const sign of [-1, 1]) {
      out.push(
        piece(
          body,
          'Gagang pintu ' + (sign < 0 ? 'kiri' : 'kanan'),
          [x + sign * (w / 2 + 0.017), y + h * 0.23, center + 0.14],
          [0.05, 0.055, 0.18],
          'Cube',
          [0, 0, 0],
          '#b7b7b7',
        ),
      )
    }
  }
  return out
}

function rigging(parts) {
  const roofs = parts.filter((p) => box(p) && /atap kabin|cabin roof/i.test(p.label))
  const deck = parts.filter((p) => box(p) && /^(geladak|deck)\b/i.test(p.label))
  return parts.map((p) => {
    const [x, y, z] = p.pos
    const [w, h, d] = physicalSize(p)
    if (p.diy === 'Cylinder' && /^tiang (utama|depan|belakang)$/i.test(p.label) && p.rot.every((n) => !n)) {
      const under = deck.filter(
        (q) => Math.abs(x - q.pos[0]) < halfExtents(q)[0] && Math.abs(z - q.pos[2]) < halfExtents(q)[2],
      )
      const gap = y - h / 2 - Math.max(...under.map((q) => edge(q, 1)))
      if (gap > 0.001 && gap <= 0.18) return size(p, [x, y - gap / 2, z], [w, h + gap, d])
    }
    if (
      p.diy !== 'Right angle triangle' ||
      !/layar utama|main.?sail/i.test(p.label) ||
      !near(Math.abs(p.rot[1]), 90) ||
      p.rot[0] ||
      p.rot[2]
    )
      return p
    const across = roofs.filter(
      (q) =>
        Math.abs(q.pos[0] - x) < halfExtents(q)[0] &&
        Math.abs(q.pos[2] - z) < halfExtents(q)[2] + w / 2 &&
        edge(q, 1) > y - h / 2,
    )
    const lift = Math.max(...across.map((q) => edge(q, 1))) + 0.04 - (y - h / 2)
    if (
      lift > 0 &&
      lift <= h * 0.35 &&
      parts.some(
        (q) =>
          q.diy === 'Cylinder' &&
          /tiang|mast/i.test(q.label) &&
          near(q.pos[2], z + (Math.sign(p.rot[1]) * w) / 2, 0.05) &&
          near(q.pos[0], x, 0.05) &&
          edge(q, 1) >= y + h / 2,
      )
    )
      return size(p, [x, y + lift / 2, z], [w, h - lift, d])
    return p
  })
}

function blade(parts) {
  const core = single(parts.filter((p) => /^bilah utama$/i.test(p.label) && p.rot.every((n) => !n)))
  if (!core) return parts
  return parts.map((p) => {
    if (
      !has(p, /^(sisi|tulang) bilah/i) ||
      p.rot.some(Boolean) ||
      !near(physicalSize(p)[1], physicalSize(core)[1]) ||
      !near(p.pos[1], core.pos[1], 0.06) ||
      !near(p.pos[2], core.pos[2], 0.1)
    )
      return p
    return near(p.pos[1], core.pos[1]) ? p : { ...p, pos: [p.pos[0], core.pos[1], p.pos[2]] }
  })
}

export function fitDetails(input, brief = '', quality = 'Detail') {
  if (
    !input.length ||
    input.length > 300 ||
    input.some((p) => p.locked || p.module || p.nodeKey || p.joint || p.copyOf) ||
    /asimetris|asymmetr|terpisah|exploded|melayang|celah sengaja|floating|\b(map|kota|city)\b|\d+\s*(part|bagian|komponen|diy)/i.test(
      brief,
    )
  )
    return input
  const limit = caps[quality] ?? 90
  if (
    !/rumah|house|villa|bangunan|pondok|mobil|sedan|\bcar\b|suv|kapal|perahu|boat|ship|pedang|sword|belati/i.test(brief)
  )
    return input
  let out = dedupeParts(input)
  if (/rumah|house|villa|bangunan|pondok/i.test(brief)) out = building(out, limit, brief, quality === 'Cepat')
  if (/mobil|sedan|\bcar\b|suv/i.test(brief)) out = vehicle(out, limit, brief, quality === 'Cepat')
  if (/kapal|perahu|boat|ship/i.test(brief)) out = rigging(out)
  if (/pedang|sword|belati/i.test(brief)) out = blade(out)
  if (out.every((p, i) => p === input[i]) && out.length === input.length) return input
  if (
    out.length > Math.max(limit, input.length) ||
    out.some((p) => !p || p.pos.some((v) => !Number.isFinite(v) || Math.abs(v) > 60))
  )
    return input
  out = out
    .slice()
    .sort((a, b) => a.step - b.step)
    .map((p, i) => ({ ...p, id: i + 1 }))
  const before = looseParts(input)
  const previousLoose = new Set(before.map((p) => p.label))
  const loose = looseParts(out)
  if (
    loose.length > before.length ||
    loose.some((p) => !previousLoose.has(p.label)) ||
    inspection(out).length > inspection(input).length
  )
    return input
  return out
}
