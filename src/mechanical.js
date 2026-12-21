import {contacts} from './geometry.js'
import {applyChanges} from '../lib/edits.js'
import {caps} from '../lib/assembly.js'

const round=v=>+v.toFixed(6)
const wheel=p=>/^(ban|roda|wheel|tyre|tire)\b/i.test(p.label)
const ornament=p=>/^(strip|lis |nomor |baut |garis |bilah |antena|ornamen|stiker)/i.test(p.label)
const airborne=s=>/melayang|terbang|hover|flying|terpisah|exploded|di atas|elevasi|offset/i.test(s)

export function groundAssembly(parts,brief){
  if(airborne(brief)||parts.some(p=>p.locked||p.module))return parts
  const min=Math.min(...contacts(parts,.00025).shapes.map(s=>s.bounds.min.y))
  if(Math.abs(min)<.0000005||parts.some(p=>Math.abs(p.pos[1]-min)>60))return parts
  return parts.map(p=>({...p,pos:[p.pos[0],round(p.pos[1]-min),p.pos[2]]}))
}

export function measure(parts,plan,quality,brief=''){
  const {shapes,links,issues}=contacts(parts,.00025)
  const boxes=shapes.map(s=>s.bounds)
  const min=k=>Math.min(...boxes.map(b=>b.min[k]))
  const ukuran=['x','y','z'].map(k=>round(Math.max(...boxes.map(b=>b.max[k]))-min(k)))
  const ground=parts.filter((_,i)=>Math.abs(boxes[i].min.y)<=.0005).map(p=>p.id)
  const anchors=parts.map(()=>null),queue=new Set(ground)
  for(const id of ground)anchors[id-1]=0
  for(const id of queue)for(const j of links[id-1])if(!queue.has(j+1)){
    queue.add(j+1)
    anchors[j]=id
  }
  const visited=new Set(),komponen=[]
  for(let i=0;i<parts.length;i++){
    if(visited.has(i))continue
    const group=new Set([i])
    for(const j of group){visited.add(j);for(const k of links[j])group.add(k)}
    komponen.push(group.size)
  }
  const wheels=parts.filter(wheel).map(p=>p.pos[2])
  const target=plan?.ukuran
  const deviasi=['lebar','tinggi','panjang'].map((k,i)=>Number.isFinite(target?.[k])&&target[k]>0?round(ukuran[i]/target[k]-1):null)
  const unsupported=parts.filter(p=>!queue.has(p.id)).map(p=>p.id)
  const isolated=parts.filter((_,i)=>!links[i].length).map(p=>p.id)
  const bad=new Set([...unsupported,...issues.flatMap(w=>[w.id,w.other].filter(Boolean))])
  const buried=[]
  // Containment in a solid box is certain if all eight corners of the
  // child's world bounding box are inside the parent's local solid.
  for(let i=0;i<parts.length;i++)for(const j of links[i]){
    if(!['Cube','Square board'].includes(parts[j].diy))continue
    const parent=shapes[j]
    const local=boxes[i].clone().applyMatrix4(parent.matrix.clone().invert())
    if(parent.g.boundingBox.clone().expandByScalar(-.00001).containsBox(local)){
      buried.push(i+1);bad.add(i+1);break
    }
  }
  const limit=caps[quality]||90
  if(parts.length>limit)for(const p of parts.filter(ornament))bad.add(p.id)
  const allowed=new Set(bad)
  for(const id of bad)for(const j of links[id-1])allowed.add(j+1)
  const report={toleransi_mm:.5,ukuran,y_terendah:round(min('y')),kontak_tanah:ground,komponen,terisolasi:isolated,
    tanpa_penopang:unsupported,terkubur:buried,tumpang_tindih:issues.slice(0,50),deviasi,batas:limit,jumlah:parts.length,
    jarak_sumbu:wheels.length>1?round(Math.max(...wheels)-Math.min(...wheels)):null,
    boleh_ubah:parts.filter(p=>allowed.has(p.id)&&!p.locked).map(p=>p.id),
    boleh_hapus:parts.filter(p=>bad.has(p.id)&&ornament(p)&&!p.locked).map(p=>p.id)}
  const cost=(airborne(brief)?0:unsupported.length*5)+issues.length*2+buried.length+
    deviasi.filter(v=>Math.abs(v)>.03).length*10+Math.max(0,parts.length-limit)*20
  return {report,anchors,cost}
}

export function repair(parts,response,plan,quality,brief,initial){
  const baseline=measure(parts,plan,quality,brief)
  const unchanged={parts,table:[]}
  const {report}=baseline
  const reference=initial||report
  const numeric=s=>typeof s==='string'&&/\d/.test(s)&&s.length<=350
  const changes=(Array.isArray(response.changes)?response.changes:[]).filter(c=>report.boleh_ubah.includes(c?.id)&&numeric(c.alasan))
    .map(c=>Object.fromEntries(Object.entries(c).filter(([k,v])=>k==='id'||(['pos','rot','scale'].includes(k)&&Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)))))
  const remove=(Array.isArray(response.remove)?response.remove:[]).filter(id=>report.boleh_hapus.includes(id)&&numeric(response.alasan_hapus?.[id]))
  if(!changes.length&&!remove.length)return unchanged
  const trial=applyChanges(parts,changes).filter(p=>!remove.includes(p.id))
  if(!trial.length||trial.some(p=>wheel(p)&&p.pos[2]!==parts[p.id-1].pos[2]))return unchanged
  const state=p=>({pos:p.pos,scale:p.scale,rot:p.rot})
  const table=parts.flatMap(p=>{
    const next=trial.find(q=>q.id===p.id)
    if(next&&JSON.stringify(state(p))===JSON.stringify(state(next)))return []
    return [{id:p.id,tindakan:next?'ubah':'hapus',lama:state(p),baru:next?state(next):null,
      alasan:next?response.changes.find(c=>c.id===p.id).alasan:response.alasan_hapus[p.id]}]
  })
  const result=trial.map((p,i)=>({...p,id:i+1}))
  const after=measure(result,plan,quality,brief)
  if(after.report.y_terendah<-.0005||after.cost>=baseline.cost||after.report.jarak_sumbu!==report.jarak_sumbu||
    after.report.ukuran.some((v,i)=>Math.abs(v-reference.ukuran[i])>reference.ukuran[i]*.03)||
    after.report.tanpa_penopang.some(id=>!report.tanpa_penopang.includes(trial[id-1].id))||
    after.report.deviasi.some((v,i)=>Math.abs(v)>.03&&Math.abs(v)>Math.abs(report.deviasi[i])))return unchanged
  return {parts:result,table}
}