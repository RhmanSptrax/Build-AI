import {Euler,MathUtils,Vector3} from 'three'
import {validateParts} from '../lib/build-core.js'
import {inspection,looseParts} from './geometry.js'
import {measure} from './mechanical.js'

// Scales are local. Project each local axis through its actual rotation
// before adjusting for a world-axis dimension. Sloped panels approximate
// shear, so accept the trial only after measuring real contacts again.
export function fitDimensions(parts,plan,quality,brief){
  if(!plan?.ukuran || parts.some(p=>p.locked||p.module||p.joint) ||
    !/\b(mobil|sedan|suv|coupe|car|porsche|truk)\b/i.test(brief) ||
    /jarak (sumbu|poros)|wheelbase|terpisah|garasi|koleksi|asimetris/i.test(brief))return parts
  const wheels=parts.filter(p=>/^(ban|roda|tyre|tire|wheel)\b/i.test(p.label)&&
    /^(Cylinder|Tube)$/.test(p.diy)&&Math.abs(p.rot[2])===90)
  if(wheels.length!==4)return parts
  const target=['lebar','tinggi','panjang'].map(k=>plan.ukuran[k])
  if(!target.every(n=>Number.isFinite(n)&&n>0)||target[2]<target[0]*1.3)return parts
  const before=measure(parts,plan,quality,brief)
  const factors=target.map((v,i)=>Math.abs(before.report.deviasi[i])>.03?v/before.report.ukuran[i]:1)
  if(factors.some(n=>n<.72||n>1.22)||factors.every(n=>n===1))return parts
  const loose=new Set(looseParts(parts).map(p=>p.id))
  const warnings=inspection(parts).length
  let best=parts,minimum=before.cost
  for(const factors3 of [factors,[factors[0],1,1],[1,1,factors[2]]]){
    if(factors3.every(n=>n===1))continue
    const scale=new Vector3(...factors3)
    const trial=validateParts(parts.map(p=>{
      const rot=new Euler(...p.rot.map(MathUtils.degToRad))
      const pos=p.pos.map((x,i)=>x*factors3[i])
      const dims=p.scale.map((n,i)=>n*new Vector3().setComponent(i,1).applyEuler(rot).multiply(scale).length())
      // Keep tyres, hubs and rims round and concentric.
      if(['Cylinder','Tube','Ring','Thin Ring','Thick Ring'].includes(p.diy)&&Math.abs(p.rot[2])===90){
        dims[0]=p.scale[0]*scale.y
        dims[2]=p.scale[2]*scale.y
      }
      if(p.diy==='Thin Arch'&&Math.abs(p.rot[1])===90){
        dims[0]=p.scale[0]*scale.y
      }
      return {...p,pos,scale:dims}
    }))
    if(!trial)continue
    const after=measure(trial,plan,quality,brief)
    if(after.cost>=minimum||after.report.y_terendah<-.0005||
       after.report.deviasi.some((v,i)=>Math.abs(v)>.03&&Math.abs(v)>Math.abs(before.report.deviasi[i]))||
       inspection(trial).length>warnings||looseParts(trial).some(p=>!loose.has(p.id)))continue
    best=trial
    minimum=after.cost
    if(!minimum)break
  }
  return best
}
