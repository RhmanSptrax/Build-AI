import {windowWarnings} from './window-frame.js'
import {roofWarnings} from './building-fit.js'
import { wheelWarnings } from './wheel-openings.js'
import { measuredBox, surfaceGap, shallowJoint } from './surface-bounds.js'
import { closeGroups, supportChanges } from './contact-fit.js'
import { panelChanges, separateSlats, ornamentChanges, preservesJoints } from './panel-fit.js'
import * as T from 'three'
import { OBB } from 'three/examples/jsm/math/OBB.js'
import { makeDiyMesh } from './diy.js'
import { physicalSize, mirroredPart } from '../lib/recipe.js'
import { applyChanges } from '../lib/edits.js'

const cache = new Map()
function geometry(name) {
  if (!cache.has(name)) {
    const mesh = makeDiyMesh(name)
    mesh.geometry.computeBoundingBox()
    cache.set(name, mesh.geometry)
    mesh.material.map?.dispose()
    mesh.material.dispose()
  }
  return cache.get(name)
}
function shape(p, padding = .018) {
  const g = geometry(p.diy)
  const rot = new T.Quaternion().setFromEuler(new T.Euler(...p.rot.map(T.MathUtils.degToRad)))
  const matrix = new T.Matrix4().compose(new T.Vector3(...p.pos), rot, new T.Vector3(...p.scale))
  const center = g.boundingBox.getCenter(new T.Vector3()).applyMatrix4(matrix)
  const size = g.boundingBox
    .getSize(new T.Vector3())
    .multiply(new T.Vector3(...p.scale))
    .multiplyScalar(0.5)
  const axes = new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationFromQuaternion(rot))
  const bounds = measuredBox(p, g, matrix)
  return {
    name: p.diy, matrix, padding,
    g,
    bounds,
    outer: new OBB(center, size.clone().addScalar(padding), axes),
    inner: new OBB(center, size.multiplyScalar(0.79), axes),
  }
}
// Estimate penetration along both local frames. Ignore small attachments,
// thin trims and concentric wheel details that intentionally share space.
function archClearance(arch, tyre) {
  if (arch.g !== geometry('Thin Arch') || (tyre.g !== geometry('Cylinder') && tyre.g !== geometry('Tube'))) return false
  const [ax, ay, az] = [0,1,2].map(i => new T.Vector3().setFromMatrix3Column(arch.outer.rotation,i))
  const axis = new T.Vector3().setFromMatrix3Column(tyre.outer.rotation,1)
  if (Math.abs(az.dot(axis)) < .999999) return false
  const delta = tyre.outer.center.clone().sub(arch.outer.center)
  const h = arch.outer.halfSize.y - arch.padding
  const offset = Math.hypot(delta.dot(ax),delta.dot(ay)+h)
  const radius = Math.max(tyre.outer.halfSize.x,tyre.outer.halfSize.z) - tyre.padding
  // Thin Arch has 0.515 inner radius at 0.55 outer radius (see diy.js).
  return radius + offset < Math.min(arch.outer.halfSize.x-arch.padding,2*h)*(.515/.55)*.998
}
function substantial(a, b) {
  // Concentric details (hub inside tyre, lamp inside housing) share
  // space on purpose; only offset overlaps are suspicious.
  if (a.outer.center.distanceTo(b.outer.center) <= 0.03 &&
      !(['Cube','Square board'].includes(a.name) && ['Cube','Square board'].includes(b.name))) return false
  if (!a.inner.intersectsOBB(b.inner)) return false
  if (shallowJoint(a,b) || archClearance(a,b) || archClearance(b,a)) return false
  const axes = (obb) => [0, 1, 2].map((i) => new T.Vector3().setFromMatrix3Column(obb.rotation, i))
  const A = axes(a.outer),
    B = axes(b.outer)
  const gap = a.outer.center.clone().sub(b.outer.center)
  const extent = (u, frame, box) =>
    frame.reduce((v, axis, i) => v + Math.abs(axis.dot(u)) * (box.halfSize.getComponent(i) - a.padding), 0)
  for (const u of [...A, ...B]) {
    const x = extent(u, A, a.outer),
      y = extent(u, B, b.outer)
    if (Math.min(2 * x, 2 * y, x + y - Math.abs(gap.dot(u))) < 0.85 * Math.max(x, y)) return false
  }
  return true
}
// Spatial buckets avoid comparing every window to every other block.
export function contacts(parts, padding = .018, nearLink = false) {
  const buckets = new Map()
  const shapes = parts.map(p => shape(p, padding))
  const links = parts.map(() => [])
  const issues = []
  const connected = new Set()
  for (let i = 0; i < parts.length; i++) {
    const a = shapes[i]
    if (a.bounds.min.y <= (padding === .018 ? .04 : padding * 2) && a.bounds.max.y >= -0.04) connected.add(i)
    if (a.bounds.max.y < -0.04) issues.push({ id: i + 1, reason: 'Di bawah tanah' })
    const candidates = new Set()
    const { min, max } = a.bounds
    for (let x = Math.floor((min.x - 0.08) / 3); x <= Math.floor((max.x + 0.08) / 3); x++)
      for (let z = Math.floor((min.z - 0.08) / 3); z <= Math.floor((max.z + 0.08) / 3); z++) {
        const key = x + ':' + z
        if (!buckets.has(key)) buckets.set(key, [])
        const bucket = buckets.get(key)
        for (const j of bucket) candidates.add(j)
        bucket.push(i)
      }
    for (const j of candidates) {
      const ySlack = nearLink ? 0.2 : 0.08
      if (shapes[j].bounds.min.y > max.y + ySlack || shapes[j].bounds.max.y < min.y - ySlack) continue
      const b = shapes[j]
      if (!a.outer.intersectsOBB(b.outer)) {
        if (!nearLink) continue
        const gap = ['x', 'y', 'z'].some((axis) =>
          a.bounds.min[axis] > b.bounds.max[axis] + .12 || b.bounds.min[axis] > a.bounds.max[axis] + .12)
        if (gap) continue
      }
      if (parts.length <= 300 && surfaceGap(a, b, 2 * padding + .000001)) continue
      links[i].push(j)
      links[j].push(i)
      if (substantial(a, b))
        issues.push({ id: i + 1, other: j + 1, reason: 'Mungkin bertumpuk dengan #' + (j + 1) })
    }
  }
  return { shapes, connected, issues, links }
}
function supported({ connected, links }) {
  // Preserve the ground-only set for ordering and anchor assignment.
  const reachable = new Set(connected)
  for (const i of reachable) for (const j of links[i]) reachable.add(j)
  return reachable
}
// The model often writes both sides of a pair AND adds mirror, stacking
// exact duplicates that z-fight and inflate the part count. Identical
// geometry, colour and texture at the same place is never intentional
// detail, so keep only the first.
export function dedupeParts(parts) {
  const seen = new Set()
  const out = parts.filter((p) => {
    let orientation = p.rot
    const box = ['Cube','Square board'].includes(p.diy)
    if (p.texture === 'No texture' && (box || ['Cylinder','Circle','Tube','Thin Hollow Cylinder','Thick Hollow Cylinder','Ring','Thin Ring','Thick Ring'].includes(p.diy))) {
      // Opposite axle directions represent the same untextured wheel.
      // Preserve roll on elliptical sections by retaining both radial axes.
      const matrix = new T.Matrix4().makeRotationFromEuler(new T.Euler(...p.rot.map(T.MathUtils.degToRad)))
      const axis = i => {
        const v = new T.Vector3().setFromMatrixColumn(matrix,i)
        if (v.toArray().find(x=>Math.abs(x)>.000001)<0) v.negate()
        return v.toArray().map(x=>+x.toFixed(6))
      }
      orientation = box ? [axis(0),axis(1),axis(2)] : [axis(1), ...(p.scale[0]===p.scale[2] ? [] : [axis(0)])]
    }
    const key = JSON.stringify([p.diy, p.pos, p.scale, orientation, p.color, p.textureSlug, p.tilingMode,
      p.tilingValue,p.tilingX,p.tilingY,p.offsetX,p.offsetY])
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  return out.length === parts.length ? parts : out.map((p, i) => ({ ...p, id: i + 1 }))
}

export function audit(parts) {
  const graph = contacts(parts, .018)
  const { shapes, issues } = graph
  const connected = supported(graph)
  parts.forEach((p, i) => {
    if (!connected.has(i) && shapes[i].bounds.max.y >= -0.04)
      issues.unshift({ id: p.id, reason: 'Mungkin melayang' })
  })
  return issues
}
// Only pair unambiguous, explicitly named counterparts. Repeated modules
// and intentionally asymmetric designs must not be centered by accident.
function pairs(parts) {
  const groups = new Map()
  for (const p of parts) {
    const label = p.label.toLowerCase()
    if (!/\b(kiri|kanan)\b/.test(label)) continue
    const key = p.diy + ':' + label.replace(/\b(kiri|kanan)\b/g, '').trim()
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(p)
  }
  return [...groups.values()].filter(([a, b, ...others]) =>
    b && !others.length && a.pos[0] * b.pos[0] < 0 &&
    /\bkiri\b/i.test(a.label) !== /\bkiri\b/i.test(b.label))
}
function mismatch(a, b) {
  return Math.hypot(a.pos[0] + b.pos[0], a.pos[1] - b.pos[1], a.pos[2] - b.pos[2])
}
function angleError(a, b) {
  const q = p => new T.Quaternion().setFromEuler(new T.Euler(...p.rot.map(T.MathUtils.degToRad)))
  return T.MathUtils.radToDeg(q(mirroredPart(a)).angleTo(q(b)))
}
export function alignPairs(parts, brief) {
  if (/asimetris|asymmetr|tidak simetris|offset|miring sebelah|\b(map|peta|kota)\b/i.test(brief)) return parts
  const changes = []
  for (const [a, b] of pairs(parts)) {
    const error = mismatch(a, b)
    const angle = angleError(a, b)
    const adjust = angle > .001 && angle <= 8
    if (a.locked || b.locked || a.module || b.module || (error < .001 && !adjust) || error > Math.min(.12, Math.abs(a.pos[0]) * .18)) continue
    if (a.scale.some((v, i) => Math.abs(v - b.scale[i]) > .001)) continue
    const [x, y, z] = a.pos.map((v, i) => +((v + (i ? 1 : -1) * b.pos[i]) / 2).toFixed(6))
    changes.push({ id: a.id, pos: [x, y, z] }, { id: b.id, pos: [-x, y, z], ...(adjust ? { rot: mirroredPart(a).rot } : {}) })
  }
  return changes.length ? corrected(parts, changes) : parts
}

// Direction words must match where the part actually sits: front is
// +Z, back -Z, left -X, right +X. Copy commands often duplicate a
// label onto the opposite side.
export function relabelDirections(parts, brief = '') {
  if (/\b(map|peta|kota)\b/i.test(brief) || parts.length < 4) return parts
  const xs = parts.map((p) => p.pos[0]), zs = parts.map((p) => p.pos[2])
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2
  const cz = (Math.min(...zs) + Math.max(...zs)) / 2
  const spanZ = Math.max(...zs) - Math.min(...zs)
  let changed = false
  const out = parts.map((p) => {
    let label = p.label
    if (spanZ > 0.5) {
      if (/\bdepan\b/i.test(label) && p.pos[2] < cz - spanZ * 0.08)
        label = label.replace(/\bdepan\b/i, 'belakang')
      else if (/\bbelakang\b/i.test(label) && p.pos[2] > cz + spanZ * 0.08)
        label = label.replace(/\bbelakang\b/i, 'depan')
    }
    if (/\bkiri\b/i.test(label) && p.pos[0] > cx + 0.05)
      label = label.replace(/\bkiri\b/i, 'kanan')
    else if (/\bkanan\b/i.test(label) && p.pos[0] < cx - 0.05)
      label = label.replace(/\bkanan\b/i, 'kiri')
    if (label === p.label) return p
    changed = true
    return { ...p, label }
  })
  return changed ? out : parts
}

// Complete an explicitly named left/right pair that the model only
// built on one side (side window, lamp, mirror, wheel). Only for
// parts that are paired by nature, and only into empty space.
const pairedNouns = /(kaca|jendela|lampu|spion|roda|ban|velg|pintu|fender|sein|handle|gagang|kursi)/i
export function completePairs(parts, brief = '') {
  if (/asimetris|asymmetr|tidak simetris|offset|terpisah|\b(map|peta|kota)\b/i.test(brief))
    return parts
  const key = (p) => p.diy + ':' + p.label.toLowerCase().replace(/\b(kiri|kanan)\b/g, '').trim()
  const keys = new Set(parts.filter((p) => /\b(kiri|kanan)\b/i.test(p.label)).map(key))
  const counts = new Map()
  for (const p of parts) if (/\b(kiri|kanan)\b/i.test(p.label)) counts.set(key(p), (counts.get(key(p)) || 0) + 1)
  const additions = []
  for (const p of parts) {
    if (parts.length + additions.length >= 300) break
    if (!/\b(kiri|kanan)\b/i.test(p.label) || !pairedNouns.test(p.label)) continue
    if (counts.get(key(p)) !== 1 || Math.abs(p.pos[0]) < 0.05 || p.locked) continue
    const copy = mirroredPart(p, 0, 0)
    const occupied = [...parts, ...additions].some(
      (q) => Math.hypot(q.pos[0] - copy.pos[0], q.pos[1] - copy.pos[1], q.pos[2] - copy.pos[2]) < 0.03,
    )
    if (!occupied) additions.push({ ...copy, id: parts.length + additions.length + 1, locked: undefined })
  }
  return additions.length ? [...parts, ...additions] : parts
}

// Work only with geometry in this response. A repeated module can be on
// the ground yet disconnected from the rest of a vehicle.
export function fitVehicle(parts, description) {
  if (!/\b(mobil|sedan|car|truk|truck|kendaraan|suv|f1)\b/i.test(description) ||
      /asimetris|asymmetr|offset|terpisah|melayang|exploded|koleksi|garasi|parkir|\b(map|peta|kota)\b/i.test(description))
    return parts
  const graph = contacts(parts)
  const core = new Set()
  for (let i = 0; i < parts.length; i++) {
    const b = graph.shapes[i].bounds
    if (Math.abs(parts[i].pos[0]) < .001 && b.min.x < 0 && b.max.x > 0 && graph.links[i].length)
      core.add(i)
  }
  if (!core.size) return parts
  for (const i of core) for (const j of graph.links[i]) core.add(j)
  const visited = new Set(core)
  const shifts = new Map()
  for (let i = 0; i < parts.length; i++) {
    if (visited.has(i)) continue
    const group = new Set([i])
    for (const j of group) {
      visited.add(j)
      for (const k of graph.links[j]) group.add(k)
    }
    const ids = [...group]
    if (ids.some(j => parts[j].locked)) continue
    // A grid starting on the wrong side produces a translated copy of
    // an existing assembly. Recover the opposite side only if every
    // member has a matching original and the destination is empty.
    let shift
    for (const j of ids) {
      const p = parts[j]
      const same = [...core].filter(k => {
        const q = parts[k]
        return p.diy === q.diy && p.label === q.label && p.color === q.color &&
          p.scale.every((v, d) => v === q.scale[d]) &&
          p.pos[1] === q.pos[1] && p.pos[2] === q.pos[2] &&
          p.pos[0] * q.pos[0] > 0 && Math.abs(p.pos[0]) > Math.abs(q.pos[0])
      })
      if (same.length !== 1) { shift = null; break }
      const x = -parts[same[0]].pos[0]
      const dx = x - p.pos[0]
      if (Math.abs(p.pos[0] + 3 * x) > .01 ||
          (shift && Math.abs(dx - shift[0]) > .01) ||
          parts.some(q => q.diy === p.diy && Math.hypot(q.pos[0] - x, q.pos[1] - p.pos[1], q.pos[2] - p.pos[2]) < .01)) {
        shift = null
        break
      }
      shift = [dx, 0, 0]
    }
    // Close only small, single-axis gaps. Move connected details together.
    if (!shift) {
      let best = .12
      for (const j of ids) for (const k of core) {
        const a = graph.shapes[j].bounds, b = graph.shapes[k].bounds
        const delta = ['x', 'y', 'z'].map(axis =>
          b.min[axis] > a.max[axis] ? b.min[axis] - a.max[axis] :
          b.max[axis] < a.min[axis] ? b.max[axis] - a.min[axis] : 0)
        const gap = Math.hypot(...delta)
        if (gap < best && delta.filter(Boolean).length === 1) {
          best = gap
          shift = delta.map(v => v + Math.sign(v) * .008)
        }
      }
    }
    if (shift) for (const j of ids) shifts.set(j, shift)
  }
  if (!shifts.size) return parts
  const trial = parts.map((p, i) => shifts.has(i)
    ? { ...p, pos: p.pos.map((v, k) => +(v + shifts.get(i)[k]).toFixed(6)) } : p)
  const next = contacts(trial)
  const joined = new Set(core)
  for (const i of joined) for (const j of next.links[i]) joined.add(j)
  if ([...shifts.keys()].some(i => !joined.has(i))) return parts
  const old = new Set(audit(parts).map(v => JSON.stringify(v)))
  return audit(trial).every(v => old.has(JSON.stringify(v))) ? trial : parts
}
// A lower aero panel belongs under its lip. Only resolve a measured
// penetration where the two flat profiles share the same end of the body.
const underEngine = /belly pan|fairing bawah|pelindung bawah mesin/i
const lowerTrim = /diffuser|splitter/i
function fitLowerTrim(parts) {
  const changes = []
  for (const issue of audit(parts)) {
    if (!issue.other) continue
    const pair = [parts[issue.id - 1], parts[issue.other - 1]]
    const trim = pair.find(p => lowerTrim.test(p.label) || underEngine.test(p.label))
    const engine = trim && underEngine.test(trim.label)
    const support = engine ? /bak engkol|blok mesin|engine block|crankcase/i : /bibir bumper|bumper lip/i
    const lip = pair.find(p => support.test(p.label))
    if (!trim || !lip || trim === lip || trim.locked ||
        pair.some(p => p.rot.some(Boolean) || !['Cube','Square board'].includes(p.diy))) continue
    const [w,h,d] = physicalSize(trim)
    const [width,height,depth] = physicalSize(lip)
    const [x,y,z] = trim.pos
    const low = lip.pos[1] - height/2 - h/2 + Math.min(.003,h*.1)
    if (engine) {
      let seat = low
      for (const sump of parts) {
        if (!/bak oli|oil pan|sump/i.test(sump.label) || sump.rot.some(Boolean)) continue
        const [sw,sh,sd] = physicalSize(sump)
        const [sx,sy,sz] = sump.pos
        if (Math.abs(x-sx) < (w+sw)/2 && Math.abs(z-sz) < (d+sd)/2 &&
            sy+sh/2 >= low+h/2-.003 && sy < lip.pos[1])
          seat = Math.min(seat,sy-sh/2-h/2+.003)
      }
      if (seat >= h/2 && y > seat && y <= lip.pos[1] && y-seat <= h+height/2 &&
          Math.abs(x-lip.pos[0]) < width/4 && Math.abs(z-lip.pos[2]) < depth/4 &&
          w < width*1.5 && d < depth*1.5)
        changes.push({ id: trim.id, pos: [x,+seat.toFixed(6),z] })
      continue
    }
    if (low < h/2 || y <= low || y-low > h+height/2 ||
        Math.abs(x-lip.pos[0])+w/2 > width/2 || z*lip.pos[2] <= 0 || d > depth) continue
    const offset = Math.sign(z) * (z-lip.pos[2]) + (d-depth)/2
    if (Math.abs(offset) > .025) continue
    changes.push({ id: trim.id, pos: [x,+low.toFixed(6),+(z-Math.sign(z)*offset).toFixed(6)] })
  }
  return corrected(parts, changes)
}

// Run before and after AI review. Keep the previous geometry if a
// surface fit breaks a connection or creates a new overlap.
// Additions reachable from the existing model through near contact.
// A detail that touches nothing is junk, however detailed its label.
export function attachedAdditions(parts, baseCount) {
  const { connected, links } = contacts(parts, .018, true)
  const reachable = new Set(connected)
  for (let i = 0; i < Math.min(baseCount, parts.length); i++) reachable.add(i)
  for (const i of reachable) for (const j of links[i]) reachable.add(j)
  return parts.filter((_, i) => i < baseCount || reachable.has(i))
}

export function looseParts(parts) {
  const rooted = supported(contacts(parts, .00025))
  return parts.filter((_, i) => !rooted.has(i))
}

export function inspection(parts) {
  const warnings = audit(parts)
  if (parts.length > 300) return warnings
  warnings.push(...windowWarnings(parts),...wheelWarnings(parts),...roofWarnings(parts))
  const flagged = new Set(warnings.filter(w => !w.other).map(w => w.id))
  for (const p of looseParts(parts)) {
    if (!flagged.has(p.id))
      warnings.push({ id: p.id, reason: 'Cek celah kecil ke penopang (toleransi 0,5 mm)' })
  }
  return warnings
}

function tighten(parts, quality, structural) {
  const graph = contacts(parts, .00025)
  const rooted = supported(graph)
  if (rooted.size === parts.length) return parts
  const limit = quality === 'Ultra' ? .075 : quality === 'Detail' ? .055 : .035
  const changes = structural ? supportChanges(parts, graph, rooted) : closeGroups(parts, graph, rooted, limit)
  if (!changes.length) return parts
  const candidate = corrected(parts, changes)
  if (candidate === parts) return parts
  const after = contacts(candidate, .00025)
  const next = supported(after)
  if (next.size <= rooted.size || [...rooted].some(i => !next.has(i)) ||
      changes.some(({id}) => !next.has(id-1) || after.shapes[id-1].bounds.min.y < -.001)) return parts
  return candidate
}

// Only move disconnected assemblies into measured contact. Leave sizes,
// orientations and existing joints untouched for automatic placement.
export function seatLooseGroups(parts) {
  const candidate = tighten(parts, 'Ultra', false)
  if (candidate === parts) return parts
  for (const [i, p] of candidate.entries()) {
    const base = parts[i]
    if (p.scale.some((v,k) => v !== base.scale[k]) ||
        Math.hypot(...p.pos.map((v,k) => v-base.pos[k])) > .075001) return parts
  }
  return candidate
}

export function fitPanels(parts, quality, description = '') {
  if (!parts.length || parts.length > 300 ||
      /terpisah|exploded|melayang|bercelah|celah sengaja|\b(map|peta|kota|city)\b/i.test(description)) return parts
  let fitted = parts.some(p => lowerTrim.test(p.label) || underEngine.test(p.label))
    ? fitLowerTrim(parts) : parts
  const ornaments = ornamentChanges(fitted, pairs(fitted))
  if (ornaments.length) fitted = corrected(fitted, ornaments)
  const spaced = separateSlats(fitted)
  if (spaced !== fitted) {
    const old = new Set(audit(fitted).map(issue => JSON.stringify(issue)))
    if (audit(spaced).every(issue => old.has(JSON.stringify(issue)))) fitted = spaced
  }
  const passes = quality === 'Ultra' ? 3 : quality === 'Detail' ? 2 : 1
  for (let pass = 0; pass < passes; pass++) {
    const previous = fitted
    for (const phase of ['backing', 'inset', 'mount', 'seam']) {
      if (phase === 'inset' && /menonjol|overhang|menjorok/i.test(description)) continue
      const changes = panelChanges(fitted, quality, phase)
      if (!changes.length) continue
      const candidate = corrected(fitted, changes)
      if (candidate === fitted) continue
      const before = contacts(fitted), after = contacts(candidate)
      if (looseParts(candidate).length > looseParts(fitted).length) continue
      if (changes.some(({ id }) => {
        const i = id - 1
        return before.links[i].some(j => !after.links[i].includes(j)) ||
          (before.shapes[i].bounds.min.y >= -.001 && after.shapes[i].bounds.min.y < -.005)
      })) continue
      fitted = candidate
    }
    fitted = tighten(fitted, quality, true)
    fitted = tighten(fitted, quality, false)
    if (previous === fitted) break
  }
  return fitted
}

export function corrected(parts, changes) {
  if (!changes.length) return parts
  const before = audit(parts)
  const proposed = applyChanges(parts, changes)
  const after = audit(proposed)
  const score = (list) => list.reduce((n, x) => n + (x.other ? 1 : 5), 0)
  const safe = proposed.every(
    (p, i) =>
      p === parts[i] ||
      (p.scale.every((v, k) => v >= parts[i].scale[k] * 0.5 && v <= parts[i].scale[k] * 2) &&
        p.pos.every((v, k) => Math.abs(v - parts[i].pos[k]) <= Math.max(1, ...physicalSize(parts[i])))),
  )
  const preservesPairs = pairs(parts).every(([a, b]) => {
    const left = proposed[a.id - 1], right = proposed[b.id - 1]
    if (mismatch(a, b) > .001 || a.scale.some((v, i) => v !== b.scale[i])) return true
    return mismatch(left, right) < .001 && (angleError(a,b) > .001 || angleError(left,right) < .001) && left.scale.every((v, i) => v === right.scale[i])
  })
  const oldIssues = new Set(before.map((v) => [v.id, v.other, v.reason].join(':')))
  return safe && preservesPairs && preservesJoints(parts, proposed) &&
    after.every((v) => oldIssues.has([v.id, v.other, v.reason].join(':'))) &&
    score(after) <= score(before) &&
    after.filter((x) => !x.other).length <= before.filter((x) => !x.other).length
    ? proposed
    : parts
}

// Additional detail must join the existing model, not just the ground.
// Keep base IDs stable while checking a whole chain of new attachments.
export function attachedDetails(parts, additions, quality, description, replaced = []) {
  if (!parts.length || !additions.length) return parts
  const start = parts.length
  const proposed = additions.slice(0, 300-start).map((p,i) => ({ ...p, id:start+i+1 }))
  // Lock the existing assembly, including deliberate negative space.
  const fixed = parts.map(p => ({ ...p, locked:true }))
  const candidate = fitPanels([...fixed, ...proposed], quality, description)
  const graph = contacts(candidate,.00025)
  const { shapes, links } = graph
  const box = new T.Box3()
  const accepted = new Set()
  const rejected = new Set()
  for (let i=0;i<start;i++) {
    accepted.add(i)
    box.union(shapes[i].bounds)
  }
  for (const previous of replaced) box.union(shape(previous).bounds)
  const dimensions = box.getSize(new T.Vector3())
  const floor = Math.min(-.002, box.min.y - .002)
  box.expandByVector(dimensions.multiplyScalar(.055).clampScalar(.015, .16))
  for (let i=start; i<candidate.length; i++) {
    const a = shapes[i]
    if (!box.containsBox(a.bounds) || a.bounds.min.y < floor) rejected.add(i)
  }
  for (const issue of contacts(candidate).issues) if (issue.id>start) rejected.add(issue.id-1)
  // Reject buried boxes and layers coincident with a support's outer face.
  for (let i=start;i<candidate.length;i++) {
    for (const j of links[i]) {
      if (j>=i || rejected.has(j) || !['Cube','Square board'].includes(candidate[j].diy)) continue
      const parent = shapes[j], child = shapes[i]
      const local = child.g.boundingBox.clone().applyMatrix4(parent.matrix.clone().invert().multiply(child.matrix))
      if (parent.g.boundingBox.clone().expandByScalar(.00001).containsBox(local)) rejected.add(i)
    }
  }
  for (const i of accepted) for (const j of links[i]) if (!rejected.has(j)) accepted.add(j)
  const fresh = candidate.slice(start).filter((_,i) => accepted.has(start+i))
  return fresh.length ? [...parts,...fresh.map((p,i)=>({...p,id:start+i+1}))] : parts
}

// Orthographic depth-buffer renderer for visual checks and devices without WebGL.
export function render(parts, views = [0, 0.76], width = 380, selected = null, columns = views.length) {
  const canvas = document.createElement('canvas')
  canvas.width = width * columns
  canvas.height = width * Math.ceil(views.length / columns)
  const ctx = canvas.getContext('2d')
  const shapes = parts.map(p => shape(p))
  const box = new T.Box3()
  shapes.forEach((s) => box.union(s.bounds))
  const center = box.getCenter(new T.Vector3())
  const scale = (width * 0.92) / Math.max(0.01, box.getSize(new T.Vector3()).length())
  views.forEach((angle, index) => {
    const depth = new Float32Array(width * width).fill(-Infinity)
    const image = ctx.createImageData(width, width)
    const bytes = image.data
    for (let i = 0; i < bytes.length; i += 4) {
      bytes[i] = 231
      bytes[i + 1] = 238
      bytes[i + 2] = 248
      bytes[i + 3] = 255
    }
    const view = new T.Matrix4()
      .makeRotationX(Array.isArray(angle) ? angle[1] : angle ? 0.34 : 0)
      .multiply(new T.Matrix4().makeRotationY(Array.isArray(angle) ? -angle[0] : -angle))
      .multiply(new T.Matrix4().makeTranslation(-center.x, -center.y, -center.z))
    shapes.forEach(({ matrix, g }, i) => {
      const m = view.clone().multiply(matrix)
      const rgb = new T.Color(parts[i].id === selected ? '#3d4ad6' : parts[i].color).convertLinearToSRGB()
      const attr = g.getAttribute('position')
      const points = []
      const normals = g.getAttribute('normal')
      const normalMatrix = new T.Matrix3().getNormalMatrix(m)
      const n = new T.Vector3()
      for (let j = 0; j < attr.count; j++) {
        const v = new T.Vector3().fromBufferAttribute(attr, j).applyMatrix4(m)
        // Rasterize at pixel centers, matching WebGL at shared panel edges.
        const mid = (width - 1) / 2
        n.fromBufferAttribute(normals,j).applyNormalMatrix(normalMatrix)
        const light = 62 * (-.4*n.x + .72*n.y + .45*n.z)
        points.push([mid + v.x * scale, mid - v.y * scale, v.z * scale, light])
      }
      const id = (j) => (g.index ? g.index.getX(j) : j)
      for (let j = 0; j < (g.index?.count ?? attr.count); j += 3) {
        const [x, y, z, l0] = points[id(j)],
          [x1, y1, z1, l1] = points[id(j + 1)],
          [x2, y2, z2, l2] = points[id(j + 2)]
        const a = x1 - x,
          b = y1 - y,
          c = z1 - z,
          d = x2 - x,
          e = y2 - y,
          f = z2 - z
        const det = a * e - b * d
        if (Math.abs(det) < 0.00001) continue
        const maxX = Math.min(width - 1, Math.max(x, x1, x2)),
          maxY = Math.min(width - 1, Math.max(y, y1, y2))
        const minX = Math.max(0, Math.ceil(Math.min(x, x1, x2)))
        for (let py = Math.max(0, Math.ceil(Math.min(y, y1, y2))); py <= maxY; py++) {
          for (let px = minX; px <= maxX; px++) {
            const u = ((px - x) * e - (py - y) * d) / det,
              v = ((py - y) * a - (px - x) * b) / det
            if (u < 0 || v < 0 || u + v > 1) continue
            const at = py * width + px,
              h = z + u * c + v * f
            if (h <= depth[at]) continue
            depth[at] = h
            // Flip once per back-facing triangle. Smooth silhouette normals
            // can point both ways within the same projected triangle.
            const light = 195 + (det < 0 ? 1 : -1) * (l0 + u*(l1-l0) + v*(l2-l0))
            bytes[at * 4] = rgb.r * light
            bytes[at * 4 + 1] = rgb.g * light
            bytes[at * 4 + 2] = rgb.b * light
          }
        }
      }
    })
    ctx.putImageData(image, (index % columns) * width, Math.floor(index / columns) * width)
  })
  return canvas
}
export async function reference(file) {
  if (
    !file ||
    !['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/bmp'].includes(file.type) ||
    file.size > 8 * 1024 * 1024
  )
    throw Error('Gambar harus JPG, PNG, WebP, GIF, atau BMP hingga 8 MB.')
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  const ratio = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height))
  canvas.width = Math.max(1, Math.round(bitmap.width * ratio))
  canvas.height = Math.max(1, Math.round(bitmap.height * ratio))
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  for (const quality of [.9,.8,.68,.5,.35]) {
    const jpeg = canvas.toDataURL('image/jpeg', quality)
    if (jpeg.length <= 900000) return jpeg
  }
  throw Error('Gambar terlalu kompleks. Coba potong area objek utama.')
}

// Translate the whole rigid assembly, never individual wheels or body panels.
export function groundVehicle(parts, description) {
  if (
    !parts.length ||
    parts.some((p) => p.locked) ||
    !/\b(?:mobil|truk|bus|car|motor|f1|formula|sepeda|truck|kart)\b/i.test(description) ||
    /melayang|terbang|udara|hover|flight|flying|lompat|di atas|elevasi|offset|jump/i.test(description)
  )
    return parts
  const min = Math.min(...parts.map((p) => shape(p).bounds.min.y))
  if (!Number.isFinite(min) || min <= 0.00025) return parts
  const lowered = parts.map((p) => ({ ...p, pos: [p.pos[0], Number((p.pos[1] - min).toFixed(5)), p.pos[2]] }))
  return looseParts(lowered).length < looseParts(parts).length && audit(lowered).length <= audit(parts).length ? lowered : parts
}

// For buildings, place only reachable pieces first. Never move an entire
// unsupported island unless a small vertical snap improves the audit.
export function construction(input) {
  const seen = new Set()
  let parts = input
    .filter((p) => {
      const key = JSON.stringify([p.pos, p.scale, p.rot, p.diy])
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .map((p, i) => ({ ...p, id: i + 1 }))
  let graph = contacts(parts)
  let reachable = supported(graph)
  const visited = new Set()
  const bottomUp = parts.map((_, i) => i).sort((a, b) =>
    graph.shapes[a].bounds.min.y - graph.shapes[b].bounds.min.y)
  for (const i of bottomUp) {
    if (visited.has(i)) continue
    const island = new Set([i])
    for (const j of island) {
      visited.add(j)
      for (const k of graph.links[j]) island.add(k)
    }
    if ([...island].some((j) => reachable.has(j) || parts[j].locked)) continue
    let gap = Infinity
    for (const j of island) {
      const { min, max } = graph.shapes[j].bounds
      gap = Math.min(gap, min.y)
      for (const k of reachable) {
        const b = graph.shapes[k].bounds
        if (b.max.y <= min.y && min.x < b.max.x && max.x > b.min.x && min.z < b.max.z && max.z > b.min.z)
          gap = Math.min(gap, min.y - b.max.y)
      }
    }
    if (!(gap > 0 && gap <= 0.6)) continue
    const trial = parts.map((p, j) =>
      island.has(j) ? { ...p, pos: [p.pos[0], +(p.pos[1] - gap).toFixed(5), p.pos[2]] } : p,
    )
    const candidate = contacts(trial)
    const next = supported(candidate)
    if (next.has(i) && candidate.issues.length <= graph.issues.length) {
      parts = trial
      graph = candidate
      reachable = next
    }
  }
  const { connected, links, shapes } = graph
  const queue = new Set(connected),
    done = new Map(),
    ordered = []
  const byHeight = (i, j) =>
    shapes[i].bounds.min.y - shapes[j].bounds.min.y || parts[i].step - parts[j].step || i - j
  const heights = parts.map((_, i) => i).sort(byHeight)
  let last,
    step = 0
  while (ordered.length < parts.length) {
    const i = heights.find((j) => queue.has(j)) ?? heights.find((j) => !done.has(j))
    const p = parts[i]
    queue.delete(i)
    const support = connected.has(i) ? undefined : links[i].find((j) => done.has(j))
    if (p.stepName !== last && step < 12) {
      last = p.stepName
      step++
    }
    ordered.push({ ...p, id: ordered.length + 1, step, stepName: last, anchor: done.get(support) })
    done.set(i, ordered.length)
    for (const j of links[i]) if (!done.has(j)) queue.add(j)
  }
  return ordered
}
