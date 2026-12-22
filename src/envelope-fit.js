import {halfExtents,physicalSize,diyScale,maxScale} from '../lib/recipe.js'

const h=(p,k)=>halfExtents(p)[k]
const flat=p=>p.diy==='Cube'&&p.rot.every(v=>!v)
const round=v=>+v.toFixed(6)
const xyz=(axis,u,y,v)=>axis===2?[u,y,v]:[v,y,u]
function place(p,pos,size,rot=[0,0,0]){
  Object.assign(p,{pos:pos.map(round),scale:diyScale(p.diy,size),rot})
}

// A contact anywhere on a beam does not prove it covers the seam.
// Infer the ridge from the displacement between the two slopes.
function roof(parts,issues,brief,decorate){
  const slopes=parts.filter(p=>p.diy==='Wedge'&&/atap|roof/i.test(p.label)&&!p.rot[0]&&!p.rot[2])
  if(slopes.length!==2)return
  const [a,b]=slopes
  const delta=k=>Math.abs(a.pos[k]-b.pos[k])
  const v=delta(2)>delta(0)?2:0,u=2-v
  if(delta(v)<1||delta(u)>.15||Math.abs(a.pos[1]-b.pos[1])>.2)return
  const base=parts.filter(p=>flat(p)&&/atap|plafon|ceiling|roof/i.test(p.label)&&
    h(p,v)>1&&h(p,u)>1&&p.pos[1]<a.pos[1]&&
    Math.abs(p.pos[1]+h(p,1)-a.pos[1]+h(a,1))<.35&&
    [0,2].every(k=>Math.abs(p.pos[k]-(a.pos[k]+b.pos[k])/2)<.2))
  if(base.length!==1)return
  const slab=base[0],top=slab.pos[1]+h(slab,1)
  const trim=parts.filter(p=>flat(p)&&/bubungan|nok atap|ridge|penutup celah atap/i.test(p.label)&&
    p.pos[1]>top&&Math.max(h(p,u),h(p,v))>1)
  const ridge=trim.filter(p=>!/celah/i.test(p.label)).sort((p,q)=>p.pos[1]-q.pos[1])
  const yaw=s=>v===2?-90*s:s===1?0:180
  for(const p of slopes){
    const s=Math.sign(p.pos[v]-slab.pos[v])
    if(Math.abs(Math.abs(p.pos[v]-slab.pos[v])-h(p,v))>.025||
      h(p,u)<h(slab,u)-.05||Math.abs(p.pos[v]-slab.pos[v])+h(p,v)<h(slab,v)-.05||
      Math.abs(p.pos[1]-h(p,1)-top)>.025||(p.rot[1]-yaw(s))%360)
      issues.push({id:p.id,reason:'Bidang atap tidak menutup alas hingga garis bubungan'})
  }
  let crest=Math.max(...slopes.map(p=>p.pos[1]+h(p,1)))
  for(const p of ridge){
    if(h(p,u)<h(p,v)||Math.abs(p.pos[v]-slab.pos[v])>.04||Math.abs(p.pos[1]-h(p,1)-crest)>.045)
      issues.push({id:p.id,reason:'Bubungan tidak mengikuti puncak atap'})
    crest=p.pos[1]+h(p,1)
  }
  if(!issues.length)return
  const run=h(slab,v)+.12,span=h(slab,u)*2+.24
  const pitch=Math.max(...slopes.map(p=>h(p,1)/h(p,v)),
    /tradisional|traditional/i.test(brief)&&!/landai|rendah/i.test(brief)?.46:0)
  const rise=run*pitch
  const point=(x,y,z)=>xyz(v,slab.pos[u]+x,top+y,slab.pos[v]+z)
  for(const p of slopes){
    const s=Math.sign(p.pos[v]-slab.pos[v])
    place(p,point(0,rise/2,s*run/2),[run,rise,span],[0,yaw(s),0])
  }
  let y=rise
  for(const p of ridge){
    const width=2*Math.min(h(p,u),h(p,v)),height=h(p,1)*2
    place(p,point(0,y+height/2,0),xyz(v,span,height,width))
    y+=height
  }
  for(const p of trim.filter(p=>!ridge.includes(p))){
    const height=2*h(p,1)
    place(p,point(0,-height/2,Math.sign(p.pos[v]-slab.pos[v])* (run-.055)),xyz(v,span,height,.12))
  }
  if(/simpel|simple|sederhana|polos|tanpa genteng/i.test(brief)||parts.some(p=>/rusuk atap|bilah genteng/i.test(p.label)))return
  const count=Math.min(24,Math.floor(span/.36),Math.floor((300-parts.length)/2))
  if(count<4)return
  for(const p of slopes){
    const s=Math.sign(p.pos[v]-slab.pos[v]),angle=s*Math.atan(pitch)*180/Math.PI
    for(let i=0;i<count;i++)decorate('Rusuk atap',ridge[0]||p,point(((i+.5)/count-.5)*span,rise/2+.012,s*run/2),
      xyz(v,.055,.05,Math.hypot(run,rise)),v===2?[angle,0,0]:[0,0,-angle])
  }
}

// Match each board to its own backing in wall coordinates, then bound
// its width by the next opening instead of stretching across neighbours.
function openings(parts,issues,add){
  for(const wall of parts.filter(p=>flat(p)&&/^(dinding|wall)/i.test(p.label)&&h(p,1)>.6)){
    const v=h(wall,2)<h(wall,0)?2:0,u=2-v
    if(h(wall,v)>.25)continue
    const near=p=>Math.abs(p.pos[v]-wall.pos[v])<h(wall,v)+.25&&
      Math.abs(p.pos[u]-wall.pos[u])<h(wall,u)&&Math.abs(p.pos[1]-wall.pos[1])<h(wall,1)
    const row=[]
    for(const pane of parts.filter(p=>near(p)&&p.diy==='Square board'&&/kaca jendela|kertas sho[u]?ji|window pane/i.test(p.label)&&p.rot.every(x=>x%90===0))){
      const frames=parts.filter(p=>near(p)&&flat(p)&&/kusen|bingkai|frame/i.test(p.label)&&
        Math.abs(p.pos[u]-pane.pos[u])<.08&&Math.abs(p.pos[1]-pane.pos[1])<.12&&h(p,u)>.25&&h(p,1)>.25)
      if(frames.length===1)row.push({pane,frame:frames[0]})
    }
    for(const pair of row){
      const {pane,frame}=pair
      const [w,t,d]=physicalSize(pane)
      const pitch=Math.min(...row.filter(q=>q!==pair&&Math.abs(q.pane.pos[1]-pane.pos[1])<.25)
        .map(q=>Math.abs(q.pane.pos[u]-pane.pos[u])))
      if(pitch<.55||t>.1)continue
      if(h(pane,v)<.06&&h(frame,u)>h(pane,u)&&h(frame,1)>h(pane,1)&&h(frame,u)*2<=pitch+.001)continue
      issues.push({id:pane.id,reason:'Kaca dan bingkai tidak sejajar atau melewati bukaan sebelah'})
      const s=Math.sign(pane.pos[v]-wall.pos[v])||1
      const width=Math.min(v===2?w:d,pitch-.18),height=v===2?d:w
      const point=(dy,depth)=>xyz(v,pane.pos[u],pane.pos[1]+dy,wall.pos[v]+s*(h(wall,v)+depth))
      place(frame,point(0,.038),xyz(v,width+.13,height+.13,.08))
      place(pane,point(0,.076+t/2),v===2?[width,t,height]:[height,t,width],v===2?[90,0,0]:[0,0,90])
      const face=.076+t+.022
      const bars=parts.filter(p=>flat(p)&&near(p)&&/^palang.*shou?ji/i.test(p.label)&&
        Math.abs(p.pos[u]-pane.pos[u])<.1&&Math.abs(p.pos[1]-pane.pos[1])<height/2)
      for(const p of bars)place(p,point(p.pos[1]-pane.pos[1],face),xyz(v,width,.05,.05))
      for(const p of parts.filter(p=>flat(p)&&near(p)&&/^kusen samping.*atas/i.test(p.label)&&
        Math.abs(p.pos[u]-pane.pos[u])<.1&&Math.abs(p.pos[1]-pane.pos[1]-height/2)<.25))
        place(p,point(height/2+.09,.06),xyz(v,width+.19,.09,.13))
      if(!parts.some(p=>near(p)&&/pembagi|palang vertikal/i.test(p.label)&&Math.abs(p.pos[u]-pane.pos[u])<.1)){
        add('Bilah tegak '+pane.label,frame,point(0,face),xyz(v,.05,height,.05))
        add('Bilah lintang '+pane.label,frame,point(0,face+.003),xyz(v,width,.05,.05))
      }
    }
  }
}

export function fitEnvelope(input,brief=''){
  const issues=[]
  if(input.length>300||/terbuka|melayang|terpisah|exploded|multi.gable/i.test(brief)||
    input.some(p=>p.locked||p.module||p.joint||p.nodeKey||p.copyOf))return {parts:input,issues}
  let overflow=false
  const optional=[]
  const parts=input.map(p=>({...p,pos:[...p.pos]}))
  function add(label,source,pos,size,rot=[0,0,0]){
    if(parts.length>=300){overflow=true;return}
    const last=input.at(-1)
    const step=Math.min(12,(last.step||1)+1)
    const stepName=step===last.step?last.stepName:'Penyelarasan dan detail sambungan'
    const p={id:parts.length+1,diy:'Cube',label,color:source.color,texture:'No texture',textureSlug:'no-texture',step,stepName}
    place(p,pos,size,rot)
    parts.push(p)
  }
  // Reserve capacity for structural repairs before adding decorative runs.
  const decorate=(...args)=>optional.push(args)
  roof(parts,issues,brief,decorate)
  ridgeCaps(parts,issues)
  attachments(parts,issues,add)
  approach(parts,issues,add)
  openings(parts,issues,add)
  terraces(parts,issues,add,brief,decorate)
  infill(parts,issues,add)
  if(parts.length+optional.length<=300)for(const args of optional)add(...args)
  // Only lower isolated garden objects with a clear path to the ground.
  for(const p of parts.filter(p=>/^(semak taman|batu hias|garden rock|shrub)\b/i.test(p.label)&&p.pos[1]-h(p,1)>.01)){
    if(parts.some(q=>q!==p&&[0,2].every(k=>Math.abs(q.pos[k]-p.pos[k])<=h(q,k)+h(p,k))&&
      q.pos[1]-h(q,1)<=p.pos[1]+h(p,1)+.01))continue
    issues.push({id:p.id,reason:'Objek taman di atas tanah tanpa alas'})
    p.pos[1]=round(h(p,1))
  }
  // A tiny hidden construction marker is not a physical connector.
  const markers=parts.filter(p=>flat(p)&&/^(kontak_|contact_marker)/i.test(p.label)&&
    Math.max(...p.scale)<=.06&&parts.some(q=>flat(q)&&q!==p&&p.pos.every((x,k)=>Math.abs(q.pos[k]-x)+h(p,k)<h(q,k))))
  for(const p of markers)issues.push({id:p.id,reason:'Penanda kontak tersembunyi di dalam komponen'})
  if(markers.length){
    for(const p of markers)parts.splice(parts.indexOf(p),1)
    parts.forEach((p,i)=>p.id=i+1)
  }
  const valid=parts.every(p=>p.scale.every((x,i)=>x>=.05&&x<=maxScale(p.diy,i)))
  return {parts:valid&&!overflow&&issues.length?parts:input,issues}
}
// Require a deck immediately below the rail and one known post. An
// unsupported end can still pass the ordinary connected-component test.
function terraces(parts,issues,add,brief,decorate){
  for(const deck of parts.filter(p=>flat(p)&&/^(papan|lantai) (teras|engawa|balkon)/i.test(p.label)&&h(p,1)<.2)){
    const floor=deck.pos[1]+h(deck,1)
    for(const rail of parts.filter(p=>flat(p)&&/^pagar (engawa|teras|balkon)/i.test(p.label)&&
        h(p,0)>.4&&h(p,1)<.1&&h(p,2)<.1&&Math.abs(p.pos[2]-deck.pos[2])<=h(deck,2)&&
        Math.abs(p.pos[0]-deck.pos[0])+h(p,0)<=h(deck,0)+.01)){
      const height=rail.pos[1]-h(rail,1)-floor
      if(height<.25||height>1.3)continue
      const ends=[-1,1].map(s=>rail.pos[0]+s*h(rail,0))
      const supports=ends.map(x=>parts.find(p=>p!==rail&&Math.abs(p.pos[0]-x)<=h(p,0)+.01&&
        Math.abs(p.pos[2]-rail.pos[2])<=h(p,2)+.01&&p.pos[1]-h(p,1)<=floor+.03&&
        p.pos[1]+h(p,1)>=floor+height-.01))
      if(supports.filter(Boolean).length!==1||!flat(supports.find(Boolean)))continue
      const post=supports.find(Boolean)
      if(h(post,0)>.12||h(post,2)>.12)continue
      issues.push({id:rail.id,reason:'Ujung pagar tidak bertumpu pada tiang'})
      const x=ends[supports.findIndex(p=>!p)]
      add('Tiang ujung '+rail.label,post,[x,floor+height/2,rail.pos[2]],[2*h(post,0),height,2*h(post,2)])
      if(/simpel|simple|sederhana/i.test(brief))continue
      const count=Math.ceil(2*h(rail,0)/.32)
      if(parts.length+count-1<=300)for(let i=1;i<count;i++)
        decorate('Jeruji '+rail.label,post,[ends[0]+i*(ends[1]-ends[0])/count,floor+height/2,rail.pos[2]],[.055,height,.055])
    }
    const steps=parts.filter(p=>/^tangga depan/i.test(p.label)&&p.rot.every(x=>!x))
    if(steps.length!==1||deck.pos[2]<=0)continue
    const step=steps[0],edge=deck.pos[2]+h(deck,2)
    if(Math.abs(step.pos[2]-deck.pos[2])>h(deck,2)||step.pos[1]+h(step,1)>floor-h(deck,1)*2||
       Math.abs(step.pos[0]-deck.pos[0])+h(step,0)>h(deck,0))continue
    issues.push({id:step.id,reason:'Anak tangga tersembunyi di bawah teras'})
    const depth=h(step,2)*2,rise=floor/3
    place(step,[step.pos[0],rise/2,edge+depth],[2*h(step,0),rise,depth])
    add('Anak tangga atas',step,[step.pos[0],rise,edge+depth/4],[2*h(step,0),2*rise,depth/2])
  }
}

// Close a split wall only when its lintel exactly spans the gap and
// a single door with two jambs identifies the clear opening.
function infill(parts,issues,add){
  const faces=parts.filter(p=>flat(p)&&/^dinding depan/i.test(p.label)&&h(p,2)<.25)
  for(const lintel of faces.filter(p=>/atas/i.test(p.label))){
    const sides=[-1,1].map(s=>faces.find(p=>p!==lintel&&Math.abs(p.pos[2]-lintel.pos[2])<.01&&
      Math.abs(p.pos[0]-s*h(p,0)-lintel.pos[0]-s*h(lintel,0))<.01&&h(p,1)>h(lintel,1)))
    if(!sides.every(Boolean))continue
    const inside=p=>Math.abs(p.pos[2]-lintel.pos[2])<.3&&Math.abs(p.pos[0]-lintel.pos[0])<h(lintel,0)&&
      Math.abs(p.pos[1]-sides[0].pos[1])<h(sides[0],1)
    const jambs=parts.filter(p=>inside(p)&&/^kusen pintu/i.test(p.label)&&h(p,1)>.6).sort((a,b)=>a.pos[0]-b.pos[0])
    if(jambs.length!==2||parts.filter(p=>inside(p)&&/^pintu/i.test(p.label)).length!==1||
       parts.some(p=>inside(p)&&/jendela/i.test(p.label)))continue
    const bottom=sides[0].pos[1]-h(sides[0],1),top=lintel.pos[1]-h(lintel,1)
    if(top-bottom<1)continue
    for(const [i,s] of [-1,1].entries()){
      const end=lintel.pos[0]+s*h(lintel,0),start=jambs[i].pos[0]+s*h(jambs[i],0)
      if((end-start)*s<.1||parts.some(p=>inside(p)&&/^isian dinding/i.test(p.label)&&
        Math.abs(p.pos[0]-(start+end)/2)<.01&&2*h(p,0)>=Math.abs(end-start)-.01))continue
      issues.push({id:sides[i].id,reason:'Celah dinding antara tiang pintu dan batas bukaan'})
      add('Isian dinding '+sides[i].label,sides[i],[(start+end)/2,(top+bottom)/2,lintel.pos[2]],
        [Math.abs(end-start),top-bottom,2*h(lintel,2)])
    }
    for(const p of parts.filter(p=>flat(p)&&/^tiang (sudut|tengah)/i.test(p.label)&&Math.abs(p.pos[1]-sides[0].pos[1])<.01&&
      Math.abs(p.pos[2]-lintel.pos[2])<.01)){
      p.pos[2]=round(lintel.pos[2]+h(lintel,2))
      const base=parts.find(q=>flat(q)&&/fondasi|pondasi/i.test(q.label)&&
        Math.abs(p.pos[0]-q.pos[0])<=h(q,0)&&Math.abs(p.pos[2]-q.pos[2])<=h(q,2))
      if(!base)continue
      const gap=p.pos[1]-h(p,1)-base.pos[1]-h(base,1)
      if(gap>0&&gap<.2){
        p.pos[1]=round(p.pos[1]-gap/2)
        p.scale=diyScale(p.diy,[2*h(p,0),2*h(p,1)+gap,2*h(p,2)])
      }
    }
  }
}

// For a pitched board pair the peak already exists. Align an accidental
// transverse cap and its two finials as one assembly on the actual ridge.
function ridgeCaps(parts,issues){
  const slopes=parts.filter(p=>/^atap (kiri|kanan)$/i.test(p.label)&&Math.abs(p.rot[2])>5)
  if(slopes.length!==2||slopes[0].rot[2]*slopes[1].rot[2]>=0)return
  const ridge=parts.find(p=>/^balok bubungan$/i.test(p.label)&&h(p,2)>1&&h(p,0)<.2&&
    slopes.every(q=>q.pos[1]<p.pos[1]&&Math.abs(q.pos[2]-p.pos[2])<.1))
  if(!ridge)return
  for(const cap of parts.filter(p=>flat(p)&&/^bubungan/i.test(p.label)&&h(p,0)>1&&h(p,2)<.25&&
    Math.abs(p.pos[0]-ridge.pos[0])<.05&&Math.abs(p.pos[2]-ridge.pos[2])<.05&&p.pos[1]>slopes[0].pos[1]-h(slopes[0],1))){
    issues.push({id:cap.id,reason:'Penutup melintang menembus bidang atap'})
    const [x,y,z]=ridge.pos,level=y+h(ridge,1)+h(cap,1)-.015
    for(const end of parts.filter(q=>q.diy==='Cylinder'&&/^ujung bubungan/i.test(q.label)&&
      Math.abs(q.pos[1]-cap.pos[1])<.1&&Math.abs(Math.abs(q.pos[0]-x)-h(cap,0))<.25)){
      const sign=Math.sign(end.pos[0]-x)
      place(end,[x,level,z+sign*(h(ridge,2)+physicalSize(end)[1]/2-.005)],physicalSize(end),[90,0,0])
    }
    for(const ornament of parts.filter(p=>/^hiasan bubungan/i.test(p.label)&&Math.abs(p.pos[1]-cap.pos[1])<.3&&
      Math.abs(p.pos[0]-x)<.1&&Math.abs(p.pos[2]-z)<.1))
      ornament.pos=[x,round(level+h(cap,1)+h(ornament,1)-.003),z]
    place(cap,[x,level,z],[2*h(cap,2),2*h(cap,1),2*h(ridge,2)])
  }
}

function approach(parts,issues,add){
  const deck=parts.filter(p=>flat(p)&&/^lantai (teras|engawa)/i.test(p.label)&&p.pos[2]>0)
    .sort((p,q)=>q.pos[2]+h(q,2)-p.pos[2]-h(p,2))[0]
  if(!deck)return
  const top=deck.pos[1]+h(deck,1),edge=deck.pos[2]+h(deck,2)
  const steps=parts.filter(p=>flat(p)&&/^tangga masuk/i.test(p.label)).sort((a,b)=>a.pos[2]-b.pos[2])
  if(steps.length>=2&&top>.5&&top<2&&steps.every(p=>Math.abs(p.pos[0]-steps[0].pos[0])<.02&&
    Math.abs(p.pos[0]-deck.pos[0])+h(p,0)<h(deck,0)&&p.pos[2]>edge-.1&&p.pos[2]<edge+2&&p.pos[1]+h(p,1)<top-.25)){
    issues.push({id:steps[0].id,reason:'Deret anak tangga tidak mencapai lantai teras'})
    const n=Math.max(steps.length,Math.ceil(top/.2)-1)
    if(n-steps.length<=300-parts.length){
      let z=edge
      for(let i=0;i<n;i++){
        const p=steps[Math.min(i,steps.length-1)],height=top*(n-i)/(n+1)
        const depth=h(p,2)*2,pos=[p.pos[0],height/2,z+depth/2],size=[2*h(p,0),height,depth]
        if(i<steps.length)place(p,pos,size)
        else add('Anak tangga masuk',p,pos,size)
        z+=depth
      }
    }
  }
  for(const p of parts.filter(p=>flat(p)&&/^pagar (engawa|teras)/i.test(p.label)&&h(p,0)>.4&&h(p,1)<.07&&
    Math.abs(p.pos[2]-edge)<.2&&Math.abs(p.pos[1]-top)<.15&&
    Math.abs(p.pos[0]-deck.pos[0])+h(p,0)<=h(deck,0)+.001)){
    if(parts.some(q=>q!==p&&Math.abs(q.pos[2]-p.pos[2])<.15&&Math.abs(q.pos[0]-p.pos[0])<=h(p,0)+.1&&
      q.pos[1]>top+.2&&/tiang|pagar|palang/i.test(q.label)))continue
    issues.push({id:p.id,reason:'Pegangan pagar terpasang di lantai tanpa tiang'})
    const height=Math.min(.85,2*h(p,0)*.4)
    p.pos[1]=round(top+height+h(p,1))
    for(const s of [-1,1])add('Tiang tepi '+p.label,p,[p.pos[0]+s*(h(p,0)-.05),top+height/2,p.pos[2]],[.1,height,.1])
  }
}

function attachments(parts,issues,add){
  for(const p of parts){
    if(p.diy==='Tube'&&/^talang samping/i.test(p.label)&&h(p,1)>1){
      const slab=parts.find(q=>flat(q)&&/^plafon/i.test(q.label)&&Math.abs(q.pos[1]-p.pos[1])<.2&&
        Math.abs(Math.abs(p.pos[0]-q.pos[0])-h(q,0))<.4&&h(q,2)>=h(p,1))
      if(!slab)continue
      issues.push({id:p.id,reason:'Talang menembus atap alih-alih mengikuti tepinya'})
      p.rot=[90,0,0]
      p.pos=[round(slab.pos[0]+Math.sign(p.pos[0]-slab.pos[0])*(h(slab,0)+h(p,0)-.005)),slab.pos[1],slab.pos[2]]
    }
    if(!flat(p))continue
    if(/^rel pintu/i.test(p.label)&&h(p,2)>1&&h(p,0)<.15){
      const leaves=parts.filter(q=>/^daun pintu geser/i.test(q.label)&&Math.abs(q.pos[2]-p.pos[2])<.15&&
        Math.abs(q.pos[1]+h(q,1)-p.pos[1])<.15&&h(q,0)>h(q,2))
      if(leaves.length!==2)continue
      issues.push({id:p.id,reason:'Rel tidak sejajar dengan daun pintu geser'})
      p.rot=[0,90,0]
    }
    if(/^rel balkon vertikal/i.test(p.label)){
      const rails=['bawah','atas'].map(side=>parts.find(q=>flat(q)&&q.label.toLowerCase()==='pagar balkon '+side&&
        Math.abs(q.pos[0]-p.pos[0])<h(q,0)&&Math.abs(q.pos[2]-p.pos[2])<.05&&Math.abs(q.pos[1]-p.pos[1])<1.5))
      if(!rails.every(Boolean))continue
      const [lo,hi]=rails,bottom=lo.pos[1]+h(lo,1),top=hi.pos[1]-h(hi,1)
      if(top-bottom<.2||p.pos[1]+h(p,1)>=top-.01)continue
      issues.push({id:p.id,reason:'Jeruji tidak mencapai pegangan balkon'})
      place(p,[p.pos[0],(bottom+top)/2,p.pos[2]],[2*h(p,0),top-bottom,2*h(p,2)])
    }
    if(/^papan nama/i.test(p.label)&&p.pos[1]-h(p,1)>.15&&p.pos[1]<3&&
      !parts.some(q=>q!==p&&[0,2].every(k=>Math.abs(q.pos[k]-p.pos[k])<=h(q,k)+h(p,k)+.02)&&
      q.pos[1]-h(q,1)<=p.pos[1]+h(p,1))){
      const height=p.pos[1]-h(p,1)
      issues.push({id:p.id,reason:'Papan nama tanpa penyangga'})
      add('Penyangga papan nama',p,[p.pos[0],height/2,p.pos[2]],[.08,height,.08])
    }
  }
}
