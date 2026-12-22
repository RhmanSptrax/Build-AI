import {rebuildTraditional, traditionalBrief} from './traditional.js'
import {fitAssembly,endGaps,panelRuns,separateOverlaps} from './assembly-fit.js'
import {houseDetails} from './house-details.js'
import { repairShell } from './shell-fit.js'
import { finishFacade } from './facade.js'
import { buildProfile } from '../lib/auto-build.js'
import { ultraFit } from './ultra-fit.js'
import { fitDetails } from './detail-fit.js'
import {fitSurfaces} from './surface-fit.js'
import {seatWindows,windowWarnings} from './window-frame.js'
import {fitDimensions} from './size-fit.js'
import {reflow} from '../lib/joints.js'
import {groundAssembly,measure} from './mechanical.js'
import {reviewDesign} from './review-loop.js'
import {alignAxes,seatCabin} from './vehicle-axis.js'
import {repairCaps as caps} from '../lib/assembly.js'
import {fitVehicleSurfaces} from './vehicle-surfaces.js'
import { auditDesign } from './quality.js'
import { fitCabin, fitWheelOpenings, openSolidArches } from './wheel-openings.js'
import { fitCarEnvelope } from './car-envelope.js'
import { fitCoupe } from './coupe-fit.js'
import { DEFAULT_MODEL, effortFor } from '../lib/model.js'
import { fitDeck } from './panel-fit.js'
import { fitBuilding, seatDoors } from './building-fit.js'
import { fitShip } from './ship-fit.js'
import { fitGeminiLessons } from './gemini-fit.js'
import { fitHoodTrim, joinGlazing, orientProfiles, formulaProfiles, orientAxles } from './glazing.js'
import { expandMap } from '../lib/grid.js'
import { generateWithBackend, validateParts } from './generator.js'
import { seatLooseGroups, construction, audit, inspection, looseParts, groundVehicle, alignPairs, fitVehicle, fitPanels, relabelDirections, completePairs, dedupeParts } from './geometry.js'
import { applyChanges, reviseParts } from '../lib/edits.js'

function fitArchTrim(parts,brief){
  const trial=openSolidArches(parts,brief)
  if(trial===parts)return parts
  const loose=new Set(looseParts(trial).map(p=>p.id))
  const corrected=trial.map((p,i)=>loose.has(p.id)?parts[i]:p)
  return safeFit(parts,corrected)&&corrected.some((p,i)=>p!==parts[i])?corrected:parts
}

function safeFit(source,trial) {
  return trial !== source && looseParts(trial).length <= looseParts(source).length &&
    inspection(trial).length <= inspection(source).length
}

function repairWindows(parts,description){
  const candidate=seatWindows(parts,description)
  if(candidate===parts||windowWarnings(candidate).length>=windowWarnings(parts).length)return parts
  if(!safeFit(parts,candidate)||audit(candidate).length>audit(parts).length)return parts
  return candidate
}

// Keep the generated design intact except for disconnected parts. A
// sail can miss the mast by its entire width when X and Z are mixed up.
export function seatGeneratedParts(parts, description) {
  if (!parts.length || parts.some(p => p.locked || p.module || p.joint || p.nodeKey) ||
      /terpisah|exploded|melayang|terbang|hover|floating|bercelah|celah sengaja|asimetris|asymmetr|\b(map|peta|kota|city)\b/i.test(description))
    return parts
  const loose = new Set(looseParts(parts).map(p => p.id))
  if (!loose.size) return parts
  let fitted = parts
  const sail = p => loose.has(p.id) && p.diy === 'Right angle triangle' && /\b(layar|sail|jib|headsail)\b/i.test(p.label)
  if (parts.some(sail)) {
    const ship = fitShip(parts, description)
    if (ship !== parts && ship.length === parts.length && ship.every((p,i)=>p.label===parts[i].label)) {
      const next = parts.map((p,i) => sail(p) ? ship[i] : p)
      const remaining = looseParts(next)
      if (remaining.length < loose.size && remaining.every(p => loose.has(p.id)) &&
          audit(next).length <= audit(parts).length) fitted = next
    }
  }
  return seatLooseGroups(fitted)
}

// The same checks drive the dialog and the publication decision.
export function modelIssues(model) {
  const warnings = inspection(model.parts)
  warnings.push(...houseDetails(model.parts,model.brief).issues)
  for (const {patch,...issue} of [...endGaps(model.parts,model.brief),...panelRuns(model.parts,model.brief)]) {
    if (!warnings.some(w=>w.id===issue.id)) warnings.push(issue)
  }
  if (!model.parts.length || model.parts.length>300) return warnings
  const report=(!model.changed && model.pemeriksaan) ||
    measure(model.parts, model.rencana, model.quality, model.brief).report
  for (const id of report.terkubur || []) {
    if (model.parts[id-1]) warnings.push({id, reason:'Tertutup penuh oleh bagian lain'})
  }
  for (const w of [...(report.orientasi||[]), ...(report.tumpang_tindih||[])]) {
    if (!warnings.some(x=>x.id===w.id && x.reason===w.reason && x.other===w.other)) warnings.push(w)
  }
  return warnings
}

function checkedAssembly(parts, description, quality, plan) {
  const fixed = separateOverlaps(fitAssembly(repairShell(parts, description), description),description)
  if (fixed === parts || JSON.stringify(parts) === JSON.stringify(fixed)) return
  const {anchors, report} = measure(fixed, plan, quality, description)
  if (report.terkubur.length || report.tanpa_penopang.length || report.orientasi.length ||
      report.tumpang_tindih.length || inspection(fixed).length) return
  let uid=Math.max(...parts.map(p=>p.uid||p.id))
  return {parts:fixed.map((p,i)=>({...p,uid:p.uid||++uid,anchor:anchors[i]})), pemeriksaan:report}
}

// A complete but invalid assembly must not be appended to like a truncated
// stream. Keep the best complete candidate until a replacement passes.
export async function buildReady(options, generate = build) {
  const {signal,brief,resume,base,singleAttempt}=options
  signal.throwIfAborted()
  const recover=!base&&!singleAttempt&&!options.recheck
  const attempts=recover?2:1
  const localAllowed=recover && !options.image && !resume?.reference && !resume?.needsImage && traditionalBrief(brief)
  let best, pending, failure, feedback
  function remember(result,issues) {
    const score=issues.length
    if(best && best.score<=score)return
    feedback=issues.slice(0,8).map(w=>[
      result.parts[w.id-1]?.label || '#'+w.id,w.reason,result.parts[w.other-1]?.label || ''
    ])
    best={result,score,feedback}
    options.checkpoint?.(recoveryDraft())
  }
  function recoveryDraft(){
    const {result,score,feedback}=best
    return {
      result:{title:'Perbaikan belum selesai',originalTitle:result.originalTitle||result.title,source:'draft',brief,parts:result.parts,
        quality:result.quality||options.quality,reference:result.reference||resume?.reference,
        needsImage:!!options.image&&!result.reference,repairPending:true,geometryFeedback:feedback},
      note:'Rakitan terbaik tersimpan. Masih ada '+score+' temuan yang perlu diperbaiki.'
    }
  }
  if(resume?.repairPending){
    const candidate={...resume,source:'server'}
    const issues=modelIssues(candidate)
    if(!issues.length){
      return {result:{...candidate,repairPending:false,title:resume.originalTitle||brief,source:'fitted'},
        note:'Rakitan tersimpan lolos pemeriksaan ulang.'}
    }
    remember(candidate,issues)
  }
  for(let attempt=0;attempt<attempts;attempt++){
    signal.throwIfAborted()
    const continuing=attempt===0 && !resume?.repairPending && (resume?.parts?.length||0)<300
    let out
    try {
      out=await generate({...options,resume:continuing?resume:undefined,geometryFeedback:feedback, savedReference:resume?.reference,
        // Fresh attempts must not overwrite a better checkpoint on reload.
        preview:best||pending?()=>{}:options.preview,requestBudget:recover?(attempt?5:10):undefined,
        effort:attempt?'none':options.effort})
    } catch(e) {
      signal.throwIfAborted()
      if(!recover || !['invalid_model','empty_output','output_limit','reasoning_cap','incomplete_program','provider_timeout','stream_interrupted'].includes(e.code)){
        if((best || pending) && recover)break
        if(localAllowed && ['provider_unavailable','backend_unavailable','backend_unreachable','rate_limited','stream_interrupted'].includes(e.code)){
          failure=e
          break
        }
        throw e
      }
      failure=e
      if(attempt+1<attempts)options.report({type:'retry'})
      continue
    }
    signal.throwIfAborted()
    const {result}=out
    if(result.source==='draft'){
      if(!pending || result.parts.length>pending.result.parts.length)pending=out
      if(!recover || result.stopped || !result.incomplete || attempt+1===attempts || localAllowed) break
      options.report({type:'retry'})
      continue
    }
    if(!result.pemeriksaan && result.parts.length<=300){
      result.pemeriksaan=measure(result.parts,result.rencana,options.quality,brief).report
    }
    const issues=modelIssues(result)
    if(!issues.length)return out
    if(!recover)throw Error('Model belum ditampilkan karena masih ada '+issues.length+' temuan geometri. '+issues.slice(0,3).map(w=>'#'+w.id+' '+w.reason).join(', ')+'.')
    options.report({type:'repair',count:issues.length})
    remember(result,issues)
    if(result.parts.length<=300){
      const repaired=refineSaved(result)
      if(repaired){
        const remaining=modelIssues(repaired)
        if(!remaining.length)return {result:{...repaired,source:result.source,aiModel:result.aiModel,original:result.parts},
          note:out.note+' Sambungan diperbaiki dan diperiksa ulang.'}
        remember(repaired,remaining)
      }
    }
  }
  signal.throwIfAborted()
  if(localAllowed){
    const recovery=rebuildTraditional(brief,best?.result.parts||pending?.result.parts||resume?.parts||[])
    if(recovery){
      const {report,anchors}=measure(recovery,undefined,options.quality,brief)
      const result={brief,title:'Rumah Jepang Tradisional',source:'procedural',quality:options.quality,
        parts:recovery.map((p,i)=>({...p,anchor:anchors[i]})),pemeriksaan:report,qualityCheck:auditDesign(recovery)}
      if(!report.tanpa_penopang.length && !modelIssues(result).length)
        return {result,note:'Rakitan AI belum lolos. Rumah disusun ulang secara lokal dengan ukuran terhitung dan diperiksa ulang.'}
    }
  }
  if(best){
    if(options.checkpoint)return recoveryDraft()
    throw Error('Model belum ditampilkan karena masih ada '+best.score+' temuan geometri.')
  }
  if(pending)return pending
  throw failure
}
export async function build({
  brief,
  quality = 'Detail',
  effort,
  singleAttempt = false,
  requestBudget = 6,
  savedReference,
  geometryFeedback,
  recheck = false,
  image,
  signal,
  report,
  preview,
  base,
  target,
  revise,
  scope,
  resume,
  // Heuristic fitters rewrite rotations and positions by guessing from
  // part labels. Off by default so the model's own design is what renders.
  autoFit = false,
  // The screenshot review costs minutes per pass. Only on request.
  autoReview = false,
}) {
  const aiModel = DEFAULT_MODEL
  effort = effortFor(resume?.quality || quality, resume?.effort || effort)
  const invoke = (job, progress, abort = signal) =>
    generateWithBackend(brief, progress, abort, { model: aiModel, effort, ...job })
  const special = (phase) => (e) => report({ type: phase, contactOnly: e.type === 'ping' })
  async function inspectEdit(out){
    const edited=out.result
    for(const k of ['reviews','reviewScore','reviewUsage','followupUsage','thirdUsage','fourthUsage','qualityCheck','pemeriksaan','koreksi'])delete edited[k]
    edited.verified=false
    edited.reviewSkipped="Tinjauan visual tidak dijalankan."
    if(typeof document!=='undefined' && edited.parts.length<=300)
      out.note+=await reviewDesign(edited,{brief,quality,effort,signal,report,readOnly:true,sourceImage:image,
        invoke:job=>invoke(job,special('review'))})
    return out
  }
  if ((revise || target) && !resume && base.parts.length > 300) {
    const id = target || scope
    const selected = base.parts[id - 1]
    if (!selected) throw Error('Pilih blok pada peta sebelum merevisi.')
    const rows = selected.module ? base.parts.filter((p) => p.module === selected.module) : [selected]
    if (rows.length > 300) throw Error('Blok ini terlalu besar.')
    const start = rows[0].id - 1
    report({ type: 'edit' })
    const patch = await invoke(
      {
        revise: !target,
        target: target ? target - start : undefined,
        base: rows.map((p, i) => ({ ...p, id: i + 1 })),
        quality,
        effort,
        image,
      },
      special('edit'),
    )
    const local = reviseParts(
      rows.map((p, i) => ({ ...p, id: i + 1 })),
      patch,
      brief,
    )
    const delta = local.parts.length - rows.length
    const merged = [
      ...base.parts.slice(0, start),
      ...local.parts.map((p) => ({ ...p, module: selected.module })),
      ...base.parts.slice(start + rows.length),
    ]
    if (merged.length > 20000) throw Error('Batas peta tercapai.')
    const parts = merged.map((p, i) => ({
      ...p,
      id: i + 1,
      copyOf: p.copyOf > start + rows.length ? p.copyOf + delta : p.copyOf,
    }))
    return inspectEdit({
      result: {
        ...base,
        aiModel,
        source: 'server',
        parts,
        usage: patch.usage,
        effort,
        changed: local.changed.map((n) => n + start),
        original: undefined,
      },
      note: (selected.module || selected.label) + ' · ' + local.summary,
    })
  }
  if (revise && !target && !resume) {
    report({ type: 'edit' })
    const patch = await invoke({ revise: true, base: base.parts, quality, effort, image }, special('edit'))
    const update = reviseParts(base.parts, patch, brief)
    return inspectEdit({
      result: { ...base, ...update, aiModel, usage: patch.usage, effort, original: undefined, source: 'server' },
      note: update.summary,
    })
  }
  if (target) {
    if (base.parts[target - 1]?.locked) throw Error('Buka kunci bagian ini dahulu.')
    report({ type: 'edit' })
    const { changes, usage } = await invoke({ target, base: base.parts, quality }, special('edit'))
    const parts = applyChanges(base.parts, changes, target)
    if (JSON.stringify(parts[target - 1]) === JSON.stringify(base.parts[target - 1]))
      throw Error('Bagian belum berubah. Perjelas warna, ukuran atau posisinya.')
    const changed=parts.filter((p,i)=>JSON.stringify(p)!==JSON.stringify(base.parts[i])).map(p=>p.id)
    return inspectEdit({
      result: {
        ...base,
        aiModel,
        parts,
        changed,
        usage,
        effort,
        original: undefined,
        source: 'server',
      },
      note: changed.length>1 ? 'Bagian #'+target+' dan '+(changed.length-1)+' bagian terkait diselaraskan.' : 'Hanya bagian #' + target + ' yang direvisi.',
    })
  }
  let enhancement = resume?.enhancement
  let imageUsage = resume?.imageUsage
  let reference = resume?.reference || savedReference
  if (image && !reference) {
    report({ type: 'describe' })
    const info = await invoke({ image, describe: true }, special('describe'))
    imageUsage = info.usage
    reference = info.description
    if (!reference) throw Error('Gambar tidak terbaca.')
    report({ type: 'reference', reference })
  }
  let result, previousUsage
  let note = ''
  let attemptEffort = effortFor(quality, effort)
  let jsonFix
  let partial = resume?.parts || []
  const show = (parts, complete) => preview(parts, complete, reference, enhancement)
  if (resume) show(partial)
  if(recheck){
    result={parts:base.parts,title:base.title,rencana:base.rencana,source:'server',original:base.parts}
    reference=base.reference
  }
  // Bound the whole build, including retries before the first part. Never discard
  // a streamed prefix just because an earlier request returned no geometry.
  const maxRequests = Math.min(10,requestBudget)
  let stalls = 0
  const geometryKey = p => JSON.stringify([p.diy, p.pos, p.scale ?? [1,1,1], p.rot ?? [0,0,0]])
  for (let attempt = 0; !recheck && attempt < maxRequests; attempt++) {
    const prefix = partial.slice()
    const seen = new Set(prefix.map(geometryKey))
    const isNew = (part, keys) => {
      const key = geometryKey(part)
      if (keys.has(key)) return false
      keys.add(key)
      return true
    }
    const progress = (e) => {
      if (e.type === 'enhanced') enhancement = e.enhancement
      if (e.type === 'part' && e.part) {
        if (!isNew(e.part, seen)) return
        if (partial.length >= 300) throw Object.assign(Error('Batas 300 bagian tercapai.'), {code:'part_limit'})
        partial = [...partial, { ...e.part, id: partial.length + 1, step: Math.max(prefix.at(-1)?.step || 1, e.part.step || 1) }]
        show(partial)
      }
      report({
        ...e,
        ...(e.count !== undefined
          ? { count: partial.length, total: e.total ? prefix.length + e.total : null }
          : {}),
      })
    }
    try {
      if (prefix.length >= 300) throw Object.assign(Error('Batas 300 bagian tercapai.'), {code:'part_limit'})
      result = await invoke(
        { quality, effort: attemptEffort, image, geometryFeedback:prefix.length?undefined:geometryFeedback, retry: attempt > 0, jsonFix, reference, base: prefix.length ? prefix : undefined,
          enhance: !resume && attempt === 0, design: enhancement?.detail },
        progress,
      )
      enhancement = result.enhancement || enhancement
      const missingRoof = parts => /\b(rumah|house|villa|pondok)\b/i.test(brief) &&
        !/tanpa atap|terbuka|roofless|hanya|only|kerangka|denah|potongan|interior|diorama|peta|map/i.test(brief) &&
        parts.some(p=>/dinding|wall/i.test(p.label)) &&
        !parts.some(p=>/atap|roof|dak|plafon|penutup atas|ceiling|kubah/i.test(p.label) && !/teras|kanopi|garasi/i.test(p.label))
      if (prefix.length || result.more || (!result.grid && missingRoof(result.parts))) {
        const keys = new Set(prefix.map(geometryKey))
        const additions = result.parts.filter(p => isNew(p, keys))
        const lastStep = prefix.at(-1)?.step || 1
        const shift = Math.max(0, lastStep - (additions[0]?.step || lastStep))
        const merged = prefix.concat(additions.map(p => ({...p, step:Math.min(12,p.step+shift)})))
        partial = validateParts(merged.slice(0,300)) || prefix
        result.parts = partial
        // The returned program describes only the tail, never the full assembly.
        if (prefix.length) delete result.program
        // A syntactically valid continuation can still end at the walls.
        if (merged.length > 300 || result.more || !additions.length || missingRoof(partial)) {
          throw Object.assign(Error('Rakitan belum lengkap.'), {
            code:merged.length > 300 ? 'part_limit' : 'incomplete_tail', usage:result.usage,
          })
        }
        note = 'Rakitan selesai setelah melanjutkan dari ' + prefix.length + ' bagian tersimpan.'
      }
      break
    } catch (e) {
      signal.throwIfAborted()
      if (singleAttempt) throw e
      if (e.usage) {
        previousUsage ??= {}
        for (const field of ['input','output','reasoning']) {
          if (Number.isFinite(e.usage[field])) previousUsage[field]=(previousUsage[field]||0)+e.usage[field]
        }
      }
      // Never continue a hollow scaffold as if its structural stages exist.
      if (e.code === 'incomplete_program' && !prefix.length && attempt < 2) {
        partial = []
        report({ type: 'retry', count: 0 })
        continue
      }
      if (
        !partial.length &&
        attempt < 2 &&
        ['provider_timeout', 'invalid_model', 'empty_output', 'output_limit', 'reasoning_cap','stream_interrupted'].includes(e.code)
      ) {
        // A length cutoff before any part means reasoning ate the whole budget.
        // Retry once without reasoning at the same quality target instead of
        // failing the build outright.
        if (['output_limit','reasoning_cap','invalid_model'].includes(e.code)) attemptEffort = 'none'
        if (e.code === 'invalid_model') jsonFix = e.message
        report({ type: 'retry' })
        note = e.code === 'output_limit' || e.code === 'reasoning_cap'
          ? 'Batas token tercapai sebelum bagian keluar. Mencoba lagi tanpa reasoning pada kualitas yang sama.'
          : 'Permintaan awal belum menghasilkan model. Kualitas dipertahankan.'
        continue
      }
      if (partial.length) {
        stalls = partial.length > prefix.length ? 0 : stalls + 1
        const permanent = ['rate_limited','part_limit','provider_error','provider_unavailable'].includes(e.code) ||
          (e.status >= 400 && e.status < 500)
        if (!permanent && attempt + 1 < maxRequests && stalls < 2 && partial.length < 300) {
          attemptEffort = 'none'
          partial = validateParts(partial)
          report({ type: 'resume', count: partial.length, total: null, label: null })
          continue
        }
        return {
          result: {
            title: 'Draf belum lengkap',
            parts: validateParts(partial),
            source: 'draft',
            incomplete:true,
            stopped:permanent && e.code!=='part_limit',
            aiModel,
            usage: e.usage,
            quality,
            effort: attemptEffort,
            brief,
            reference,
            enhancement,
            imageUsage,
            needsImage: !!image && !reference,
          },
          note: partial.length >= 300
            ? 'Batas 300 bagian tercapai. Rakitan perlu disusun ulang.'
            : (permanent ? e.message : stalls >= 2 ? 'AI belum menambahkan bagian baru.' : 'Lanjutan otomatis belum selesai.') +
              ' ' + partial.length + ' bagian tersimpan. Pilih Lanjutkan proses untuk meneruskan.',
        }
      }
      throw e
    }
  }
  result = {
    ...result,
    aiModel,
    previousUsage,
    enhancement,
    imageUsage,
    brief,
    quality,
    reference,
    effort: attemptEffort,
  }
  const description=[brief,result.title,reference].join(' ')
  const building=/rumah|gedung|bangunan|house|tower|apartemen|villa|sekolah|kastil|toko|istana/i.test(description)
  if(!autoFit){
    // Preserve stored edits, explicit joints and the unadjusted version.
    if(result.parts.some(p=>p.joint)) result.parts=reflow(result.parts)
    if(!result.grid) result.parts=groundAssembly(result.parts,description)
    if (!result.grid && !recheck && !base) {
      const detailed = fitDetails(result.parts, description, quality)
      if (detailed !== result.parts) {
        result.original ??= result.parts
        result.parts = detailed
        note += ' Ukuran dan sambungan detail diselaraskan.'
      }
      const seated = seatGeneratedParts(result.parts, description)
      if (seated !== result.parts) {
        result.original ??= result.parts
        result.parts = seated
        note += ' Bagian yang terlepas dirapatkan ke penopangnya.'
      }
    }
  }else{
  const aligned=seatCabin(alignAxes(result.parts,description),description)
  if(aligned!==result.parts){
    result.original??=result.parts
    result.parts=aligned
    note+=' Sambungan kabin dan arah kendaraan diselaraskan.'
  }
  const original=result.parts
  const constrained=original.some(p=>p.joint)
  if (constrained) result.parts=reflow(original)
  else {
    note+=fitLocal(result,brief,quality,description,building,'',signal,report)
    if(building&&!result.parts[0].module)result.parts=construction(result.parts)
  }
  if(!result.grid){
    const baseline=groundAssembly(original,description)
    result.parts=groundAssembly(result.parts,description)
    if((result.parts.length>caps[quality] && baseline.length<=caps[quality]) ||
      (result.rencana && measure(result.parts,result.rencana,quality,brief).cost>measure(baseline,result.rencana,quality,brief).cost)){
      result.parts=baseline
      note='Susunan dasar dipertahankan setelah validasi.'
    }
    if(!resume && !recheck && result.parts.length>caps[quality])throw Error('Desain melebihi batas '+caps[quality]+' bagian. Model tidak dipotong.')
  }
  if(!result.grid){
    const trim=fitArchTrim(result.parts,description)
    if(trim!==result.parts){
      result.original??=original
      result.parts=trim
      note+=' Lengkung roda disesuaikan dengan radius dan posisi poros ban.'
    }
  }
  if(!result.grid){
    const sized=fitDimensions(result.parts,result.rencana,quality,description)
    if(sized!==result.parts){
      result.original??=result.parts
      result.parts=sized
      note+=' Dimensi luar disesuaikan dengan rencana.'
    }
  }
  const windows=repairWindows(result.parts,description)
  if(windows!==result.parts){
    result.original??=result.parts
    result.parts=windows
    note+=' Kaca diselaraskan dengan atap dan ambang bodi.'
  }
  }
  const fittedSurfaces=autoFit?fitSurfaces(result.parts):result.parts
  if(fittedSurfaces!==result.parts){
    result.original??=result.parts
    result.parts=fittedSurfaces
    note+=' Arah dan posisi bagian diselaraskan dengan penopangnya.'
  }
  if(quality==='Ultra' && !result.grid && !recheck && !base) {
    const shaped=finishFacade(ultraFit(result.parts,description),description)
    if(shaped!==result.parts) {
      result.original ??= result.parts
      result.parts=shaped
      note+=' Kontur dan detail disesuaikan dengan ukuran rakitan.'
    }
  }
  if(!result.grid && !base && !recheck){
    const assembly=checkedAssembly(result.parts,description,quality,result.rencana)
    if(assembly){
      result.original??=result.parts
      result.parts=assembly.parts
      note+=' Posisi bagian dan sambungan diperbaiki lalu diperiksa ulang.'
    }
  }
  show(result.parts, result)
  if((autoReview || recheck) && typeof document!=='undefined'){
    note+=await reviewDesign(result,{brief,quality,effort,signal,report,show,reference,sourceImage:image,
      design:enhancement?.detail,invoke:job=>invoke(job,special('review'))})
  }else{
    result.verified=false
    result.reviewSkipped= 'Tinjauan visual tidak dijalankan.'
    note+=' '+result.reviewSkipped
  }
  if (result.grid && /\b(map|peta|kota|city)\b/i.test(brief)) {
    result.verified=false
    note=note.replace("Lolos pemeriksaan.","Blok dasar lolos pemeriksaan.")+" Periksa ulang sambungan antarblok." 
    const mapped = expandMap(result.parts, result.grid)
    if (mapped) {
      note += ' ' + mapped.length / result.parts.length + ' blok dari rancangan AI. Lihat Grup & Salin.'
      result.parts = mapped
      if (result.original) result.original = expandMap(result.original, result.grid)
    } else note += ' Ukuran pengulangan peta tidak valid. Satu blok tetap disimpan.'
  }
  if(!result.grid){
    result.qualityCheck=auditDesign(result.parts)
    if(result.verified)result.qualityCheck.visualScore=result.reviewScore
    const {report:check,anchors}=measure(result.parts,result.rencana,quality,brief)
    result.parts=result.parts.map((p,i)=>({...p,anchor:anchors[i]}))
    const [lebar,tinggi,panjang]=check.ukuran
    result.pemeriksaan={...check,jumlah_part:result.parts.length,ukuran_akhir:{panjang,lebar,tinggi},
      part_tanpa_anchor:check.tanpa_penopang,part_menyentuh_tanah:check.kontak_tanah,keraguan:result.keraguan||[]}
    if(check.atap.length)note+=' Atap masih perlu diperiksa.'
    if(check.tumpang_tindih.length)note+=' Ada dugaan tumpang tindih.'
    if(check.terkubur.length)note+=' Periksa '+check.terkubur.length+' bagian yang tertutup penuh.'
    if(check.jumlah>check.batas)note+=' Anggaran bagian terlampaui.'
    if(check.deviasi.includes(null))note+=' Target ukuran tidak lengkap, toleransi belum dapat dipastikan.'
    if(check.deviasi.some(x=>Math.abs(x)>.03))note+=' Ukuran meleset lebih dari 3%.'
    if(check.tanpa_penopang.length)note+=' Masih ada '+check.tanpa_penopang.length+' bagian tanpa penopang.'
  }
  delete result.grid
  return { result, note: note.trim() }
}

// Reapply the geometry checks to a saved model. No AI request and no
// template. The caller records a separate, reversible history entry.
export function refineSaved(model) {
  const {parts,quality=buildProfile(model.brief || model.title || '').quality}=model
  if (!parts.length || parts.length>300 || parts.some(p=>p.locked || p.module) || model.source==='draft') return
  const description=[model.brief,model.title].filter(Boolean).join(' ')
  const assembly=checkedAssembly(parts,description,quality,model.rencana)
  if(assembly)return {...model,...assembly,reviews:[],verified:false,koreksi:undefined,qualityCheck:auditDesign(assembly.parts),
    source:'fitted',aiModel:undefined,original:undefined,changed:undefined}
  const result={parts}
  const building=/rumah|gedung|bangunan|house|tower|apartemen|villa|sekolah|kastil|toko|istana/i.test(description)
  if(parts.some(p=>p.joint)) result.parts=groundAssembly(reflow(parts),description)
  else fitLocal(result,model.brief||description,quality,description,building,'',new AbortController().signal,()=>{})
  let updated=seatCabin(alignAxes(fitArchTrim(fitGeminiLessons(result.parts),description),description),description)
  updated=fitDetails(fitSurfaces(repairWindows(updated,description)),description,quality)
  if (quality==='Ultra') updated=finishFacade(ultraFit(updated,description),description)
  if (building && !updated.some(p=>p.joint) && !updated[0].module) updated=construction(updated)
  updated=fitAssembly(updated,description)
  if (updated===parts || JSON.stringify(updated)===JSON.stringify(parts)) return
  if (updated.length!==parts.length) {
    if (parts.some(p=>p.anchor)) updated=construction(updated)
    updated=updated.map((p,i)=>({...p,id:i+1,uid:i+1}))
  }
  const {anchors,report:check}=measure(updated,model.rencana,quality,description)
  updated=updated.map((p,i)=>({...p,anchor:anchors[i]}))
  return {...model,reviews:[],verified:false,pemeriksaan:check,koreksi:undefined,parts:updated,qualityCheck:auditDesign(updated),source:'fitted',aiModel:undefined,original:undefined,changed:undefined}
}

function fitLocal(result, brief, quality, description, building, note, signal, report) {
  const initialParts = result.parts
  const initialNote = note
  const fitAll = (input) => {
    let parts = input
    const notes = []
    signal.throwIfAborted()
    report({ type: 'fit', count: parts.length, total: parts.length, label: null })
    const deduped = dedupeParts(parts)
    if (deduped !== parts) {
      notes.push( ' ' + (parts.length - deduped.length) + ' bagian duplikat persis dibuang.')
      parts = validateParts(deduped)
    }
    const gemini = fitGeminiLessons(parts)
    if (gemini !== parts) {
      parts = validateParts(gemini)
      notes.push(' Roda, bumper, layar, dan kipas diperbaiki mengikuti pelajaran model Gemini.')
    }
    const labeled = relabelDirections(parts, brief)
    const relabeled = /\b\d+\s*(bagian|parts?|komponen)\b/i.test(brief) ? labeled : completePairs(labeled, brief)
    if (relabeled !== parts) {
      parts = validateParts(relabeled)
    }
    signal.throwIfAborted()
    const aligned = alignPairs(parts, description)
    if (aligned !== parts) {
      parts = aligned
      notes.push( ' Pasangan kiri dan kanan diselaraskan.')
    }
    const axles = orientAxles(parts, description)
    if (axles !== parts && inspection(axles).length <= inspection(parts).length) {
      parts = validateParts(axles)
      notes.push( ' Arah poros roda diselaraskan.')
    }
    const profiles = formulaProfiles(orientProfiles(parts, description), description)
    const previousWarnings = profiles === parts ? null : new Set(inspection(parts).map(w => JSON.stringify(w)))
    if (previousWarnings && inspection(profiles).every(w => previousWarnings.has(JSON.stringify(w)))) {
      parts = validateParts(profiles)
      notes.push( ' Arah profil disesuaikan dengan ukuran kendaraan.')
    }
    const fitted = fitVehicle(parts, description)
    if (fitted !== parts) {
      parts = fitted
      notes.push( ' Sambungan kendaraan dirapatkan.')
    }
    const grounded = groundVehicle(parts, description)
    if (grounded !== parts) {
      notes.push( ' Posisi kendaraan disesuaikan ke tanah.')
      parts = grounded
    }
    if (building && !parts[0].module) parts = construction(parts)
    const glazing = joinGlazing(parts, description)
    if (glazing !== parts) {
      const originalIssues = new Set(audit(parts).map(x => [x.id, x.reason].join(':')))
      if (audit(glazing).every(x => originalIssues.has([x.id, x.reason].join(':')))) {
        parts = validateParts(glazing)
        notes.push( ' Kaca samping disambungkan ke pilar dengan panel sudut DIY.')
      }
    }
    const deck = fitDeck(parts, description)
    if (deck !== parts) {
      const before = new Set(inspection(parts).map(w => JSON.stringify(w)))
      if (inspection(deck).every(w => before.has(JSON.stringify(w)))) {
        parts = validateParts(deck)
        notes.push( ' Geladak disesuaikan dengan lebar lambung.')
      }
    }
    const fittedPanels = fitPanels(parts, quality, description)
    if (fittedPanels !== parts) {
      const count = fittedPanels.filter((p, i) => p !== parts[i]).length
      notes.push( ' Sambungan ' + count + ' bagian dirapikan.')
      parts = fittedPanels
    }
    const buildingFit = fitBuilding(parts, description)
    if (buildingFit !== parts) {
      parts = validateParts(buildingFit)
      notes.push( ' Atap dan pintu depan dinormalkan.')
    }
    const shipFit = fitShip(parts, description)
    if (shipFit !== parts) {
      parts = validateParts(shipFit)
      notes.push( ' Tiang, layar, dan tali kapal diluruskan.')
    }
    return { parts, notes }
  }
  {
    const fittedAll = fitAll(result.parts)
    if (fittedAll.parts !== result.parts) result.original ??= result.parts
    result.parts = fittedAll.parts
    note += fittedAll.notes.join('')
  }
  const coupe = fitCoupe(result.parts, description)
  if (coupe !== result.parts && inspection(coupe).length <= inspection(result.parts).length &&
      looseParts(coupe).length <= looseParts(result.parts).length) {
    result.original ??= result.parts
    result.parts = coupe
    note += ' Kabin coupe diselaraskan dengan bodi dan garis atap.'
  }
  const envelope = fitCarEnvelope(result.parts, description)
  if (envelope !== result.parts && inspection(envelope).length <= inspection(result.parts).length &&
      looseParts(envelope).length <= looseParts(result.parts).length) {
    result.original ??= result.parts
    result.parts = envelope
    note += ' Profil mobil disesuaikan dengan batas bodi dan roda.'
  }
  const trim = fitHoodTrim(result.parts, description)
  if (trim !== result.parts) {
    const before = new Set(inspection(result.parts).map(w=>JSON.stringify(w)))
    if (inspection(trim).every(w=>before.has(JSON.stringify(w)))) {
      result.original ??= result.parts
      result.parts = validateParts(trim)
      note += ' Ujung panel kap dirapikan mengikuti batas bumper.'
    }
  }
  const buildingRefit = fitBuilding(result.parts, description)
  if (buildingRefit !== result.parts) {
    result.original ??= result.parts
    result.parts = validateParts(buildingRefit)
  }
  const shipRefit = fitShip(result.parts, description)
  if (shipRefit !== result.parts) {
    result.original ??= result.parts
    result.parts = validateParts(shipRefit)
  }
  // A late review or a new shell can invalidate an earlier alignment.
  const cabin = fitCabin(result.parts, description)
  if (safeFit(result.parts,cabin)) {
    result.original ??= result.parts
    result.parts = cabin
    note += ' Kaca disambungkan ke tepi atap dan bodi.'
  }
  const openings = fitWheelOpenings(result.parts, description)
  if (safeFit(result.parts,openings)) {
    result.original ??= result.parts
    result.parts = openings
    note += ' Panel bodi mengikuti bukaan roda.'
  }
  const finalFit = alignPairs(fitPanels(result.parts, quality, description), description)
  if (safeFit(result.parts,finalFit)) {
    result.original ??= result.parts
    result.parts = finalFit
  }
  const surfaced = fitVehicleSurfaces(result.parts, description)
  if (safeFit(result.parts,surfaced)) {
    result.original ??= result.parts
    result.parts = surfaced
    note += ' Posisi detail mengikuti permukaan kendaraan.'
  }
  if (initialParts !== result.parts) {
    const before = auditDesign(initialParts)
    const after = auditDesign(result.parts)
    if (after.cost > before.cost || after.issues.length > before.issues.length) {
      result.parts = initialParts
      if (result.original === initialParts) delete result.original
      note = initialNote + ' Susunan awal dipertahankan karena koreksi lokal menambah masalah.'
    }
  }
  if (building) {
    const seated=seatDoors(result.parts)
    if (safeFit(result.parts,seated)) {
      result.original ??= result.parts
      result.parts=seated
    }
  }
  return note
}
