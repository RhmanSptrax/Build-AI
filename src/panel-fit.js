import * as T from 'three'
import { diyGeometry } from './diy.js'
import { physicalSize, diyScale, maxScale } from '../lib/recipe.js'

const flat = new Set(['Cube', 'Square board', 'Round rectangle'])
const axes = [0, 1, 2]
const rounded = x => +x.toFixed(6)
const material = new T.MeshBasicMaterial({ side: T.DoubleSide })
const degrees = q => new T.Euler().setFromQuaternion(q).toArray().slice(0, 3)
  .map(v => rounded(T.MathUtils.radToDeg(v)))

function frame(part) {
  const mesh = new T.Mesh(diyGeometry(part.diy), material)
  mesh.position.fromArray(part.pos)
  mesh.scale.fromArray(part.scale)
  mesh.rotation.set(...part.rot.map(T.MathUtils.degToRad))
  mesh.updateMatrixWorld()
  const size = physicalSize(part)
  const thin = size.indexOf(Math.min(...size))
  const basis = axes.map(i => new T.Vector3().setComponent(i, 1).applyQuaternion(mesh.quaternion))
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
  return {
    mesh, size, thin, basis, part,
    panel: flat.has(part.diy) && size[thin] * 2.5 <= Math.max(...size),
    box: mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld),
    normal: new T.Matrix3().getNormalMatrix(mesh.matrixWorld),
  }
}

// Stitch neighboring straight panels in their local frames. Resize just
// the near end, preserving the far edge so a row does not drift apart.
function seam(a, b, tolerance) {
  if (!b.panel || a.part.color !== b.part.color || a.part.textureSlug !== b.part.textureSlug ||
      a.part.diy === 'Round rectangle' || b.part.diy === 'Round rectangle') return
  const n = a.thin
  const delta = a.mesh.position.clone().sub(b.mesh.position)
  const normal = a.basis[n]
  const thickness = a.size[n]
  if (Math.abs(normal.dot(b.basis[b.thin])) < .999 ||
      Math.abs(thickness - b.size[b.thin]) > Math.min(.012, thickness * .12) ||
      Math.abs(delta.dot(normal)) > Math.min(.024, thickness * .3)) return
  for (const i of axes) {
    if (i === n) continue
    const j = b.basis.findIndex(v => Math.abs(v.dot(a.basis[i])) > .999)
    if (j < 0 || j === b.thin) continue
    const k = 3 - i - n, l = 3 - j - b.thin
    if (Math.abs(delta.dot(a.basis[k])) > .018 ||
        Math.abs(a.size[k] - b.size[l]) > .032) continue
    const axis = b.basis[j]
    const gap = Math.abs(delta.dot(axis)) - (a.size[i] + b.size[j]) / 2
    if (Math.abs(gap) > Math.min(tolerance, a.size[i] * .12, b.size[j] * .12)) continue
    const size = a.size.slice()
    size[i] += gap
    size[n] = b.size[b.thin]
    size[k] = b.size[l]
    const pos = b.mesh.position.clone().addScaledVector(axis,
      Math.sign(delta.dot(axis)) * (size[i] + b.size[j]) / 2)
    const basis = a.basis.map(v => {
      const match = b.basis.find(w => Math.abs(w.dot(v)) > .999)
      return match && match.clone().multiplyScalar(Math.sign(match.dot(v)))
    })
    if (basis.some(v => !v)) continue
    const q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(...basis))
    const error = Math.abs(gap) + pos.distanceTo(a.mesh.position) + q.angleTo(a.mesh.quaternion) +
      Math.abs(size[k] - a.size[k]) + Math.abs(size[n] - thickness)
    if (error < .00005 || pos.distanceTo(a.mesh.position) > tolerance) continue
    return { error, pos: pos.toArray().map(rounded), rot: degrees(q), scale: diyScale(a.part.diy, size) }
  }
}

// Sample the supporting triangles, not the empty corners of a rotated
// bounding box. The center and four inset corners must agree on one plane.
function mount(a, b, tolerance, angle) {
  const n = a.thin, thickness = a.size[n]
  const outward = a.basis[n].clone()
  const delta = a.mesh.position.clone().sub(b.mesh.position)
  if (delta.dot(outward) < 0) outward.negate()
  if (delta.dot(outward) < thickness * .5 || Math.max(...b.size) < Math.max(...a.size) * .65) return
  const [u, v] = axes.filter(i => i !== n)
  const face = a.mesh.position.clone().addScaledVector(outward, -thickness / 2)
  const ray = new T.Raycaster(face.clone().addScaledVector(outward, tolerance),
    outward.clone().negate(), 0, tolerance * 2)
  const center = ray.intersectObject(b.mesh, false)[0]
  if (!center) return
  const normal = center.face.normal.clone().applyMatrix3(b.normal).normalize()
  if (normal.dot(outward) < Math.cos(angle)) return
  const distance = center.point.clone().sub(face).dot(normal)
  const tilt = normal.angleTo(outward)
  if (distance > thickness * .42 || (Math.abs(distance) < .0005 && tilt < .0005)) return
  const rotation = new T.Quaternion().setFromUnitVectors(outward, normal)
  const inset = Math.min(.002, thickness * .05)
  if (Math.abs(distance - inset) < .00005 && tilt < .00005) return
  const pos = center.point.clone().addScaledVector(normal, thickness / 2 - inset)
  if (pos.distanceTo(a.mesh.position) > tolerance) return
  for (const x of [-.37, .37]) for (const y of [-.37, .37]) {
    const offset = a.basis[u].clone().multiplyScalar(a.size[u] * x)
      .addScaledVector(a.basis[v], a.size[v] * y).applyQuaternion(rotation)
    ray.ray.origin.copy(center.point).add(offset).addScaledVector(normal, .012)
    ray.ray.direction.copy(normal).negate()
    ray.far = .024
    const hit = ray.intersectObject(b.mesh, false)[0]
    if (!hit || Math.abs(hit.distance - .012) > .002) return
  }
  return {
    pos: pos.toArray().map(rounded),
    rot: degrees(rotation.multiply(a.mesh.quaternion)),
    error: Math.abs(distance) + tilt * .1,
  }
}

// Flush side skins may carry handles and trim. Moving the whole skin
// disconnects them. Grow its hidden face inward instead.
function backing(a, b, tolerance) {
  if (a.part.diy !== 'Cube' || b.part.diy !== 'Cube' ||
      a.part.rot.some(Boolean) || b.part.rot.some(Boolean) ||
      !/panel|pintu|fender|dinding|selubung/i.test(a.part.label) ||
      !/bodi|body|rangka|sasis|inti|core/i.test(b.part.label)) return
  const i = a.thin
  const delta = a.part.pos[i] - b.part.pos[i]
  const gap = Math.abs(delta) - (a.size[i] + b.size[i]) / 2
  if (gap < .0005 || gap > Math.min(tolerance, a.size[i]) + 1e-6) return
  for (const k of axes) if (k !== i) {
    const distance = Math.abs(a.part.pos[k] - b.part.pos[k])
    if (distance > b.size[k]/2 || a.size[k] > b.size[k]*1.5) return
  }
  const size = a.size.slice(), pos = a.part.pos.slice()
  const extension = Math.min(gap + .001, size[i])
  size[i] += extension
  pos[i] = rounded(pos[i] - Math.sign(delta) * extension / 2)
  return { error: gap, pos, scale: diyScale(a.part.diy, size) }
}

export function panelChanges(parts, quality, phase) {
  const frames = parts.map(frame)
  const tolerance = { Cepat: .035, Detail: .055, Ultra: .075 }[quality] ?? .035
  const angle = T.MathUtils.degToRad({ Cepat: 3, Detail: 6, Ultra: 9 }[quality] ?? 3)
  const changes = []
  for (const a of frames) {
    if (!a.panel || a.part.locked || a.part.module) continue
    const near = a.box.clone().expandByScalar(tolerance)
    let best
    for (const b of frames) {
      if (a === b || !near.intersectsBox(b.box)) continue
      if (phase === 'seam' && !b.part.locked && b.part.id > a.part.id) continue
      if (phase === 'mount' && b.panel && b.size[b.thin] < 1.3 * a.size[a.thin]) continue
      const fit = phase === 'seam' ? seam(a, b, tolerance)
        : phase === 'backing' ? backing(a,b,tolerance) : mount(a, b, tolerance, angle)
      if (fit && (!best || fit.error < best.error)) best = fit
    }
    if (!best || best.pos.some(v => Math.abs(v) > 60) ||
        best.scale?.some((v, i) => v < .05 || v > maxScale(a.part.diy, i))) continue
    const { error, ...patch } = best
    changes.push({ id: a.part.id, ...patch })
  }
  return changes
}

// When a row of thin slats is clamped to Cube's minimum scale, adjacent
// faces can merge. Use the thinner catalog board at the measured pitch.
export function separateSlats(parts) {
  const groups = new Map()
  for (const p of parts) {
    if (p.diy !== 'Cube' || p.module || p.rot.some(Boolean) ||
        !/bilah|kisi|slat|sirip|louver/i.test(p.label)) continue
    const [w,h,d] = physicalSize(p)
    if (w < 5*h || h > .12 || d > .18) continue
    const key = [p.pos[0], p.pos[2], w, h, d, p.color].join('/')
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(p)
  }
  const fixes = new Map()
  for (const group of groups.values()) {
    if (group.length < 3 || group.some(p => p.locked)) continue
    group.sort((a,b) => a.pos[1] - b.pos[1])
    const [w,h,d] = physicalSize(group[0])
    const pitch = (group.at(-1).pos[1] - group[0].pos[1]) / (group.length - 1)
    if (pitch >= h || pitch < .008 || group.some((p,i) =>
      Math.abs(p.pos[1] - group[0].pos[1] - i*pitch) > .001)) continue
    const scale = diyScale('Square board', [w, .65*pitch, Math.max(.0525, d)])
    if (scale.some((v,i) => v < .05 || v > maxScale('Square board',i))) continue
    for (const part of group) fixes.set(part.id, { ...part, diy: 'Square board', scale: [...scale] })
  }
  return fixes.size ? parts.map(p => fixes.get(p.id) || p) : parts
}

// A triangular tip may only touch the empty half of its neighbour's box.
// Sample the visible profile in the common XY plane on both mirrored sides.
export function ornamentChanges(parts, pairs) {
  const triangular = new Set(['Right angle triangle','Wedge','Corner wedge'])
  if (!pairs.some(([p]) => triangular.has(p.diy))) return []
  const frames = parts.map(frame)
  const changes = []
  for (const pair of pairs) {
    if (!triangular.has(pair[0].diy) || pair.some(p => p.locked || p.module) ||
        !/\b(ujung|hiasan|ornamen|tip|trim|aksen)\b/i.test(pair[0].label)) continue
    const edits = []
    for (const p of pair) {
      const a = frames[p.id-1], sign = Math.sign(p.pos[0])
      if (Math.abs(a.basis[2].z) < .999) break
      const supports = frames.filter(b => b !== a && triangular.has(b.part.diy) &&
        b.part.color === p.color && Math.abs(b.part.pos[2]-p.pos[2]) < .001 &&
        Math.abs(b.basis[2].z) > .999 && b.part.pos[0]*sign > 0 &&
        Math.abs(b.part.pos[0]) < Math.abs(p.pos[0]) && a.box.intersectsBox(b.box))
      if (supports.length !== 1) break
      const b = supports[0]
      const start = Math.max(a.box.min.y,b.box.min.y)
      const height = Math.min(a.box.max.y,b.box.max.y)-start
      if (height < .01) break
      function separation(tip) {
        let gap = Infinity
        const reach = Math.abs(p.pos[0])+tip.size[0]+tip.size[1]
        for (let i=0;i<17;i++) {
          const y = start+height*(i+.5)/17
          const hit = (shape,x,d) => new T.Raycaster(new T.Vector3(x,y,p.pos[2]),
            new T.Vector3(d,0,0)).intersectObject(shape.mesh,false)[0]
          const outer = hit(b,sign*reach,-sign)
          const inner = hit(tip,-sign*reach,sign)
          if (outer && inner) gap = Math.min(gap,sign*(inner.point.x-outer.point.x))
        }
        return gap
      }
      let distance = separation(a)
      if (!(distance > .001 && Number.isFinite(distance))) break
      const flipped = degrees(a.mesh.quaternion.clone().multiply(
        new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI)))
      const alternative = separation(frame({...p,rot:flipped}))
      const flip = alternative > 0 && alternative < distance
      if (flip) distance = alternative
      if (distance > Math.min(.15,a.size[0]*.75)) break
      edits.push({id:p.id,pos:[rounded(p.pos[0]-sign*(distance+.002)),p.pos[1],p.pos[2]],
        ...(flip ? {rot:flipped} : {})})
    }
    if (edits.length === 2) changes.push(...edits)
  }
  return changes
}
