import {halfExtents,physicalSize,diyScale} from '../lib/recipe.js'

const round=n=>+n.toFixed(6)
const half=(p,k)=>halfExtents(p)[k]
const edge=(p,k,s=1)=>p.pos[k]+s*half(p,k)
const box=p=>p.diy==='Cube'&&p.rot.every(v=>!v)
const near=(a,b,t=.001)=>Math.abs(a-b)<t
const shift=(p,k,x)=>{p.pos[k]=round(x)}
function span(p,k,a,b){
  const size=physicalSize(p)
  size[k]=b-a
  p.scale=diyScale(p.diy,size)
  shift(p,k,(a+b)/2)
}

// The inspector and fitter use the same geometric constraints. Never infer
// a correction from the part number, which changes after a continuation.
export function houseDetails(input,brief=''){
  const issues=[]
  if(input.length>300||!input.length||input.some(p=>p.module)||/exploded|terpisah sengaja/i.test(brief))
    return {parts:input,issues}
  const parts=input.map(p=>({...p,pos:[...p.pos]}))
  const remove=new Set(), additions=[]
  const flag=(p,reason)=>issues.push({id:p.id,reason})
  const add=(p,label,pos,size,color=p.color)=>{
    additions.push({diy:'Cube',label,pos:pos.map(round),scale:size.map(round),rot:[0,0,0],
      color,texture:'No texture',textureSlug:'no-texture',step:p.step,stepName:p.stepName})
  }

  const panes=parts.filter(p=>box(p)&&/^kaca jendela/i.test(p.label))
  const bars=parts.filter(p=>box(p)&&/^(pembagi lintang|palang horizontal)/i.test(p.label))
  for(const pane of panes){
    const u=half(pane,0)>half(pane,2)?0:2,n=2-u
    const matches=bars.filter(p=>near(p.pos[n],pane.pos[n],.12)&&near(p.pos[u],pane.pos[u],.05)&&
      near(half(p,u),half(pane,u),.06)&&Math.abs(p.pos[1]-pane.pos[1])<half(pane,1))
    if(matches.length!==1||near(matches[0].pos[1],pane.pos[1])||/transom|pembagi (atas|bawah)|asimetris/i.test(brief))continue
    flag(matches[0],'Pembagi lintang di luar pusat kaca')
    shift(matches[0],1,pane.pos[1])
  }

  const slopes=parts.filter(p=>/^(atap|genteng) (kiri|kanan)$/i.test(p.label)&&
    !p.rot[0]&&!p.rot[1]&&Math.abs(p.rot[2])>=8&&Math.abs(p.rot[2])<75)
  if(slopes.length===2&&slopes[0].rot[2]*slopes[1].rot[2]<0){
    const ridges=parts.filter(p=>/^(balok )?(bubungan|ridge|nok atap)( atap)?$/i.test(p.label))
    const ridge=ridges.find(p=>half(p,2)>1&&half(p,0)<.2&&slopes.every(s=>p.pos[1]>s.pos[1]))
    if(ridge)for(const p of ridges){
      if(half(p,0)>1&&half(p,2)<.2&&near(p.pos[0],ridge.pos[0],.1)&&near(p.pos[2],ridge.pos[2],.1)&&
        slopes.every(s=>p.pos[1]>edge(s,1,-1)&&p.pos[1]<edge(s,1))){
        flag(p,'Bubungan ganda melintang menembus genteng')
        remove.add(p)
      }
    }
    // Intersect the soffit top with the underside of each pitched panel.
    for(const p of parts.filter(p=>box(p)&&/^soffit/i.test(p.label))){
      const limits=slopes.map(s=>{
        const a=s.rot[2]*Math.PI/180
        return s.pos[0]+(edge(p,1)+physicalSize(s)[1]/(2*Math.cos(a))-s.pos[1])/Math.tan(a)
      }).sort((a,b)=>a-b)
      const [lo,hi]=limits
      if(slopes.some(s=>!near(s.pos[2],p.pos[2],half(s,2))||edge(p,1)<edge(s,1,-1)||edge(p,1)>s.pos[1])||
        hi-lo<1||lo>p.pos[0]||hi<p.pos[0])continue
      if(edge(p,0,-1)<lo-.01||edge(p,0)>hi+.01){
        flag(p,'Soffit menembus bidang genteng')
        span(p,0,lo-.002,hi+.002)
      }
    }
  }

  const decks=parts.filter(p=>box(p)&&/^(pelat balkon|lantai balkon|balkon depan)$/i.test(p.label))
  const deck=decks.length===1?decks[0]:null
  const rail=parts.find(p=>box(p)&&/^pagar balkon atas$/i.test(p.label))
  if(deck&&rail&&rail.pos[2]>deck.pos[2]&&near(rail.pos[0],deck.pos[0],.1)&&
    near(rail.pos[2],edge(deck,2),.2)&&rail.pos[1]-edge(deck,1)>.5){
    const floor=edge(deck,1), top=edge(rail,1,-1), front=edge(deck,2)-half(rail,2)
    const windows=panes.filter(p=>p.pos[1]>floor&&p.pos[1]<top+1&&near(p.pos[2],deck.pos[2],half(deck,2))&&half(p,2)<.1)
    const back=Math.max(edge(deck,2,-1),...windows.map(p=>edge(p,2)+.16))
    if(front-back>.25&&windows.length){
      // Where both returns run into glazing, use the clear central bay.
      // Full-width balconies explicitly requested by the user retain their span.
      const cx=deck.pos[0]
      const left=windows.find(q=>q.pos[0]<cx),right=windows.find(q=>q.pos[0]>cx)
      const room=left&&right?Math.min(cx-edge(left,0),edge(right,0,-1)-cx)-.16:0
      const sides=parts.filter(p=>box(p)&&/^pagar balkon (kiri|kanan)$/i.test(p.label))
      const collision=sides.length===2&&sides.every(p=>windows.some(w=>near(w.pos[0],p.pos[0],half(w,0))))
      if(collision&&room>=1&&room<half(deck,0)&&!/lebar penuh|sepanjang fasad|full.width|balkon lebar/i.test(brief)){
        flag(deck,'Ujung balkon menghalangi jendela')
        for(const p of [deck,rail,...parts.filter(q=>box(q)&&/^balok balkon bawah$/i.test(q.label))])
          span(p,0,cx-room,cx+room)
        for(const p of parts.filter(q=>/^tiang balkon (kiri|kanan)$/i.test(q.label)))
          shift(p,0,cx+Math.sign(p.pos[0]-cx)*(room-.12))
      }
      const wall=parts.find(p=>box(p)&&/^dinding.*depan/i.test(p.label)&&
        near(p.pos[0],cx,.1)&&near(p.pos[2],deck.pos[2],half(deck,2))&&
        edge(p,1)>floor+1.5&&near(edge(p,1,-1),floor,.1))
      if(wall&&room>=1&&!parts.some(p=>/pintu/i.test(p.label)&&p.pos[1]>floor&&
          near(p.pos[2],wall.pos[2],.4))&&!/tanpa pintu|balkon dekoratif/i.test(brief)){
        flag(deck,'Balkon tanpa akses di antara jendela')
        const z=edge(wall,2),h=Math.min(2.1,edge(wall,1)-floor-.08)
        add(deck,'Kusen pintu geser balkon',[cx,floor+h/2,z+.04],[1.64,h,.084],rail.color)
        for(const sign of [-1,1]){
          const name=sign<0?'kiri':'kanan',x=cx+sign*.385
          add(deck,'Pintu balkon '+name,[x,floor+h/2,z+.11],[.74,h-.12,.06],'#ab947a')
          add(deck,'Kaca pintu balkon '+name,[x,floor+h*.55,z+.16],[.6,h*.68,.05],left.color)
        }
        for(const p of parts.filter(q=>/^lampu atas balkon/i.test(q.label)&&near(q.pos[0],cx,.8)))
          shift(p,0,cx+room-.18)
      }
      if(!near(rail.pos[2],front))flag(rail,'Pegangan tidak sejajar dengan tepi pelat')
      shift(rail,2,front)
      for(const p of parts.filter(p=>box(p)&&/^pagar balkon (kiri|kanan)$/i.test(p.label))){
        if(edge(p,2,-1)>=back-.001&&near(edge(p,2),front-half(rail,2))&&near(Math.abs(p.pos[0]-cx)+half(p,0),half(deck,0)))continue
        flag(p,'Pagar samping balkon masuk ke area jendela')
        const x=edge(deck,0,/kiri/i.test(p.label)?-1:1)-Math.sign(p.pos[0]-deck.pos[0])*half(p,0)
        shift(p,0,x)
        span(p,2,back,front-half(rail,2))
        span(p,1,top,edge(rail,1))
        for(const z of [back+.04,front])add(p,'Tiang sudut '+p.label,[x,(floor+top)/2,z],[.08,top-floor,.08])
      }
      const rods=parts.filter(p=>p.rot.every(v=>!v)&&/^batang pagar/i.test(p.label)&&near(p.pos[2],front,.1)&&near(p.pos[1],floor,.95))
        .sort((a,b)=>a.pos[0]-b.pos[0])
      for(const [i,p] of rods.entries()){
        if(collision)shift(p,0,cx+(half(rail,0)-.05)*(2*(i+1)/(rods.length+1)-1))
        if(!near(edge(p,1,-1),floor)||!near(edge(p,1),top)||!near(p.pos[2],front)){
          flag(p,'Batang pagar tidak pas antara lantai dan pegangan')
          span(p,1,floor,top)
          shift(p,2,front)
        }
      }
      for(const p of parts.filter(p=>/^tiang balkon (kiri|kanan)$/i.test(p.label)&&p.pos[1]<floor&&
        near(edge(p,1),edge(deck,1,-1),.1)&&!p.rot.some(Boolean))){
        const below=parts.filter(q=>box(q)&&/lantai|fondasi|teras|batu/i.test(q.label)&&edge(q,1)<p.pos[1]&&
          [0,2].every(k=>Math.abs(q.pos[k]-p.pos[k])<=half(q,k)))
        const base=Math.max(0,...below.map(q=>edge(q,1)))
        if(edge(p,1,-1)>base+.02 || (collision && !near(edge(p,1,-1),base))){
          flag(p,'Kaki tiang balkon menggantung')
          span(p,1,base,edge(deck,1,-1))
        }
      }
    }
  }

  const terrace=parts.find(p=>box(p)&&/^lantai teras$/i.test(p.label))
  const veranda=parts.find(p=>box(p)&&/^lantai engawa$/i.test(p.label))
  if(terrace&&veranda&&near(edge(terrace,1),edge(veranda,1))&&
    veranda.pos[2]>terrace.pos[2]&&near(terrace.pos[0],veranda.pos[0],half(terrace,0)+half(veranda,0))&&
    edge(veranda,2,-1)<edge(terrace,2)-.01&&edge(veranda,2,-1)>terrace.pos[2]){
    flag(terrace,'Lantai teras bertumpuk dengan engawa')
    const seam=edge(veranda,2,-1)
    if(edge(terrace,0)>edge(veranda,0)+.1){
      const x=edge(veranda,0),w=edge(terrace,0)-x,d=edge(terrace,2)-seam
      add(terrace,'Sambungan lantai teras',[x+w/2,terrace.pos[1],seam+d/2],[w,2*half(terrace,1),d])
    }
    span(terrace,2,edge(terrace,2,-1),seam)
  }
  for(const p of parts.filter(p=>box(p)&&/^kotak surat$/i.test(p.label))){
    const base=edge(p,1,-1)
    if(base<.15||base>1.8||parts.some(q=>q!==p&&[0,1,2].every(k=>Math.abs(p.pos[k]-q.pos[k])<=half(p,k)+half(q,k)+.001)&&q.pos[1]<=p.pos[1]))continue
    const ground=Math.max(0,...parts.filter(q=>box(q)&&edge(q,1)<=base&&[0,2].every(k=>near(p.pos[k],q.pos[k],half(q,k)))).map(q=>edge(q,1)))
    if(base-ground<.05)continue
    flag(p,'Kotak surat tidak memiliki penopang')
    add(p,'Tiang kotak surat',[p.pos[0],(base+ground)/2,p.pos[2]],[.1,base-ground,.1])
  }

  for(const p of parts.filter(q=>box(q)&&/^(pagar samping|gerbang samping)/i.test(q.label))){
    const bottom=edge(p,1,-1)
    if(bottom>.01&&bottom<.6&&!parts.some(q=>q!==p&&near(edge(q,1),bottom,.02)&&
      [0,2].every(k=>near(q.pos[k],p.pos[k],half(q,k)+half(p,k))))){
      flag(p,'Dasar pagar tidak bertumpu')
      span(p,1,0,edge(p,1))
    }
  }
  if(!issues.length||parts.length-remove.size+additions.length>300)return {parts:input,issues}
  const output=parts.filter(p=>!remove.has(p))
  for(const p of additions){
    const i=output.findIndex(q=>q.step>p.step)
    output.splice(i<0?output.length:i,0,p)
  }
  return {parts:output.map((p,i)=>({...p,id:i+1})),issues}
}
