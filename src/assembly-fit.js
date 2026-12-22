import {Euler, MathUtils,Vector3, Raycaster, Mesh, DoubleSide, MeshBasicMaterial} from 'three'
import {physicalSize, diyScale, maxScale} from '../lib/recipe.js'
import {alignPairs, contacts, corrected, dedupeParts} from './geometry.js'
import {closeGroups} from './contact-fit.js'

const material = new MeshBasicMaterial({side:DoubleSide})
const round = n => +n.toFixed(6)
const freeSpace = /exploded|terpisah|melayang|hover|floating|bercelah|celah sengaja|renggang|tidak menempel/i
const axis = (s,k) => new Vector3().setFromMatrix3Column(s.outer.rotation,k)

function rootedIndices(graph) {
  const rooted = new Set(graph.connected)
  for (const j of rooted) for (const k of graph.links[j]) rooted.add(k)
  return rooted
}

// Only count a joint when the centre and four inset points on the end
// face reach the same real surface. Bounding boxes include empty space
// around wedges, arches and holes. Test in the part's local frame.
function endJoint(graph,i,k,size,sign,limit) {
  const s=graph.shapes[i], dir=axis(s,k).multiplyScalar(sign)
  const inset=Math.min(.02,size[k]*.08)
  const origin=s.outer.center.clone().addScaledVector(dir,size[k]/2-inset)
  const probes=[origin]
  for(const a of [0,1,2]) if(a!==k) for(const side of [-1,1])
    probes.push(origin.clone().addScaledVector(axis(s,a),side*size[a]*.31))
  let best
  for(const [j,other] of graph.shapes.entries()){
    if(i===j || other.bounds.distanceToPoint(origin)>limit+inset+.00001) continue
    if(!other.mesh){
      other.mesh=new Mesh(other.g,material)
      other.mesh.matrixWorld.copy(other.matrix)
    }
    const distances=[]
    for(const point of probes){
      const hit=new Raycaster(point,dir,0,inset+limit).intersectObject(other.mesh,false)[0]
      if(!hit) break
      // An outward face is an exit from existing material, not a gap.
      if(hit.face.normal.clone().transformDirection(other.matrix).dot(dir)>0) return {gap:0,j}
      distances.push(hit.distance-inset)
    }
    if(distances.length!==5 || Math.max(...distances)-Math.min(...distances)>.001) continue
    const gap=distances[0]
    if(!best || gap<best.gap) best={gap,j}
  }
  return best
}

export function endGaps(parts,brief='',graph) {
  if(parts.length>300 || !parts.length || freeSpace.test(brief) || parts.some(p=>p.module)) return []
  graph ??= contacts(parts,.00025)
  const found=[]
  for(const [i,p] of parts.entries()){
    if(!['Cube','Square board','Cylinder'].includes(p.diy) || p.joint || p.nodeKey || p.copyOf) continue
    const size=physicalSize(p), [k,second]=[0,1,2].sort((a,b)=>size[b]-size[a])
    if(size[k]<3*size[second] || (p.diy==='Cylinder' && k!==1)) continue
    const limit=Math.min(.08,size[k]*.12)
    const ends=[-1,1].map(sign=>endJoint(graph,i,k,size,sign,limit))
    if(!ends[0] || !ends[1] || ends[0].j===ends[1].j)continue
    const [lo,hi]=ends.map(e=>e.gap>.0005?e.gap:0)
    if(!lo&&!hi)continue
    const pos=graph.shapes[i].outer.center.clone().addScaledVector(axis(graph.shapes[i],k),(hi-lo)/2)
    size[k]+=lo+hi
    const scale=diyScale(p.diy,size)
    if(scale[k]>maxScale(p.diy,k))continue
    found.push({id:p.id,other:parts[ends[lo>hi?0:1].j].id,
      reason:'Celah ujung ke penopang '+round(Math.max(lo,hi)*1000)+' mm',
      patch:{id:p.id,scale,pos:pos.toArray().map(round)}})
  }
  return found
}

// Treat disconnected groups as rigid assemblies. Never move the rooted
// model to meet an accessory. Validate the resulting contact graph again.
export function fitAssembly(input,brief='') {
  if(!input.length || input.length>300 || freeSpace.test(brief) ||
    input.some(p=>p.module||p.joint||p.nodeKey||p.copyOf||p.locked)) return input
  let parts=dedupeParts(input)
  const panels=panelRuns(parts,brief)
  if(panels.length)parts=corrected(parts,panels.map(p=>p.patch))
  // Align only named pairs of equal size. Keep every existing contact,
  // including the smaller tolerance used for publication.
  const aligned=alignPairs(parts,brief)
  if(aligned!==parts){
    const before=contacts(parts,.00025), after=contacts(aligned,.00025)
    if(before.links.every((links,i)=>links.every(j=>after.links[i].includes(j))) &&
       [...before.connected].every(i=>after.connected.has(i)) &&
       endGaps(aligned,brief,after).length<=endGaps(parts,brief,before).length)parts=aligned
  }
  for(let pass=0;pass<3;pass++){
    const graph=contacts(parts,.00025)
    const rooted=rootedIndices(graph)
    const gaps=endGaps(parts,brief,graph)
    let changes=gaps.map(g=>g.patch)
    if(!changes.length && rooted.size<parts.length && rooted.size){
      changes=closeGroups(parts,graph,rooted,.18)
      if(!changes.length)changes=seatOnSurfaces(parts,graph,rooted)
    }
    if(!changes.length)break
    const next=corrected(parts,changes)
    if(next===parts)break
    const after=contacts(next,.00025), attached=rootedIndices(after)
    if([...rooted].some(i=>!attached.has(i)) ||
       after.shapes.some((s,i)=>s.bounds.min.y<-.0005&&s.bounds.min.y<graph.shapes[i].bounds.min.y-.0005) ||
       (gaps.length ? endGaps(next,brief,after).length>=gaps.length : attached.size<=rooted.size))break
    parts=next
  }
  return parts
}

// A sloping or rounded host can lie well inside its bounding box. Cast
// from the detail through its own surface to a real face on the host.
// Translate the entire disconnected component, not individual children.
function seatOnSurfaces(parts,graph,rooted) {
  const seen=new Set(rooted), changes=[]
  let budget=2400
  const mesh=s=>{
    if(!s.mesh){
      s.mesh=new Mesh(s.g,material)
      s.mesh.matrixWorld.copy(s.matrix)
    }
    return s.mesh
  }
  for(const [i] of parts.entries()){
    if(seen.has(i))continue
    const group=new Set([i])
    for(const j of group){
      seen.add(j)
      for(const k of graph.links[j])group.add(k)
    }
    let best
    for(const j of group){
      const a=graph.shapes[j], center=a.outer.center
      const reach=Math.min(.18,Math.max(...physicalSize(parts[j]))*2.25)
      const search=a.bounds.clone().expandByScalar(reach)
      for(const k of rooted){
        const b=graph.shapes[k]
        if(!search.intersectsBox(b.bounds) || --budget<0)continue
        // A small disc outside the edge of a rectangular mounting plate
        // needs lateral clearance as well as a shift along its own axis.
        if(group.size===1 && parts[j].diy==='Cylinder' && ['Cube','Square board'].includes(parts[k].diy)){
          const n=axis(a,1), size=physicalSize(parts[j]), off=center.clone().sub(b.outer.center)
          const radius=Math.max(size[0],size[2])/2
          const vector=new Vector3()
          let normalGap
          if(size[1]<=2*radius && radius<.15)for(let d=0;d<3;d++){
            const v=axis(b,d), h=b.outer.halfSize.getComponent(d)-b.padding
            const x=off.dot(v)
            if(Math.abs(n.dot(v))>.99999){
              normalGap=Math.abs(x)-h-size[1]/2
              vector.addScaledVector(v,-Math.sign(x)*(normalGap+.001))
            }else{
              if(h<radius){normalGap=undefined;break}
              vector.addScaledVector(v,Math.max(-h+radius,Math.min(h-radius,x))-x)
            }
          }
          const gap=vector.length()
          if(normalGap>.0005 && gap<=reach && (!best||gap<best.gap))best={gap,vector}
        }
        const delta=b.outer.center.clone().sub(center)
        const directions=[0,1,2].map(t=>axis(a,t)).map(v=>v.dot(delta)<0?v.negate():v)
        directions.push(delta.normalize())
        for(const dir of directions){
          const ray=new Raycaster(center,dir)
          const start=ray.intersectObject(mesh(a),false)[0]
          if(!start)continue
          ray.far=start.distance+reach
          const hit=ray.intersectObject(mesh(b),false)[0]
          if(!hit)continue
          const gap=hit.distance-start.distance
          if(gap<=.0005 || (best && gap>=best.gap-.00001))continue
          const vector=dir.clone().multiplyScalar(gap+.001)
          // A centred multi-part group must stay on the symmetry plane.
          if(Math.abs(vector.x)>.001 && group.size>1 && Math.abs(center.x)<.001)continue
          best={gap,vector}
        }
      }
    }
    if(best)for(const j of group){
      const pos=parts[j].pos.map((v,k)=>round(v+best.vector.getComponent(k)))
      changes.push({id:parts[j].id,pos})
    }
  }
  return changes
}

// Identical panels on one plane can overlap even when the volume test
// treats them as thin trim. Preserve the outside edges of a uniform run
// and distribute its panels evenly, leaving a small visible seam.
export function panelRuns(parts,brief=''){
  if(parts.length>300||/tumpang tindih|overlap|bertumpuk|susun sirip/i.test(brief))return []
  const groups=new Map()
  for(const [i,p] of parts.entries()){
    if(!['Square board','Cube'].includes(p.diy)||p.joint||p.module||p.copyOf||p.nodeKey)continue
    const size=physicalSize(p)
    const [k,m,n]=[0,1,2].sort((a,b)=>size[b]-size[a])
    if(size[n]>.08 || size[m]<size[n]*1.5 || size[k]<.15)continue
    const rot=new Euler(...p.rot.map(MathUtils.degToRad))
    const dir=new Vector3().setComponent(k,1).applyEuler(rot)
    const center=new Vector3(...p.pos), t=center.dot(dir)
    const origin=center.addScaledVector(dir,-t)
    const key=JSON.stringify([p.diy,size,p.rot,origin.toArray().map(round)])
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push({i,t,dir,size,k})
  }
  const fixes=[]
  for(const group of groups.values()){
    if(group.length<3)continue
    group.sort((a,b)=>a.t-b.t)
    const {t,dir,size,k}=group[0], count=group.length
    const pitch=(group.at(-1).t-t)/(count-1)
    if(pitch<size[k]*.5 || pitch>size[k]*.97 ||
      group.some((q,i)=>Math.abs(q.t-t-i*pitch)>.001))continue
    const width=(size[k]+pitch*(count-1))/count
    const seam=Math.min(.004,width*.02)
    for(const [index,item] of group.entries()){
      const p=parts[item.i], next=[...size]
      next[k]=width-seam
      const pos=new Vector3(...p.pos).addScaledVector(dir,(index-(count-1)/2)*(width-pitch))
      const scale=diyScale(p.diy,next)
      if(scale[k]<.05)continue
      fixes.push({id:p.id,reason:'Panel berulang saling menutupi',patch:{id:p.id,pos:pos.toArray().map(round),scale}})
    }
  }
  return fixes
}

// Resolve deep intersections one at a time. Move the smaller piece along
// the shortest separating axis, then check its real contacts and neighbours.
export function separateOverlaps(input,brief=''){
  if(!input.length||input.length>300||freeSpace.test(brief)||/bertumpuk|overlap/i.test(brief)||
     input.some(p=>p.locked||p.module||p.joint||p.nodeKey||p.copyOf))return input
  let parts=input
  const initial=contacts(parts,.00025)
  const volume=i=>initial.shapes[i].outer.halfSize.toArray().reduce((a,b)=>a*b,1)
  let graph=initial
  for(const {id,other} of initial.issues.slice(0,12)){
    if(!other || !graph.issues.some(w=>w.id===id&&w.other===other))continue
    const [i,j]=[id-1,other-1].sort((a,b)=>volume(a)-volume(b))
    const a=graph.shapes[i], b=graph.shapes[j]
    const opts=[]
    if(a.name==='Sphere'&&b.name==='Sphere'){
      const dir=a.outer.center.clone().sub(b.outer.center).normalize()
      const radius=(s,sign)=>{
        const mesh=new Mesh(s.g,material)
        mesh.matrixWorld.copy(s.matrix)
        return new Raycaster(s.outer.center,dir.clone().multiplyScalar(sign)).intersectObject(mesh,false)[0]?.distance
      }
      const distance=radius(a,-1)+radius(b,1)-a.outer.center.distanceTo(b.outer.center)-.002
      if(distance>0&&distance<.45)
        opts.push({distance,pos:a.outer.center.clone().addScaledVector(dir,distance).toArray().map(round)})
    }
    for(const k of ['x','y','z']){
      const sign=Math.sign(a.outer.center[k]-b.outer.center[k])
      if(!sign)continue
      const depth=sign>0?b.bounds.max[k]-a.bounds.min[k]:a.bounds.max[k]-b.bounds.min[k]
      const dimension=a.bounds.max[k]-a.bounds.min[k]
      if(depth<=.002 || depth>Math.min(.45,dimension))continue
      const distance=depth-Math.min(.002,dimension*.02)
      const pos=[...parts[i].pos]
      const d='xyz'.indexOf(k)
      pos[d]=round(pos[d]+sign*distance)
      opts.push({pos,distance})
    }
    for(const {pos} of opts.sort((a,b)=>a.distance-b.distance)){
      const next=parts.slice()
      next[i]={...parts[i],pos}
      const trial=contacts(next,.00025)
      if(trial.shapes[i].bounds.min.y<-.0005 || !trial.links[i].includes(j) ||
        trial.issues.some(w=>w.id===i+1||w.other===i+1) ||
        graph.links[i].some(n=>!trial.links[i].includes(n)&&graph.links[n].length===1))continue
      const attached=rootedIndices(trial)
      if([...rootedIndices(graph)].some(n=>!attached.has(n)))continue
      parts=next
      graph=trial
      break
    }
  }
  return parts
}
