import {windowWarnings} from './window-frame.js'
import {roofWarnings} from './building-fit.js'
import {validateParts} from '../lib/build-core.js'
import {checkAxes} from './vehicle-axis.js'
import {wheelWarnings} from './wheel-openings.js'
import {contacts} from './geometry.js'
import {applyChanges} from '../lib/edits.js'
import {repairCaps as caps} from '../lib/assembly.js'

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
  const atap=roofWarnings(parts)
  const axes=[...windowWarnings(parts),...checkAxes(parts,brief),...wheelWarnings(parts)]
  const bad=new Set([...axes.map(x=>x.id),...unsupported,...atap.flatMap(w=>[w.id,w.other].filter(Boolean)),...issues.flatMap(w=>[w.id,w.other].filter(Boolean))])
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
  const report={orientasi:axes,atap,toleransi_mm:.5,ukuran,y_terendah:round(min('y')),kontak_tanah:ground,komponen,terisolasi:isolated,
    tanpa_penopang:unsupported,terkubur:buried,tumpang_tindih:issues.slice(0,50),deviasi,batas:limit,jumlah:parts.length,
    jarak_sumbu:wheels.length>1?round(Math.max(...wheels)-Math.min(...wheels)):null,
    boleh_ubah:parts.filter(p=>allowed.has(p.id)&&!p.locked).map(p=>p.id),
    boleh_hapus:parts.filter(p=>!p.locked).map(p=>p.id)}
  const cost=axes.length*12+atap.length*25+(airborne(brief)?0:unsupported.length*5)+issues.length*2+buried.length+
    deviasi.filter(v=>Math.abs(v)>.03).length*10+Math.max(0,parts.length-limit)*20
  return {report,anchors,cost}
}

export function repair(parts,response,plan,quality,brief,initial,allowVisual=false){
  const baseline=measure(parts,plan,quality,brief)
  const unchanged={parts,table:[]}
  const {report}=baseline
  const reference=initial||report
  const numeric=s=>typeof s==='string'&&/\d/.test(s)&&s.length<=350
  const proposals=Array.isArray(response.changes)?response.changes:[]
  const visual=allowVisual && baseline.cost===0
  // AI melihat gambarnya: semua bagian tak terkunci boleh dikoreksi,
  // bukan hanya yang ditandai validator kotak batas.
  const scope=allowVisual?parts.filter(p=>!p.locked).map(p=>p.id):report.boleh_ubah
  const changes=proposals.slice(0,40).filter(c=>scope.includes(c?.id)&&numeric(c.alasan)).map(c=>{
    const patch=Object.fromEntries(Object.entries(c).filter(([k,v])=>k==='id'||(['pos','rot','scale'].includes(k)&&Array.isArray(v)&&v.length===3&&v.every(Number.isFinite))))
    const part=parts[c.id-1]
    if(c.diy && !part.joint && !wheel(part) && patch.scale && validateParts([{diy:c.diy}]))patch.diy=c.diy
    if(typeof c.color==='string'&&/^#[\da-f]{6}$/i.test(c.color))patch.color=c.color
    if(typeof c.texture==='string'&&c.texture)patch.texture=c.texture
    if(part.joint&&!part.joint.roof&&Array.isArray(c.uv)&&c.uv.length===2&&c.uv.every(n=>Number.isFinite(n)&&Math.abs(n)<=1))
      patch.joint={...part.joint,u:c.uv[0],v:c.uv[1]}
    return patch
  })
  const remove=(Array.isArray(response.remove)?response.remove:[]).slice(0,24).filter(id=>parts[id-1]&&!parts[id-1].locked&&numeric(response.alasan_hapus?.[id]))
  const additions=(response.add||[]).slice(0,24).filter(a=>parts[a.induk-1]&&!parts[a.induk-1].locked&&
    numeric(a.alasan)&&Number.isInteger(a.sudut)&&a.sudut>=1&&a.sudut<=8)
  if(!changes.length&&!remove.length&&!additions.length)return {...unchanged,reason:'Tidak ada koreksi terukur untuk ID yang diizinkan.'}
  let trial
  try { trial=applyChanges(parts,changes).filter(p=>!remove.includes(p.id)) }
  catch {return unchanged}
  if(trial.some(p=>p.joint?.parent!==parts[p.id-1].joint?.parent||p.joint&&!trial.some(q=>q.nodeKey===p.joint.parent)))return unchanged
  if(!trial.length||trial.some(p=>wheel(p)&&p.pos[2]!==parts[p.id-1].pos[2]))return unchanged
  const state=p=>({diy:p.diy,pos:p.pos,scale:p.scale,rot:p.rot,color:p.color,texture:p.texture})
  const table=parts.flatMap(p=>{
    const next=trial.find(q=>q.id===p.id)
    if(next&&JSON.stringify(state(p))===JSON.stringify(state(next)))return []
    return [{id:p.id,tindakan:next?'ubah':'hapus',lama:state(p),baru:next?state(next):null,
      alasan:next?response.changes.find(c=>c.id===p.id)?.alasan??("Mengikuti penopang "+p.joint?.parent):response.alasan_hapus[p.id]}]
  })
  if(table.some(row=>!scope.includes(row.id)))return unchanged
  if(trial.length+additions.length>Math.min(300,report.batas))return {...unchanged,reason:'Anggaran bagian terlampaui.'}
  for(const a of additions){
    const parent=trial.find(p=>p.id===a.induk)
    if(!parent)return unchanged
    const {color,texture,textureSlug,tilingMode,tilingValue,tilingX,tilingY,offsetX,offsetY}=parent
    const {diy,pos,rot,scale,label}=a
    const [child]=validateParts([{diy,pos,rot,scale,label,color,texture,textureSlug,tilingMode,tilingValue,tilingX,tilingY,offsetX,offsetY,step:trial.at(-1).step,stepName:trial.at(-1).stepName}])||[]
    if(!child)return unchanged
    trial.push(child)
    table.push({id:trial.length,tindakan:'tambah',lama:null,baru:state(child),alasan:a.alasan})
  }
  const result=trial.map((p,i)=>({...p,id:i+1}))
  if(additions.length){
    const {links}=contacts(result,.00025)
    if(additions.some((a,i)=>!links[result.length-additions.length+i].includes(trial.findIndex(p=>p.id===a.induk))))return {...unchanged,reason:'Panel baru tidak menyentuh induknya.'}
  }
  const after=measure(result,plan,quality,brief)
  if(visual && table.some(({lama,baru})=>lama && baru &&
    lama.pos.some((v,i)=>Math.abs(v-baru.pos[i])>Math.max(report.ukuran[i]*.4,1))))return {...unchanged,reason:"Koreksi visual menggeser detail terlalu jauh."}
  const worseSize=after.report.ukuran.some((v,i)=>Math.abs(v-reference.ukuran[i])>reference.ukuran[i]*.15 &&
    !(report.deviasi[i]!=null && Math.abs(after.report.deviasi[i])<Math.abs(report.deviasi[i])) &&
    !(report.orientasi.length>after.report.orientasi.length && Math.abs(after.report.deviasi[i])<=.03))
  if(worseSize)return {...unchanged,reason:'Perubahan ukuran menjauh dari target atau tanpa acuan yang cukup.'}
  // Koreksi visual diuji pada gambar berikutnya; validator hanya menolak
  // kemunduran geometri yang besar, bukan setiap kenaikan biaya kecil.
  if(after.report.atap.length>report.atap.length+2||after.report.y_terendah<-.02||after.cost>baseline.cost+25||(after.cost===baseline.cost&&!allowVisual)||(report.jarak_sumbu&&after.report.jarak_sumbu&&Math.abs(after.report.jarak_sumbu-report.jarak_sumbu)>report.jarak_sumbu*.15)||

    after.report.tanpa_penopang.some(id=>!report.tanpa_penopang.includes(trial[id-1].id))||
    after.report.deviasi.some((v,i)=>Math.abs(v)>.15&&Math.abs(v)>Math.abs(report.deviasi[i])+.05))return {...unchanged,reason:"Koreksi tidak memperbaiki ukuran, poros atau sambungan."}
  return {parts:result,table,visual}
}