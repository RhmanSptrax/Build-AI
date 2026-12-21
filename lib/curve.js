import { Euler, Matrix4, CubicBezierCurve3, QuadraticBezierCurve3, Vector3, MathUtils } from 'three'

// Each span is an editable catalog panel, with X along the chord and
// local Z across the strip. Extend each inside joint to its outer miter.
export function curvedPanels(row) {
  const { curve, size } = row
  let n=row.segments
  if (!['Square board', 'Cube'].includes(row.d || row.diy) ||
      n!==undefined && (!Number.isInteger(n) || n < 2 || n > 16) ||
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
  let points
  if(n===undefined){
    // Split at the largest measured deviation from the chord. Sample
    // quarter points too so an S-curve cannot hide at its midpoint.
    const knots=[0,1]
    while(knots.length<17){
      let worst=Math.max(.002,size[1]*.12), split=-1
      for(let j=1;j<knots.length;j++){
        const t=knots[j-1],u=knots[j]
        const start=path.getPoint(t),end=path.getPoint(u),mid=path.getPoint((t+u)/2)
        if(Math.min(start.distanceTo(mid),mid.distanceTo(end))<.053)continue
        for(const f of [.25,.5,.75]){
          const error=start.clone().lerp(end,f).distanceTo(path.getPoint(t+(u-t)*f))
          if(error>worst){worst=error;split=j}
        }
      }
      if(split<0)break
      knots.splice(split,0,(knots[split-1]+knots[split])/2)
    }
    n=knots.length-1
    points=knots.map(t=>path.getPoint(t))
  }else points=path.getSpacedPoints(n)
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

// A horizontal section is defined by the designer, never by an object
// preset. Each interval is a rectangle plus two exact triangular prisms.
// Wedge's local +X points toward its narrow end, +Y out from the core.
export function outlinePanels(row) {
  const { outline, size } = row
  const origin = row.p || row.pos
  if ((row.d || row.diy) !== 'Cube' || !Array.isArray(outline) ||
      outline.length < 2 || outline.length > 13 || row.q || row.ends || row.curve || row.mount ||
      !Array.isArray(origin) || origin.length !== 3 || !origin.every(Number.isFinite) ||
      !outline.every(v => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite) &&
        Math.abs(v[0]) <= 60 && v[1] >= 0 && v[1] <= 30) ||
      size[1] < .053 || size[1] > 30) return []
  const r = row.r || row.rot || [0,0,0]
  if (!Array.isArray(r) || r.length !== 3 || !r.every(Number.isFinite)) return []
  const world = new Matrix4().makeRotationFromEuler(new Euler(...r.map(MathUtils.degToRad)))
  const rows = []
  const add = (d, x, z, dimensions, basis) => {
    const p = new Vector3(x,0,z).applyMatrix4(world).add(new Vector3(...origin)).toArray()
    const rot = new Euler().setFromRotationMatrix(world.clone().multiply(basis))
      .toArray().slice(0,3).map(MathUtils.radToDeg)
    const label = String(row.l || row.label || 'Profil').slice(0,50)+' '+(rows.length+1)
    rows.push({...row,outline:undefined,d,diy:undefined,l:label,label,p,pos:p,r:rot,rot,size:dimensions})
  }
  for (let i=1;i<outline.length;i++) {
    const [from,w0] = outline[i-1], [to,w1] = outline[i]
    const depth = to-from, z = (from+to)/2
    const core = Math.min(w0,w1), taper = Math.abs(w1-w0)/2
    if (depth < .055 || depth > 30 || (core && core < .05) ||
        (taper && taper < .04-1e-9) || (!core && !taper)) return []
    if (core) add('Cube',0,z,[core,size[1],depth],new Matrix4())
    if (!taper) continue
    const along = new Vector3(0,0,Math.sign(w0-w1))
    for (const sign of [-1,1]) {
      const outward = new Vector3(sign,0,0)
      add('Wedge',sign*(core+taper)/2,z,[depth,taper,size[1]],
        new Matrix4().makeBasis(along,outward,along.clone().cross(outward)))
    }
  }
  return rows.every(item => item.p.every(n => Math.abs(n) <= 60)) ? rows : []
}
