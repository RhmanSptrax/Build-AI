import { expandRow, expandProgram } from '../lib/build-core.js'
import { halfExtents, diyScale } from '../lib/recipe.js'
import { repairCaps as caps } from '../lib/assembly.js'
import { contacts, inspection, looseParts } from './geometry.js'

const half = (p, k) => halfExtents(p)[k]
const edge = (p, k, s = 1) => p.pos[k] + s * half(p, k)
const near = (a, b, t) => Math.abs(a - b) <= t
const round = (x) => +x.toFixed(6)
const aligned = (p) => p.rot.every((n) => n % 90 === 0)
const dims = (p) => halfExtents(p).map((x) => 2 * x)
const panel = (p) => aligned(p) && ['Cube', 'Round rectangle', 'Square board'].includes(p.diy)
const frame = (p) => /kusen|bingkai|frame/i.test(p.label) && !/pintu|door|ventilasi|atap/i.test(p.label)
const pane = (p) =>
  panel(p) &&
  /kaca|jendela|window|glass|bidik dinding/i.test(p.label) &&
  !/pintu|door|palang|pembagi|ambang|lis |sill|pagar|railing|balustr|kanopi|dinding (atas|bawah)|kisi|pilar|tralis|teralis/i.test(
    p.label,
  ) &&
  !frame(p)
const move = (p, pos, size, diy = 'Cube') => ({
  ...p,
  diy,
  pos: pos.map(round),
  scale: diyScale(diy, size.map(round)),
  rot: [0, 0, 0],
})
const make = (host, label, pos, size, color) =>
  expandRow({
    d: 'Cube',
    l: label,
    p: pos.map(round),
    size: size.map(round),
    c: color,
    t: host.step,
    n: host.stepName,
  })[0]

// Work in wall coordinates. The smaller horizontal dimension is the normal,
// so rotated boards and rear windows have the same rule as front windows.
function opening(glass, walls, parts) {
  const n = half(glass, 0) < half(glass, 2) ? 0 : 2,
    u = 2 - n
  let a = half(glass, u),
    b = half(glass, 1),
    t = half(glass, n)
  if (a < 0.2 || b < 0.2 || t > 0.13) return
  let best
  for (const wall of walls) {
    if (
      wall === glass ||
      Math.abs(wall.pos[u] - glass.pos[u]) + a > half(wall, u) + 0.35 ||
      half(wall, u) < a + 0.1 ||
      Math.abs(wall.pos[1] - glass.pos[1]) > half(wall, 1)
    )
      continue
    const sign = glass.pos[n] >= wall.pos[n] ? 1 : -1
    const face = edge(wall, n, sign)
    const distance = Math.abs(face - glass.pos[n])
    if (distance <= (/^kaca jendela/i.test(glass.label) ? 1 : 0.2) && (!best || distance < best.distance))
      best = { wall, face, sign, distance }
  }
  // A pane straddling the free edge of a split wall has no complete
  // backing. Keep it on its own wall and leave room for both jambs.
  if (!best && /^kaca jendela/i.test(glass.label) && glass.diy === 'Cube') {
    const hosts = walls.filter(p => half(p,n)<.25 && half(p,u)>.48 &&
      Math.abs(p.pos[u]-glass.pos[u])<half(p,u) &&
      Math.abs(p.pos[1]-glass.pos[1])+b<half(p,1) &&
      Math.abs(Math.abs(p.pos[n]-glass.pos[n])-half(p,n))<.1)
    if (hosts.length===1) {
      const wall=hosts[0],sign=Math.sign(glass.pos[n]-wall.pos[n])
      a=Math.min(a,half(wall,u)-.16)
      best={wall,sign,face:edge(wall,n,sign)}
    }
  }
  if (!best) return
  const { wall, sign, face } = best
  const xyz = (x, y, z) => (n === 2 ? [x, y, z] : [z, y, x])
  const min = edge(wall, u, -1) + a + 0.1,
    max = edge(wall, u) + -a - 0.1
  let x = Math.max(min, Math.min(max, glass.pos[u]))
  // Leave the doorway usable when the model centers a window over it.
  for (const door of parts.filter(
    (p) =>
      panel(p) &&
      /^(daun )?pintu/i.test(p.label) &&
      near(p.pos[n], face, 0.2) &&
      near(p.pos[1], glass.pos[1], b + half(p, 1)),
  )) {
    const clearance = a + half(door, u) + 0.18
    if (Math.abs(x - door.pos[u]) >= clearance) continue
    const free = [door.pos[u] - clearance, door.pos[u] + clearance].filter(
      (v) =>
        v >= min &&
        v <= max &&
        !parts.some(
          (p) =>
            p !== glass &&
            pane(p) &&
            near(p.pos[n], face, 0.2) &&
            near(p.pos[1], glass.pos[1], b) &&
            near(p.pos[u], v, half(p, u) + a + 0.18),
        ),
    )
    if (free.length) x = free.sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0]
    else
      for (const s of [1, -1]) {
        const from = edge(door, u, s) + s * 0.18
        const width = (edge(wall, u, s) - from) * s - 0.14
        if (width < 0.64 || width > 2 * a) continue
        const center = from + (s * width) / 2
        if (
          parts.some(
            (p) =>
              p !== glass &&
              pane(p) &&
              near(p.pos[n], face, 0.2) &&
              near(p.pos[1], glass.pos[1], b) &&
              near(p.pos[u], center, half(p, u) + width / 2 + 0.18),
          )
        )
          continue
        a = width / 2
        x = center
        break
      }
  }
  const y =
    half(wall, 1) >= b + 0.16
      ? Math.max(edge(wall, 1, -1) + b + 0.18, Math.min(edge(wall, 1) - b - 0.14, glass.pos[1]))
      : glass.pos[1]
  const local = (dx, dy, depth) => xyz(x + dx, y + dy, face + sign * depth)
  return { glass, wall, n, u, a, b, t, x, y, sign, face, xyz, local }
}

function surround(parts, openings, replace, add, extras, limit, brief) {
  const used = new Set()
  for (const o of openings) {
    const { glass, n, u, a, b, t, x, y, sign, face, xyz, local } = o
    const nearPlane = (p) => Math.abs(p.pos[n] - face) < 0.26 && half(p, n) < 0.17
    const nearby = parts.filter(
      (p) =>
        nearPlane(p) && Math.abs(p.pos[u] - glass.pos[u]) <= a + 0.2 && Math.abs(p.pos[1] - glass.pos[1]) <= b + 0.2,
    )
    const candidates = parts.filter((p) => panel(p) && frame(p) && nearPlane(p) && !used.has(p))
    // A single dark backing plate already provides all four edges.
    const backing = candidates.find(
      (p) => near(p.pos[u], x, 0.04) && near(p.pos[1], y, 0.04) && half(p, u) > a + 0.01 && half(p, 1) > b + 0.01,
    )
    const depth = backing
      ? sign * (edge(backing, n, sign) - face)
      : Math.max(
          0,
          ...nearby
            .filter((p) => /aksen|panel kayu|plester|fasad kayu/i.test(p.label) && near(p.pos[u], x, a + half(p, u)))
            .map((p) => sign * (edge(p, n, sign) - face)),
        )
    const front = depth + 2 * t - 0.002
    const rail = 0.08
    const bars = []
    if (!backing)
      for (const side of [-1, 1]) {
        for (const vertical of [true, false]) {
          const offset = side * ((vertical ? a : b) + rail / 2)
          const pos = local(vertical ? offset : 0, vertical ? 0 : offset, front / 2 + 0.014)
          const size = xyz(vertical ? rail : 2 * a + 2 * rail, vertical ? 2 * b : rail, front + 0.032)
          const label =
            'Kusen ' + (vertical ? (side < 0 ? 'kiri' : 'kanan') : side < 0 ? 'bawah' : 'atas') + ' · ' + glass.label
          const score = (p) => Math.abs(p.pos[u] - pos[u]) + Math.abs(p.pos[1] - pos[1])
          const match = candidates
            .filter(
              (p) =>
                !used.has(p) &&
                (vertical
                  ? half(p, u) < 0.15 && near(half(p, 1), b, 0.2) && near(p.pos[1], y, 0.12)
                  : half(p, 1) < 0.15 && near(half(p, u), a, 0.24) && near(p.pos[u], x, 0.15)),
            )
            .sort((p, q) => score(p) - score(q))
            .find((p) => score(p) < 0.25 || (!vertical && near(p.pos[1], y, 0.04) && /kusen jendela/i.test(p.label)))
          if (match) used.add(match)
          bars.push({ match, label, pos, size, vertical })
        }
      }
    // Reuse displaced uprights only when no other window could own them.
    for (const bar of bars.filter((r) => !r.match && r.vertical)) {
      bar.match = candidates.find(
        (p) =>
          !used.has(p) &&
          half(p, u) < 0.1 &&
          near(half(p, 1), b, 0.15) &&
          near(p.pos[1], y, 0.06) &&
          !openings.some(
            (q) =>
              q !== o &&
              q.n === n &&
              near(q.face, face, 0.12) &&
              near(q.y, y, 0.15) &&
              Math.abs(Math.abs(p.pos[u] - q.x) - q.a) < 0.24,
          ),
      )
      if (bar.match) used.add(bar.match)
    }
    if (parts.length + add.length + bars.filter((r) => !r.match).length > limit) continue
    const color =
      bars.find((r) => r.match)?.match.color || candidates.find((p) => near(p.pos[1], y, 0.12))?.color || '#3c3c3c'
    replace.set(glass, move(glass, local(0, 0, depth + t - 0.002), xyz(2 * a, 2 * b, 2 * t)))
    for (const { match, label, pos, size } of bars) {
      if (match) replace.set(match, { ...move(match, pos, size), label })
      else add.push(make(glass, label, pos, size, color))
    }
    const dividers = nearby.filter((p) => /palang|mullion|pembagi|sekat kaca/i.test(p.label))
    if (!/tanpa (palang|sekat|pembagi)|kaca (utuh|polos)/i.test(brief)) {
      for (const vertical of [true, false]) {
        if ((vertical ? a : b) < 0.52) continue
        const existing = dividers.filter((p) => half(p, vertical ? 1 : u) > half(p, vertical ? u : 1))
        const pos = local(0, 0, front + (vertical ? 0.012 : 0.009))
        const size = xyz(vertical ? 0.054 : 2 * a, vertical ? 2 * b : 0.05, vertical ? 0.05 : 0.04)
        if (!existing.length)
          extras.push(make(glass, 'Pembagi ' + (vertical ? 'tegak ' : 'lintang ') + glass.label, pos, size, color))
        else if (
          existing.length === 1 &&
          (depth > 0 || x !== glass.pos[u] || sign * (edge(existing[0], n, sign) - face) < front)
        )
          replace.set(existing[0], move(existing[0], pos, size))
      }
    }
    const sill = nearby.find((p) => /ambang|sill/i.test(p.label) && near(p.pos[u], glass.pos[u], 0.2))
    if (sill) replace.set(sill, move(sill, local(0, -b - 0.12, 0.105), xyz(2 * a + 0.34, 0.08, 0.22)))
    else if (!/tanpa ambang/i.test(brief))
      extras.push(
        make(glass, 'Ambang ' + glass.label, local(0, -b - 0.12, 0.105), xyz(2 * a + 0.34, 0.08, 0.22), '#e6e6e6'),
      )
  }
}

// Anchor balcony posts to the deck and the canopy to the actual wall face.
function supports(parts, walls, replace, brief) {
  // A setback floor must still support both outer edges of its storey.
  for (const slab of parts.filter((p) => panel(p) && /^pl[ae]?t lantai atas$|^pelat lantai atas$/i.test(p.label))) {
    const above = walls.filter((w) => near(edge(w, 1, -1), edge(slab, 1), 0.025))
    if (above.length < 3 || /kantilever|cantilever|overhang/i.test(brief)) continue
    const center = slab.pos.slice(),
      size = dims(slab)
    for (const k of [0, 2]) {
      const low = Math.min(edge(slab, k, -1), ...above.map((w) => edge(w, k, -1)))
      const high = Math.max(edge(slab, k), ...above.map((w) => edge(w, k)))
      if (high - low - size[k] > 0.65) continue
      center[k] = (low + high) / 2
      size[k] = high - low
    }
    replace.set(slab, move(slab, center, size))
  }
  const canopy = parts.find((p) => panel(p) && /^atap teras$/i.test(p.label))
  const balcony = parts.find((p) => panel(p) && /^balkon pelat/i.test(p.label))
  if (
    canopy &&
    balcony &&
    near(canopy.pos[1], balcony.pos[1], half(canopy, 1) + half(balcony, 1)) &&
    near(canopy.pos[0], balcony.pos[0], 0.8)
  ) {
    const front = edge(canopy, 2),
      back = edge(balcony, 2)
    for (const post of parts.filter(
      (p) =>
        /^tiang pagar balkon/i.test(p.label) &&
        near(p.pos[2], back, 0.15) &&
        near(edge(p, 1, -1), edge(balcony, 1), 0.05),
    )) {
      const x = Math.max(edge(balcony, 0, -1) + 0.08, Math.min(post.pos[0], edge(balcony, 0) - 0.08))
      if (x !== post.pos[0]) replace.set(post, { ...post, pos: [x, post.pos[1], post.pos[2]] })
    }
    if (front > back + 0.3 && edge(canopy, 2, -1) < back)
      replace.set(
        canopy,
        move(
          canopy,
          [canopy.pos[0], canopy.pos[1], (front + back) / 2],
          [2 * half(canopy, 0), 2 * half(canopy, 1), front - back],
        ),
      )
  }
  const jambs = parts.filter((p) => panel(p) && /^kusen samping pintu/i.test(p.label))
  const door = parts.find((p) => panel(p) && /^daun pintu$/i.test(p.label))
  if (door && jambs.length === 2 && near(jambs[0].pos[0], jambs[1].pos[0], 0.2)) {
    for (const p of jambs) {
      const side = /kiri/i.test(p.label) ? -1 : 1
      replace.set(p, move(p, [edge(door, 0, side) + side * half(p, 0), p.pos[1], p.pos[2]], dims(p)))
    }
  }
  const deck = parts.find((p) => panel(p) && /^pelat balkon|^balkon\b|^lantai balkon/i.test(p.label))
  if (deck) {
    const top = edge(deck, 1)
    for (const p of parts.filter((p) => /^(railing|pagar) (balkon|kaca)/i.test(p.label) && p.rot.every((v) => !v))) {
      const gap = edge(p, 1, -1) - top
      if (
        gap <= 0 ||
        gap > 0.3 ||
        Math.abs(p.pos[0] - deck.pos[0]) > half(deck, 0) ||
        Math.abs(p.pos[2] - deck.pos[2]) > half(deck, 2) + 0.01
      )
        continue
      const [x, y, z] = p.pos,
        [w, h, d] = dims(p)
      replace.set(p, move(p, [x, y - gap / 2, z], [w, h + gap, d], p.diy))
    }
  }
  for (const p of parts.filter((p) => panel(p) && /^kanopi (pintu|teras)/i.test(p.label))) {
    const [x, y, z] = p.pos,
      [w, h, d] = dims(p)
    const wall = walls.find(
      (q) => near(x, q.pos[0], half(q, 0)) && near(y, q.pos[1], half(q, 1)) && near(edge(p, 2, -1), edge(q, 2), 0.32),
    )
    if (!wall) continue
    const gap = edge(p, 2, -1) - edge(wall, 2)
    if (gap > 0) replace.set(p, move(p, [x, y, z - gap / 2], [w, h, d + gap]))
    for (const lamp of parts.filter(
      (q) =>
        /^lampu teras/i.test(q.label) &&
        near(q.pos[0], x, w / 2) &&
        near(q.pos[2], edge(p, 2), 0.18) &&
        near(q.pos[1], y, 0.28),
    ))
      replace.set(lamp, {
        ...lamp,
        pos: [lamp.pos[0], round(y - h / 2 - half(lamp, 1)), round(edge(p, 2) - half(lamp, 2) - 0.05)],
      })
  }
}

// Only mirror glazing across an otherwise empty side of a solid storey.
function mirrorSides(parts, openings, walls, brief, limit) {
  if (
    /tanpa|hanya|only|kosong|polos|tertutup|sebelah|satu sisi|acuan|referensi|\b(\d+|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|one|two|three|four|five|six)\s+(buah )?(jendela|window)/i.test(
      brief,
    )
  )
    return []
  const added = []
  for (const { wall, glass, n, sign, t } of openings) {
    if (
      n !== 0 ||
      half(wall, 0) < 1.3 ||
      half(wall, 2) < 1.3 ||
      parts.length + (added.length + openings.length + 1) * 8 > limit
    )
      continue
    const face = edge(wall, 0, -sign)
    if (
      parts.some(
        (p) =>
          p !== wall &&
          near(p.pos[0], face, 0.25) &&
          Math.abs(p.pos[1] - wall.pos[1]) < half(wall, 1) &&
          Math.abs(p.pos[2] - glass.pos[2]) < half(glass, 2) + half(p, 2) + 0.18,
      )
    )
      continue
    added.push(
      make(
        glass,
        'Kaca jendela ' + (sign > 0 ? 'kiri ' : 'kanan ') + wall.label,
        [face - sign * t, glass.pos[1], glass.pos[2]],
        dims(glass),
        glass.color,
      ),
    )
  }
  return added.filter(Boolean)
}

function entranceDetails(parts, walls, replace, extras, brief) {
  for (const door of parts.filter((p) => panel(p) && /^(daun pintu|pintu( utama| balkon)?)$/i.test(p.label))) {
    const [x, y, z] = door.pos,
      [w, h, d] = dims(door)
    if (w < 0.65 || h < 1.4 || d > 0.22 || /tanpa pintu/i.test(brief)) continue
    const wall = walls.find(
      (q) => near(x, q.pos[0], half(q, 0)) && near(y, q.pos[1], half(q, 1)) && near(z, edge(q, 2), 0.16),
    )
    if (!wall) continue
    const nearby = parts.filter(
      (p) => near(p.pos[2], z, 0.3) && near(p.pos[0], x, w / 2 + 0.2) && near(p.pos[1], y, h / 2 + 0.2),
    )
    const deck = parts.find(
      (p) =>
        panel(p) &&
        /^(balkon|lantai balkon|teras|fondasi)/i.test(p.label) &&
        near(edge(p, 1), y - h / 2, 0.25) &&
        near(p.pos[2], z, half(p, 2) + 0.1),
    )
    const base = deck ? edge(deck, 1) : y - h / 2,
      top = Math.min(y + h / 2, edge(wall, 1) - 0.1)
    const face = edge(wall, 2)
    if (
      nearby.some((p) => p !== door && /kusen pintu|panel pintu|kaca pintu|pintu kaca|gagang|pegangan/i.test(p.label))
    )
      continue
    const depth = Math.max(0.08, d)
    replace.set(door, move(door, [x, (base + top) / 2, face + depth / 2 - 0.002], [w, top - base, depth]))
    const front = face + depth
    if (/tanpa (gagang|panel|ornamen)/i.test(brief)) continue
    const detail = (label, px, py, width, height, color) =>
      make(door, label + ' ' + door.label, [px, py, front + 0.018], [width, height, 0.05], color)
    extras.push(
      detail('Panel bawah', x, base + (top - base) * 0.24, w * 0.78, (top - base) * 0.33, '#885c40'),
      detail('Panel atas', x, base + (top - base) * 0.72, w * 0.78, (top - base) * 0.43, '#885c40'),
      detail('Gagang', x + w * 0.41, base + 0.96, 0.07, 0.27, '#e6e6e6'),
    )
  }
  const deck = parts.find((p) => panel(p) && /^pelat balkon|^balkon\b|^lantai balkon/i.test(p.label))
  if (!deck) return
  const rail = parts.find((p) => panel(p) && /^railing kaca$/i.test(p.label) && near(p.pos[2], edge(deck, 2), 0.06))
  if (rail && !parts.some((p) => /pegangan balkon/i.test(p.label))) {
    const [x, , z] = rail.pos
    extras.push(
      make(rail, 'Pegangan balkon', [x, edge(rail, 1) + 0.035, z], [2 * half(rail, 0) + 0.24, 0.08, 0.11], '#3c3c3c'),
    )
    for (const s of [-1, 1])
      extras.push(
        make(
          rail,
          'Penyangga balkon ' + (s < 0 ? 'kiri' : 'kanan'),
          [x + (s * half(rail, 0)) / 3, (edge(deck, 1) + edge(rail, 1)) / 2, z],
          [0.07, edge(rail, 1) - edge(deck, 1), 0.09],
          '#3c3c3c',
        ),
      )
  }
  const posts = parts.filter(
    (p) =>
      panel(p) &&
      /^tiang teras/i.test(p.label) &&
      near(edge(p, 1), edge(deck, 1, -1), 0.18) &&
      p.pos[2] > edge(deck, 2),
  )
  if (
    !/tanpa (kanopi|atap teras)/i.test(brief) &&
    posts.length === 2 &&
    !parts.some((p) => /atap teras|kanopi teras|balok teras/i.test(p.label))
  ) {
    const front = Math.max(...posts.map((p) => edge(p, 2))) + 0.12
    const back = edge(deck, 2) - 0.02
    const top = Math.min(...posts.map((p) => edge(p, 1)))
    if (front - back < 2.5 && top + 0.16 >= edge(deck, 1, -1))
      extras.push(
        make(
          deck,
          'Kanopi teras',
          [deck.pos[0], top + 0.08, (front + back) / 2],
          [2 * half(deck, 0), 0.16, front - back],
          '#e6e6e6',
        ),
      )
  }
}

// Translate a detached component as a unit. Test the smallest axis-aligned
// clearance first, then verify against actual DIY surfaces rather than AABBs.
function seatFacadeGroups(input) {
  let parts = input
  for (let pass = 0; pass < 5; pass++) {
    const { shapes, connected, links } = contacts(parts, 0.00025)
    for (const i of connected) for (const k of links[i]) connected.add(k)
    if (connected.size === parts.length) break
    const seen = new Set(connected)
    const changes = new Map()
    for (let i = 0; i < parts.length; i++) {
      if (seen.has(i)) continue
      const group = new Set([i])
      for (const j of group) {
        seen.add(j)
        for (const k of links[j]) group.add(k)
      }
      if ([...group].some((j) => parts[j].joint || parts[j].nodeKey)) continue
      const floor = Math.min(...[...group].map((j) => shapes[j].bounds.min.y))
      let best = floor > 0 && floor <= 0.601 ? { axis: 1, delta: -floor } : null
      for (const j of group)
        for (const k of connected) {
          const a = shapes[j].bounds,
            b = shapes[k].bounds
          const gap = ['x', 'y', 'z'].map((axis) =>
            b.min[axis] > a.max[axis]
              ? b.min[axis] - a.max[axis]
              : b.max[axis] < a.min[axis]
                ? b.max[axis] - a.min[axis]
                : 0,
          )
          if (gap.filter(Boolean).length !== 1) continue
          const axis = gap.findIndex(Boolean),
            delta = gap[axis]
          if ((axis !== 1 && group.size > 6) || Math.abs(delta) > (axis === 1 && delta < 0 ? 0.45 : 0.22)) continue
          if (axis === 1 && floor + delta < -0.0001) continue
          if (!best || Math.abs(delta) < Math.abs(best.delta)) best = { axis, delta }
        }
      if (best) for (const j of group) changes.set(j, best)
    }
    if (!changes.size) break
    const trial = parts.map((p, i) => {
      const move = changes.get(i)
      if (!move) return p
      const pos = p.pos.slice()
      pos[move.axis] = round(pos[move.axis] + move.delta)
      return { ...p, pos }
    })
    const loose = new Set(looseParts(trial).map((p) => p.id))
    const fixed = trial.map((p, i) => (loose.has(p.id) ? parts[i] : p))
    if (fixed.every((p, i) => p === parts[i])) break
    const previous = inspection(parts)
    if (
      inspection(fixed).some(
        (w) => !previous.some((v) => v.id === w.id && v.other === w.other && v.reason === w.reason),
      )
    )
      break
    parts = fixed
  }
  return parts
}

// Replace upright roof prisms only if both slopes are narrower than a
// quarter of the measured ceiling and the ridge itself is detached.
function roofSupport(parts, limit) {
  const ceiling = parts
    .filter((p) => panel(p) && /^plafon/i.test(p.label) && !/teras/i.test(p.label))
    .sort((a, b) => b.pos[1] - a.pos[1])[0]
  const ridge = parts.find((p) => /^bubungan atap$/i.test(p.label))
  if (!ceiling || !ridge || parts.some((p) => p.joint || p.nodeKey)) return parts
  const [w, , d] = dims(ceiling)
  const slopes = parts.filter(
    (p) => /^atap pelana (kiri|kanan)/i.test(p.label) && p.diy === 'Regular prism' && half(p, 0) < w / 8,
  )
  let next
  if (slopes.length === 2 && parts.length + 2 <= limit && looseParts(parts).includes(ridge)) {
    let roof
    try {
      roof = expandProgram([
        ['Cube', ceiling.label, ...ceiling.pos, ...dims(ceiling), ceiling.color],
        ['gable', 0, 23, 0.28, 0.12, slopes[0].color],
      ])
    } catch {
      return parts
    }
    if (roof?.length !== 6) return parts
    const revised = roof.slice(1).map((p) => ({ ...p, step: ridge.step, stepName: ridge.stepName }))
    next = parts.filter((p) => !slopes.includes(p) && p !== ridge).concat(revised)
  } else if (
    half(ridge, 0) > w * 0.4 &&
    half(ridge, 2) < 0.2 &&
    parts.some((p) => /^balok bubungan/i.test(p.label) && half(p, 2) > d * 0.4 && p.pos[1] > ridge.pos[1]) &&
    ridge.pos[1] > ceiling.pos[1]
  ) {
    next = parts.filter((p) => p !== ridge)
  } else return parts
  next = next.sort((a, b) => a.step - b.step).map((p, i) => ({ ...p, id: i + 1 }))
  next = seatFacadeGroups(next)
  const old = new Set(looseParts(parts).map((p) => p.label))
  return looseParts(next).every((p) => old.has(p.label)) && inspection(next).length <= inspection(parts).length
    ? next
    : parts
}

export function finishFacade(parts, brief, limit = caps.Ultra) {
  if (
    !/rumah|house|villa|pondok|hunian|bungalow|cottage|bangunan/i.test(brief) ||
    /tanpa (kusen|bingkai)|frameless|asimetris|exploded|terpisah|melayang|\d+\s*(part|bagian|komponen|diy)/i.test(
      brief,
    ) ||
    parts.length > limit ||
    parts.some(
      (p) =>
        p.locked ||
        p.module ||
        p.copyOf ||
        (p.joint && !p.joint.roof) ||
        (p.nodeKey && !/atap|plafon|bubungan|segitiga/i.test(p.label)),
    )
  )
    return parts
  if (/floating|hover|bercelah|celah sengaja|\b(map|peta|kota|city)\b/i.test(brief)) return parts
  parts = seatFacadeGroups(parts)
  parts = roofSupport(parts, limit)
  const walls = parts.filter(
    (p) => panel(p) && /^(dinding|tembok|wall|badan rumah|massa rumah)/i.test(p.label) && half(p, 1) > 0.55,
  )
  if (!walls.length) return parts
  const openings = parts
    .filter(pane)
    .map((g) => opening(g, walls, parts))
    .filter(Boolean)
  const mirror = mirrorSides(parts, openings, walls, brief, limit)
  openings.push(...mirror.map((g) => opening(g, walls, parts)).filter(Boolean))
  const replace = new Map(),
    add = [],
    extras = []
  supports(parts, walls, replace, brief)
  surround(parts, openings, replace, add, extras, limit - mirror.length, brief)
  for (const p of mirror) if (replace.has(p)) add.push(replace.get(p))
  entranceDetails(parts, walls, replace, extras, brief)
  if (!replace.size && !add.length) return parts
  const old = inspection(parts),
    loose = new Set(looseParts(parts).map((p) => p.id))
  for (const extra of [extras.slice(0, limit - parts.length - add.length), []]) {
    const trial = parts.map((p) => replace.get(p) ?? p).concat(add, extra)
    if (trial.some((p) => !p || p.pos.some((v) => !Number.isFinite(v) || Math.abs(v) > 60))) continue
    const next = trial.map((p, i) => ({ ...p, id: i + 1 }))
    if (
      inspection(next).some((w) => !old.some((v) => v.id === w.id && v.reason === w.reason && v.other === w.other)) ||
      looseParts(next).some((p) => !loose.has(p.id))
    )
      continue
    if (!add.length && !extra.length && JSON.stringify(next) === JSON.stringify(parts)) return parts
    return next.sort((a, b) => a.step - b.step).map((p, i) => ({ ...p, id: i + 1 }))
  }
  return parts
}
