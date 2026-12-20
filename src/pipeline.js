import { generateWithAI, generateWithBackend, generateLocal, validateParts } from './generator.js'
import { audit, render, corrected, groundVehicle } from './geometry.js'
import { applyChanges } from '../lib/tasks.js'
import { formula } from './formula.js'

export async function build({
  brief,
  quality,
  effort,
  reviewEnabled = true,
  image,
  cfg,
  signal,
  report,
  preview,
  base,
  target,
  resume,
}) {
  const personal = !!cfg.apiKey.trim()
  if (personal && new URL(cfg.baseUrl).protocol !== 'https:') throw Error('Gunakan HTTPS.')
  const invoke = (job, progress, abort = signal) =>
    personal
      ? generateWithAI(brief, cfg, progress, abort, job)
      : generateWithBackend(brief, progress, abort, job)
  const special = (phase) => (e) => report({ type: phase, contactOnly: e.type === 'ping' })
  if (target) {
    report({ type: 'edit' })
    const { changes } = await invoke({ target, base: base.parts, quality }, special('edit'))
    const parts = applyChanges(base.parts, changes, target)
    if (JSON.stringify(parts[target - 1]) === JSON.stringify(base.parts[target - 1]))
      throw Error('Bagian belum berubah. Perjelas warna, ukuran atau posisinya.')
    return {
      result: { ...base, parts, source: personal ? 'byok' : 'server' },
      note: 'Hanya bagian #' + target + ' yang direvisi.',
    }
  }
  let reference = resume?.reference
  if (image && !reference) {
    report({ type: 'describe' })
    const info = await invoke({ image, describe: true }, special('describe'))
    reference = info.description
    if (!reference) throw Error('Gambar tidak terbaca.')
    report({ type: 'reference', reference })
  }
  let result = !image && !resume && formula(brief, quality)
  let note = ''
  let partial = resume?.parts || []
  const show = (parts, complete) => preview(parts, complete, reference)
  if (resume) show(partial)
  if (result) {
    note = 'Rancangan F1 lokal.'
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
          { quality, effort, reference, base: prefix.length ? prefix : undefined },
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
        if (
          !partial.length &&
          attempt === 0 &&
          ['provider_timeout', 'invalid_model', 'empty_output'].includes(e.code) &&
          quality !== 'Cepat'
        ) {
          // A single smaller retry only after a timed-out provider request.
          report({ type: 'retry' })
          note = 'Permintaan awal belum menghasilkan model. Hasil memakai mode Cepat.'
          effort = 'none'
          quality = 'Cepat'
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
              quality,
              effort,
              brief,
              reference,
              needsImage: !!image && !reference,
            },
            note: 'Koneksi atau generasi terputus. Bagian yang sudah diterima tetap tersedia.',
          }
        }
        if (
          !personal &&
          !image &&
          ['server_key_missing', 'backend_unavailable', 'backend_unreachable'].includes(e.code)
        ) {
          result = generateLocal(brief)
          note = 'AI belum tersedia. Contoh lokal hanya mengikuti sebagian permintaan.'
          break
        }
        throw e
      }
    }
  }
  result = {
    ...result,
    brief,
    quality,
    reference,
    effort: !personal && result.source === 'server' ? effort : undefined,
  }
  signal.throwIfAborted()
  const grounded = groundVehicle(result.parts, [brief, result.title, reference].join(' '))
  if (grounded !== result.parts) {
    note += ' Posisi kendaraan disesuaikan ke tanah.'
    result.original = result.parts
    result.parts = grounded
  }
  show(result.parts, result)
  if (reviewEnabled && quality !== 'Cepat' && result.source !== 'lokal') {
    report({ type: 'review', count: result.parts.length, total: result.parts.length, label: null })
    try {
      const issues = audit(result.parts)
        .slice(0, 25)
        .map((x) => '#' + x.id + ' ' + x.reason)
        .join(', ')
      const screenshot = render(result.parts).toDataURL('image/jpeg', 0.82)
      const { changes } = await invoke(
        { quality, reference, review: true, image: screenshot, base: result.parts, issues },
        special('review'),
      )
      const revised = corrected(result.parts, changes)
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
    } catch {
      note += signal.aborted
        ? ' Pemeriksaan dihentikan. Model tetap disimpan.'
        : ' Pemeriksaan visual AI tidak tersedia. Model tetap disimpan.'
    }
  }
  return { result, note: note.trim() }
}
