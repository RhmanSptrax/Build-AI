import { DoubleSide, Euler, MathUtils, Matrix3, Mesh, MeshBasicMaterial, Quaternion, Raycaster, Vector3 } from 'three'
import { diyGeometry } from '../src/diy.js'

const material = new MeshBasicMaterial({ side: DoubleSide })
const axis = i => new Vector3().setComponent(i, 1)
const round = n => +n.toFixed(6)
const angles = q => new Euler().setFromQuaternion(q).toArray().slice(0,3)
  .map(v => round(MathUtils.radToDeg(v)))
const point = v => Array.isArray(v) && v.length === 3 &&
  v.every(n => Number.isFinite(n) && Math.abs(n) <= 60)

// A box with a single sub-50 mm dimension would be silently thickened
// by the minimum catalog multiplier. Rotate a thinner catalog box into
// its place in the original local frame, before applying world rotation.
export function thinBox(row, size) {
  const i = size.indexOf(Math.min(...size))
  if (size[i] >= .05 || size.some((n,k) => k !== i && n < .0525)) return
  if (i !== 1 && (row.mount || row.tx || row.ty || row.tm === 'Manual')) return
  const r = row.rot || row.r || [0,0,0]
  if (!Array.isArray(r) || r.length !== 3 || !r.every(Number.isFinite)) return
  const world = new Quaternion().setFromEuler(new Euler(...r.map(MathUtils.degToRad)))
  const rot = i === 1 ? r : angles(world.multiply(new Quaternion().setFromUnitVectors(axis(1),axis(i))))
  const dims = [...size]
  dims[1] = size[i]
  dims[i] = size[1]
  return { ...row, d: 'Square board', diy: row.diy ? 'Square board' : undefined, r: rot, rot, size: dims }
}

export function spanTransform(start, end, along) {
  const direction = new Vector3(...end).sub(new Vector3(...start))
  const length = direction.length()
  if (length < .05 || length > 30) return
  const index = ['x','y','z'].indexOf(along)
  if (index < 0) return
  const q = new Quaternion().setFromUnitVectors(axis(index), direction.normalize())
  return { length, index, rotation: angles(q) }
}

// Ray starts outside the parent's bounding sphere. Intersect real triangles
// so a hole in a frame, tube or arch never becomes a mounting surface.
export function surfacePart(parent, child, face, local, inset = .002) {
  if (!parent || !child || typeof face !== 'string' || !/^[+-][xyz]$/.test(face) ||
      typeof local !== 'string' || !/^[xyz]$/.test(local) ||
      !Number.isFinite(inset) || inset < 0 || inset > .1 || !point(child.pos)) return
  const mesh = new Mesh(diyGeometry(parent.diy), material)
  mesh.position.fromArray(parent.pos)
  mesh.rotation.set(...parent.rot.map(MathUtils.degToRad))
  mesh.scale.fromArray(parent.scale)
  mesh.updateMatrixWorld()
  const i = 'xyz'.indexOf(face[1]), j = 'xyz'.indexOf(local)
  const outward = axis(i).multiplyScalar(face[0] === '+' ? 1 : -1)
  const origin = new Vector3(...child.pos).setComponent(i, parent.pos[i]).addScaledVector(outward, 120)
  const hit = new Raycaster(origin, outward.clone().negate()).intersectObject(mesh, false)[0]
  if (!hit) return
  const normal = hit.face.normal.clone().applyMatrix3(new Matrix3().getNormalMatrix(mesh.matrixWorld)).normalize()
  if (normal.dot(outward) < 0) normal.negate()
  const q = new Quaternion().setFromEuler(new Euler(...child.rot.map(MathUtils.degToRad)))
  q.premultiply(new Quaternion().setFromUnitVectors(axis(j).applyQuaternion(q), normal))
  const g = diyGeometry(child.diy)
  if (!g.boundingBox) g.computeBoundingBox()
  const depth = -g.boundingBox.min.getComponent(j) * child.scale[j]
  const pos = hit.point.clone().addScaledVector(normal, depth - Math.min(inset, depth / 2)).toArray().map(round)
  if (point(pos)) return { ...child, pos, rot: angles(q) }
}
