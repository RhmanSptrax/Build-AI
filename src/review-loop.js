import {reviewLimits,reviewTokens} from '../lib/assembly.js'
import {reviewFrame} from './review-render.js'
import {measure,repair} from './mechanical.js'
import {inspection} from './geometry.js'
import {visualScore} from './quality.js'
import {expandProgram} from '../lib/build-core.js'
import {groundAssembly} from './mechanical.js'

export async function reviewDesign(result,{brief,quality,effort,signal,report,show,invoke,sourceImage,reference,design,directReview=false,readOnly=false}){
  const limit=readOnly?1:reviewLimits[quality]
  const trail=result.reviews=[]
  const initial=measure(result.parts,result.rencana,quality,brief).report
  const seen=new Set([JSON.stringify(result.parts)])
  let pending,feedback
  result.verified=false
  result.koreksi=[]
  result.reviewBudget=limit*reviewTokens[effort]
  let spent=0,compact=directReview
  for(let pass=1;pass<=limit&&!signal.aborted;pass++){
    const entry={pass,effort:compact?'Jawaban langsung':effort}
    trail.push(entry)
    const key=['reviewUsage','followupUsage','thirdUsage','fourthUsage'][pass-1]||('reviewUsage'+pass)
    const candidate=pending?.parts||result.parts
    report({type:'review',pass,count:candidate.length,total:candidate.length})
    try{
      const issues=inspection(candidate)
      const {report:validator,cost}=measure(candidate,result.rencana,quality,brief)
      if(pending)validator.verifikasi=pending.table.map(({id,alasan})=>({id,alasan}))
      if(feedback)validator.perbaiki=feedback
      const frame=await reviewFrame(candidate)
      Object.assign(entry,{mode:frame.mode,image:frame.thumbnail,count:candidate.length,issues:issues.length+validator.terkubur.length})
      if(signal.aborted)throw Error()
      const response=await invoke({quality,effort,compact,reference,design,review:true,validator,sourceImage,program:result.program,
        image:frame.image,base:candidate,issues:issues.slice(0,25).map(x=>'#'+x.id+' '+x.reason).join(', ')})
      result[key]=response.usage||{}
      spent+=response.usage?.output??reviewTokens[effort]
      entry.read=String(response.kodeGambar)===frame.code
      if(!entry.read){
        entry.reason='Kode pada gambar tidak terkonfirmasi. Koreksi tidak diterapkan.'
        if(!compact&&pass<limit){compact=true;continue}
        break
      }
      const score=entry.score=visualScore(response.scores)
      entry.findings=response.temuan||[]
      result.keraguan=(response.keraguan||[]).filter(x=>typeof x==='string').slice(0,10)
      if(score===null){
        entry.reason='Penilaian delapan aspek tidak lengkap.'
        if(!compact&&pass<limit){compact=true;continue}
        break
      }
      if(pending){
        if(score<pending.score-2 || (pending.visual && score<=pending.score && !response.teratasi)){
          entry.reason='Koreksi belum terbukti lebih baik. Versi sebelumnya dipertahankan.'
          break
        }
        result.original??=result.parts
        result.parts=candidate
        if(pending.program)result.program=pending.program
        result.koreksi.push({pass:pass-1,table:pending.table})
        entry.accepted=true
        pending=null
        show(candidate,result)
      }
      result.reviewScore=score
      const proposed=response.changes?.length||response.add?.length||response.remove?.length||response.program?.length
      const clean=!issues.length && cost===0 && !result.keraguan.length && !proposed &&
        score>=85 && response.scores.slice(0,5).every(n=>n>=80) && entry.findings.length>0 &&
        (!entry.accepted||response.teratasi===true)
      if(clean){
        result.verified=true
        entry.reason='Geometri dan tinjauan visual lolos.'
        break
      }
      if(readOnly||pass===limit||spent+reviewTokens[effort]>result.reviewBudget){
        entry.reason=readOnly?'Versi revisi diperiksa tanpa mengubah bagian lain.':'Batas tinjauan tercapai. Periksa temuan yang tersisa.'
        break
      }
      if(!proposed){
        entry.reason=feedback='Belum ada koreksi. Periksa kembali proporsi, sambungan, skor rendah dan peringatan per ID.'
        if(!issues.length && cost===0 && score>=80)break
        continue
      }
      let patch=null
      if(response.program?.length){
        const rebuilt=expandProgram(response.program)
        if(rebuilt?.length&&rebuilt.length<=300){
          const grounded=groundAssembly(rebuilt,brief)
          patch={parts:grounded,program:response.program,visual:true,
            table:[{id:0,tindakan:'program',lama:null,baru:null,alasan:'Program akar dirakit ulang ('+grounded.length+' bagian).'}]}
        }
      }
      patch??=repair(candidate,response,result.rencana,quality,brief,initial,true)
      const hash=JSON.stringify(patch.parts)
      const nextIssues=inspection(patch.parts)
      if(seen.has(hash)||!patch.table.length){
        const reason=patch.reason||'Usulan berulang, mengubah penopang terikat atau menambah masalah. Coba koreksi yang lebih kecil.'
        entry.reason=reason
        if(feedback===reason)break
        feedback=reason
        continue
      }
      seen.add(hash)
      pending={...patch,score}
      feedback=null
      entry.reason='Menguji '+(patch.program?'program akar baru':patch.table.length+' koreksi')+' pada gambar berikutnya.'
      report({type:'repair',pass})
    }catch(e){
      result[key]??=e.usage||{}
      spent+=e.usage?.output??reviewTokens[effort]
      if(['output_limit','invalid_model','empty_output','provider_error'].includes(e.code) && !compact && pass<limit && spent+reviewTokens[effort]<=result.reviewBudget){
        entry.reason=(e.code==='output_limit'?'Batas keluaran tercapai.':String(e.message).slice(0,110))+' Putaran berikutnya meminta jawaban langsung dengan gambar baru.'
        compact=true
        continue
      }
      entry.reason=signal.aborted?'Tinjauan dibatalkan.': 'Tinjauan gagal. '+String(e.message||'Render atau respons tidak tersedia.').slice(0,160)
      break
    }
  }
  return result.verified?' Lolos pemeriksaan.':' Perlu ditinjau. '+(trail.at(-1)?.reason||'Tinjauan tidak selesai.')
}
