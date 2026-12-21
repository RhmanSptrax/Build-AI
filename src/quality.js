import {inspection, corrected, fitPanels, dedupeParts, attachedDetails} from './geometry.js'
import {validateParts} from '../lib/build-core.js'
import {halfExtents} from '../lib/recipe.js'

export function visualScore(scores) {
  if(!Array.isArray(scores)||scores.length!==8||scores.some(x=>!Number.isFinite(x)||x<0||x>100))return null
  return Math.round(scores.reduce((total,x,i)=>total+x*[25,15,20,15,10,5,5,5][i],0)/100)
}

export function auditDesign(parts) {
  const issues=inspection(parts)
  const cost=issues.reduce((sum,w)=>sum+(w.other?2:/melayang|tanah/i.test(w.reason)?5:1),0)
  const bounds=parts.map(p=>halfExtents(p))
  const span=[0,1,2].map(k=>Math.max(...parts.map((p,i)=>p.pos[k]+bounds[i][k]))-
    Math.min(...parts.map((p,i)=>p.pos[k]-bounds[i][k])))
  return {issues,cost,span}
}

// Evaluate competing patches against the same snapshot. A reviewer may
// rebuild an offending subassembly but cannot discard the rest of the model.
export function reviewCandidate(parts, response, quality, brief) {
  const before=auditDesign(parts)
  const broken=new Set(before.issues.map(w=>w.id))
  const changes=response.changes||[]
  const attempts=[changes]
  const groups=new Map()
  for(const patch of changes){
    const step=parts[patch.id-1]?.step
    if(!groups.has(step))groups.set(step,[])
    groups.get(step).push(patch)
  }
  if(groups.size>1)attempts.push(...Array.from(groups.values()).slice(0,4))
  let best=parts,score=before.cost
  function consider(trial,structural=false){
    if(!trial||!trial.length||trial===parts||trial.length>300)return
    const next=auditDesign(trial)
    if(next.cost>=score && (structural||best!==parts||next.cost>score))return
    if(next.span.some((v,i)=>Math.abs(v-before.span[i])>Math.max(.25,before.span[i]*.35)))return
    if(!structural && next.issues.some(w=>!broken.has(w.id)))return
    if(structural && next.issues.some(w=>w.id>parts.length-response.remove.length))return
    best=trial
    score=next.cost
  }
  for(const group of attempts){
    const trial=corrected(parts,group)
    if(trial===parts)continue
    consider(trial)
    if(score)consider(fitPanels(trial,quality,brief))
    if(!score)break
  }
  const {remove=[],add=[]}=response
  if(remove.length && remove.length<parts.length && new Set(remove).size===remove.length && add.length && score && !/\d+\s*(bagian|part|komponen)/i.test(brief) &&
     remove.every(id=>broken.has(id)&&!parts[id-1].locked) &&
     new Set(remove.map(id=>parts[id-1].step)).size===1){
    const keep=validateParts(parts.filter(p=>!remove.includes(p.id)))
    if(keep && keep.length+add.length<=300){
      const parent=parts[remove[0]-1]
      const extra=add.map(p=>({...p,step:parent.step,stepName:parent.stepName}))
      const merged=attachedDetails(keep,extra,quality,brief,remove.map(id=>parts[id-1]))
      if(merged.length===keep.length+extra.length && dedupeParts(merged).length===merged.length)
        consider(validateParts(merged),true)
    }
  }
  return best
}