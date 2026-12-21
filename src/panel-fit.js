import { outlinePanels } from '../lib/curve.js'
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

// Recognize the actual shared outer edge of two mitered panels. The
// centerlines overlap slightly by design. Straightening one destroys the
// tangent of the strip, especially on shallow curves.
function sharedEdge(a, b) {
  if (!a.panel || !b.panel || a.part.diy === 'Round rectangle' || b.part.diy === 'Round rectangle') return false
  const dot = Math.abs(a.basis[a.thin].dot(b.basis[b.thin]))
  if (dot > 1-1e-10 || dot < .49999 || Math.abs(a.size[a.thin]-b.size[b.thin]) > .00005) return false
  const delta = b.mesh.position.clone().sub(a.mesh.position)
  for (const k of axes) {
    if (k === a.thin) continue
    const l = b.basis.findIndex(v => Math.abs(a.basis[k].dot(v)) > 1-1e-9)
    if (l < 0 || l === b.thin || Math.abs(a.size[k]-b.size[l]) > .00005) continue
    const i = 3-k-a.thin, j = 3-l-b.thin
    const end = (f, axis, sign) => f.mesh.position.clone().addScaledVector(f.basis[axis],
      sign * Math.sign(delta.dot(f.basis[axis])) * f.size[axis]/2)
    const gap = end(a,i,1).sub(end(b,j,-1))
    for (const x of [-.5,.5]) for (const y of [-.5,.5]) {
      if (gap.clone().addScaledVector(a.basis[a.thin],x*a.size[a.thin])
          .addScaledVector(b.basis[b.thin],y*b.size[b.thin]).length() < .00005) return true
    }
  }
  return false
}

function joints(frames) {
  const links = []
  for (const [i,a] of frames.entries()) {
    if (!a.panel) continue
    const box = a.box.clone().expandByScalar(.00005)
    for (let j=0;j<i;j++)
      if (box.intersectsBox(frames[j].box) && sharedEdge(a,frames[j])) links.push([i,j])
  }
  return links
}

export function preservesJoints(parts, proposed) {
  const links = joints(parts.map(frame)).filter(([a,b]) =>
    parts[a] !== proposed[a] || parts[b] !== proposed[b])
  if (!links.length) return true
  const next = proposed.map(frame)
  return links.every(([a,b]) => sharedEdge(next[a],next[b]))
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
  const joined = new Set(joints(frames).flat())
  const tolerance = { Cepat: .035, Detail: .055, Ultra: .075 }[quality] ?? .035
  const angle = T.MathUtils.degToRad({ Cepat: 3, Detail: 6, Ultra: 9 }[quality] ?? 3)
  const changes = []
  for (const a of frames) {
    if (!a.panel || a.part.locked || a.part.module || joined.has(a.part.id-1)) continue
    const near = a.box.clone().expandByScalar(tolerance)
    let best
    for (const b of frames) {
      if (a === b || !near.intersectsBox(b.box)) continue
      if (phase === 'seam' && !b.part.locked && b.part.id > a.part.id) continue
      if (phase === 'mount' && b.panel && b.size[b.thin] < 1.3 * a.size[a.thin]) continue
      const fit = phase === 'seam' ? seam(a, b, tolerance)
        : phase === 'inset' ? insetPanel(a,b,tolerance,angle)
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

// Trace the inside faces of a paired hull. A single pointed deck can
// overhang a curved bow even when the contact graph is fully connected.
export function fitDeck(parts, description) {
  if (!/\b(kapal|perahu|speedboat|yacht|boat|ship)\b/i.test(description) ||
      /asimetris|asymmetr|terpisah|exploded|overhang|\d+\s*(bagian|parts?|komponen)/i.test(description) ||
      parts.some(p => p.module || p.locked)) return parts
  const decks = parts.filter(p => /^(geladak|dek) depan|foredeck|bow deck/i.test(p.label) &&
    ['Arrowhead','Cube','Square board'].includes(p.diy) && Math.abs(p.pos[0]) < .001)
  if (decks.length !== 1) return parts
  const deck = decks[0], bounds = frame(deck).box
  const hull = parts.filter(p => /^(lambung|hull)\b/i.test(p.label) && flat.has(p.diy)).map(frame)
    .filter(f => f.box.min.y < deck.pos[1] && f.box.max.y >= deck.pos[1] && f.size[f.thin] <= .25)
  if (hull.length < 4) return parts
  const length = bounds.max.z-bounds.min.z
  const height = bounds.max.y-bounds.min.y
  if (length < .5 || height < .053 || height > length*.25) return parts
  const outline = []
  const n = Math.min(6,Math.floor(length/.1))
  const meshes = hull.map(f => f.mesh)
  for (let i=0;i<=n;i++) {
    const z = bounds.min.z+length*i/n
    const origin = new T.Vector3(0,deck.pos[1],z)
    const [left,right] = [-1,1].map(s => new T.Raycaster(origin,new T.Vector3(s,0,0))
      .intersectObjects(meshes,false)[0]?.distance)
    if (!Number.isFinite(left+right) || Math.abs(left-right) > .025) return parts
    const width = left+right+.006
    if (i && width > outline.at(-1)[1]+.005) return parts
    if (i && i<n && outline.at(-1)[1]-width < .08) continue
    outline.push([z-deck.pos[2],i === n && width < .08 ? 0 : width])
  }
  if (outline.length < 3 || outline[0][1] < 1.5*outline.at(-1)[1]) return parts
  const rows = outlinePanels({d:'Cube',p:deck.pos,size:[1,height,1],outline})
  if (!rows.length || parts.length+rows.length-1 > 300) return parts
  const pieces = rows.map((row,i) => ({...deck,diy:row.d,pos:row.p,rot:row.r,
    scale:diyScale(row.d,row.size),label:deck.label.slice(0,50)+' '+(i+1),
    id:i ? parts.length+i : deck.id}))
  return [...parts.map(p=>p === deck ? pieces[0] : p),...pieces.slice(1)]
}

// Seat a decorative panel inside a known rectangular face, in that face's
// own coordinate system. Never flatten an intentional lip or an overhang.
function insetPanel(a, b, tolerance, angle) {
  if (!['Cube','Square board'].includes(b.part.diy) ||
      !/\b(lis|trim|strip|garis|aksen|stiker|decal|emblem|kisi|ventilasi|panel pintu|ornamen|pelat|plat|badge|inlay)\b/i.test(a.part.label) ||
      /menonjol|overhang|spoiler|splitter|lisplang/i.test(a.part.label)) return
  const n = a.thin
  const thickness = a.size[n]
  const delta = a.mesh.position.clone().sub(b.mesh.position)
  const local = a.basis.map(u => b.basis.findIndex(v => Math.abs(u.dot(v)) > Math.cos(angle)))
  if (local.includes(-1) || new Set(local).size !== 3) return
  const face = local[n]
  if (b.size[face] < thickness * 1.25) return
  const signed = delta.dot(b.basis[face])
  const offset = Math.abs(signed) - (b.size[face]+thickness)/2
  if (offset < -thickness*.65 || offset > tolerance) return
  const size = [...a.size]
  const pos = b.mesh.position.clone()
  const basis = local.map((k,i) => b.basis[k].clone().multiplyScalar(Math.sign(a.basis[i].dot(b.basis[k]))))
  let excess = 0
  for (const i of axes) {
    if (i === n) continue
    const k = local[i], span = b.size[k], value = delta.dot(b.basis[k])
    const over = Math.abs(value) + (size[i] - span)/2
    if (over > Math.min(tolerance*2, span*.16, size[i]*.45)) return
    excess += Math.max(0,over)
    size[i] = Math.min(span,size[i])
    const room = (span-size[i])/2
    pos.addScaledVector(b.basis[k], T.MathUtils.clamp(value, -room, room))
  }
  const q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(...basis))
  const tilt = q.angleTo(a.mesh.quaternion)
  if (tilt > angle || (excess < .00005 && tilt < .0001)) return
  pos.addScaledVector(b.basis[face], Math.sign(signed)*((b.size[face]+thickness)/2-Math.min(.002,thickness*.05)))
  return { error: excess + Math.abs(offset) + tilt*.1, pos: pos.toArray().map(rounded),
    rot: degrees(q), scale: diyScale(a.part.diy, size) }
}
