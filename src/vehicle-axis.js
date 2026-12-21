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

import {expandRow,validateParts} from '../lib/build-core.js'


// Some plans express cabin, floor and roof in length-first order, while
// the glass and wheels are world-aligned. Reconstruct only an unsupported
// closed cabin with two pairs of panes and an unambiguous deck.
export function seatCabin(parts,brief){
  if(!/\b(mobil|car|sedan|coupe|suv)\b/i.test(brief) ||
    /terbuka|asimetris|terpisah|garasi|koleksi|\d+\s*(bagian|part)/i.test(brief) ||
    parts.some(p=>p.joint||p.locked||p.module))return parts
  const one=re=>{
    const group=parts.filter(p=>re.test(p.label)&&Math.abs(p.pos[0])<.01)
    return group.length===1?group[0]:null
  }
  const box=one(/^(kabin|cabin)( utama)?$/i),roof=one(/^(atap|roof)( utama)?$/i)
  const front=one(/^kaca depan$/i),rear=one(/^kaca belakang$/i)
  const sides=parts.filter(p=>/^kaca samping/i.test(p.label))
  if(!box||box.diy!=='Cube'||!roof||!front||!rear||sides.length!==2||
    !looseParts(parts).includes(box)||front.pos[2]<=rear.pos[2])return parts
  const body=parts.filter(p=>/^(bodi|badan|body)/i.test(p.label)&&p.diy==='Cube'&&Math.abs(p.pos[0])<.01&&
    halfExtents(p)[2]>halfExtents(p)[0]*1.4).sort((a,b)=>b.pos[1]-a.pos[1])[0]
  if(!body)return parts
  const deck=body.pos[1]+halfExtents(body)[1],width=halfExtents(body)[0]*2
  const h=roof.pos[1]-deck-.016, z=box.pos[2]
  const w=Math.min(width*.93,box.scale[0],box.scale[2])
  const length=Math.max(box.scale[0],box.scale[2])
  const top=Math.min(w-.1,roof.scale[0],roof.scale[2])
  const roofLen=Math.min(length-.24,Math.max(roof.scale[0],roof.scale[2]))
  if(h<.12||h>width*.6||length>2*halfExtents(body)[2]||w<width*.55)return parts
  const shell=expandRow({d:'Square board',l:'Kaca',p:[0,deck-.002,z],
    loft:[[w,length,h],[top,roofLen,0]],trim:roof.color,c:front.color,t:box.step,n:box.stepName})
  if(!shell.length)return parts
  const replace=new Set([box,roof,front,rear,...sides])
  const out=[]
  for(const p of parts){
    if(p===box)out.push(...shell)
    if(replace.has(p)||/^pilar [abc]\b/i.test(p.label))continue
    const [x,y,d]=p.pos
    const [a,b,c]=halfExtents(p)
    const side=Math.sign(x)
    if(/^spion/i.test(p.label)&&side&&Math.abs(x)>w/2){
      const t=Math.max(.1,Math.min(.8,(y-deck)/h))
      out.push({...p,pos:[side*((w+(top-w)*t)/2+a-.015),deck+t*h,
        Math.max(z-roofLen/2+.05,Math.min(d,z+roofLen/2-.05))]})
    }else if(/^(garis pintu|handle pintu|lis samping)/i.test(p.label)&&side&&Math.abs(x)>width/2){
      const extra=/^handle/i.test(p.label) ? .035 : 0
      out.push({...p,pos:[side*(width/2+a-.002+extra),Math.min(y,deck-b),d]})
    }else if(/^(grille|lampu (depan|belakang))/i.test(p.label)&&Math.abs(d)>halfExtents(body)[2]-.12&&y<=deck){
      const end=body.pos[2]+Math.sign(d)*(halfExtents(body)[2]+c-.003)
      out.push({...p,pos:[x,y,end]})
    }else out.push(p)
  }
  if(out.length>300)return parts
  const trial=validateParts(out)
  return trial&&looseParts(trial).length<looseParts(parts).length&&inspection(trial).length<=inspection(parts).length?trial:parts
}
