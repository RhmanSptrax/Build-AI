import { Euler, Matrix4, CubicBezierCurve3, QuadraticBezierCurve3, Vector3, MathUtils } from 'three'

// Each span is an editable catalog panel, with X along the chord and
// local Z across the strip. Extend each inside joint to its outer miter.
export function curvedPanels(row) {
  const { curve, segments: n, size } = row
  if (!['Square board', 'Cube'].includes(row.d || row.diy) ||
      !Number.isInteger(n) || n < 2 || n > 16 ||
      !Array.isArray(curve) || ![3, 4].includes(curve.length) ||
      !curve.every(p => Array.isArray(p) && p.length === 3 &&
        p.every(x => Number.isFinite(x) && Math.abs(x) <= 60))) return []
  const [a, b, c, d] = curve.map(p => new Vector3(...p))
  const across = b.clone().sub(a).cross(c.clone().sub(a))
  if (d && across.lengthSq() < 1e-12) across.copy(c).sub(a).cross(d.clone().sub(a))
  if (across.lengthSq() < 1e-12) return []
  across.normalize()
  if (d && Math.abs(across.dot(d.clone().sub(a))) > .0001) return []
  const path = d ? new CubicBezierCurve3(a,b,c,d) : new QuadraticBezierCurve3(a,b,c)
  const points = path.getSpacedPoints(n)
  const directions = points.slice(1).map((end, i) => end.clone().sub(points[i]).normalize())
  const trims = [0]
  for (let i = 1; i < n; i++) {
    const angle = directions[i].angleTo(directions[i - 1])
    if (angle > Math.PI / 3) return []
    trims.push(size[1] / 2 * Math.tan(angle / 2))
  }
  trims.push(0)
  const rows = []
  for (let i = 0; i < n; i++) {
    const x = directions[i], y = across.clone().cross(x).normalize()
    const length = points[i].distanceTo(points[i + 1]) + trims[i] + trims[i + 1]
    if (length < .053 || length > 30) return []
    const p = points[i].clone().addScaledVector(x, length / 2 - trims[i]).toArray()
    const r = new Euler().setFromRotationMatrix(new Matrix4().makeBasis(x, y, across))
      .toArray().slice(0, 3).map(MathUtils.radToDeg)
    const label = String(row.l || row.label || 'Panel').slice(0, 52) + ' ' + (i + 1)
    rows.push({ ...row, curve: undefined, ends: undefined, q: undefined, l: label, label,
      size: [length, size[1], size[2]], p, pos: p, r, rot: r })
  }
  return rows
}
