import { physicalSize, diyScale, halfExtents } from '../lib/recipe.js'
import * as T from 'three'

// Deterministic repair for sailing ships. The early hand-built artifact
// looked right because every coordinate was written by hand; the AI
// writes free coordinates and routinely rotates sails out of the YZ
// plane, leans masts, and leaves rigging endpoints floating near (not
// on) the mast. This normalizes only geometry with an unambiguous
// correct orientation: masts vertical at X=0, sails flat in the YZ
// plane with the vertical edge against the mast, booms along Z, and
// rigging endpoints snapped onto the nearest mast top.
const round = (n) => +n.toFixed(6)
const sized = (p, size) => ({ ...p, scale: diyScale(p.diy, size) })
const ROD = ['Cylinder', 'Tube', 'Thin Hollow Cylinder', 'Thick Hollow Cylinder']
const SAIL_SHAPE = ['Right angle triangle', 'Equilateral triangle', 'Square board', 'Cube', 'Round rectangle']

export function fitShip(parts, description = '') {
  if (!parts?.length || parts.length > 300) return parts
  if (!/\b(kapal|perahu|yacht|boat|ship|sailboat)\b/i.test(description)) return parts
  if (/asimetris|asymmetr|terpisah|exploded|melayang/i.test(description)) return parts
  const sails = parts.filter((p) => /\b(layar|sail|jib|headsail)\b/i.test(p.label) && SAIL_SHAPE.includes(p.diy) && !p.locked)
  const masts = parts.filter((p) => /\b(tiang|mast)\b/i.test(p.label) && ROD.includes(p.diy) && !p.locked &&
    !/penopang|tali|rigging|stay|boom|palang|pagar|railing|poster/i.test(p.label) &&
    Math.max(...physicalSize(p)) >= 2.5)
  if (!sails.length && !masts.length) return parts

  // Pair completion sometimes mirrors a centreline sail into an identical
  // left/right duplicate stacked at X=0. Drop exact sail duplicates.
  const seenSail = new Set()
  const deduped = parts.filter((p) => {
    if (!sails.includes(p)) return true
    const key = JSON.stringify([p.diy, p.pos, p.scale, p.rot])
    if (seenSail.has(key)) return false
    seenSail.add(key)
    return true
  })
  let out = deduped.map((p, i) => (p.id === i + 1 ? p : { ...p, id: i + 1 }))
  let changed = deduped.length !== parts.length
  const byId = new Map(out.map((p) => [p.id, p]))
  const remap = (list) => list.map((p) => byId.get(out.findIndex((q) => q.label === p.label && q.diy === p.diy) + 1)).filter(Boolean)
  const replace = (p, next) => {
    if (JSON.stringify(p) !== JSON.stringify(next)) changed = true
    out[p.id - 1] = next
  }

  // Masts: vertical, centred, longest dimension upright.
  const mastInfo = []
  for (const p of remap(masts)) {
    const dims = physicalSize(p)
    const height = Math.max(...dims)
    const diameter = Math.min(...dims)
    const next = { ...sized(p, [diameter, height, diameter]), pos: [0, p.pos[1], p.pos[2]], rot: [0, 0, 0] }
    replace(p, next)
    mastInfo.push({ label: p.label, z: p.pos[2], top: p.pos[1] + height / 2, bottom: p.pos[1] - height / 2 })
  }
  const nearestMast = (z) => mastInfo.length
    ? mastInfo.reduce((a, b) => (Math.abs(b.z - z) < Math.abs(a.z - z) ? b : a))
    : null

  // Sails: flat in the YZ plane (thin axis X), vertical edge to the mast.
  // Right angle triangle local vertical edge is at -X; rotY +90 puts it
  // on +Z, rotY -90 on -Z. A mainsail behind its mast needs the edge
  // forward (+90); a headsail ahead of its mast needs it aft (-90).
  for (const p of remap(sails).filter((q) => out.includes(q))) {
    const dims = physicalSize(p)
    const sorted = [...dims].sort((a, b) => b - a)
    const height = dims[1] >= sorted[1] ? dims[1] : sorted[0]
    const width = sorted.find((v) => v !== height) ?? sorted[1]
    const thick = Math.min(...dims, 0.08)
    const named = /utama|main/i.test(p.label)
      ? mastInfo.find((m) => /utama|main/i.test(m.label))
      : /depan|jib|headsail|fore/i.test(p.label)
        ? mastInfo.find((m) => /depan|fore/i.test(m.label))
        : null
    const mast = named || nearestMast(p.pos[2])
    const ahead = /depan|jib|headsail|fore/i.test(p.label)
      ? true
      : /utama|main|belakang|mizzen/i.test(p.label)
        ? false
        : mast
          ? p.pos[2] > mast.z + 0.05
          : false
    let next
    if (p.diy === 'Right angle triangle' || p.diy === 'Equilateral triangle') {
      next = { ...sized(p, [width, height, thick]), pos: [0, p.pos[1], p.pos[2]], rot: [0, ahead ? -90 : 90, 0] }
    } else {
      // Square board / Cube sail: thin axis becomes X via rotZ 90, so
      // local size is [height, thick, width].
      next = { ...sized(p, [height, thick, width]), pos: [0, p.pos[1], p.pos[2]], rot: [0, 0, 90] }
    }
    // Keep the sail foot above the deck line of its mast base and the
    // head below the mast top, embedding the vertical edge in the mast.
    if (mast && p.diy === 'Right angle triangle') {
      // Vertical edge exactly on the mast, sail body on its proper side.
      next.pos = [0, next.pos[1], round(mast.z + (ahead ? width / 2 : -width / 2))]
      // Head below mast top, foot above deck.
      const head = next.pos[1] + height / 2
      if (head > mast.top) next.pos = [0, round(mast.top - height / 2), next.pos[2]]
    }
    replace(p, next)
  }

  // Booms and yards: horizontal along Z at X=0.
  for (const p of out.slice()) {
    if (p.locked || !ROD.includes(p.diy)) continue
    if (!/\b(boom|palang layar|yard|gaff|bowsprit|cucur)\b/i.test(p.label)) continue
    const dims = physicalSize(p)
    const length = Math.max(...dims)
    const diameter = Math.min(...dims)
    const diagonal = /bowsprit|cucur/i.test(p.label)
    replace(p, {
      ...sized(p, [diameter, length, diameter]),
      pos: [0, p.pos[1], p.pos[2]],
      rot: diagonal ? [65, 0, 0] : [90, 0, 0],
    })
  }

  // Rigging: snap the endpoint nearest a mast top exactly onto it, so
  // stays connect instead of floating beside the mast. Direction and
  // length are preserved; only a small translation is applied.
  if (mastInfo.length) {
    for (const p of out.slice()) {
      if (p.locked || !ROD.includes(p.diy)) continue
      if (!/\b(tali|penopang|rigging|stay|shroud|backstay|forestay)\b/i.test(p.label)) continue
      const dims = physicalSize(p)
      const length = Math.max(...dims)
      if (length < 0.8) continue
      const dir = new T.Vector3(0, 1, 0)
        .applyEuler(new T.Euler(...p.rot.map((v) => (v * Math.PI) / 180)))
        .toArray()
      const ends = [1, -1].map((s) => p.pos.map((v, i) => v + (s * dir[i] * length) / 2))
      let best = null
      for (const end of ends)
        for (const mast of mastInfo) {
          const target = [0, mast.top - 0.05, mast.z]
          const dist = Math.hypot(end[0] - target[0], end[1] - target[1], end[2] - target[2])
          if (!best || dist < best.dist) best = { end, target, dist }
        }
      if (best && best.dist > 0.02 && best.dist < Math.max(1.6, length * 0.45)) {
        const delta = best.target.map((v, i) => v - best.end[i])
        replace(p, { ...p, pos: p.pos.map((v, i) => round(v + delta[i])) })
      }
    }
  }

  // Hull centreline parts belong at X=0.
  for (const p of out.slice()) {
    if (p.locked) continue
    if (!/^(lambung|geladak|dek|lunas|hull|deck|keel)\b/i.test(p.label)) continue
    if (/kiri|kanan|left|right/i.test(p.label)) continue
    if (Math.abs(p.pos[0]) > 0.001 && Math.abs(p.pos[0]) < 0.6)
      replace(p, { ...p, pos: [0, p.pos[1], p.pos[2]] })
  }

  // Hull body: generations emit keel + deck, or a hollow shell of side
  // panels with air between every layer, so the whole contact graph
  // floats. Add one interior hull block bridging keel to deck unless a
  // solid hull already fills that space.
  const deck = out.find((p) => /^(geladak|dek|deck)\b/i.test(p.label) && !/pinggir|tepi|edge/i.test(p.label))
  const keel = out.find((p) => /^(lunas|keel)\b/i.test(p.label))
  if (deck && keel && out.length < 300) {
    const deckSize = physicalSize(deck)
    const deckBottom = deck.pos[1] - halfExtents(deck)[1]
    const keelTop = keel.pos[1] + halfExtents(keel)[1]
    const gap = deckBottom - keelTop
    const solid = out.some((p) => {
      const size = physicalSize(p)
      return Math.abs(p.pos[0]) < 0.3 && size[0] > deckSize[0] * 0.5 &&
        p.pos[1] - halfExtents(p)[1] < keelTop + gap * 0.4 &&
        p.pos[1] + halfExtents(p)[1] > deckBottom - gap * 0.4
    })
    if (gap > 0.25 && !solid) {
      const side = out.find((p) => /^(lambung|hull)\b/i.test(p.label))
      const hull = {
        ...deck,
        ...(side ? { color: side.color, texture: side.texture, textureSlug: side.textureSlug } : {}),
        id: out.length + 1,
        diy: 'Cube',
        label: 'Lambung utama',
        pos: [0, round((deckBottom + keelTop) / 2), deck.pos[2]],
        rot: [0, 0, 0],
        scale: diyScale('Cube', [Math.max(0.6, deckSize[0] * 0.94), gap + 0.34, deckSize[2] * 0.96]),
        step: keel.step,
        stepName: keel.stepName,
      }
      out = [...out, hull]
      changed = true
    }
  }

  // Ground the ship: a hull hovering a few centimetres makes the whole
  // contact graph report every part as floating.
  const hullBottoms = out
    .filter((p) => /^(lambung|hull|lunas|keel)\b/i.test(p.label))
    .map((p) => p.pos[1] - halfExtents(p)[1])
  if (hullBottoms.length) {
    const bottom = Math.min(...hullBottoms)
    if (bottom > 0.005 && bottom < 0.45) {
      out = out.map((p) => (p.locked ? p : { ...p, pos: [p.pos[0], round(p.pos[1] - bottom), p.pos[2]] }))
      changed = true
    }
  }

  return changed ? out : parts
}
