import {Vector3,Euler,Matrix4,MathUtils} from 'three'
import {physicalSize,diyScale,halfExtents} from '../lib/recipe.js'
import {inspection} from './geometry.js'

const vec=p=>new Vector3(...p.pos)
const axis=(p,i)=>new Vector3().setComponent(i,1).applyEuler(new Euler(...p.rot.map(MathUtils.degToRad)))
const round=n=>+n.toFixed(6)
const xyz=v=>v.toArray().map(round)
const frame=p=>/^(Thin |Thick )?Square frame$/.test(p.diy)
const free=p=>!p.joint&&!p.nodeKey&&!p.locked&&!p.module
const roofLight=p=>/jendela atap|skylight/i.test(p.label)
const near=(p,list)=>list.slice().sort((a,b)=>vec(a).distanceTo(vec(p))-vec(b).distanceTo(vec(p)))[0]

// Resolve the opening normal from the pane, never from the camera.
// On a sloped host the thin axis of a board is Y, but glass and frames
// have local depth Z. Copying the board Euler leaves them edge-on.
export function fitSurfaces(parts){
  if(parts.length>300||parts.some(p=>p.module||p.locked))return parts
  const roofs=parts.filter(p=>p.diy==='Square board'&&/atap|roof/i.test(p.label)&&Math.abs(axis(p,1).y)>.25&&Math.abs(axis(p,1).y)<.99)
  const panes=parts.filter(p=>p.diy==='Cube'&&/jendela|window|kaca|skylight/i.test(p.label))
  const changes=new Map()
  const set=(p,props)=>{
    if(Object.entries(props).some(([k,v])=>v.some((n,i)=>Math.abs(n-p[k][i])>1e-6)))
      changes.set(p,{...p,...props})
  }
  for(const p of parts.filter(free)){
    if(roofLight(p)&&(frame(p)||panes.includes(p))){
      const pane=near(p,panes.filter(roofLight))
      if(!pane||!free(pane)||vec(pane).distanceTo(vec(p))>.18)continue
      const host=near(pane,roofs)
      if(!host)continue
      const [w,t,d]=physicalSize(host),[a,b,c]=physicalSize(p)
      if(c>=Math.min(a,b)*.4)continue
      const n=axis(host,1)
      if(n.y<0)n.negate()
      const x=axis(host,0),delta=vec(pane).sub(vec(host))
      if(Math.abs(delta.dot(n))>w*.23||Math.abs(delta.dot(x))+a/2>w/2||Math.abs(delta.dot(axis(host,2)))+b/2>d/2)continue
      if(Math.abs(axis(p,2).dot(n))>.9999 && Math.abs(vec(p).sub(vec(host)).dot(n)-(t+c)/2)<.003)continue
      const rot=new Euler().setFromRotationMatrix(new Matrix4().makeBasis(x,n.clone().cross(x),n))
      const pos=vec(pane).addScaledVector(n,t/2+c/2-.001-delta.dot(n))
      set(p,{pos:xyz(pos),rot:rot.toArray().slice(0,3).map(v=>round(MathUtils.radToDeg(v)))})
    }else if(frame(p)){
      const pane=near(p,panes)
      if(!pane||vec(pane).distanceTo(vec(p))>.16||pane.rot.some(Boolean))continue
      const [w,h,d]=physicalSize(pane),[a,b]=physicalSize(p)
      const side=w<d*.3&&w<h*.3
      if(!side&&!(d<w*.3&&d<h*.3))continue
      const width=side?d:w
      if(a<width||b<h||a>width*1.6||b>h*1.6||Math.abs(axis(p,2).getComponent(side?0:2))>.99)continue
      const i=side?0:2, sign=Math.sign(p.pos[i]-pane.pos[i]||p.pos[i]||1)
      const pos=[...pane.pos]
      pos[i]=round(pos[i]+sign*((side?w:d)/2+physicalSize(p)[2]/2-.002))
      set(p,{pos,rot:[0,side?sign*90:0,0]})
    }
  }
  const walls=parts.filter(p=>p.diy==='Cube'&&/^(dinding|wall)/i.test(p.label)&&!p.rot.some(Boolean))
  for(const p of parts.filter(free)){
    if(!['Wedge','Corner wedge','Quarter prism'].includes(p.diy)||!/kanopi|atap teras|awning|canopy/i.test(p.label)||axis(p,1).y<.999)continue
    const wall=near(p,walls)
    if(!wall)continue
    const delta=vec(p).sub(vec(wall)),half=halfExtents(wall)
    const faces=[0,2].filter(i=>Math.abs(delta.getComponent(i))>half[i])
    if(faces.length!==1||Math.abs(delta.y)>half[1])continue
    const i=faces[0],out=Math.sign(delta.getComponent(i)),run=physicalSize(p)[0]
    const dist=Math.abs(delta.getComponent(i))-half[i]
    if(dist>run*.75||axis(p,0).getComponent(i)*out*(p.diy==='Wedge'?1:-1)>-.99)continue
    set(p,{rot:[0,round(MathUtils.radToDeg(Math.atan2(axis(p,0).z,-axis(p,0).x))),0],
      pos:xyz(vec(p).setComponent(i,wall.pos[i]+out*(half[i]+run/2-.002)))})
  }
  const ridges=parts.filter(p=>p.joint?.roof==='ridge')
  if(ridges.length===1){
    const ridge=ridges[0],h=halfExtents(ridge)
    const i=h[2]>h[0]?2:0,j=2-i
    for(const p of parts.filter(free)){
      if(!/^(balok bubungan|ridge beam)$/i.test(p.label)||p.diy!=='Cube'||p.rot.some(Boolean))continue
      const size=physicalSize(p)
      if(size[j]<h[i]*2||size[i]>size[j]*.15||Math.abs(p.pos[j]-ridge.pos[j])>.05||p.pos[1]>=ridge.pos[1])continue
      size[j]=size[i]
      size[i]=2*h[i]
      const pos=[...ridge.pos]
      pos[1]-=h[1]+size[1]/2-.002
      set(p,{pos:pos.map(round),scale:diyScale(p.diy,size)})
    }
  }
  // Correct only small gaps along a known face normal. Preserve the
  // upper rail height by extending the panel down to its support.
  const solids=parts.filter(p=>p.diy==='Cube'&&!p.rot.some(Boolean))
  for(const p of parts.filter(free)){
    const pos=[...p.pos], size=physicalSize(p)
    if(/gagang pintu|door (handle|knob)/i.test(p.label)){
      const door=near(p,solids.filter(q=>/daun pintu|door panel/i.test(q.label)))
      if(!door)continue
      const half=halfExtents(door),i=half[0]<half[2]?0:2
      const delta=vec(p).sub(vec(door)), reach=half[i]+halfExtents(p)[i]
      const gap=Math.abs(delta.getComponent(i))-reach
      if(gap<=.0005||gap>.05||Math.abs(delta.y)>half[1]||Math.abs(delta.getComponent(2-i))>half[2-i])continue
      pos[i]=round(door.pos[i]+Math.sign(delta.getComponent(i))*(reach-.002))
      set(p,{pos})
    }
    if(p.diy!=='Cube'||p.rot.some(Boolean))continue
    if(/pagar teras|porch rail/i.test(p.label)){
      const bottom=pos[1]-size[1]/2
      const top=Math.max(...solids.filter(q=>/fondasi|pondasi|lantai|foundation|floor/i.test(q.label)&&
        [0,2].every(i=>Math.abs(pos[i]-q.pos[i])<=halfExtents(q)[i])).map(q=>q.pos[1]+halfExtents(q)[1]))
      const gap=bottom-top
      if(gap>.0005&&gap<=Math.min(.35,size[1]*.4)){
        pos[1]=round(pos[1]-gap/2)
        size[1]+=gap
        set(p,{pos,scale:diyScale(p.diy,size)})
      }
    }
    if(/penopang balok atap|roof beam support/i.test(p.label)){
      const beam=solids.find(q=>/penopang atap|roof beam/i.test(q.label)&&q!==p&&
        pos.every((v,i)=>Math.abs(v-q.pos[i])+size[i]/2<halfExtents(q)[i]))
      if(!beam)continue
      const i=/depan|belakang|front|back/i.test(p.label)?2:0
      const offset=pos[i]-beam.pos[i], edge=halfExtents(beam)[i]
      if(Math.abs(offset)<edge-size[i]*1.5)continue
      pos[i]=round(beam.pos[i]+Math.sign(offset)*(edge+size[i]/2-.002))
      set(p,{pos})
    }
  }
  if(!changes.size)return parts
  const trial=parts.map(p=>changes.get(p)||p)

  const before=new Set(inspection(parts).map(w=>JSON.stringify(w)))
  return inspection(trial).every(w=>before.has(JSON.stringify(w)))?trial:parts
}
