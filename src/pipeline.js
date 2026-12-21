import {groundAssembly,measure,repair} from './mechanical.js'
import {caps} from '../lib/assembly.js'
import {fitVehicleSurfaces} from './vehicle-surfaces.js'
import { auditDesign, visualScore } from './quality.js'
import { fitCabin, fitWheelOpenings } from './wheel-openings.js'
import { fitCarEnvelope } from './car-envelope.js'
import { fitCoupe } from './coupe-fit.js'
import { DEFAULT_MODEL, effortFor } from '../lib/model.js'
import { fitDeck } from './panel-fit.js'
import { fitBuilding, seatDoors } from './building-fit.js'
import { fitShip } from './ship-fit.js'
import { fitHoodTrim, joinGlazing, orientProfiles, formulaProfiles, orientAxles } from './glazing.js'
import { expandMap } from '../lib/grid.js'
import { generateWithBackend, validateParts } from './generator.js'
import { construction, audit, inspection, looseParts, render, groundVehicle, alignPairs, fitVehicle, fitPanels, relabelDirections, completePairs, dedupeParts } from './geometry.js'
import { applyChanges, reviseParts } from '../lib/edits.js'

function safeFit(source,trial) {
  return trial !== source && looseParts(trial).length <= looseParts(source).length &&
    inspection(trial).length <= inspection(source).length
}

export async function build({
  brief,
  quality = 'Detail',
  effort,
  enhance = true,
  singleAttempt = false,
  reviewEnabled = true,
  candidateCount = 1,
  image,
  signal,
  report,
  preview,
  base,
  target,
  revise,
  scope,
  resume,
}) {
  const aiModel = DEFAULT_MODEL
  effort = effortFor(resume?.quality || quality, resume?.effort || effort)
  const invoke = (job, progress, abort = signal) =>
    generateWithBackend(brief, progress, abort, { model: aiModel, effort, ...job })
  const special = (phase) => (e) => report({ type: phase, contactOnly: e.type === 'ping' })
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
    return {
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
    }
  }
  if (revise && !target && !resume) {
    report({ type: 'edit' })
    const patch = await invoke({ revise: true, base: base.parts, quality, effort, image }, special('edit'))
    const update = reviseParts(base.parts, patch, brief)
    return {
      result: { ...base, ...update, aiModel, usage: patch.usage, effort, original: undefined, source: 'server' },
      note: update.summary,
    }
  }
  if (target) {
    if (base.parts[target - 1]?.locked) throw Error('Buka kunci bagian ini dahulu.')
    report({ type: 'edit' })
    const { changes, usage } = await invoke({ target, base: base.parts, quality }, special('edit'))
    const parts = applyChanges(base.parts, changes, target)
    if (JSON.stringify(parts[target - 1]) === JSON.stringify(base.parts[target - 1]))
      throw Error('Bagian belum berubah. Perjelas warna, ukuran atau posisinya.')
    return {
      result: {
        ...base,
        aiModel,
        parts,
        changed: [target],
        usage,
        effort,
        original: undefined,
        source: 'server',
      },
      note: 'Hanya bagian #' + target + ' yang direvisi.',
    }
  }
  let enhancement = resume?.enhancement
  let imageUsage = resume?.imageUsage
  let reference = resume?.reference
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
  for (let attempt = 0; attempt < 3; attempt++) {
    const prefix = partial.slice()
    const progress = (e) => {
      if (e.type === 'enhanced') enhancement = e.enhancement
      if (e.type === 'part' && e.part) {
        if (partial.length >= 300) throw Error('Batas 300 bagian tercapai.')
        partial = [...partial, { ...e.part, id: partial.length + 1 }]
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
      result = await invoke(
        { quality, effort: attemptEffort, image, retry: attempt > 0, jsonFix, reference, base: prefix.length ? prefix : undefined,
          enhance: enhance && !resume && attempt === 0, design: enhancement?.detail },
        progress,
      )
      enhancement = result.enhancement || enhancement
      if (prefix.length) {
        const keys = new Set()
        const parts = [...prefix, ...result.parts].filter((p) => {
          const key = JSON.stringify([p.diy, p.pos, p.scale, p.rot])
          if (keys.has(key)) return false
          keys.add(key)
          return true
        })
        result.parts = validateParts(parts)
        note = 'Dilanjutkan dari ' + prefix.length + ' bagian tersimpan.'
      }
      break
    } catch (e) {
      signal.throwIfAborted()
      if (singleAttempt) throw e
      previousUsage = e.usage || {}
      if (
        !partial.length &&
        attempt < 2 &&
        ['provider_timeout', 'invalid_model', 'empty_output', 'output_limit'].includes(e.code) &&
        quality !== 'Cepat'
      ) {
        // A length cutoff before any part means reasoning ate the whole budget.
        // Retry once without reasoning at the same quality target instead of
        // failing the build outright.
        if (e.code === 'output_limit') attemptEffort = 'none'
        if (e.code === 'invalid_model') jsonFix = e.message
        report({ type: 'retry' })
        note = e.code === 'output_limit'
          ? 'Batas token tercapai sebelum bagian keluar. Mencoba lagi tanpa reasoning pada kualitas yang sama.'
          : 'Permintaan awal belum menghasilkan model. Kualitas dipertahankan.'
        continue
      }
      if (partial.length) {
        if (attempt === 0 && partial.length < 300 && e.code !== 'rate_limited') {
          if (e.code === 'output_limit') attemptEffort = 'none'
          report({ type: 'resume' })
          continue
        }
        return {
          result: {
            title: 'Draf belum lengkap',
            parts: validateParts(partial),
            source: 'draft',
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
          note:
            e.code === 'output_limit'
              ? e.message + ' Draf disimpan.'
              : 'Koneksi atau generasi terputus. Bagian yang sudah diterima tetap tersedia.',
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
  const pool=[result]
  const failures=[]
  if(!resume && !singleAttempt && !result.grid && reviewEnabled){
    for(let variant=2;variant<=Math.min(3,candidateCount);variant++){
      signal.throwIfAborted()
      report({type:'fit',label:'Kandidat '+variant+' / 3',count:variant,total:3})
      try{
        const next=await invoke({quality,effort:attemptEffort,image,reference,variant,enhance,design:enhancement?.detail},special('candidate'))
        if(!next.grid)pool.push(next)
      }catch(e){signal.throwIfAborted();failures.push(e.usage||{})}
    }
  }
  const candidates=pool.map((raw,i)=>{
    const item={...raw}
    const description=[brief,item.title,reference].join(' ')
    const building=/rumah|gedung|bangunan|house|tower|apartemen|villa|sekolah|kastil|toko|istana/i.test(description)
    let message=fitLocal(item,brief,quality,description,building,'',signal,report)
    if(building&&!item.parts[0].module)item.parts=construction(item.parts)
    if(!item.grid){
      const baseline=groundAssembly(raw.parts,description)
      item.parts=groundAssembly(item.parts,description)
      if(item.parts.length>caps[quality] && baseline.length<=caps[quality] ||
        (raw.rencana && measure(item.parts,raw.rencana,quality,brief).cost>measure(baseline,raw.rencana,quality,brief).cost)){
        item.parts=baseline
        message=' Susunan dasar dipertahankan setelah validasi.'
      }
    }
    const check=measure(item.parts,item.rencana,quality,brief)
    return {item,message,index:i,cost:check.cost+(check.report.deviasi.includes(null)?10:0)}
  }).sort((a,b)=>a.cost-b.cost)
  const winner=candidates.find(c=>resume || c.item.grid || c.item.parts.length<=caps[quality])
  if(!winner)throw Error('Semua kandidat melebihi batas '+caps[quality]+' bagian. Tidak ada model yang dipotong.')
  const metadata={aiModel,previousUsage,enhancement,imageUsage,brief,quality,reference,effort:attemptEffort}
  result={...winner.item,...metadata}
  note+=winner.message
  if(pool.length>1||failures.length){
    result.alternativeUsage=[...pool.filter((_,i)=>i!==winner.index).map(x=>x.usage||{}),...failures]
    result.candidates=candidates.map(c=>({index:c.index+1,cost:c.cost,count:c.item.parts.length}))
    note+=' Kandidat '+(winner.index+1)+' terpilih dari '+pool.length+' hasil valid.'
    if(failures.length)note+=' '+failures.length+' permintaan kandidat gagal.'
  }
  show(result.parts, result)
  const passes = !reviewEnabled || singleAttempt || result.grid || typeof document==='undefined'
    ? 0 : ({Cepat:2,Detail:2,Ultra:3}[quality] || 1)
  const repairBaseline=measure(result.parts,result.rencana,quality,brief).report
  let bestReviewed
  const seen = new Set([JSON.stringify(result.parts)])
  for (let pass = 1; pass <= passes; pass++) {
    if (signal.aborted) break
    const usageKey = ['reviewUsage','followupUsage','thirdUsage','fourthUsage'][pass-1]
    report({ type: 'review', pass, count: result.parts.length, total: result.parts.length, label: null })
    try {
      const issues = inspection(result.parts)
        .slice(0, 25)
        .map((x) => '#' + x.id + ' ' + x.reason)
        .join(', ')
      const validator=measure(result.parts,result.rencana,quality,brief).report
      const screenshot = render(
        result.parts,
        [0, 0.76, [Math.PI / 2, 0], [Math.PI, 0], [-Math.PI / 2, 0], [0, Math.PI / 2], [-2.38,.3], [.55,.05]],
        320,
      ).toDataURL('image/jpeg', 0.82)
      const response = await invoke(
        { quality, reference, design: enhancement?.detail, review: true, validator, sourceImage: image, image: screenshot, base: result.parts, issues },
        special('review'),
      )
      result[usageKey] = response.usage || {}
      const score=visualScore(response.scores)
      if(score!==null){
        const cost=measure(result.parts,result.rencana,quality,brief).cost
        if(bestReviewed && score<bestReviewed.score && bestReviewed.cost<=cost){
          result.parts=bestReviewed.parts
          result.koreksi=result.koreksi?.slice(0,bestReviewed.rounds)
          note+=' Versi sebelumnya dipertahankan karena nilai visual menurun.'
          break
        }
        bestReviewed={parts:result.parts,score,cost,rounds:result.koreksi?.length||0}
      }
      const {changes=[]} = response
      const {parts:revised,table}=repair(result.parts,response,result.rencana,quality,brief,repairBaseline)
      if(Array.isArray(response.keraguan))result.keraguan=response.keraguan.filter(x=>typeof x==='string').slice(0,10)
      const key=JSON.stringify(revised)
      const count=seen.has(key)?0:Math.max(Math.abs(result.parts.length-revised.length),
        revised.filter((p,i)=>JSON.stringify(p)!==JSON.stringify(result.parts[i])).length)
      seen.add(key)
      if (count) {
        result.original ??= result.parts
        result.parts = revised
        result.koreksi??=[]
        result.koreksi.push({pass,validator,table})
      }
      note +=
        ' ' +
        (count
          ? 'AI memperbaiki ' + count + ' bagian setelah memeriksa render.'
          : changes.length
            ? 'Koreksi AI dilewati karena berisiko mengubah struktur.'
            : 'Render diperiksa AI tanpa perubahan.')
      if (!count || pass === passes || (measure(result.parts,result.rencana,quality,brief).cost===0 && score===null)) break
      show(result.parts, result)
    } catch (e) {
      result[usageKey] = e.usage || {}
      note += signal.aborted
        ? ' Pemeriksaan dihentikan. Model tetap disimpan.'
        : ' Pemeriksaan visual AI tidak tersedia. Model tetap disimpan.'
      break
    }
  }
  if (result.grid && /\b(map|peta|kota|city)\b/i.test(brief)) {
    const mapped = expandMap(result.parts, result.grid)
    if (mapped) {
      note += ' ' + mapped.length / result.parts.length + ' blok dari rancangan AI. Lihat Grup & Salin.'
      result.parts = mapped
      if (result.original) result.original = expandMap(result.original, result.grid)
    } else note += ' Ukuran pengulangan peta tidak valid. Satu blok tetap disimpan.'
  }
  if(!result.grid){
    result.qualityCheck=auditDesign(result.parts)
    if(bestReviewed && JSON.stringify(bestReviewed.parts)===JSON.stringify(result.parts))
      result.qualityCheck.visualScore=bestReviewed.score
    const {report:check,anchors}=measure(result.parts,result.rencana,quality,brief)
    result.parts=result.parts.map((p,i)=>({...p,anchor:anchors[i]}))
    const [lebar,tinggi,panjang]=check.ukuran
    result.pemeriksaan={...check,jumlah_part:result.parts.length,ukuran_akhir:{panjang,lebar,tinggi},
      part_tanpa_anchor:check.tanpa_penopang,part_menyentuh_tanah:check.kontak_tanah,keraguan:result.keraguan||[]}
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
  const {parts,quality='Detail'}=model
  if (!parts.length || parts.length>300 || parts.some(p=>p.locked || p.module) || model.source==='draft') return
  const description=[model.brief,model.title].filter(Boolean).join(' ')
  const result={parts}
  const building=/rumah|gedung|bangunan|house|tower|apartemen|villa|sekolah|kastil|toko|istana/i.test(description)
  fitLocal(result,model.brief||description,quality,description,building,'',new AbortController().signal,()=>{})
  let updated=result.parts
  if (building && !updated[0].module) updated=construction(updated)
  if (updated===parts || JSON.stringify(updated)===JSON.stringify(parts)) return
  if (updated.length!==parts.length) {
    if (parts.some(p=>p.anchor)) updated=construction(updated)
    updated=updated.map((p,i)=>({...p,id:i+1,uid:i+1}))
  }
  return {...model,parts:updated,qualityCheck:auditDesign(updated),source:'fitted',aiModel:undefined,original:undefined,changed:undefined}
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
