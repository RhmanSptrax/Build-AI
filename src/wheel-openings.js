import { Euler, MathUtils, Vector3 } from 'three'
import { expandRow, validateParts } from '../lib/build-core.js'
import { physicalSize, halfExtents, diyScale } from '../lib/recipe.js'

const flat = p => ['Cube','Square board'].includes(p.diy) && p.rot.every(v => Math.abs(v)<.001)
const edge = (p,i,side=1) => p.pos[i] + side*halfExtents(p)[i]
const near = (a,b,tol) => Math.abs(a-b)<tol
const body = /\b(bodi|body|badan|karoseri|sasis|chassis|lantai|rangka|panel samping|pintu|ambang|side skirt|skirt|rocker|lis samping|fender|spakbor|sepatbor)\b/i
const wheel = /^(roda|ban|wheel|tyre|tire)\b/i
const skip = /\bf1\b|formula|motor|sepeda|terpisah|terbuka|exploded|asimetris|offset|garasi|koleksi|parkir|\b(map|peta|kota|city)\b|\d+\s*(bagian|part|komponen)|roda tertutup|ban tertutup/i
function shaped(p,pos,size,rot=p.rot) {
  return {...p,pos:pos.map(x=>+x.toFixed(6)),scale:diyScale(p.diy,size),rot}
}

// Identify two symmetric axes. Do not infer missing wheels or change
// deliberately exposed wheels, multi-vehicle scenes, locked parts or maps.
function axles(parts) {
  const candidates=parts.filter(p=>wheel.test(p.label) && ['Cylinder','Tube'].includes(p.diy) &&
    Math.abs(p.pos[0])>.2 && near(Math.abs(p.rot[2]),90,.01) && near(p.rot[0],0,.01))
  const tyres=candidates.filter((w,i)=>!candidates.slice(0,i).some(v=>
    v.diy===w.diy && v.pos.every((x,k)=>near(x,w.pos[k],.000001)) &&
    v.scale.every((n,k)=>near(n,w.scale[k],.000001))))
  if(tyres.length!==4) return []
  const right=tyres.filter(w=>w.pos[0]>0).sort((a,b)=>a.pos[2]-b.pos[2])
  if(right.length!==2) return []
  const axes=[]
  for(const w of right){
    const [x,y,z]=w.pos, [thick,r,d]=halfExtents(w)
    if (!near(r,d,.005) || !near(y,r,.025) || r<.16 || thick>=r ||
        !tyres.some(v=>near(v.pos[0],-x,.005) && near(v.pos[1],y,.005) &&
          near(v.pos[2],z,.005) && v.scale.every((n,i)=>near(n,w.scale[i],.005)))) return []
    const arch=parts.find(p=>p.diy==='Thin Arch' && p.pos[0]>0 &&
      near(p.pos[2],z,r*.3) && near(halfExtents(p)[2],r*1.16,r*.15))
    const radius=Math.max(r*1.145,arch ? halfExtents(arch)[2] : 0)
    axes.push({y,z,r,radius,inner:x-thick,outer:x+thick})
  }
  return axes[1].z-axes[0].z>axes[0].radius+axes[1].radius+.1 ? axes : []
}

// Split only flat skins crossing the circular wheel opening. A central
// load-bearing core remains at the inner tyre face, with full-width
// sections between and beyond the axles. Never scale the wheels to fit.
export function fitWheelOpenings(parts, brief) {
  if (!/\b(mobil|car|coupe|sedan|suv|hatchback|porsche|supercar)\b/i.test(brief) ||
      skip.test(brief) || parts.some(p=>p.locked||p.module)) return parts
  const axes=axles(parts)
  if (!axes.length) return parts
  const center=parts.find(p=>flat(p) && Math.abs(p.pos[0])<.01 && /^(bodi|body|badan)/i.test(p.label) &&
    axes.every(a=>edge(p,2,-1)<a.z && edge(p,2)>a.z && edge(p,1,-1)<a.y+a.r &&
      edge(p,0)>a.inner && edge(p,0)<a.outer+a.r*.6))
  if (!center) return parts
  const replacements=new Map()
  const core=Math.min(...axes.map(a=>a.inner))+.003
  const shoulder=Math.max(...parts.filter(p=>flat(p) && /^(bodi|body|badan)/i.test(p.label) &&
    Math.abs(p.pos[0])<.01 && edge(p,0)>=core).map(p=>edge(p,1)))
  const caps=new Map()
  for (const a of axes) {
    const sidePanels=parts.filter(p=>flat(p) && body.test(p.label) &&
      Math.abs(p.pos[0])>core && Math.abs(p.pos[0])<a.outer+.085 &&
      Math.abs(p.pos[2]-a.z)<halfExtents(p)[2]+a.radius && !/bahu \d+|bibir/i.test(p.label))
    a.skin=Math.max(a.outer+.008,...sidePanels.map(p=>Math.min(a.outer+.06,Math.abs(p.pos[0])+halfExtents(p)[0])))
    for (const sign of [1,-1]) {
      const arch=parts.find(p=>p.diy==='Thin Arch' && sign*p.pos[0]>0 &&
        near(p.pos[2],a.z,a.r*.3) && near(halfExtents(p)[2],a.radius,a.r*.2))
      if (!arch) continue
      const prefix=arch.label.replace(/ lis$/i,'')
      const fill=parts.filter(p=>p.label.startsWith(prefix+' ') && / (bahu|busur) \d+$/i.test(p.label) &&
        sign*p.pos[0]>0 && Math.abs(p.pos[2]-a.z)<a.radius+.02)
      const cap=Math.max(a.y+a.radius+.055, ...fill.map(p=>edge(p,1)),edge(center,1))
      const depth=a.skin-core+.002
      if (cap>shoulder+.1 || depth<.055) continue
      const group=expandRow({d:'Thin Arch',l:prefix,p:[sign*(a.skin-depth/2),a.y,a.z],
        archFill:[a.radius,depth,cap],c:arch.color,t:arch.step,n:arch.stepName})
      if (!group.length) continue
      for (const p of fill) replacements.set(p,[])
      replacements.set(arch,group.map(q=>({...arch,diy:q.diy,label:q.label,pos:q.pos,rot:q.rot,scale:q.scale})))
      caps.set(a,cap)
    }
  }
  for (const p of parts) {
    if (replacements.has(p) || !flat(p) || !body.test(p.label) || /handle|gagang|garis|engsel/i.test(p.label)) continue
    const [x,y,z]=p.pos, [w,h,d]=physicalSize(p)
    const mid=Math.abs(x)<.01
    const low=y-h/2, high=y+h/2, lo=z-d/2, hi=z+d/2
    const cuts=axes.filter(a=>low<a.y+a.radius && high>a.y-a.r && Math.abs(x)+w/2>a.inner+.004 &&
      Math.abs(x)-w/2<a.outer+.12 && lo<a.z+a.radius-.001 && hi>a.z-a.radius+.001)
    if(!cuts.length || (!mid && Math.abs(x)<core*.7)) continue
    const out=[]
    const slice=(left,right,bottom,top)=>{
      if (right-left<.055 || top-bottom<.05-1e-6) return
      out.push(shaped(p,[x,(bottom+top)/2,(left+right)/2],[w,top-bottom,right-left]))
    }
    let cursor=lo
    for (const a of cuts) {
      const left=Math.max(lo,a.z-a.radius),right=Math.min(hi,a.z+a.radius)
      slice(cursor,left,low,high)
      const cap=caps.get(a) ?? a.y+a.radius
      // Retain the structural center of this slice behind the visible wheel.
      if (mid && right-left>=.055 && cap-low>=.05) {
        const top=Math.min(high,cap)
        out.push(shaped(p,[0,(low+top)/2,(left+right)/2],[2*core,top-low,right-left]))
      }
      slice(left,right,Math.max(low,cap),high)
      cursor=right
    }
    slice(cursor,hi,low,high)
    if (out.length || (!mid && /bibir|fender|lis|tepi|panel samping/i.test(p.label))) {
      replacements.set(p,out.map((q,i)=>out.length===1?q:{...q,label:(p.label+' '+(i+1)).slice(0,60)}))
    }
  }
  // A crosswise pair of hood wedges creates a V across the width. Roll
  // the slope along the car instead, clipped to the measured nose/deck.
  for (const sign of [1,-1]) {
    const lids=parts.filter(p=>p.diy==='Wedge' && (sign>0?/^kap\b|^hood/i:/^bagasi|^trunk/i).test(p.label)
      && p.pos[2]*sign>0 && Math.abs(new Vector3(1,0,0).applyEuler(new Euler(...p.rot.map(MathUtils.degToRad))).x)>.99999)
    if(lids.length!==2 || lids[0].pos[0]*lids[1].pos[0]>=0) continue
    const [w,h,d]=physicalSize(lids[0])
    if(!near(Math.abs(lids[0].pos[0]),w/2,.03) || !near(w,physicalSize(lids[1])[0],.02)) continue
    const end=sign*edge(center,2,sign)
    const start=Math.abs(lids[0].pos[2])-d/2
    if(end-start<.18 || end-start>d*1.5) continue
    const run=end-start
    const deck=parts.filter(p=>flat(p) && /^(bodi|body|badan)/i.test(p.label) &&
      Math.abs(p.pos[2]-lids[0].pos[2])<halfExtents(p)[2] && !p.pos[0])
    const level=Math.max(...deck.map(p=>edge(p,1)))-.003
    const rise=Math.min(run*.24,Math.max(.05,edge(lids[0],1)-level))
    for(const lid of lids) replacements.set(lid,[shaped(lid,
      [Math.sign(lid.pos[0])*w/2,level+rise/2,sign*(end+start)/2],[run,rise,w],[0,-sign*90,0])])
    for(const strip of parts.filter(p=>flat(p) && (sign>0?/^lis kap/i:/^lis bagasi/i).test(p.label))){
      const [width,height,depth]=physicalSize(strip)
      const angle=Math.atan2(rise,run)
      const shift=height/2-.002
      // A transverse stripe keeps its original depth. Project its center
      // onto the ramp, then clamp both ends within that ramp.
      const span=Math.hypot(run,rise)
      const length=Math.min(depth,span-height)
      if (length<.05 || Math.abs(strip.pos[0])+width/2 > w+.01) continue
      const t=Math.max(length/2, Math.min(span-length/2, (sign*strip.pos[2]-start)/Math.cos(angle)))
      replacements.set(strip,[shaped(strip,[strip.pos[0],level+rise-t*Math.sin(angle)+shift*Math.cos(angle),
        sign*(start+t*Math.cos(angle)+shift*Math.sin(angle))],[width,height,length],
        [sign*angle*180/Math.PI,0,0])])
    }
  }
  if (!replacements.size) return parts
  const out=parts.flatMap(p=>replacements.get(p)??[p])
  return out.length<=300 ? validateParts(out) : parts
}

// A solid panel can cover half a tyre without triggering a large-volume
// collision. Check the exposed sidewall at the axle and above it.
export function wheelWarnings(parts) {
  if (!parts.some(p=>wheel.test(p.label))) return []
  const axes=axles(parts)
  const warnings=[]
  for (const a of axes) {
    for (const p of parts) {
      if (!flat(p) || !body.test(p.label) || Math.abs(p.pos[0])+halfExtents(p)[0]<a.outer-.004 ||
          Math.abs(p.pos[0])-halfExtents(p)[0]>a.outer+.12) continue
      if (Math.abs(p.pos[2]-a.z)>halfExtents(p)[2]+a.r*.35 ||
          edge(p,1,-1)>a.y+a.r*.74 || edge(p,1)<a.y) continue
      warnings.push({id:p.id,reason:'Panel menutupi sisi ban'})
    }
  }
  return warnings
}
