import { fitCabin, fitWheelOpenings } from './wheel-openings.js'
import { fitCarEnvelope } from './car-envelope.js'
import { fitCoupe } from './coupe-fit.js'
import { DEFAULT_MODEL, effortFor, qualityFloors } from '../lib/model.js'
import { fitDeck } from './panel-fit.js'
import { fitBuilding } from './building-fit.js'
import { fitShip } from './ship-fit.js'
import { fitHoodTrim, joinGlazing, orientProfiles, formulaProfiles, orientAxles } from './glazing.js'
import { expandMap } from '../lib/grid.js'
import { generateWithBackend, validateParts } from './generator.js'
import { attachedDetails, construction, audit, inspection, looseParts, attachedAdditions, render, corrected, groundVehicle, alignPairs, fitVehicle, fitPanels, relabelDirections, completePairs, dedupeParts } from './geometry.js'
import { applyChanges, reviseParts } from '../lib/edits.js'

function safeFit(source,trial) {
  return trial !== source && looseParts(trial).length <= looseParts(source).length &&
    inspection(trial).length <= inspection(source).length
}

export async function build({
  brief,
  quality,
  effort,
  enhance = true,
  singleAttempt = false,
  reviewEnabled = true,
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
  // Deterministic fitting chain, shared by the first build and every
  // repair round so a repaired program is judged on the same footing.
  const fitAll = (input, title) => {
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
  const description = [brief, result.title, reference].join(' ')
  const building = /rumah|gedung|bangunan|house|tower|apartemen|villa|sekolah|kastil|toko|istana/i.test(description)
  {
    const fittedAll = fitAll(result.parts, result.title)
    if (fittedAll.parts !== result.parts) result.original ??= result.parts
    result.parts = fittedAll.parts
    note += fittedAll.notes.join('')
  }
  // Check-and-repair loop: the program is audited for floating,
  // overlapping and below-ground parts BEFORE the model is final.
  // Issues go back to the AI with its own program; it must fix the
  // root in vars/anchors/expressions and return the whole program.
  // A round is kept only when the audit score actually improves.
  const auditScore = (parts) => inspection(parts).reduce((n, w) =>
    n + (/melayang|bawah tanah/i.test(w.reason) ? 5 : w.other ? 2 : 1), 0)
  const hardIssues = (parts) => inspection(parts).filter((w) => w.other || /melayang|bawah tanah/i.test(w.reason))
  if (result.program && !result.grid) {
    const rounds = quality === 'Ultra' ? 2 : 1
    for (let round = 1; round <= rounds; round++) {
      if (signal.aborted) break
      const issues = hardIssues(result.parts)
      if (!issues.length) break
      const before = auditScore(result.parts)
      report({ type: 'repair', round, count: result.parts.length, total: result.parts.length, label: null })
      try {
        const issueText = issues.slice(0, 30)
          .map((w) => '#' + w.id + ' ' + (result.parts[w.id - 1]?.label || '') + ': ' + w.reason)
          .join('; ')
        const fixed = await invoke(
          { quality, effort: 'none', image, reference, design: enhancement?.detail,
            repair: { program: result.program, issues: issueText } },
          special('repair'),
        )
        const candidate = fitAll(validateParts(fixed.parts), fixed.title || result.title)
        const after = auditScore(candidate.parts)
        if (after < before && candidate.parts.length >= 10) {
          result.original ??= result.parts
          result.parts = candidate.parts
          result.program = fixed.program || result.program
          result.repairUsage = fixed.usage || {}
          note += ' Pemeriksaan tabrakan dan sambungan: ' + issues.length +
            ' masalah diperbaiki AI di program rakitannya (skor ' + before + ' ke ' + after + ').'
          show(result.parts, result)
        } else {
          note += ' Pemeriksaan tabrakan dan sambungan: ' + issues.length +
            ' masalah ditemukan, perbaikan AI tidak lebih baik jadi hasil awal dipertahankan.'
          break
        }
      } catch (e) {
        if (!signal.aborted) note += ' Pemeriksaan perbaikan tidak tersedia. Model tetap disimpan.'
        break
      }
    }
  }
  const deck = fitDeck(result.parts, description)
  if (deck !== result.parts) {
    const before = new Set(inspection(result.parts).map(w => JSON.stringify(w)))
    if (inspection(deck).every(w => before.has(JSON.stringify(w)))) {
      result.original ??= result.parts
      result.parts = validateParts(deck)
      note += ' Geladak disesuaikan dengan lebar lambung.'
    }
  }
  const fittedPanels = fitPanels(result.parts, quality, description)
  if (fittedPanels !== result.parts) {
    result.original ??= result.parts
    const count = fittedPanels.filter((p, i) => p !== result.parts[i]).length
    note += ' Sambungan ' + count + ' bagian dirapikan.'
    result.parts = fittedPanels
  }
  const coupe = fitCoupe(result.parts, description)
  if (coupe !== result.parts && inspection(coupe).length <= inspection(result.parts).length &&
      looseParts(coupe).length <= looseParts(result.parts).length) {
    result.original ??= result.parts
    result.parts = coupe
    note += ' Kabin coupe diselaraskan dengan bodi dan garis atap.'
  }
  const buildingFit = fitBuilding(result.parts, description)
  if (buildingFit !== result.parts) {
    result.original ??= result.parts
    result.parts = validateParts(buildingFit)
    note += ' Atap dan pintu depan dinormalkan.'
  }
  const shipFit = fitShip(result.parts, description)
  if (shipFit !== result.parts) {
    result.original ??= result.parts
    result.parts = validateParts(shipFit)
    note += ' Tiang, layar, dan tali kapal diluruskan.'
  }
  show(result.parts, result)
  // One optional refinement. Part count is a budget, never a goal.
  const floor = qualityFloors[quality] || 0
  const explicitCount = /\b\d+\s*(bagian|parts?|komponen)\b/i.test(brief)
  if (!singleAttempt && quality !== 'Cepat' && !explicitCount && !result.grid &&
      result.parts.length >= 20 && result.parts.length < floor && !signal.aborted &&
      !/sederhana|minimalis|simple|tanpa (detail|ornamen)/i.test(brief)) {
      const needed = Math.min(quality === 'Ultra' ? 48 : 24, floor - result.parts.length)
      report({ type: 'detail', count: result.parts.length, total: floor, label: null })
      try {
        const extra = await invoke(
          { quality, effort: 'low', image, reference, design: enhancement?.detail, base: result.parts, detailPass: needed },
          special('detail'),
        )
        const keys = new Set(result.parts.map((p) => JSON.stringify([p.diy, p.pos, p.scale, p.rot])))
        const additions = (extra.parts || []).filter((p) => {
          const key = JSON.stringify([p.diy, p.pos, p.scale, p.rot])
          if (keys.has(key)) return false
          keys.add(key)
          return true
        })
        result.detailUsage = extra.usage || {}
        const merged = attachedDetails(result.parts, additions, quality, description)
        if (merged === result.parts) note += ' Detail tambahan tidak lolos pemeriksaan sambungan.'
        else {
          result.original ??= result.parts
          const added = merged.length - result.parts.length
          result.parts = validateParts(merged)
          note += ' Ditambah ' + added + ' detail yang tersambung.'
          show(result.parts, result)
        }
      } catch (e) {
        result.detailUsage = e.usage
        note += ' Detail tambahan tidak tersedia. Model tetap disimpan.'
      }
  }
  const passes = !reviewEnabled || quality === 'Cepat' ? 0 : quality === 'Ultra' ? 2 : 1
  for (let pass = 1; pass <= passes; pass++) {
    if (signal.aborted) break
    const usageKey = pass === 1 ? 'reviewUsage' : 'followupUsage'
    report({ type: 'review', pass, count: result.parts.length, total: result.parts.length, label: null })
    try {
      const issues = inspection(result.parts)
        .slice(0, 25)
        .map((x) => '#' + x.id + ' ' + x.reason)
        .join(', ')
      const screenshot = render(
        result.parts,
        [0, 0.76, [Math.PI / 2, 0], [Math.PI, 0], [-Math.PI / 2, 0], [0, Math.PI / 2]],
        384,
      ).toDataURL('image/jpeg', 0.82)
      const { changes, usage } = await invoke(
        { quality, reference, design: enhancement?.detail, review: true, sourceImage: image, image: screenshot, base: result.parts, issues },
        special('review'),
      )
      result[usageKey] = usage || {}
      const proposal = corrected(result.parts, changes)
      const trial = proposal === result.parts ? proposal : fitPanels(proposal, quality, description)
      const revised = looseParts(trial).length > looseParts(result.parts).length ? result.parts : trial
      const count = revised.filter((p, i) => JSON.stringify(p) !== JSON.stringify(result.parts[i])).length
      if (count) {
        result.original ??= result.parts
        result.parts = revised
      }
      note +=
        ' ' +
        (count
          ? 'AI memperbaiki ' + count + ' bagian setelah memeriksa render.'
          : changes.length
            ? 'Koreksi AI dilewati karena berisiko mengubah struktur.'
            : 'Render diperiksa AI tanpa perubahan.')
      if (!count || pass === passes || !looseParts(result.parts).length) break
      show(result.parts, result)
    } catch (e) {
      result[usageKey] = e.usage || {}
      note += signal.aborted
        ? ' Pemeriksaan dihentikan. Model tetap disimpan.'
        : ' Pemeriksaan visual AI tidak tersedia. Model tetap disimpan.'
      break
    }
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
  if (building && !result.parts[0].module) result.parts = construction(result.parts)
  if (result.grid && /\b(map|peta|kota|city)\b/i.test(brief)) {
    const mapped = expandMap(result.parts, result.grid)
    if (mapped) {
      note += ' ' + mapped.length / result.parts.length + ' blok dari rancangan AI. Lihat Grup & Salin.'
      result.parts = mapped
      if (result.original) result.original = expandMap(result.original, result.grid)
    } else note += ' Ukuran pengulangan peta tidak valid. Satu blok tetap disimpan.'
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
  const countRequested=/\b\d+\s*(bagian|parts?|komponen)\b/i.test(description)
  const original=countRequested ? parts : dedupeParts(parts)
  const cabin=fitCabin(original,description)
  const shell=safeFit(original,cabin)?cabin:original
  const openings=fitWheelOpenings(shell,description)
  const repaired=safeFit(shell,openings)?openings:shell
  const aligned=alignPairs(fitPanels(repaired,quality,description),description)
  let updated=safeFit(repaired,aligned)?aligned:repaired
  if (updated===parts) return
  if (updated.length!==parts.length) {
    if (parts.some(p=>p.anchor)) updated=construction(updated)
    updated=updated.map((p,i)=>({...p,id:i+1,uid:i+1}))
  }
  return {...model,parts:updated,source:'fitted',aiModel:undefined,original:undefined,changed:undefined}
}
