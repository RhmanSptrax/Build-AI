import { seatWindows, windowWarnings } from './window-frame.js'
import { groundAssembly } from './mechanical.js'
import { alignAxes, seatCabin } from './vehicle-axis.js'
import { fitVehicleSurfaces } from './vehicle-surfaces.js'
import { auditDesign } from './quality.js'
import { fitCabin, fitWheelOpenings, openSolidArches } from './wheel-openings.js'
import { fitCarEnvelope } from './car-envelope.js'
import { fitCoupe } from './coupe-fit.js'
import { fitDeck } from './panel-fit.js'
import { fitBuilding, seatDoors } from './building-fit.js'
import { fitShip } from './ship-fit.js'
import { fitHoodTrim, joinGlazing, orientProfiles, formulaProfiles, orientAxles } from './glazing.js'
import { validateParts } from './generator.js'
import { construction, audit, inspection, looseParts, groundVehicle, alignPairs, fitVehicle, fitPanels, relabelDirections, completePairs, dedupeParts } from './geometry.js'
import { reflow } from '../lib/joints.js'

// Penyesuaian manual model tersimpan lewat tombol Rapikan sambungan.
// Ini TIDAK jalan saat generate; sistem awal menyusun tanpa fit ini.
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

// Reapply the geometry checks to a saved model. No AI request and no
// template. The caller records a separate, reversible history entry.
export function refineSaved(model) {
  const {parts,quality='Detail'}=model
  if (!parts.length || parts.length>300 || parts.some(p=>p.locked || p.module) || model.source==='draft') return
  const description=[model.brief,model.title].filter(Boolean).join(' ')
  const result={parts}
  const building=/rumah|gedung|bangunan|house|tower|apartemen|villa|sekolah|kastil|toko|istana/i.test(description)
  if(parts.some(p=>p.joint)) result.parts=groundAssembly(reflow(parts),description)
  else fitLocal(result,model.brief||description,quality,description,building,'',new AbortController().signal,()=>{})
  let updated=seatCabin(alignAxes(fitArchTrim(result.parts,description),description),description)
  updated=repairWindows(updated,description)
  if (building && !updated.some(p=>p.joint) && !updated[0].module) updated=construction(updated)
  if (updated===parts || JSON.stringify(updated)===JSON.stringify(parts)) return
  if (updated.length!==parts.length) {
    if (parts.some(p=>p.anchor)) updated=construction(updated)
    updated=updated.map((p,i)=>({...p,id:i+1,uid:i+1}))
  }
  return {...model,reviews:[],verified:false,pemeriksaan:undefined,koreksi:undefined,parts:updated,qualityCheck:auditDesign(updated),source:'fitted',aiModel:undefined,original:undefined,changed:undefined}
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
