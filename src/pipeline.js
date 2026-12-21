import { generateWithBackend, validateParts } from './generator.js'
import { audit, render, corrected, groundVehicle } from './geometry.js'
import { fitBuilding } from './building-fit.js'
import { applyChanges, reviseParts } from '../lib/edits.js'
import { DEFAULT_MODEL, effortFor } from '../lib/model.js'

// Sistem awal (commit a82add2): satu panggilan langsung ke DeepSeek,
// budget Cepat 18-35 / Detail 45-85 / Ultra 75-125, reasoning rendah,
// lalu satu tinjauan render opsional. Tidak ada template sedan, fit
// deterministik bertumpuk, planner, enhance, atau loop review —
// semua itu yang bikin hasil jadi template dan berantakan. Setiap
// generate dirancang ulang dari nol oleh AI, jadi hasilnya unik.
export async function build({
  brief,
  quality = 'Ultra',
  effort,
  reviewEnabled = true,
  recheck = false,
  image,
  signal,
  report,
  preview,
  base,
  target,
  revise,
  resume,
  singleAttempt = false,
}) {
  const aiModel = DEFAULT_MODEL
  quality = resume?.quality || quality
  effort = effortFor(quality, resume?.effort || effort)
  const invoke = (job, progress, abort = signal) =>
    generateWithBackend(brief, progress, abort, { model: aiModel, effort, ...job })
  const special = (phase) => (e) => report({ type: phase, contactOnly: e.type === 'ping' })
  if (revise && !target && !resume) {
    report({ type: 'edit' })
    const patch = await invoke({ revise: true, base: base.parts, quality, effort, image }, special('edit'))
    const update = reviseParts(base.parts, patch, brief)
    return {
      result: {
        ...base,
        ...update,
        aiModel,
        usage: patch.usage,
        quality,
        effort,
        original: undefined,
        source: 'server',
        verified: false,
        reviews: [],
        reviewSkipped: 'Revisi tidak ditinjau ulang.',
      },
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
    const changed = parts
      .filter((p, i) => JSON.stringify(p) !== JSON.stringify(base.parts[i]))
      .map((p) => p.id)
    return {
      result: {
        ...base,
        aiModel,
        parts,
        changed,
        usage,
        quality,
        effort,
        original: undefined,
        source: 'server',
        verified: false,
        reviews: [],
        reviewSkipped: 'Revisi tidak ditinjau ulang.',
      },
      note:
        changed.length > 1
          ? 'Bagian #' + target + ' dan ' + (changed.length - 1) + ' bagian terkait diselaraskan.'
          : 'Hanya bagian #' + target + ' yang direvisi.',
    }
  }
  let reference = resume?.reference
  let imageUsage = resume?.imageUsage
  if (image && !reference) {
    report({ type: 'describe' })
    const info = await invoke({ image, describe: true }, special('describe'))
    imageUsage = info.usage
    reference = info.description
    if (!reference) throw Error('Gambar tidak terbaca.')
    report({ type: 'reference', reference })
  }
  let result
  let note = ''
  let partial = resume?.parts || []
  const show = (parts, complete) => preview(parts, complete, reference)
  if (resume) show(partial)
  if (recheck) {
    result = { title: base.title, parts: base.parts, source: 'server' }
    reference = base.reference
  } else {
    for (let attempt = 0; attempt < 2; attempt++) {
      const prefix = partial.slice()
      const progress = (e) => {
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
          // Gambar sudah dibaca jadi teks acuan; mengirimnya lagi
          // saat generate terbukti bikin balasan bukan JSON model.
          { quality, effort, reference, image: reference ? undefined : image, base: prefix.length ? prefix : undefined },
          progress,
        )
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
        if (
          !partial.length &&
          attempt === 0 &&
          ['provider_timeout', 'invalid_model', 'empty_output', 'output_limit'].includes(e.code) &&
          effort !== 'none'
        ) {
          // Satu percobaan ulang tanpa reasoning, kualitas sama.
          // Reasoning bisa menghabiskan batas keluaran provider
          // sebelum bagian pertama keluar.
          report({ type: 'retry' })
          note = 'Permintaan awal belum menghasilkan model. Mencoba lagi tanpa reasoning.'
          effort = 'none'
          continue
        }
        if (partial.length) {
          if (attempt === 0 && partial.length < 300 && e.code !== 'rate_limited') {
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
              effort,
              brief,
              reference,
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
  }
  result = {
    ...result,
    aiModel,
    brief,
    quality,
    reference,
    imageUsage,
    effort,
    verified: false,
    reviews: [],
  }
  signal.throwIfAborted()
  const grounded = groundVehicle(result.parts, [brief, result.title, reference].join(' '))
  if (grounded !== result.parts) {
    note += ' Posisi kendaraan disesuaikan ke tanah.'
    result.original = result.parts
    result.parts = grounded
  }
  // Atap pelana dan pintu dinormalisasi deterministik: bidang atap
  // menyilang/melayang dan pintu miring tidak boleh tampil apa adanya.
  const buildingDesc = [brief, result.title, reference].join(' ')
  const fitted = fitBuilding(result.parts, buildingDesc)
  if (fitted !== result.parts) {
    note += ' Atap dan pintu dirapikan menyambung dinding.'
    result.original ??= result.parts
    result.parts = validateParts(fitted) || result.parts
  }
  show(result.parts, result)
  if (reviewEnabled && quality !== 'Cepat' && typeof document !== 'undefined') {
    report({ type: 'review', count: result.parts.length, total: result.parts.length, label: null })
    try {
      const issues = audit(result.parts)
        .slice(0, 25)
        .map((x) => '#' + x.id + ' ' + x.reason)
        .join(', ')
      const screenshot = render(result.parts).toDataURL('image/jpeg', 0.82)
      const { changes, usage: reviewUsage } = await invoke(
        { quality, reference, review: true, image: screenshot, base: result.parts, issues },
        special('review'),
      )
      if (reviewUsage) result.followupUsage = reviewUsage
      const revised = corrected(result.parts, changes)
      const count = revised.filter((p, i) => JSON.stringify(p) !== JSON.stringify(result.parts[i])).length
      if (count) {
        result.original ??= result.parts
        result.parts = revised
      }
      const refitted = fitBuilding(result.parts, buildingDesc)
      if (refitted !== result.parts) result.parts = validateParts(refitted) || result.parts
      note +=
        ' ' +
        (count
          ? 'AI memperbaiki ' + count + ' bagian setelah memeriksa render.'
          : changes.length
            ? 'Koreksi AI dilewati karena berisiko mengubah struktur.'
            : 'Render diperiksa AI tanpa perubahan.')
    } catch {
      note += signal.aborted
        ? ' Pemeriksaan dihentikan. Model tetap disimpan.'
        : ' Pemeriksaan visual AI tidak tersedia. Model tetap disimpan.'
    }
  } else {
    result.reviewSkipped = !reviewEnabled
      ? 'Tinjauan AI dimatikan.'
      : 'Tinjauan visual tidak dijalankan.'
    note += ' ' + result.reviewSkipped
  }
  return { result, note: note.trim() }
}

export { refineSaved } from './refine.js'
