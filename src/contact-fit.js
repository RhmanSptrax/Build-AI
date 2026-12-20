import { Box3, DoubleSide, Matrix3, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'

const material = new MeshBasicMaterial({ side: DoubleSide })

// A bounding box can bridge a hole or the empty half of a wedge.
// Require a real triangle at each proposed contact before moving a group.
function onFace(shape, point, direction, distance) {
  if (!shape.mesh) {
    shape.mesh = new Mesh(shape.g, material)
    shape.mesh.matrixWorld.copy(shape.matrix)
  }
  const hit = new Raycaster(point, direction, 0, distance + .0001)
    .intersectObject(shape.mesh, false)[0]
  return hit && Math.abs(hit.distance - distance) < .0001
}

function attachment(a, b, limit) {
  if (!a.near) a.near = a.bounds.clone().expandByScalar(.075)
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
    let best
    for (const j of group) {
      const a = shapes[j]
      const y = a.bounds.min.y
      if (y > .0005 && y <= limit && y < (best?.length() ?? Infinity) &&
          onFace(a, a.bounds.getCenter(new Vector3()).setY(0), new Vector3(0,1,0), y))
        best = new Vector3(0,-y,0)
      for (const k of rooted) {
        const hit = attachment(a, shapes[k], Math.min(limit, (best?.length() ?? Infinity)))
        if (hit) best = hit
      }
    }
    if (!best) continue
    for (const j of group) {
      const pos = parts[j].pos.map((v,k) => +(v + best.getComponent(k)).toFixed(6))
      changes.push({ id: parts[j].id, pos })
    }
  }
  return changes
}
