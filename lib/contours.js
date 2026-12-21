import {Euler,Quaternion,Vector3,MathUtils} from 'three'

// Circumscribed panels meet at the outer vertices, with the overlap inside.
export function contour(row) {
  if (!['Cube','Square board'].includes(row.d) || row.mount || row.q || row.ends) return []
  const result=[]
  const emit=(p,size,r)=>result.push({d:row.d,l:(row.l||'Panel')+' '+(result.length+1),
    p,size,r,t:row.t,n:row.n,x:row.x,c:row.c,tm:row.tm,tv:row.tv})
  if(row.orbit){
    if(!Array.isArray(row.orbit)||row.orbit.length!==3||!row.orbit.every(Number.isFinite)||!Array.isArray(row.p)||row.p.length!==3)return []
    const [radius,thickness,width]=row.orbit
    const axis=['x','y','z'].indexOf(row.axis)
    const count=row.segments
    if(axis<0 || !Number.isInteger(count)||count<6||count>96||!row.p||
      thickness>=radius||thickness<=0||width<=0)return []
    const span=2*(radius+thickness/2)*Math.tan(Math.PI/count)
    for(let j=0;j<count;j++){
      const angle=j*2*Math.PI/count
      const pos=row.p.slice()
      pos[(axis+1)%3]-=radius*Math.sin(angle)
      pos[(axis+2)%3]+=radius*Math.cos(angle)
      // Cyclically permute local X,Y,Z to the plane of the ring.
      const q=new Quaternion().setFromAxisAngle(new Vector3(1,1,1).normalize(),(axis+1)%3*2*Math.PI/3)
      q.multiply(new Quaternion().setFromAxisAngle(new Vector3(0,0,1),angle))
      emit(pos,[span,thickness,width],new Euler().setFromQuaternion(q).toArray().slice(0,3).map(MathUtils.radToDeg))
    }
  }else{
    const path=row.sweep
    if(!Array.isArray(path)||path.length<2||path.length>49||!Array.isArray(row.size)||!path.every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)))return []
    const [,h,w]=row.size
    if(h<=0||w<=0)return []
    const lines=path.slice(1).map((p,i)=>new Vector3(...p).sub(new Vector3(...path[i])))
    const lengths=lines.map(v=>v.length())
    lines.forEach(v=>v.normalize())
    // Transport the cross section between successive tangents without
    // rolling around the path. Extend each end to cover its half joint.
    const q=new Quaternion()
    let prev=new Vector3(1,0,0)
    for(const [i,v] of lines.entries()){
      q.premultiply(new Quaternion().setFromUnitVectors(prev,v))
      prev=v
      const margin=u=>{
        if(!u)return 0
        const local=u.clone().applyQuaternion(q.clone().invert())
        return (Math.abs(local.y)*h+Math.abs(local.z)*w)/(2*(1+local.x))
      }
      const left=margin(lines[i-1]),right=margin(lines[i+1])
      if(!Number.isFinite(left+right)||left+right>=lengths[i])return []
      const center=new Vector3(...path[i]).addScaledVector(v,(lengths[i]+right-left)/2)
      emit(center.toArray(),[lengths[i]+left+right,h,w],new Euler().setFromQuaternion(q).toArray().slice(0,3).map(MathUtils.radToDeg))
    }
  }
  return result.every(r=>r.p.every(x=>Number.isFinite(x)&&Math.abs(x)<=60)&&
    r.size.every((x,i)=>x<=30&&x>=(row.d==='Cube'?.05:i===1?.005:.0525)))?result:[]
}