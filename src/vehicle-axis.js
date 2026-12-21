import {halfExtents} from '../lib/recipe.js'
import {reflow} from '../lib/joints.js'
import {inspection,looseParts} from './geometry.js'

// Infer the longitudinal axis only from two matching pairs of wheels.
// Keep a short crossmember or a deliberate wide body intact.
export function checkAxes(parts,brief){
  if(!/\b(mobil|car|sedan|coupe|suv|porsche|truk)\b/i.test(brief) ||
    /asimetris|garasi|koleksi|peta|terpisah|melebar|widebody|formula|\bf1\b/i.test(brief)||
    parts.some(p=>p.module||p.locked))return []
  const tyres=parts.filter(p=>/^(ban|roda|wheel|tire|tyre)\b/i.test(p.label)&&/^(Cylinder|Tube)$/.test(p.diy))
  if(tyres.length!==4||tyres.some(p=>!tyres.some(q=>q.pos[0]*p.pos[0]<0 &&
    Math.abs(q.pos[0]+p.pos[0])<.04&&Math.abs(q.pos[2]-p.pos[2])<.04)))return []
  const span=Math.max(...tyres.map(p=>p.pos[2]))-Math.min(...tyres.map(p=>p.pos[2]))
  const width=2*Math.max(...tyres.map(p=>Math.abs(p.pos[0])+p.scale[1]/2))
  if(span<width*.75)return []
  const fixes=[]
  for(const p of tyres){
    const [d,t,b]=p.scale
    if(Math.abs(d-b)<.02 && t<d*.7 && halfExtents(p)[0]>t*.65)
      fixes.push({id:p.id,rot:[0,0,90],reason:'Arah poros roda tidak sejajar X'})
  }
  for(const p of parts){
    if(!/bodi|body|sasis|chassis|lantai|rangka utama|badan/i.test(p.label)||
      !['Cube','Square board'].includes(p.diy)||Math.abs(p.pos[0])>.04||p.rot.some(v=>v%90))continue
    const [x,,z]=halfExtents(p)
    if(2*x>width*1.25 && x>z*1.4 && z*2<=width*1.15 && z*2>=width*.55 &&
      x*2>span && x*2<span*2.3 && p.rot[0]===0 && p.rot[2]===0)
      fixes.push({id:p.id,rot:[0,(p.rot[1]+90)%180,0],reason:'Dimensi melintang melebihi lebar kedua ban'})
  }
  return fixes
}

export function alignAxes(parts,brief){
  const fixes=checkAxes(parts,brief)
  if(!fixes.length)return parts
  const trial=reflow(parts.map(p=>{
    const fix=fixes.find(q=>q.id===p.id)
    return fix&&!p.joint?{...p,rot:fix.rot}:p
  }))
  return checkAxes(trial,brief).length<fixes.length &&
    looseParts(trial).length<=looseParts(parts).length &&
    inspection(trial).length<=inspection(parts).length ? trial:parts
}
