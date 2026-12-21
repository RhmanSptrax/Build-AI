import {halfExtents,physicalSize,diyScale} from '../lib/recipe.js'

// Place trim in the local frame of the actual support, including pitched panels.
export function fitVehicleSurfaces(parts,brief){
  if (/\b(motor|motorcycle)\b/i.test(brief)) return fitBike(parts,brief)
  if(!/\b(mobil|car|coupe|sedan|truk|truck)\b/i.test(brief) ||
    /exploded|terpisah|asimetris|melayang|offset|garasi|koleksi/i.test(brief) ||
    parts.some(p=>p.locked||p.module))return parts
  const wheels=parts.filter(p=>/^(ban|tyre|tire|roda)\b/i.test(p.label)&&
    p.diy==='Cylinder' && Math.abs(Math.abs(p.rot[2])-90)<.01)
  if(wheels.length!==4 || wheels.filter(p=>p.pos[0]>0).length!==2)return parts
  const find=re=>parts.find(p=>re.test(p.label))
  const hood=find(/^kap (depan|mesin)|^hood/i)
  const deck=find(/^bagasi atas|^rear deck/i)
  const wing=find(/^sayap belakang|^rear wing/i)
  let changed=false
  const result=parts.map(p=>{
    const [x,y,z]=p.pos,side=Math.sign(x),h=halfExtents(p)
    const move=(pos,rot=p.rot)=>{
      if(pos.some((v,i)=>!Number.isFinite(v)||Math.abs(v-p.pos[i])>.2))return p
      if(pos.every((v,i)=>Math.abs(v-p.pos[i])<1e-6)&&rot.every((v,i)=>v===p.rot[i]))return p
      changed=true
      return {...p,pos:pos.map(v=>+v.toFixed(6)),rot}
    }
    // A sideways wedge cannot support both edges of a full-width deck.
    // Fill the span up to the lower edge of the lid and inside the fascia.
    if(p.diy==='Wedge'&&/^((hidung|moncong) depan|bagasi belakang)/i.test(p.label)&&
       Math.abs(x)<.001&&h[0]>h[2]*1.5&&p.rot.every(v=>v%180===0)){
      const cover=z>0?hood:deck
      const fascia=find(z>0?/^muka depan/i:/^muka belakang/i)
      if(cover&&fascia&&Math.abs(fascia.pos[2]-z)<h[2]+.1){
        const end=Math.abs(fascia.pos[2])-halfExtents(fascia)[2]+.008
        const start=Math.abs(z)-h[2]
        const bottom=y-h[1]
        const top=Math.min(cover.pos[1],fascia.pos[1]+halfExtents(fascia)[1])
        if(end>start&&top>bottom&&Math.abs(top-y-h[1])<.15){
          changed=true
          return {...p,diy:'Cube',rot:[0,0,0],pos:[x,(top+bottom)/2,Math.sign(z)*(start+end)/2],
            scale:diyScale('Cube',[2*h[0],top-bottom,end-start])}
        }
      }
    }
    if(/^(pelek|velg|rim)\b/i.test(p.label)&&p.diy==='Cylinder'){
      const w=wheels.find(q=>Math.abs(q.pos[0]-x)<.15&&Math.hypot(q.pos[1]-y,q.pos[2]-z)<.015)
      if(w&&physicalSize(p)[0]<physicalSize(w)[0]){
        const face=Math.abs(w.pos[0])+halfExtents(w)[0]
        if(Math.abs(x)+physicalSize(p)[1]/2<=face)
          {
            const [diameter,depth,height]=physicalSize(p)
            const thickness=Math.min(depth,diameter*.045)
            const rim=move([side*(face+thickness*.28),w.pos[1],w.pos[2]],w.rot)
            if(rim!==p)return {...rim,scale:diyScale(p.diy,[diameter,thickness,height])}
          }
      }
    }
    if(/^panel belakang/i.test(p.label)){
      const rear=find(/^muka belakang/i)
      if(rear&&Math.abs(rear.pos[2]-halfExtents(rear)[2]-z+h[2])<.0001)
        return move([x,y,z+.003])
    }
    const panel=/^(strip balap kap|ventilasi kap|bilah ventilasi kap)/i.test(p.label)?hood:
      /^strip balap bagasi/i.test(p.label)?deck:/^flap atas sayap/i.test(p.label)?wing:null
    if(panel&&!panel.rot[1]&&!panel.rot[2]&&Math.abs(panel.rot[0])<35&&
       Math.abs(x-panel.pos[0])<=halfExtents(panel)[0]&&Math.abs(z-panel.pos[2])<=halfExtents(panel)[2]){
      const angle=panel.rot[0]*Math.PI/180
      const height=physicalSize(panel)[1]/2+physicalSize(p)[1]/2-.002
      return move([x,panel.pos[1]+height/Math.cos(angle)-(z-panel.pos[2])*Math.tan(angle),z],panel.rot)
    }
    if(/^(lampu (depan|belakang|mundur)|plat (depan|belakang))/i.test(p.label)){
      const dir=Math.sign(z)
      const supports=parts.filter(q=>/^(muka |panel belakang|grille|bumper)/i.test(q.label)
        &&Math.sign(q.pos[2])===dir&&Math.abs(q.pos[2]-z)<.5&&
        Math.abs(x-q.pos[0])<halfExtents(q)[0]+h[0]&&Math.abs(y-q.pos[1])<halfExtents(q)[1]+h[1])
      if(supports.length){
        const face=Math.max(...supports.map(q=>dir*q.pos[2]+halfExtents(q)[2]))
        return move([x,y,dir*(face+h[2]*.4)])
      }
    }
    if(/^(kaca )?spion\b/i.test(p.label)){
      const f=parts.find(q=>/^spa[tk]bor/i.test(q.label)&&Math.abs(q.pos[0]-x)<.16&&Math.abs(q.pos[2]-z)<halfExtents(q)[2]+.01)
      if(f){
        const glass=/^kaca/i.test(p.label)
        const frame=glass?parts.find(q=>/^spion/i.test(q.label)&&Math.abs(x-q.pos[0])<.05):p
        if(frame){
          const fh=halfExtents(frame)
          return move([x,f.pos[1]+halfExtents(f)[1]+fh[1]-.018,
            frame.pos[2]-(glass?fh[2]:0)])
        }
      }
    }
    return p
  })
  return changed?result:parts
}

function fitBike(parts,brief){
  if(/terpisah|exploded|asimetris|offset|koleksi/i.test(brief)||parts.some(p=>p.locked||p.module))return parts
  const front=parts.find(p=>/^(ban|roda) depan/i.test(p.label))
  const engine=parts.find(p=>/^blok mesin/i.test(p.label))
  const seat=parts.find(p=>/^jok$/i.test(p.label))
  const tail=parts.find(p=>/^ekor belakang/i.test(p.label))
  if(!front||!engine||Math.abs(front.pos[0])>.001||parts.filter(p=>/^(ban|roda) (depan|belakang)/i.test(p.label)).length!==2)return parts
  let changed=false
  const result=parts.map(p=>{
    const [x,y,z]=p.pos
    const h=halfExtents(p)
    if(/^(garpu depan|fairing samping)/i.test(p.label)){
      const fork=/^garpu/i.test(p.label)
      const support=fork?front:engine
      const distance=halfExtents(support)[0]+h[0]
      const gap=Math.abs(x-support.pos[0])-distance
      if(gap>0&&gap<.06&&Math.abs(z-support.pos[2])<halfExtents(support)[2]){
        changed=true
        return {...p,pos:[support.pos[0]+Math.sign(x-support.pos[0])*(distance-.004),y,z]}
      }
    }
    if(p===seat&&tail&&seat.diy==='Cube'&&seat.rot.every(v=>!v)&&tail.pos[2]<z){
      const gap=z-h[2]-tail.pos[2]-halfExtents(tail)[2]
      if(gap>0&&gap<.15){
        const size=physicalSize(p)
        size[2]+=gap+.012
        changed=true
        return {...p,pos:[x,y,z-(gap+.012)/2],scale:diyScale(p.diy,size)}
      }
    }
    return p
  })
  return changed?result:parts
}
