import {zipSync,strToU8} from 'three/addons/libs/fflate.module.js'
import {reviewFrame} from './review-render.js'
import {measure} from './mechanical.js'
import {inspection,contacts} from './geometry.js'
import {physicalSize} from '../lib/recipe.js'
import {worldDirection} from '../lib/assembly-skill.js'

const json=value=>strToU8(JSON.stringify(value,null,2))
const values=v=>v.toArray().map(n=>+n.toFixed(6))
export function packDiagnostics(model,frame,note){
  const {title,brief,parts,rencana,quality,effort,aiModel}=model
  const {report,anchors}=measure(parts,rencana,quality||'Detail',brief||title||'')
  const {shapes,links}=contacts(parts,.00025)
  const detail=parts.map((p,i)=>{
    const {matrix,bounds}=shapes[i]
    return {id:p.id,label:p.label,size:physicalSize(p),arah:worldDirection(p),
      min:values(bounds.min),max:values(bounds.max),matrixWorld:matrix.toArray(),
      anchor:anchors[i],contacts:links[i].map(index=>parts[index].id)}
  })
  const reviews=model.reviews?.map(({pass,mode,read,score,reason,findings,accepted})=>
    ({pass,mode,read,score,reason,findings,accepted}))
  return zipSync({
    'model.json':json({title,brief,rencana,parts:parts.map((p,i)=>({...p,anchor:anchors[i]}))}),
    'diagnostics.json':json({version:1,note,quality,effort,aiModel,render:frame.mode,
      units:'meter, XYZ degrees, matrixWorld column-major',warnings:inspection(parts),
      report,detail,reviews,corrections:model.koreksi}),
    'views.jpg':[Uint8Array.from(atob(frame.image.split(',')[1]),c=>c.charCodeAt(0)),{level:0}]
  })
}

export async function downloadDiagnostics(model,note){
  const bytes=packDiagnostics(model,await reviewFrame(model.parts),note)
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/zip'}))
  const link=document.createElement('a')
  link.download='Build-AI-diagnostik.zip'
  link.href=url
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
