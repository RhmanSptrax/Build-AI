import {houseDetails} from './house-details.js'
import {contacts, corrected} from "./geometry.js"
import {closeGroups} from "./contact-fit.js"
import { halfExtents, physicalSize, diyScale } from '../lib/recipe.js'
import { solveJoint } from '../lib/joints.js'

const half=(p,k)=>halfExtents(p)[k]
const flat=p=>p.diy==='Cube' && p.rot.every(v=>!v)
const round=n=>+n.toFixed(6)
const move=(p,k,x)=>{p.pos[k]=round(x)}
function resize(p,k,length){
  const size=physicalSize(p)
  size[k]=length
  p.scale=diyScale(p.diy,size)
}

// A gable expanded on a fascia or a transverse ridge inherits its tiny
// depth. Recover complete command groups on the uppermost ceiling.
function seatRoof(parts,slab){
  const groups=[]
  for(let i=0;i+4<parts.length;i++){
    const group=parts.slice(i,i+5)
    if(group.map(p=>p.label).join('|')!=='Atap kiri|Atap kanan|Dinding segitiga depan|Dinding segitiga belakang|Balok bubungan')continue
    if(group.some(p=>p.joint||p.nodeKey)||half(group[0],2)>=half(slab,2)*.6)continue
    groups.push(group)
  }
  if(!groups.length)return parts
  const top=groups.sort((a,b)=>b[0].pos[1]-a[0].pos[1])[0]
  if(top[0].pos[1]<slab.pos[1])return parts
  const angle=Math.abs(top[0].rot[2]), thickness=physicalSize(top[0])[1]
  const overhang=Math.min(1,Math.max(.35,half(slab,0)*.12))
  const fitted=['left','right','front','back','ridge'].map((roof,i)=>
    solveJoint(slab,{...top[i],joint:{parent:'slab',roof,angle,overhang,thickness}}))
  if(fitted.some(p=>!p))return parts
  fitted.forEach(({joint,...p},i)=>Object.assign(top[i],p))
  const redundant=new Set(groups.slice(1).flat())
  for(const p of parts){
    if(flat(p)&&/^(balok )?bubungan/i.test(p.label)&&half(p,0)>=half(slab,0)*.9&&
       half(p,2)<.25 && groups.some(g=>g[0].step===p.step))redundant.add(p)
  }
  return parts.filter(p=>!redundant.has(p))
}

// Infer the outside plane independently per floor. Move all inset
// fixtures with their wall, including frames without a direction label.
function alignFront(parts){
  for(const back of parts.filter(p=>flat(p)&&/dinding.*belakang/i.test(p.label))){
    const row=parts.filter(p=>flat(p)&&/^dinding/i.test(p.label)&&Math.abs(p.pos[1]-back.pos[1])<.1)
    const sides=row.filter(p=>half(p,0)<.25&&half(p,2)>1&&!/partisi/i.test(p.label))
    const faces=row.filter(p=>/depan/i.test(p.label)&&half(p,2)<.25)
    if(sides.length!==2||faces.length!==2||Math.abs(faces[0].pos[2]-faces[1].pos[2])>.05)continue
    const z=sides[0].pos[2]*2-back.pos[2], old=faces[0].pos[2]
    if(Math.abs(old-sides[0].pos[2])>half(sides[0],2)*.2||z-old<1)continue
    const fixtures=parts.filter(p=>Math.abs(p.pos[2]-old)<.4&&Math.abs(p.pos[1]-back.pos[1])<half(back,1)&&
      Math.abs(p.pos[0]-back.pos[0])<half(back,0)&&half(p,2)<.25&&
      /pintu|kaca|kusen|palang|ambang|pembagi|lampu dinding depan|papan nama|panel kayu fasad/i.test(p.label))
    const frame=fixtures.find(p=>/kusen pintu/i.test(p.label))
    if(!frame)continue
    const leaves=fixtures.filter(p=>/^(daun )?pintu/i.test(p.label))
    const dy=leaves.length?frame.pos[1]-leaves[0].pos[1]:0
    for(const p of [...leaves,...fixtures.filter(p=>!leaves.includes(p))]){
      move(p,2,z+p.pos[2]-old)
      if(/kaca pintu balkon/i.test(p.label)&&leaves.length){
        const leaf=leaves[0]
        move(p,2,leaf.pos[2]+half(leaf,2)+half(p,2)-.002)
      }
      if(Math.abs(dy)>.3 && /pintu/i.test(p.label)&&p!==frame)move(p,1,p.pos[1]+dy)
    }
    for(const p of faces){
      const sign=Math.sign(p.pos[0]-back.pos[0])
      const span=half(back,0)-half(frame,0)
      if(span<=0)continue
      move(p,2,z)
      move(p,0,back.pos[0]+sign*(half(frame,0)+span/2))
      resize(p,0,span)
    }
    // Fill the lintel and sill behind the door surround.
    resize(frame,1,2*half(back,1))
    move(frame,1,back.pos[1])
    for(const p of parts.filter(p=>/tiang teras/i.test(p.label)&&Math.abs(p.pos[2]-z)<.4)){
      move(p,2,z+.7)
      if(Math.abs(p.pos[0]-back.pos[0])<.2)move(p,0,back.pos[0]+half(frame,0)+.16)
    }
  }
}

export function repairShell(input,brief){
  if(!/rumah|house|villa|bangunan|gedung/i.test(brief)||/terbuka|tanpa atap|melayang|terpisah|exploded|multi.gable/i.test(brief)||
    input.some(p=>p.locked||p.module||p.joint||p.nodeKey||p.copyOf)||input.length>300)return input
  let parts=input.map(p=>({...p,pos:[...p.pos]}))
  const slab=parts.filter(p=>flat(p)&&/plafon|ceiling|dak atap/i.test(p.label)&&half(p,0)>1&&half(p,2)>1&&!/partisi/i.test(p.label))
    .sort((a,b)=>b.pos[1]-a.pos[1])[0]
  if(slab)parts=seatRoof(parts,slab)
  alignFront(parts)
  parts=orientWedges(parts)
  // Side cladding must fit the clear bay between window frames.
  for(const panel of parts.filter(p=>flat(p)&&/panel kayu samping/i.test(p.label))){
    const panes=parts.filter(p=>/^kaca jendela/i.test(p.label)&&Math.abs(p.pos[0]-panel.pos[0])<.25&&Math.abs(p.pos[1]-panel.pos[1])<half(panel,1)).sort((a,b)=>a.pos[2]-b.pos[2])
    if(panes.length!==2)continue
    const lo=panes[0].pos[2]+half(panes[0],2)+.18, hi=panes[1].pos[2]-half(panes[1],2)-.18
    if(hi-lo>.2&&hi-lo<2*half(panel,2)){
      move(panel,2,(lo+hi)/2)
      resize(panel,2,hi-lo)
      move(panel,0,panes[0].pos[0]-Math.sign(panel.pos[0])*(half(panes[0],0)-half(panel,0)))
    }
  }
  const deck=parts.find(p=>flat(p)&&/lantai teras/i.test(p.label))
  if(deck){
    for(const pot of parts.filter(p=>/^pot\b/i.test(p.label)&&Math.abs(p.pos[2]-deck.pos[2])<half(deck,2))){
      const dx=Math.abs(pot.pos[0]-deck.pos[0])+half(pot,0)-half(deck,0)
      if(dx<=0||dx>1.5)continue
      resize(deck,0,2*(half(deck,0)+dx+.15))
      const dy=deck.pos[1]+half(deck,1)+half(pot,1)-pot.pos[1]
      for(const p of parts)if(p===pot||(/tanaman|daun|bonsai/i.test(p.label)&&Math.hypot(p.pos[0]-pot.pos[0],p.pos[2]-pot.pos[2])<.1))move(p,1,p.pos[1]+dy)
    }
  }
  alignPorch(parts)
  parts=houseDetails(parts,brief).parts
  const fitted=finishShell(parts)
  if(/jepang|japan|shoji/i.test(brief)&&!/simpel|simple|sederhana|tanpa kisi/i.test(brief))addLattice(fitted)
  return fitted
}

// Wedge slopes along local X. Preserve the world footprint while turning
// the high edges towards the ridge, never flipping a slope upside down.
function orientWedges(parts){
  const slopes=parts.filter(p=>p.diy==='Wedge'&&/^atap (depan|belakang)$/i.test(p.label))
  if(slopes.length!==2||slopes.every(p=>Math.abs(p.rot[1])===90))return parts
  for(const p of [...slopes,...parts.filter(p=>p.diy==='Wedge'&&/^atap teras$/i.test(p.label))]){
    const [x,y,z]=halfExtents(p)
    p.scale=diyScale(p.diy,[2*z,2*y,2*x])
    p.rot=[0,/belakang/i.test(p.label)?90:-90,0]
  }
  return parts
}

function finishShell(parts){
  // Collapse duplicate fascia emitted across continuation boundaries.
  const trim=new Map()
  for(const p of parts.filter(p=>flat(p)&&/^list? atap (depan|belakang)$/i.test(p.label))){
    const key=p.label.toLowerCase().replace('list ','lis ')
    const prior=trim.get(key)
    if(prior&&Math.hypot(...p.pos.map((n,k)=>n-prior.pos[k]))<.05){
      const shorter=half(p,0)>half(prior,0)?prior:p
      parts=parts.filter(q=>q!==shorter)
      if(shorter===p)continue
    }
    trim.set(key,p)
  }
  parts=parts.map((p,i)=>({...p,id:i+1}))
  for(const vent of parts.filter(p=>/ventilasi/i.test(p.label))){
    const k=half(vent,0)<half(vent,2)?0:2
    const wall=parts.find(p=>flat(p)&&/^dinding/i.test(p.label)&&half(p,k)<.3&&
      p.pos.every((v,j)=>Math.abs(vent.pos[j]-v)+half(vent,j)<=half(p,j)))
    if(wall)move(vent,k,wall.pos[k]+Math.sign(wall.pos[k])*(half(wall,k)+half(vent,k)-.002))
  }
  for(let i=0;i<3;i++){
    const graph=contacts(parts,.00025)
    const rooted=new Set(graph.connected)
    for(const j of rooted)for(const k of graph.links[j])rooted.add(k)
    if(rooted.size===parts.length)break
    if(i===0)seatFixtures(parts,rooted)
    const changes=closeGroups(parts,graph,rooted,.35)
    if(!changes.length)break
    const next=corrected(parts,changes)
    if(next===parts)break
    parts=next
  }
  return parts
}

function seatFixtures(parts,rooted){
  for(const p of parts){
    if(rooted.has(p.id-1))continue
    if(/partisi/i.test(p.label)){
      const floor=parts.find(q=>flat(q)&&/lantai/i.test(q.label)&&
        [0,2].every(k=>Math.abs(p.pos[k]-q.pos[k])<half(q,k))&&
        Math.abs(p.pos[1]-half(p,1)-q.pos[1]-half(q,1))<.3)
      if(!floor)continue
      const gap=p.pos[1]-half(p,1)-floor.pos[1]-half(floor,1)
      resize(p,1,half(p,1)*2+gap)
      move(p,1,p.pos[1]-gap/2)
    }else if(/lampu teras|papan nama/i.test(p.label)){
      const post=parts.filter(q=>/^tiang/i.test(q.label)&&rooted.has(q.id-1)&&
        Math.abs(q.pos[1]-p.pos[1])<half(q,1)&&Math.hypot(q.pos[0]-p.pos[0],q.pos[2]-p.pos[2])<.6)
        .sort((a,b)=>Math.abs(a.pos[0]-p.pos[0])-Math.abs(b.pos[0]-p.pos[0]))[0]
      if(!post)continue
      move(p,0,post.pos[0])
      move(p,2,post.pos[2]+half(post,2)+half(p,2)-.005)
    }else if(/^lis atap teras/i.test(p.label)){
      const roof=parts.find(q=>/^atap teras$/i.test(q.label)&&q.diy==='Wedge'&&q.rot[1]===-90)
      if(roof&&Math.abs(p.pos[2]-roof.pos[2]-half(roof,2))<.2){
        move(p,2,roof.pos[2]+half(roof,2)-half(p,2))
        move(p,1,roof.pos[1]-half(roof,1))
      }
    }
  }
}

function alignPorch(parts){
  const rail=parts.find(p=>flat(p)&&/^pagar balkon atas$/i.test(p.label))
  const posts=parts.filter(p=>flat(p)&&/^tiang pagar balkon/i.test(p.label))
  if(rail&&posts.length>=2&&posts.every(p=>Math.abs(p.pos[2]-rail.pos[2])<.1)){
    move(rail,1,posts[0].pos[1]+half(posts[0],1)+half(rail,1)-.002)
    move(rail,2,posts[0].pos[2])
  }
  const canopy=parts.find(p=>p.diy==='Wedge'&&/^atap teras$/i.test(p.label)&&p.rot[1]===-90)
  if(canopy){
    for(const p of parts.filter(q=>flat(q)&&/^tiang gandeng/i.test(q.label))){
      const edge=half(canopy,0)-half(p,0)-.05
      if(Math.abs(p.pos[0]-canopy.pos[0])-edge>.9||edge<=0)continue
      const top=canopy.pos[1]-half(canopy,1),bottom=p.pos[1]-half(p,1)
      if(top<=bottom)continue
      move(p,0,canopy.pos[0]+Math.sign(p.pos[0]-canopy.pos[0])*edge)
      resize(p,1,top-bottom)
      move(p,1,(top+bottom)/2)
    }
  }
  const trim=parts.find(p=>flat(p)&&/^panel kayu fasad$/i.test(p.label))
  if(trim){
    const pane=parts.find(p=>/^kaca jendela depan/i.test(p.label)&&
      p.pos.every((v,k)=>Math.abs(v-trim.pos[k])<half(p,k)+half(trim,k)))
    if(pane){
      const side=Math.sign(trim.pos[0]-pane.pos[0])
      resize(trim,0,.2)
      move(trim,0,pane.pos[0]+side*(half(pane,0)+.34))
      move(trim,2,pane.pos[2])
    }
  }
}

function addLattice(parts){
  if(parts.some(p=>/^Bilah shoji/i.test(p.label)))return
  const bars=[]
  function bar(name,pos,scale){
    const {step,stepName}=parts.at(-1)
    bars.push({diy:'Cube',label:name,pos:pos.map(round),rot:[0,0,0],scale:scale.map(round),color:'#3c3c3c',
      texture:'No texture',textureSlug:'no-texture',step,stepName})
  }
  for(const p of parts.filter(p=>/^kaca pintu/i.test(p.label)&&half(p,2)<.05&&half(p,0)>=.3&&half(p,1)>.45)){
    const [x,y,z]=p.pos, face=z+half(p,2)+.024
    bar('Bilah shoji tegak '+p.label,[x,y,face],[.05,half(p,1)*2,.05])
    for(const t of [-.5,0,.5])bar('Bilah shoji lintang '+p.label,[x,y+half(p,1)*t,face],[half(p,0)*2,.05,.05])
  }
  const rail=parts.find(p=>flat(p)&&/^pagar balkon atas$/i.test(p.label))
  const deck=parts.find(p=>flat(p)&&/^balkon depan$/i.test(p.label))
  if(rail&&deck&&Math.abs(rail.pos[2]-deck.pos[2])<=half(deck,2)){
    const bottom=deck.pos[1]+half(deck,1),top=rail.pos[1]-half(rail,1)
    if(top-bottom>.3&&top-bottom<1.5)for(let i=-7;i<=7;i++){
      if(i)bar('Bilah shoji pagar balkon',[rail.pos[0]+half(rail,0)*i/8,(top+bottom)/2,rail.pos[2]],[.05,top-bottom,.05])
    }
  }
  if(parts.length+bars.length<=300)for(const p of bars)parts.push({...p,id:parts.length+1})
}
