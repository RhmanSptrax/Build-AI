import {Euler,Quaternion,Vector3,MathUtils} from 'three'
import {surfacePart} from './placement.js'
import {physicalSize,diyScale,maxScale,halfExtents} from './recipe.js'

const round=n=>+n.toFixed(6)
const rotation=r=>new Quaternion().setFromEuler(new Euler(...r.map(MathUtils.degToRad)))
export const validKey=k=>typeof k==='string' && k.length>0 && k.length<=48
export function validJoint(j){
  if(!j||!validKey(j.parent))return false
  if(j.roof)return ['left','right','front','back','ridge'].includes(j.roof)&&
    Number.isFinite(j.angle)&&j.angle>=8&&j.angle<=65&&Number.isFinite(j.overhang)&&j.overhang>=0&&j.overhang<=2&&
    Number.isFinite(j.thickness)&&j.thickness>=.02&&j.thickness<=.3
  if(j.follow!==undefined&&(!Array.isArray(j.follow)||j.follow.length!==3||
     !j.follow.every(n=>n===null||(Number.isFinite(n)&&Math.abs(n)<=30))))return false
  if(j.edges!==undefined&&(!Array.isArray(j.edges)||j.edges.length!==2||
     !j.edges.every(n=>[-1,0,1].includes(n))))return false
  return /^[+-][xyz]$/.test(j.face)&&/^[xyz]$/.test(j.axis)&&
    [j.u,j.v].every(n=>Number.isFinite(n)&&Math.abs(n)<=1)&&
    Array.isArray(j.rot)&&j.rot.length===3&&j.rot.every(Number.isFinite)&&
    Number.isFinite(j.inset)&&j.inset>=0&&j.inset<=.1
}

// All five members share the same eave height and ridge line in parent space.
function roofPart(parent,p,j){
  const [w,h,d]=physicalSize(parent)
  const rad=j.angle*Math.PI/180
  const run=w/2+j.overhang, depth=d+2*j.overhang
  const rise=w/2*Math.tan(rad), top=h/2+rise+j.thickness/(2*Math.cos(rad))-.001
  const side=j.roof==='left'||j.roof==='back'?-1:1
  let size,pos,rot
  if(['left','right'].includes(j.roof)){
    size=[run/Math.cos(rad),j.thickness,depth]
    pos=[side*run/2,top-run*Math.tan(rad)/2,0]
    rot=[0,0,-side*j.angle]
  }else if(j.roof==='ridge'){
    size=[j.thickness*1.4,depth,j.thickness*1.4]
    pos=[0,top+j.thickness*.25,0]
    rot=[90,0,0]
  }else{
    const t=Math.min(.15,d/2)
    size=[w,rise+.002,t]
    pos=[0,h/2+rise/2,side*(d-t)/2]
    rot=[0,0,0]
  }
  return {...p,pos,rot,scale:diyScale(p.diy,size)}
}

export function solveJoint(parent,p){
  const j=p.joint
  if(!parent||!validJoint(j))return
  let local
  if(j.roof)local=roofPart(parent,p,j)
  else{
    const fixed='xyz'.indexOf(j.face[1])
    const dims=physicalSize(parent)
    if(j.follow){
      const size=physicalSize(p).map((n,k)=>j.follow[k]===null?n:dims[k]+j.follow[k])
      if(size.some(n=>n<=0))return
      p={...p,scale:diyScale(p.diy,size)}
    }
    let i=0
    const pos=dims.map((n,k)=>k===fixed?0:n*[j.u,j.v][i++]/2)
    local=surfacePart({...parent,pos:[0,0,0],rot:[0,0,0]},{...p,pos,rot:j.rot},j.face,j.axis,j.inset)
    // Keep flush detail inside the parent's face, allowing intentional overhangs on structural members.
    if(local&&['Cube','Square board'].includes(parent.diy)&&
        (j.edges||/jendela|kaca|pintu|gagang|handle|window|trim|ventilasi|lampu|stiker/i.test(p.label))){
      const half=halfExtents(local)
      local.pos=local.pos.map((v,k)=>{
        const limit=dims[k]/2-half[k]
        if(k===fixed||limit<0)return v
        const edge=j.edges?.[k<fixed?k:k-1]
        return edge ? edge*limit : Math.max(-limit,Math.min(limit,v))
      })
    }
  }
  if(!local||local.scale.some((n,i)=>!Number.isFinite(n)||n<.05||n>maxScale(p.diy,i)))return
  const q=rotation(parent.rot)
  const pos=new Vector3(...local.pos).applyQuaternion(q).add(new Vector3(...parent.pos)).toArray().map(round)
  if(pos.some(n=>!Number.isFinite(n)||Math.abs(n)>60))return
  const rot=new Euler().setFromQuaternion(q.multiply(rotation(local.rot))).toArray().slice(0,3).map(v=>round(MathUtils.radToDeg(v)))
  return {...local,pos,rot}
}

export function reflow(parts){
  if(!parts.some(p=>p.joint))return parts
  const named=new Map(),done=new Map(),visiting=new Set()
  for(const p of parts)if(p.nodeKey){
    if(named.has(p.nodeKey))throw Error('Nama penopang ganda: '+p.nodeKey)
    named.set(p.nodeKey,p)
  }
  function visit(p){
    if(!p)throw Error('Penopang sambungan hilang.')
    if(done.has(p))return done.get(p)
    if(visiting.has(p))throw Error('Hubungan antarbagian berputar.')
    visiting.add(p)
    const next=p.joint?solveJoint(visit(named.get(p.joint.parent)),p):p
    if(!next)throw Error('Sambungan tidak mencapai permukaan untuk '+p.label)
    visiting.delete(p)
    done.set(p,next)
    return next
  }
  return parts.map(visit)
}
