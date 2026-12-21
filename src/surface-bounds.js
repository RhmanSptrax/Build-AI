import { Box3, Matrix3, Vector3 } from 'three'

// Reuse local vertices and transformed bounds across repeated audit passes.
// An inclined wedge has only six corners, a transformed box has eight.
const vertices = new WeakMap()
const boxes = new WeakMap()
function points(g) {
  if (!vertices.has(g)) {
    const attr = g.getAttribute('position')
    const unique = new Map()
    for (let i = 0; i < attr.count; i++) {
      const v = new Vector3().fromBufferAttribute(attr, i)
      unique.set(v.toArray().join(','), v)
    }
    vertices.set(g, Array.from(unique.values()))
  }
  return vertices.get(g)
}

export function measuredBox(part, g, matrix) {
  const previous = boxes.get(part)
  if (previous?.g === g && previous.matrix.equals(matrix)) return previous.box.clone()
  const box = new Box3()
  const tmp = new Vector3()
  for (const v of points(g)) box.expandByPoint(tmp.copy(v).applyMatrix4(matrix))
  boxes.set(part, { g, matrix, box })
  return box.clone()
}

// Test the actual inclined faces of convex profiles after the box phase.
// A separating plane proves a gap even when the two bounding boxes overlap.
const faceted = new Set(['Wedge', 'Corner wedge', 'Quarter prism', 'Regular prism',
  'Right angle triangle', 'Equilateral triangle', 'Square frustum', 'Pyramid', 'Hexagonal'])
const bores = new Map([['Tube', .34], ['Thin Hollow Cylinder', .43], ['Thick Hollow Cylinder', .25]])
const frames = new Map([['Square frame', .13], ['Thin Square Frame', .07], ['Thick Square Frame', .27]])

function separated(a, b, tolerance) {
  const name = a.name
  if (faceted.has(name)) {
    if (!a.planes) {
      const normalMatrix = new Matrix3().getNormalMatrix(a.matrix)
      const position = a.g.attributes.position
      const vertex = i => new Vector3().fromBufferAttribute(position, a.g.index ? a.g.index.getX(i) : i)
      a.planes = []
      for (let i = 0; i < (a.g.index?.count ?? position.count); i += 3) {
        const start = vertex(i)
        const n = vertex(i+1).sub(start).cross(vertex(i+2).sub(start))
        if (n.lengthSq() < 1e-16) continue
        n.applyMatrix3(normalMatrix).normalize()
        if (a.planes.some(p => p.n.dot(n) > .99999999)) continue
        const limit = start.applyMatrix4(a.matrix).dot(n)
        a.planes.push({ n, limit })
      }
    }
    const v = new Vector3()
    for (const { n, limit } of a.planes)
      if (points(b.g).every(p => v.copy(p).applyMatrix4(b.matrix).dot(n) > limit + tolerance)) return true
  }
  const bore = bores.get(name), frame = frames.get(name)
  const radial = bore || ['Cylinder','Circle','Sphere'].includes(name)
  if (!frame && !radial) return false
  const local = a.matrix.clone().invert().multiply(b.matrix)
  const pad = tolerance / Math.min(...new Vector3().setFromMatrixScale(a.matrix).toArray())
  const v = new Vector3()
  if (frame) return points(b.g).every(p => {
    v.copy(p).applyMatrix4(local)
    return Math.max(Math.abs(v.x), Math.abs(v.y)) < .5 - frame - pad
  })
  const sphere = name === 'Sphere'
  if (bore && points(b.g).every(p => {
    v.copy(p).applyMatrix4(local)
    return Math.hypot(v.x, v.z) < bore * .996 - pad
  })) return true
  // A separating tangent at the direction of the other center excludes
  // parts in empty corners of a cylinder or ellipsoid.
  const direction = new Vector3().setFromMatrixPosition(local)
  if (!sphere) direction.y = 0
  const radius = sphere ? .55 : name === 'Circle' ? .56 : .5
  direction.normalize()
  return points(b.g).every(p => v.copy(p).applyMatrix4(local).dot(direction) > radius + pad)
}

// Only test flat profile faces for penetration. A normal 1–3 mm
// attachment to a slope must not be classified as a deep intersection.
export function shallowJoint(a,b) {
  return (faceted.has(a.name) && separated(a,b,-.00301)) ||
    (faceted.has(b.name) && separated(b,a,-.00301))
}

export function surfaceGap(a, b, tolerance) {
  return separated(a, b, tolerance) || separated(b, a, tolerance)
}
