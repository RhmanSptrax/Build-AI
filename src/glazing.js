import { physicalSize, halfExtents, diyScale } from '../lib/recipe.js'

const round = n => +n.toFixed(6)
const center = p => Math.abs(p.pos[0]) < .025
const panel = p => ['Cube', 'Round rectangle', 'Square board'].includes(p.diy)
const edge = (p, axis, sign) => p.pos[axis] + sign * halfExtents(p)[axis]
const flat = p => p.rot.every(v => Math.abs(v) < .01)
const match = (p, rx) => rx.test(p.label)
const fitted = (p, pos, size, rot = p.rot, diy = p.diy) =>
  ({ ...p, diy, pos: pos.map(round), scale: diyScale(diy, size), rot: rot.map(round) })

// Join an existing strip of side glazing to the sloped end panes. There
// are no default dimensions. Only split the panes when the input defines
// both slopes, an uninterrupted roof, a sill and matching left/right glass.
export function joinGlazing(parts, brief) {
  if (!/\b(mobil|car|sedan|coupe|suv)\b/i.test(brief) ||
      /asimetris|asymmetr|terbuka|terpisah|convertible|exploded|\b(map|kota|peta)\b|\d+\s*(bagian|part|komponen)/i.test(brief) ||
      parts.some(p => p.locked || p.module) || parts.length > 296) return parts
  if (parts.some(p => /^Sudut (depan|belakang) (kiri|kanan)$/i.test(p.label))) return parts
  const single = list => list.length === 1 ? list[0] : null
  const roof = single(parts.filter(p => center(p) && panel(p) && flat(p) && /^(atap|roof)\b/i.test(p.label)))
  const sides = parts.filter(p => panel(p) && match(p, /kaca samping|jendela samping|side window/i))
  if (!roof || ![2,4].includes(sides.length) || sides.some(p => Math.abs(p.pos[0]) < .1)) return parts
  const windows = [-1,1].map(s => sides.filter(p => p.pos[0]*s > 0).sort((a,b) => a.pos[2]-b.pos[2]))
  if (windows.some(list => list.length !== sides.length/2 ||
      list.some((p,i) => i && edge(p,2,-1)-edge(list[i-1],2,1) > .12))) return parts
  if (parts.some(p => ['Right angle triangle', 'Wedge', 'Corner wedge'].includes(p.diy) &&
      match(p, /kaca|jendela|glass|window/i))) return parts
  const top = edge(roof,1,-1)
  const sill = sides.reduce((sum,p) => sum + edge(p,1,-1),0)/sides.length
  const width = halfExtents(roof)[0]
  if (top - sill < .15 || sides.some(p => Math.abs(edge(p,1,-1)-sill) > .05 ||
      Math.abs(edge(p,1,1)-top) > .09 || Math.abs(Math.abs(p.pos[0])-width) > width*.25)) return parts
  const base = parts.filter(p => center(p) && flat(p) && panel(p) &&
    match(p,/bodi|body|lantai|sasis|chassis/i) && halfExtents(p)[0] >= width &&
    halfExtents(p)[2] > halfExtents(roof)[2] && edge(p,1,1) < sill + .035)
    .sort((a,b) => edge(b,1,1) - edge(a,1,1))[0]
  if (!base) return parts
  const floor = edge(base,1,1)
  const gap = sill - floor
  if (gap > physicalSize(base)[1] || gap > .32) return parts
  const changes = new Map()
  const set = p => changes.set(p.id,p)
  const bottom = gap > .12 ? (floor + sill) / 2 : sill
  const height = top - bottom
  if (gap > .12) {
    const size = physicalSize(base)
    size[1] += bottom - floor
    set(fitted(base,[0,bottom-size[1]/2,base.pos[2]],size))
  }
  const ends = []
  for (const s of [-1,1]) {
    const pane = single(parts.filter(p => center(p) && panel(p) &&
      match(p,s > 0 ? /kaca depan|windshield/i : /kaca belakang|rear window/i)))
    if (!pane || Math.abs(pane.rot[1]) > .01 || Math.abs(pane.rot[2]) > .01) return parts
    const zTop = edge(roof,2,s)
    const zBottom = edge(pane,2,s)
    const run = (zBottom-zTop)*s
    if (run < .075 || run > height*3 || Math.abs(edge(pane,2,-s)-zTop) > .22 ||
        Math.abs(physicalSize(pane)[0]/2-width) > .12) return parts
    const angle = s*Math.atan2(height,run)*180/Math.PI
    const length = Math.hypot(height,run)
    const y = (top+bottom)/2, z = (zTop+zBottom)/2
    const thickness = Math.min(...physicalSize(pane))
    set(fitted(pane,[0,y,z],[2*width,thickness,length],[angle,0,0],'Square board'))
    if (Math.abs(halfExtents(pane)[1] * 2 - height) > height * .55) return parts
    const pillars = parts.filter(p => match(p,s > 0 ? /^pilar A\b/i : /^pilar C\b/i))
    for (const p of pillars) {
      if (Math.abs(p.pos[2]-z) > .25 || Math.abs(Math.abs(p.pos[0])-width) > .15) return parts
      const [w,h,d] = physicalSize(p)
      set(fitted(p,[Math.sign(p.pos[0])*width,y,z],[w,Math.min(h,d),length],[angle,0,0]))
    }
    const lip = single(parts.filter(p => center(p) && p.diy === 'Wedge' &&
      match(p,s > 0 ? /kap|hood/i : /bagasi|trunk/i) && p.pos[2]*s > 0))
    if (lip && Math.abs(edge(lip,2,s)-edge(base,2,s)) > .15 &&
        Math.abs(physicalSize(lip)[0]-physicalSize(base)[0]) < .12) {
      const depth = (edge(base,2,s)-zBottom)*s
      const rise = edge(lip,1,1)-bottom
      if (depth > .2 && rise > .05 && rise < height)
        set(fitted(lip,[0,bottom+rise/2,zBottom+s*depth/2],
          [depth,rise,physicalSize(lip)[0]],[0,-90*s,0]))
    }
    ends.push({ s,zTop,zBottom,run })
  }
  const inserts = []
  for (const list of windows) {
    const side = Math.sign(list[0].pos[0])
    const x = side*width, y = (top+bottom)/2
    for (const [i,p] of list.entries()) {
      const start = i ? edge(p,2,-1) : ends[0].zTop
      const end = i === list.length-1 ? ends[1].zTop : edge(p,2,1)
      const thick = physicalSize(p)[0]
      if (end-start < .06 || thick > .15) return parts
      set(fitted(p,[x,y,(start+end)/2],[thick,height,end-start],[0,0,0],'Cube'))
    }
    for (const {s,zTop,zBottom,run} of ends) {
      const p = s > 0 ? list.at(-1) : list[0]
      const wedge = fitted(p,[x,y,(zTop+zBottom)/2],[run,height,physicalSize(p)[0]],[0,-90*s,0],'Right angle triangle')
      inserts.push({ ...wedge, label: (s > 0 ? 'Sudut depan ' : 'Sudut belakang ') + (side > 0 ? 'kanan' : 'kiri'),
        id: parts.length + inserts.length + 1 })
    }
    for (const p of parts.filter(p => /^pilar B\b/i.test(p.label) && p.pos[0]*side > 0)) {
      const [w,,d] = physicalSize(p)
      set(fitted(p,[x,y,p.pos[2]],[w,height,d],[0,0,0]))
    }
  }
  if ([...changes.values(), ...inserts].some(p => p.scale.some(v => v < .05))) return parts
  return [...parts.map(p => changes.get(p.id) || p), ...inserts]
}
