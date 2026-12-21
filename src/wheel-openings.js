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
  const joined=new Set()
  for (const a of axes) {
    const sidePanels=parts.filter(p=>flat(p) && body.test(p.label) &&
      Math.abs(p.pos[0])>core && Math.abs(p.pos[0])<a.outer+.085 &&
      Math.abs(p.pos[2]-a.z)<halfExtents(p)[2]+a.radius && !/bahu \d+|bibir/i.test(p.label))
    a.skin=Math.max(a.outer+.008,...sidePanels.map(p=>Math.min(a.outer+.06,Math.abs(p.pos[0])+halfExtents(p)[0])))
    for (const sign of [1,-1]) {
      const arch=parts.find(p=>p.diy==='Thin Arch' && sign*p.pos[0]>0 &&
        near(p.pos[2],a.z,a.r*.3) && near(halfExtents(p)[2],a.radius,a.r*.2))
      const block=!arch && parts.find(p=>flat(p) && /^(fender|spakbor|sepatbor)\b/i.test(p.label) &&
        sign*p.pos[0]>0 && near(p.pos[2],a.z,a.r*.45) && halfExtents(p)[2]>=a.r &&
        halfExtents(p)[2]<1.6*a.r && edge(p,1,-1)<a.y+a.r*.5 && edge(p,1)>a.y+a.r*.7)
      const parent=arch || block
      if (!parent) continue
      const prefix=parent.label.replace(/ lis$/i,'')
      const fill=parts.filter(p=>p.label.startsWith(prefix+' ') && / (bahu|busur) \d+$/i.test(p.label) &&
        sign*p.pos[0]>0 && Math.abs(p.pos[2]-a.z)<a.radius+.02)
      const cap=Math.max(a.y+a.radius+.055, ...fill.map(p=>edge(p,1)),edge(center,1))
      const depth=a.skin-core+.002
      if (cap>shoulder+(block?a.r*.65:.1) || depth<.055) continue
      const group=expandRow({d:'Thin Arch',l:prefix,p:[sign*(a.skin-depth/2),a.y,a.z],
        archFill:[a.radius,depth,cap],c:parent.color,t:parent.step,n:parent.stepName})
      if (!group.length) continue
      for (const p of fill) replacements.set(p,[])
      replacements.set(parent,group.map(q=>({...parent,diy:q.diy,label:q.label,pos:q.pos,rot:q.rot,scale:q.scale})))
      caps.set(a,cap)
      // Continue the inner shoulder down to the actual deck. An arch can
      // touch the chassis at its base while leaving a skylight above it.
      if (block && cap-shoulder>.055 && block.texture==='No texture') {
        const patch=replacements.get(parent)
        const wedge={...block,diy:'Wedge'}
        const run=Math.min(core*.25,a.radius*.42)
        const base=shoulder-.004
        const x=sign*(core-run/2)
        patch.push(shaped({...wedge,label:prefix+' lereng dalam'},
          [x,(cap+base)/2,a.z],[run,cap-base,a.radius*2],[0,sign>0?180:0,0]))
        const direction=Math.sign(a.z)
        const bumper=parts.find(p=>flat(p) && /^bumper/i.test(p.label) &&
          direction*p.pos[2]>Math.abs(a.z)+a.radius && Math.abs(p.pos[0])<.01)
        if (bumper && edge(bumper,0)>core) {
          const start=Math.abs(a.z)+a.radius-.002
          const end=direction*edge(bumper,2,-1)
          const length=end-start
          const low=edge(bumper,1)-.003
          const outside=Math.min(a.skin,edge(bumper,0)+.055)
          const inner=core-.006
          if(length>.08 && length<a.radius && outside-inner>.07 && cap-low>.1 && low>0){
            const pos=[sign*(outside+inner)/2,(cap+low)/2,direction*(start+length/2)]
            patch.push(shaped({...wedge,label:prefix+' ujung'},pos,
              [length,cap-low,outside-inner],[0,-direction*90,0]))
          }
        }
        joined.add(a)
      }
      // Align a curved shoulder with the cap, keeping it out of the tyre.
      for(const bulge of parts.filter(p=>p.diy==='Sphere' && /^(fender|spakbor|sepatbor).*atas/i.test(p.label) &&
          p.pos[0]*sign>core*.85 && near(p.pos[2],a.z,a.r*.45) && edge(p,1,-1)<a.y+a.radius &&
          halfExtents(p)[1]<a.r*.5 && !p.rot.some(Boolean))){
        const [w,h,d]=physicalSize(bulge)
        const bottom=cap-.03
        const height=Math.max(.055,Math.min(h*.5,edge(bulge,1)-bottom))
        replacements.set(bulge,[shaped(bulge,[bulge.pos[0],bottom+height/2,a.z],[w,height,d])])
      }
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
      const reach=!mid && /skirt|ambang/i.test(p.label) ? Math.max(0,Math.abs(x)-w/2-core+.004) : 0
      // Recess the chassis from a flush door skin to avoid coplanar faces.
      const inset=mid && /^(sasis|chassis)/i.test(p.label) && near(w,physicalSize(center)[0],.0001) ? .008 : 0
      out.push(shaped(p,[x-Math.sign(x)*reach/2,(bottom+top)/2,(left+right)/2],[w+reach-inset,top-bottom,right-left]))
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
  if(joined.size===2) {
    const start=axes[0].z+axes[0].radius, end=axes[1].z-axes[1].radius
    for(const p of parts.filter(p=>flat(p) && /^lis karakter/i.test(p.label) &&
        edge(p,2,-1)<start && edge(p,2)>end && Math.abs(p.pos[0])>core &&
        Math.abs(p.pos[0])-core<.2 && Math.abs(p.pos[1]-shoulder)<.1)){
      const [w,h]=physicalSize(p)
      if(w>.12 || h>.12) continue
      replacements.set(p,[shaped(p,[Math.sign(p.pos[0])*(core-w/2),shoulder+h/2-.003,
        (start+end)/2],[w,h,end-start+.004])])
    }
  }
  // The nose and tail can extend from inside the main body. Shorten
  // only a fully concealed section, retaining the outer face and seam.
  if (replacements.has(center)) for (const p of parts) {
    if (p===center || !flat(p) || replacements.has(p) || !/^(bodi|body|badan) (depan|belakang)$/i.test(p.label) ||
        Math.abs(p.pos[0])>.01 || halfExtents(p)[0]>core || edge(p,1)>edge(center,1)+.001 ||
        edge(p,1,-1)<edge(center,1,-1)-.001) continue
    const sign=Math.sign(p.pos[2]), outer=sign*edge(p,2,sign), seam=sign*edge(center,2,sign)-.003
    if (!sign || outer-seam<.1 || sign*edge(p,2,-sign)>=seam || sign*edge(p,2,-sign)<0) continue
    const [w,h]=physicalSize(p)
    // The rotated wedges may have been the only support for the lights
    // and grille. Extend the existing end panel to the back of the fascia,
    // then seat both lights on that plane, leaving the lenses exposed.
    const lights=parts.filter(q=> (sign>0?/^lampu depan/i:/^lampu belakang/i).test(q.label) &&
      q.diy==='Cylinder' && Math.abs(q.rot[0])===90 && q.rot[1]===0 && q.rot[2]===0 &&
      sign*q.pos[2]>outer && sign*q.pos[2]<outer+.35 && Math.abs(q.pos[0])<w/2 &&
      Math.abs(q.pos[1]-p.pos[1])<h/2+halfExtents(q)[1]*.65)
    const grille=parts.find(q=>flat(q) && /^grille depan$/i.test(q.label) && sign>0 &&
      edge(q,2,-1)>outer && edge(q,2,-1)<outer+.35 && Math.abs(q.pos[1]-p.pos[1])<h/2)
    let end=outer
    if(lights.length===2 && lights[0].pos[0]*lights[1].pos[0]<0) {
      end=grille ? edge(grille,2,-1)+.002 : Math.min(...lights.map(q=>sign*edge(q,2,-sign)))+.002
      end=Math.max(outer,end)
      for(const q of lights){
        const [x,y]=q.pos
        replacements.set(q,[{...q,pos:[x,y,sign*(end+halfExtents(q)[2]-.01)]}])
      }
    }
    replacements.set(p,[shaped(p,[0,p.pos[1],sign*(end+seam)/2],[w,h,end-seam])])
  }
  // A shallow central plate or diffuser should be seated on its support.
  for(const p of parts) {
    const plate=/^plat (nomor |nomer )?depan$/i.test(p.label)
    if ((!plate && !/^diffuser belakang$/i.test(p.label)) || Math.abs(p.pos[0])>.005 ||
        (!flat(p) && !(p.diy==='Square board' && Math.abs(p.rot[0])===90 && !p.rot[1] && !p.rot[2]))) continue
    const sign=plate?1:-1
    const hosts=parts.filter(q=>(plate?/^intake tengah$/i:/^bumper belakang( bawah)?$/i).test(q.label) &&
      q.pos[2]*sign>0 && Math.abs(q.pos[0])<.005 && halfExtents(q)[0]>=halfExtents(p)[0] &&
      Math.abs(q.pos[1]-p.pos[1])<halfExtents(q)[1]+halfExtents(p)[1]-.01 &&
      Math.abs(q.pos[2]-p.pos[2])<halfExtents(q)[2]+halfExtents(p)[2]-.003 &&
      !q.rot[1] && !q.rot[2] && q.rot[0]%90===0)
    if(hosts.length!==1) continue
    const z=edge(hosts[0],2,sign)+sign*(halfExtents(p)[2]-.002)
    if ((z-p.pos[2])*sign>0 && Math.abs(z-p.pos[2])<.12)
      replacements.set(p,[{...p,pos:[p.pos[0],p.pos[1],+z.toFixed(6)]}])
  }
  // A crosswise pair of hood wedges creates a V across the width. Roll
  // the slope along the car instead, clipped to the measured nose/deck.
  for (const sign of [1,-1]) {
    const lids=parts.filter(p=>p.diy==='Wedge' && (sign>0?/^kap\b|^hood/i:/^bagasi|^trunk/i).test(p.label)
      && p.pos[2]*sign>0 && Math.abs(new Vector3(1,0,0).applyEuler(new Euler(...p.rot.map(MathUtils.degToRad))).x)>.965)
    if(lids.length!==2 || lids[0].pos[0]*lids[1].pos[0]>=0) continue
    const [w,h,d]=physicalSize(lids[0])
    if(!near(Math.abs(lids[0].pos[0]),w/2,.03) || !near(w,physicalSize(lids[1])[0],.02)) continue
    const topPlate=parts.find(p=>flat(p) && Math.abs(p.pos[0])<.01 &&
      (sign>0?/^kap tengah$/i:/^bagasi tengah$/i).test(p.label) && sign*p.pos[2]>0 &&
      Math.abs(p.pos[2]-lids[0].pos[2])<d && halfExtents(p)[0]<w)
    const end=sign*edge(topPlate || center,2,sign)
    const start=Math.abs(lids[0].pos[2])-d/2
    if(end-start<.18 || end-start>d*1.5) continue
    const run=end-start
    const deck=parts.filter(p=>flat(p) && /^(bodi|body|badan)/i.test(p.label) &&
      Math.abs(p.pos[2]-lids[0].pos[2])<halfExtents(p)[2] && !p.pos[0])
    if (!deck.length) continue
    const level=Math.max(...deck.map(p=>edge(p,1)))-.003
    if (topPlate) {
      const [a,b,c]=physicalSize(topPlate)
      replacements.set(topPlate,[shaped(topPlate,[0,level-b/2,topPlate.pos[2]],[a,b,c])])
    }
    const rise=Math.min(run*.24,Math.max(.05,edge(lids[0],1)-level))
    for(const lid of lids) replacements.set(lid,[shaped(lid,
      [Math.sign(lid.pos[0])*w/2,level+rise/2,sign*(end+start)/2],[run,rise,w],[0,-sign*90,0])])
    for(const strip of parts.filter(p=>flat(p) && (sign>0?/^(lis|vent) kap/i:/^lis bagasi/i).test(p.label))){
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
const solidArch=p=>['Cylinder','Circle'].includes(p.diy)&&
  /(?:lengkung|busur|arc[h]?)\s+(?:ban|roda|fender|spakbor)|wheel[ -]?arch/i.test(p.label)

// A tyre is already present. A solid disk above it cannot form an open arch.
export function openSolidArches(parts,brief=''){
  if(/terpisah|exploded|roda tertutup|ban tertutup|motor|sepeda/i.test(brief))return parts
  const arch=p=>solidArch(p)||(p.diy==='Thin Arch'&&/lengkung roda|wheel arch|busur ban/i.test(p.label)&&
    !parts.some(q=>/ (bahu|busur) [0-9]+$/.test(q.label)))
  if(!parts.some(arch))return parts
  const tyres=parts.filter(q=>wheel.test(q.label)&&!solidArch(q)&&
    ['Cylinder','Tube'].includes(q.diy)&&Math.abs(q.pos[0])>.1&&
    near(Math.abs(q.rot[2]),90,.1)&&near(q.rot[0],0,.1)&&near(q.rot[1],0,.1))
  let changed=false
  const out=parts.map(p=>{
    if(!arch(p)||p.locked||p.module||p.nodeKey&&parts.some(q=>q.joint?.parent===p.nodeKey))return p
    const matches=tyres.filter(t=>{
      const [half,r,d]=halfExtents(t)
      return p.pos[0]*t.pos[0]>0 && near(r,d,.005)&&half<r&&
        near(t.pos[2],p.pos[2],r*.35)&&near(t.pos[0],p.pos[0],half+r*.35)&&
        near(t.pos[1],p.pos[1],1.5*r)
    })
    if(matches.length!==1)return p
    const tyre=matches[0], [x,y,z]=tyre.pos
    const [half,r]=halfExtents(tyre)
    const radius=r*1.145
    if(p.diy==='Thin Arch' && near(y+radius/2,p.pos[1],.01) && near(halfExtents(p)[2],radius,.01))return p
    const width=Math.max(.05,Math.min(physicalSize(p)[p.diy==='Thin Arch'?2:1],half*2))
    const skin=Math.min(Math.abs(x)+half+.008,Math.abs(p.pos[0])+width/2)
    const {joint,...trim}=p
    changed=true
    return shaped({...trim,diy:'Thin Arch'},[Math.sign(x)*(skin-width/2),y+radius/2,z],
      [2*radius,radius,width],[0,90,0])
  })
  return changed?out:parts
}

export function wheelWarnings(parts) {
  const warnings=parts.filter(solidArch).map(p=>({id:p.id,reason:'Lengkung roda memakai cakram padat, periksa bukaan ban'}))
  if (!parts.some(p=>wheel.test(p.label))) return warnings
  const axes=axles(parts)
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

// When the upper edge of a windshield misses the roof, recover a closed
// cabin from the *existing* panes, roof and sill. Leave custom shells,
// open cabins and independently textured glazing alone.
export function fitCabin(parts, brief) {
  if (!/\b(mobil|car|coupe|sedan|sportscar|supercar)\b/i.test(brief) || skip.test(brief) ||
      /convertible|cabrio|roadster|tanpa (atap|kaca)/i.test(brief) ||
      parts.some(p=>p.locked || p.module || /sunroof|kanopi|kaca sudut|sudut kaca/i.test(p.label))) return parts
  const one = list => list.length===1 ? list[0] : null
  const roof=one(parts.filter(p=>flat(p) && /^(atap|roof)( utama)?$/i.test(p.label) && Math.abs(p.pos[0])<.01))
  const endPanes=[1,-1].map(s=>one(parts.filter(p=>
    (s===1?/^(kaca depan|windshield)$/i:/^(kaca belakang|rear window)$/i).test(p.label) &&
    Math.abs(p.pos[0])<.01 && p.diy==='Square board' && p.rot[0]*s>0)))
  const sides=parts.filter(p=>/^kaca samping\b|^side window/i.test(p.label))
  if (!roof || endPanes.some(p=>!p) || ![2,4].includes(sides.length) ||
      ![-1,1].every(s=>sides.filter(p=>p.pos[0]*s>0).length===sides.length/2) ||
      [...sides,...endPanes].some(p=>p.color!==sides[0].color || p.texture!=='No texture') ||
      roof.texture!=='No texture') return parts
  const [front,back]=endPanes
  const mismatch=Math.max(Math.abs(edge(front,2,-1)-edge(roof,2)),Math.abs(edge(back,2)-edge(roof,2,-1)))
  if (mismatch<.18) return parts
  const [width,,length]=physicalSize(roof)
  const start=edge(back,2,-1),end=edge(front,2), z=(start+end)/2
  const bottom=Math.max(...parts.filter(p=>flat(p) && /^(bodi|body|badan)/i.test(p.label) &&
    Math.abs(p.pos[0])<.01 && edge(p,2,-1)<z && edge(p,2)>z && halfExtents(p)[0]>width/2)
    .map(p=>edge(p,1)))-.003
  const height=roof.pos[1]-bottom-.016
  const baseWidth=Math.max(...sides.map(p=>2*Math.abs(p.pos[0])),...endPanes.map(p=>physicalSize(p)[0]))
  if (!Number.isFinite(height) || height<.15 || height>baseWidth*.65 || baseWidth-width<.09 ||
      length<.25 || end-start<length+.15) return parts
  const shift=MathUtils.clamp(roof.pos[2]-z,-(end-start-length)/2+.07,(end-start-length)/2-.07)
  const shell=expandRow({d:'Square board',l:'Kaca',p:[0,bottom,z],
    loft:[[baseWidth,end-start,height],[width,length,shift]],trim:roof.color,c:front.color,t:roof.step,n:roof.stepName})
  if(!shell.length) return parts
  const replace=new Set([...sides,...endPanes,roof])
  const output=[]
  for(const p of parts){
    if(p===roof) output.push(...shell)
    if(replace.has(p) || /^(pilar (A|C|depan|belakang)\b|bingkai kaca (depan|belakang)|atap melengkung (depan|belakang)|lis atap\b)/i.test(p.label)) continue
    if (/^pilar (B|tengah)\b/i.test(p.label) && Math.abs(p.pos[2]-z-shift)<length/2) {
      const side=Math.sign(p.pos[0]), lean=(baseWidth-width)/2
      const [w,,d]=physicalSize(p)
      output.push(shaped(p,[side*(baseWidth+width)/4,bottom+height/2,p.pos[2]],
        [w,Math.hypot(height,lean),d],[0,0,side*Math.atan2(lean,height)*180/Math.PI]))
    } else if (/^tangkai spion/i.test(p.label) && p.diy==='Cylinder' && !p.rot.some(Boolean) &&
        edge(p,1,-1)>bottom && edge(p,1,-1)-bottom<height/2) {
      const [w,,d]=physicalSize(p),top=edge(p,1)
      output.push(shaped(p,[p.pos[0],(bottom+top)/2,p.pos[2]],[w,top-bottom,d]))
    } else output.push(p)
  }
  return output.length>300 ? parts : validateParts(output)
}
