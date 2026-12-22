import { physicalSize } from '../lib/recipe.js'
import { Euler, MathUtils, Quaternion, Box3, DoubleSide, Matrix3, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'

const material = new MeshBasicMaterial({ side: DoubleSide })

// A bounding box can bridge a hole or the empty half of a wedge.
// Require a real triangle at each proposed contact before moving a group.
function surface(shape) {
  if (!shape.mesh) {
    shape.mesh = new Mesh(shape.g, material)
    shape.mesh.matrixWorld.copy(shape.matrix)
  }
  return shape.mesh
}

function onFace(shape, point, direction, distance) {
  const hit = new Raycaster(point, direction, 0, distance + .0001)
    .intersectObject(surface(shape), false)[0]
  return hit && Math.abs(hit.distance - distance) < .0001
}

function attachment(a, b, limit) {
  if (!a.near || a.nearLimit < limit) {
    a.near = a.bounds.clone().expandByScalar(limit)
    a.nearLimit = limit
  }
  if (!a.near.intersectsBox(b.bounds)) return
  const simple = between(a, b, a.bounds, b.bounds, limit)
  if (simple) return simple
  // Parallel inclined faces can be separated while their world boxes
  // overlap. Re-express both boxes in the first part's orthonormal frame.
  const rotation = a.outer.rotation
  const relative = new Matrix3().multiplyMatrices(rotation.clone().transpose(), b.outer.rotation)
  if (!relative.elements.every(x => Math.abs(x - Math.round(x)) < 1e-6)) return
  const inverse = rotation.clone().transpose()
  const local = shape => {
    const size = shape.g.boundingBox.getSize(new Vector3())
      .multiply(new Vector3().setFromMatrixScale(shape.matrix))
    if (shape === b) {
      size.applyMatrix3(relative)
      size.set(Math.abs(size.x), Math.abs(size.y), Math.abs(size.z))
    }
    return new Box3().setFromCenterAndSize(shape.outer.center.clone().applyMatrix3(inverse), size)
  }
  return between(a, b, local(a), local(b), limit, rotation)
}

function between(a, b, boxA, boxB, limit, rotation) {
  const lo = boxA.min.clone().max(boxB.min)
  const hi = boxA.max.clone().min(boxB.max)
  const width = hi.clone().sub(lo).toArray()
  const axis = width.findIndex(v => v < -.0005)
  if (axis < 0 || -width[axis] > limit || width.some((v,i) => i !== axis && v < .005)) return
  const gap = -width[axis]
  const sign = boxA.min.getComponent(axis) > boxB.max.getComponent(axis) ? -1 : 1
  const dir = new Vector3().setComponent(axis, sign)
  const center = hi.add(lo).multiplyScalar(.5)
  if (rotation) {
    center.applyMatrix3(rotation)
    dir.applyMatrix3(rotation)
  }
  if (onFace(b, center, dir, gap/2) && onFace(a, center, dir.clone().negate(), gap/2))
    return dir.multiplyScalar(gap)
}

// Cast from the detail's center along its local depth. Unlike a box
// test this also works when its support is a narrow inclined tube.
function detailContact(p, a, graph, rooted) {
  if (!/lampu|reflektor|emblem|badge|light|logo/i.test(p.label)) return
  const size = physicalSize(p)
  const index = size.indexOf(Math.min(...size))
  const dir = new Vector3().setFromMatrix3Column(a.outer.rotation,index)
  const reach = Math.min(.15,Math.max(...size)*1.5)
  let best
  for (const sign of [-1,1]) {
    const axis = dir.clone().multiplyScalar(sign)
    const ray = new Raycaster(a.outer.center,axis,0,reach+size[index]/2)
    const own = ray.intersectObject(surface(a),false)[0]
    if (!own) continue
    for (const j of rooted) {
      const hit = ray.intersectObject(surface(graph.shapes[j]),false)[0]
      if (!hit) continue
      const shift = hit.distance-own.distance+.002
      if (shift > 0 && shift <= reach && (!best || shift < best.length()))
        best = axis.clone().multiplyScalar(shift)
    }
  }
  return best
}

export function closeGroups(parts, graph, rooted, limit) {
  const { links, shapes } = graph
  const seen = new Set(rooted)
  const changes = []
  for (let i = 0; i < parts.length; i++) {
    if (seen.has(i)) continue
    const group = new Set([i])
    for (const j of group) {
      seen.add(j)
      for (const k of links[j]) group.add(k)
    }
    if ([...group].some(j => parts[j].locked || parts[j].module)) continue
    // Translating an assembly that straddles the symmetry plane towards
    // one side breaks both mirrored mounts and vetoes the whole batch.
    const centered = [...group].some(j => Math.abs(parts[j].pos[0]) < .00001) &&
      [...group].some(j => Math.abs(parts[j].pos[0]) > .00001)
    let best = group.size === 1 ? detailContact(parts[i],shapes[i],graph,rooted) : undefined
    const sides = []
    for (const j of group) {
      const a = shapes[j]
      const y = a.bounds.min.y
      if ((!rooted.size || /kaki|roda|ban |wheel|foot|leg\b/i.test(parts[j].label)) &&
          y > .0005 && y <= limit && y < (best?.length() ?? Infinity) &&
          onFace(a, a.bounds.getCenter(new Vector3()).setY(0), new Vector3(0,1,0), y))
        best = new Vector3(0,-y,0)
      for (const k of rooted) {
        const hit = attachment(a, shapes[k], Math.min(limit, (best?.length() ?? Infinity)))
        if (hit && group.size === 1 && Math.abs(parts[i].pos[0]) < .00001 &&
            Math.abs(hit.x) > .0005 && hit.y === 0 && hit.z === 0) sides.push(hit.x)
        if (hit && !(centered && Math.abs(hit.x) > .00001)) best = hit
      }
    }
    if (best && Math.abs(best.x) > .0005 && sides.some(x => Math.abs(x+best.x) < .00005)) {
      // Fit a centered span to BOTH side supports instead of sliding it off center.
      const p = parts[i]
      if (['Cube','Square board'].includes(p.diy) && !p.rot[1] && !p.rot[2]) {
        const width = physicalSize(p)[0]
        if (Math.abs(best.x)*2 <= width*.15) {
          const scale = [...p.scale]
          scale[0] = +(scale[0]*(width+Math.abs(best.x)*2)/width).toFixed(6)
          changes.push({id:p.id,scale})
        }
      }
      continue
    }
    if (!best) continue
    for (const j of group) {
      const pos = parts[j].pos.map((v,k) => +(v + best.getComponent(k)).toFixed(6))
      changes.push({ id: parts[j].id, pos })
    }
  }
  return changes
}

// Stretch only an existing structural element. Keep its upper joint fixed
// and measure the lower joint against a real triangle on the support.
export function supportChanges(parts, graph, rooted) {
  const changes = []
  for (const [i,p] of parts.entries()) {
    if (p.locked || p.module) continue
    const block = p.diy === 'Cube' && p.rot.every(v => !v) &&
      /monokok|monocoque|sasis|chassis|bodi utama|rangka utama|sidepod/i.test(p.label)
    const rod = ['Cylinder','Tube'].includes(p.diy) &&
      /pylon|pilar|tiang|penyangga|strut|support|stang spion|tangkai spion/i.test(p.label)
    if (!block && (!rod || rooted.has(i))) continue
    const a = graph.shapes[i]
    const axis = new Vector3().setFromMatrix3Column(a.outer.rotation,1)
    if (Math.abs(axis.y) < .35) continue
    if (axis.y < 0) axis.negate()
    const length = physicalSize(p)[1]
    const top = a.outer.center.clone().addScaledVector(axis,length/2)
    const bottom = a.outer.center.clone().addScaledVector(axis,-length/2)
    const reach = Math.min(block ? .15 : .5,length)
    let best
    for (const [j,b] of graph.shapes.entries()) {
      if (i === j || graph.links[i].includes(j) || (!rooted.has(i) && !rooted.has(j))) continue
      if (block && rooted.has(i) && rooted.has(j)) continue
      if (block && !/lantai|floor|alas|dek|deck|dasar|base/i.test(parts[j].label)) continue
      if (b.bounds.max.y < bottom.y-reach || b.bounds.min.y >= bottom.y) continue
      const probe = bottom.clone()
      for (const k of ['x','z']) {
        const inset = Math.min(.005,(b.bounds.max[k]-b.bounds.min[k])/4)
        probe[k] = Math.max(b.bounds.min[k]+inset,Math.min(b.bounds.max[k]-inset,probe[k]))
      }
      const lateral = probe.distanceTo(bottom)
      if (lateral > (block ? 0 : Math.min(.1,length*.55))) continue
      const hit = new Raycaster(probe,new Vector3(0,-1,0),0,reach).intersectObject(surface(b),false)[0]
      if (!hit || hit.distance < .0005 || hit.point.distanceTo(bottom) > reach) continue
      const foot = hit.point.clone().setY(hit.point.y-.001)
      const direction = top.clone().sub(foot)
      const span = direction.length()
      if (span > 2*length || span <= length || direction.angleTo(axis) > Math.PI/6) continue
      const error = bottom.distanceTo(foot)
      if (!best || error < best.error) best = {foot,direction,span,error}
    }
    if (!best) continue
    const q = new Quaternion().setFromUnitVectors(axis,best.direction.normalize())
      .multiply(new Quaternion().setFromRotationMatrix(a.matrix.clone().extractRotation(a.matrix)))
    const rot = new Euler().setFromQuaternion(q).toArray().slice(0,3).map(v => +MathUtils.radToDeg(v).toFixed(6))
    const pos = top.add(best.foot).multiplyScalar(.5).toArray().map(v => +v.toFixed(6))
    const scale = [...p.scale]
    scale[1] = +(p.scale[1]*best.span/length).toFixed(6)
    changes.push({id:p.id,pos,rot,scale})
  }
  return changes
}
