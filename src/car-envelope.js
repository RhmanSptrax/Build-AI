import { expandRow, validateParts } from '../lib/build-core.js'
import { physicalSize, halfExtents, diyScale } from '../lib/recipe.js'

const edge = (p,i,s=1)=>p.pos[i]+s*halfExtents(p)[i]
const one = list=>list.length===1 ? list[0] : null
const flat = p=>p.rot.every(v=>Math.abs(v)<.01)
const middle = p=>Math.abs(p.pos[0])<.01
const fit = (p,pos,size,rot=p.rot)=>({...p,pos,rot,scale:diyScale(p.diy,size)})

// Use the designed body and two transverse axles as independent evidence
// for a conventional car. Never infer a wheelbase or paste a saved design.
export function fitCarEnvelope(parts,brief){
  if(!/\b(mobil|sedan|car|coupe|suv)\b/i.test(brief) ||
    /formula|\bf1\b|terpisah|exploded|terbuka|tanpa atap|roadster|cabrio|asimetris|menonjol|menjorok|koleksi|garasi|\bmap\b|\d+\s*(bagian|part|komponen)/i.test(brief) ||
    parts.some(p=>p.locked||p.module)) return parts
  const body=one(parts.filter(p=>middle(p)&&flat(p)&&p.diy==='Cube'&&/^(bodi|body|badan)( utama| main)?$/i.test(p.label)))
  const wheels=parts.filter(p=>/^(roda|ban|wheel|tire)\b/i.test(p.label)&&
    ['Tube','Cylinder'].includes(p.diy)&&Math.abs(Math.abs(p.rot[2])-90)<.1)
  if(!body||wheels.length!==4||!wheels.every(w=>wheels.some(q=>q.pos[0]*w.pos[0]<0 &&
    Math.abs(q.pos[2]-w.pos[2])<.02 && Math.abs(q.pos[0]+w.pos[0])<.02))) return parts
  const [width,,length]=physicalSize(body)
  const floor=edge(body,1)
  if(length<width*1.4 || ![-1,1].every(s=>wheels.filter(w=>(w.pos[2]-body.pos[2])*s>0).length===2)) return parts
  const changes=new Map()
  for(const p of parts){
    const [x,y,z]=p.pos, [a,b,c]=physicalSize(p)
    const s=Math.sign(z-body.pos[2])
    if(!s) continue
    if(middle(p)&&p.diy==='Cylinder'&&/^(bumper|bemper)/i.test(p.label)&&
       edge(p,1,-1)<0 && b>width*.65 && b<width*1.2 && Math.max(a,c)<b*.2 &&
       Math.abs(z-edge(body,2,s))<width*.15 && halfExtents(p)[1]>.45*b){
      changes.set(p,fit(p,[x,y,edge(body,2,s)+s*(c/2-.01)],[a,b,c],[0,0,90]))
    }
    if(p.diy==='Thin Arch'&&/lengkung roda|spakbor|wheel arch/i.test(p.label)&&b<a*.25){
      const wheel=one(wheels.filter(w=>x*w.pos[0]>0&&Math.abs(w.pos[2]-z)<.05))
      if(!wheel) continue
      const [thickness,r]=halfExtents(wheel)
      if(a<2.12*r||a>2.65*r) continue
      const outer=Math.abs(wheel.pos[0])+thickness
      const depth=Math.max(c,outer-width/2+.018)
      changes.set(p,fit(p,[Math.sign(x)*(outer-depth/2+.005),wheel.pos[1]+a/4,wheel.pos[2]],
        [a,a/2,depth],[0,90,0]))
    }
  }
  const sides=parts.filter(p=>/^(kaca pintu|kaca samping|jendela samping|side window)/i.test(p.label))
  const roof=one(parts.filter(p=>middle(p)&&flat(p)&&/^(atap|roof)\b/i.test(p.label)))
  const panes=[1,-1].map(s=>one(parts.filter(p=>middle(p)&&p.diy==='Square board'&&
    (s>0?/^kaca depan|windshield/i:/^kaca belakang|rear window/i).test(p.label))))
  const replace=new Set()
  let shell=[]
  // Require a demonstrably disconnected pair before replacing a shell.
  if(roof && sides.length===2 && sides[0].pos[0]*sides[1].pos[0]<0 &&
      sides.every(p=>Math.abs(p.pos[0])-halfExtents(p)[0]>halfExtents(roof)[0]+.05) &&
      panes.every(Boolean) && !parts.some(p=>/pilar|pillar|sudut kaca|sunroof/i.test(p.label))){
    const front=edge(panes[0],2), rear=edge(panes[1],2,-1)
    const topFront=edge(panes[0],2,-1), topRear=edge(panes[1],2)
    const baseWidth=Math.min(width-.05,Math.abs(sides[0].pos[0]-sides[1].pos[0]))
    const topWidth=Math.min(...panes.map(p=>physicalSize(p)[0]))
    const height=roof.pos[1]-floor-.016
    if(height>.15 && height<width*.6 && front<edge(body,2) && rear>edge(body,2,-1)){
      shell=expandRow({d:'Square board',l:'Kaca',p:[0,floor-.003,(front+rear)/2],
        loft:[[baseWidth,front-rear,height],[topWidth,topFront-topRear,(topFront+topRear-front-rear)/2]],
        trim:roof.color,c:sides[0].color,t:roof.step,n:roof.stepName})
      if(shell.length){
        for(const p of [...sides,...panes,roof])replace.add(p)
        // Interior partitions must not poke through the narrowing glass.
        for(const p of parts.filter(p=>middle(p)&&flat(p)&&p.diy==='Cube'&&/kabin|partition/i.test(p.label))){
          const [w,h,d]=physicalSize(p)
          if(d<.1&&w>=topWidth&&w<=baseWidth&&edge(p,1)<=roof.pos[1]&&p.pos[2]>rear&&p.pos[2]<front)
            changes.set(p,fit(p,p.pos,[topWidth-.06,h,d]))
        }
        for(const p of parts.filter(p=>/^antena/i.test(p.label)&&middle(p)&&p.pos[2]>=topRear&&p.pos[2]<=topFront)){
          changes.set(p,fit(p,[0,edge(shell.at(-1),1)+halfExtents(p)[1]-.006,p.pos[2]],physicalSize(p)))
        }
      }
    }
  }
  for(const s of [1,-1]){
    const wedge=one(parts.filter(p=>middle(p)&&p.diy==='Wedge'&&
      (s>0?/^kap\b|hood/i:/^bagasi|trunk/i).test(p.label) &&
      Math.abs(p.rot[1]+s*90)<.1 && !p.rot[0] && !p.rot[2]))
    if(!wedge || (edge(wedge,2,s)-edge(body,2,s))*s<width*.1) continue
    const end=edge(body,2,s)
    const start=shell.length ? edge(panes[s>0?0:1],2,s) : edge(wedge,2,-s)
    const span=(end-start)*s
    if(span<.12||span>length*.45) continue
    const rise=Math.min(edge(wedge,1)-floor,span*.26)
    if(rise<.05) continue
    changes.set(wedge,fit(wedge,[0,floor+rise/2-.003,(start+end)/2],[span,rise,physicalSize(wedge)[2]]))
    if(s<0){
      const wing=one(parts.filter(p=>middle(p)&&flat(p)&&/^(sayap|spoiler)/i.test(p.label)&&p.pos[2]<0))
      if(!wing) continue
      for(const p of parts.filter(p=>/^(tiang|penyangga) (spoiler|sayap)/i.test(p.label)&&flat(p)&&p.diy==='Cube')){
        const [x,,z]=p.pos
        if(z<end||z>start||Math.abs(x)>halfExtents(wedge)[0]||Math.abs(z-wing.pos[2])>halfExtents(wing)[2]) continue
        const lower=floor+rise*(z-end)/span-.012,upper=edge(wing,1,-1)+.004
        if(upper-lower<.05)continue
        const [w,,d]=physicalSize(p)
        changes.set(p,fit(p,[x,(upper+lower)/2,z],[w,upper-lower,d]))
      }
    }
  }
  if((!changes.size&&!shell.length)||parts.length-replace.size+shell.length>300)return parts
  return validateParts(parts.flatMap(p=>replace.has(p)?(p===roof?shell:[]):[changes.get(p)??p]))
}