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
  // Side mirrors mounted on skewed glass must follow its new outside plane.
  for (const p of parts.filter(p => /^(spion|side mirror)\b/i.test(p.label))) {
    const side = Math.sign(p.pos[0])
    const glass = windows[side > 0 ? 1 : 0][0]
    const gap = Math.abs(p.pos[0])-halfExtents(p)[0]-width-physicalSize(glass)[0]/2
    if (gap > 0 && gap < .18 && p.pos[1] > bottom && p.pos[1] < top &&
        ends.every(e => (p.pos[2]-e.zBottom)*e.s < 0))
      set(fitted(p,[p.pos[0]-side*(gap+.002),p.pos[1],p.pos[2]],physicalSize(p)))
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

// Detect the common longitudinal/local-axis mix-up by comparing the
// proposed width with a measured, centered supporting body and roof.
export function orientProfiles(parts, brief) {
  if (!/\b(mobil|car|sedan|coupe|suv|truk|truck)\b/i.test(brief) ||
      /asimetris|asymmetr|terpisah|exploded|koleksi|garasi|parkir|\b(map|kota|peta)\b/i.test(brief) ||
      parts.some(p => p.locked || p.module)) return parts
  const bodies = parts.filter(p => center(p) && panel(p) && flat(p) &&
    /bodi|body|sasis|chassis/i.test(p.label) && halfExtents(p)[2] > halfExtents(p)[0])
  if (bodies.length !== 1) return parts
  const body = bodies[0], width = physicalSize(body)[0]
  const roofs = parts.filter(p => center(p) && panel(p) && flat(p) && /^(atap|roof)\b/i.test(p.label))
  const roof = roofs.length === 1 && roofs[0]
  const sides = parts.filter(p => panel(p) && match(p,/kaca samping|jendela samping|side window/i))
  const wheels = parts.filter(p => p.diy === 'Cylinder' && /^(roda|ban|wheel|tire)\b/i.test(p.label))
  const badProfile = parts.some(p => center(p) && p.diy === 'Wedge' &&
    /kap|hood|bagasi|trunk|kaca|windshield/i.test(p.label) && Math.abs(p.rot[1]) <= 1 &&
    physicalSize(p)[2] >= width*.75 && physicalSize(p)[0] <= physicalSize(p)[2]*.8)
  const out = parts.map(p => {
    const [x,y,z] = physicalSize(p)
    if (badProfile && center(p) && flat(p) && /^(grill|bumper|bemper)/i.test(p.label)) {
      const side = Math.sign(p.pos[2]-body.pos[2])
      const gap = (edge(p,2,-side)-edge(body,2,side))*side
      if (gap > 0 && gap <= .15 && edge(p,1,1) > edge(body,1,-1) && edge(p,1,-1) < edge(body,1,1))
        return fitted(p,[p.pos[0],p.pos[1],p.pos[2]-side*(gap+.002)],[x,y,z])
    }
    if (/Hollow Cylinder|^Tube$/i.test(p.diy) && /lengkung roda|wheel arch/i.test(p.label)) {
      const axle = wheels.filter(w => Math.abs(w.pos[0]-p.pos[0]) < y && Math.abs(w.pos[2]-p.pos[2]) < .05)
      if (axle.length !== 1) return p
      const wheel = axle[0], [halfWidth,h,depth] = halfExtents(wheel)
      if (Math.abs(h-depth) > .01 || x < 2*h || x > 2.6*h || p.pos[1] <= wheel.pos[1]) return p
      if (Math.abs(halfWidth) > h || Math.abs(Math.abs(wheel.pos[0])-width/2) > halfWidth) return p
      const diameter = Math.max(x, 2.16*h)
      const sign = Math.sign(wheel.pos[0])
      const outer = Math.abs(wheel.pos[0])+halfWidth
      const thick = Math.max(y,outer-width/2+.01)
      return fitted(p,[sign*(outer-thick/2+.005),wheel.pos[1]+diameter/4,wheel.pos[2]],
        [diameter,diameter/2,thick],[0,90,0],'Thin Arch')
    }
    if (!center(p) || p.diy !== 'Wedge' || Math.abs(p.rot[1]) > 1 || Math.abs(p.rot[2]) > 1 ||
        z < width*.75 || z > width*1.1 || x > z*.8) return p
    const s = Math.sign(p.pos[2]-body.pos[2])
    if (!s) return p
    if (/kap|hood|bagasi|trunk/i.test(p.label)) {
      const end = edge(body,2,s)
      const start = p.pos[2]-s*x/2
      const span = Math.min(x,(end-start)*s)
      if (span < .06) return p
      const floor = edge(body,1,1)
      const rise = p.pos[1]+y/2-floor
      return fitted(p,[0, rise > .05 ? floor+rise/2 : p.pos[1],start+s*span/2],
        [span,rise > .05 ? rise : y,z],[0,-90*s,0])
    }
    if (!roof || sides.length !== 2 || !/kaca depan|kaca belakang|windshield|rear window/i.test(p.label)) return p
    const top = edge(roof,1,-1), bottom = Math.min(...sides.map(q => edge(q,1,-1)))
    const height = top-bottom, start = edge(roof,2,s)
    const run = (p.pos[2]-start)*s+x/2
    if (height < .15 || run < .075 || run > 3*height || Math.abs(top-p.pos[1]) > y) return p
    const thickness = Math.min(...sides.map(q => physicalSize(q)[0]),physicalSize(roof)[1])
    return fitted(p,[0,(top+bottom)/2,start+s*run/2],
      [physicalSize(roof)[0],thickness,Math.hypot(height,run)],
      [s*Math.atan2(height,run)*180/Math.PI,0,0],'Square board')
  })
  return out.some((p,i) => p !== parts[i]) ? out : parts
}

// Open-wheel cars sometimes arrive with a grounded slab spanning both
// axles or a nose taper across X. Use only measured tyre, body and wing
// faces. Never create missing bodywork or alter an already sloped nose.
export function formulaProfiles(parts, brief) {
  if (!/\b(f1|formula[ -]?(1|one|satu))\b/i.test(brief) ||
      /terpisah|exploded|asimetris|asymmetr|menyentuh tanah|tanpa jarak|pajangan|dudukan/i.test(brief) ||
      parts.some(p => p.locked || p.module)) return parts
  const wheels = parts.filter(p => p.diy === 'Cylinder' && /^(ban|roda|wheel|tyre|tire)\b/i.test(p.label) &&
    Math.abs(edge(p,1,-1)) < .005 && Math.abs(p.pos[0]) > halfExtents(p)[0])
  if (wheels.length !== 4 || wheels.filter(p => p.pos[0]>0).length !== 2) return parts
  const single = regex => {
    const match = parts.filter(p => center(p) && flat(p) && regex.test(p.label))
    return match.length === 1 ? match[0] : null
  }
  const floor = single(/^(lantai|floor|undertray)\b/i)
  const wing = single(/^(sayap depan|front wing)( utama)?$/i)
  const body = single(/^(monokok|monocoque|bodi tengah|body tengah|central body)\b/i)
  if (!floor || !wing || !body || ![floor,wing,body].every(panel)) return parts
  const clearance = edge(wing,1,-1)
  const top = edge(floor,1,1)
  const changes = new Map()
  const nose = single(/^(hidung|nose)\b/i)
  const start = edge(body,2,1), end = wing.pos[2]
  const base = edge(wing,1,1)-.002, rise = edge(body,1,1)-base
  let front = edge(floor,2,1)
  if (nose?.diy === 'Wedge' && end > start+.1 && rise > .1 &&
      physicalSize(nose)[2] > physicalSize(nose)[0] && Math.abs(nose.pos[2]-end) < (end-start)) {
    const width = physicalSize(nose)[0]
    changes.set(nose,fitted(nose,[0,base+rise/2,(start+end)/2],[end-start,rise,width],[0,-90,0]))
    const slope = Math.atan2(rise,end-start)
    for (const p of parts) {
      if (p === nose || !center(p) || !flat(p) || !panel(p) || !/hidung|nose/i.test(p.label)) continue
      const [w,h,d] = physicalSize(p)
      if (w > width || h > .06 || d > end-start || edge(p,2,-1) < start-.01) continue
      const z = Math.min(p.pos[2],end-d/2)
      const y = base+(end-z)*Math.tan(slope)+(h/2-.001)/Math.cos(slope)
      changes.set(p,fitted(p,[0,y,z],[w,h,d/Math.cos(slope)],[slope*180/Math.PI,0,0]))
    }
    if (front > start && front < end) front = start
  }
  if (edge(floor,1,-1) <= .001 && clearance > .005 && clearance < top/2 &&
      Math.abs(top-edge(body,1,-1)) < .01) {
    const back = edge(floor,2,-1)
    const inner = Math.min(...wheels.map(w => Math.abs(w.pos[0])-halfExtents(w)[0]))
    const width = Math.min(physicalSize(floor)[0],2*inner-.002)
    if (width > 0 && front > back+.1)
      changes.set(floor,fitted(floor,[0,(top+clearance)/2,(back+front)/2],[width,top-clearance,front-back]))
  }
  return changes.size ? parts.map(p=>changes.get(p)||p) : parts
}

// A wheel's local Y is its axle. Correct an unambiguous front-facing
// wheel set as a unit, including concentric hubs, without moving axles.
export function orientAxles(parts, brief) {
  if (!/\b(f1|formula|mobil|sedan|motor|motorcycle|car|truck|truk|sepeda)\b/i.test(brief) ||
      /terpisah|exploded|asimetris|asymmetr|terbang|melayang|koleksi|parkir|garasi|\bmap\b/i.test(brief) ||
      parts.some(p=>p.locked || p.module)) return parts
  const wrong = parts.filter(p =>
    /^(roda|ban|wheel|tyre|tire)\b/i.test(p.label) &&
    ['Cylinder','Tube','Ring','Thick Ring'].includes(p.diy) &&
    Math.abs(Math.abs(p.rot[0])-90)<.01 && !p.rot[1] && !p.rot[2] &&
    Math.abs(physicalSize(p)[0]-physicalSize(p)[2]) < .001)
  if (![2,4].includes(wrong.length) || new Set(wrong.map(p=>p.pos[2])).size !== 2) return parts
  if (wrong.length === 2 && wrong.some(p=>Math.abs(p.pos[0])>.01)) return parts
  if (wrong.length === 4 && !wrong.every(p=>wrong.some(q=>
    p !== q && p.pos[0]*q.pos[0]<0 && Math.abs(p.pos[0]+q.pos[0])<.01 &&
    Math.abs(p.pos[1]-q.pos[1])<.01 && p.pos[2] === q.pos[2]))) return parts
  const result = parts.map(p=>{
    const wheel = wrong.find(w => w === p || (/^(hub|velg|pelek|rim|poros)\b/i.test(p.label) &&
      Math.hypot(w.pos[1]-p.pos[1],w.pos[2]-p.pos[2]) < .005 &&
      Math.abs(w.pos[0]-p.pos[0]) <= physicalSize(w)[1]))
    if (!wheel || !/Cylinder|Circle|Tube|Ring/i.test(p.diy)) return p
    return { ...p, rot:[0,0,90] }
  })
  return result
}

// A contact test alone cannot detect a strip attached at one end but
// projecting past the nose. Require a wide front bumper as a measured stop.
export function fitHoodTrim(parts, brief) {
  if (!/\b(mobil|sedan|coupe|car|suv)\b/i.test(brief) ||
      /formula|\bf1\b|menjorok|menonjol|terpisah|exploded|asimetri|overhang|\bmap\b/i.test(brief) ||
      parts.some(p=>p.locked || p.module)) return parts
  const bumpers = parts.filter(p=>center(p) && panel(p) && p.pos[2]>0 &&
    /bumper|bemper/i.test(p.label) && halfExtents(p)[0] > .4)
  if (!bumpers.length) return parts
  const limit = Math.max(...bumpers.map(p=>edge(p,2,1)))
  const width = Math.max(...bumpers.map(p=>2*halfExtents(p)[0]))
  const out = parts.map(p=>{
    if (!panel(p) || !/\b(kap|hood|garis|strip|lis|panel depan|aksen depan)\b/i.test(p.label) ||
        /sayap|splitter|spoiler|bumper|bemper|lampu|wing/i.test(p.label) ||
        p.rot[1] || p.rot[2] || Math.abs(p.rot[0])>30 || p.pos[2]<=0) return p
    const [w,h,d] = physicalSize(p)
    const over = edge(p,2,1)-limit
    if (over<width*.045 || w>width*.4 || h>width*.055 || d<2*w ||
        Math.abs(p.pos[0])+w/2>width/2) return p
    const angle = p.rot[0]*Math.PI/180
    const cut = over/Math.cos(angle)
    if (d-cut<.06) return p
    // Shorten along local Z, preserving the back edge and pitch.
    return fitted(p,[p.pos[0],p.pos[1]+cut*Math.sin(angle)/2,p.pos[2]-over/2],
      [w,h,d-cut])
  })
  return out.some((p,i)=>p!==parts[i]) ? out : parts
}
