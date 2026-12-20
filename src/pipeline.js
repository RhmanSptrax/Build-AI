import { expandMap } from '../lib/grid.js'
import { generateWithBackend, validateParts } from './generator.js'
import { construction, audit, render, corrected, groundVehicle, alignPairs, fitVehicle, relabelDirections, completePairs } from './geometry.js'
import { applyChanges, reviseParts } from '../lib/edits.js'

export async function build({
  brief,
  quality,
  effort,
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
  const invoke = (job, progress, abort = signal) =>
    generateWithBackend(brief, progress, abort, { effort, ...job })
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
      result: { ...base, ...update, usage: patch.usage, effort, original: undefined, source: 'server' },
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
  let reference = resume?.reference
  if (image && !reference) {
    report({ type: 'describe' })
    const info = await invoke({ image, describe: true }, special('describe'))
    reference = info.description
    if (!reference) throw Error('Gambar tidak terbaca.')
    report({ type: 'reference', reference })
  }
  let result, previousUsage, previousPlan
  let note = ''
  let partial = resume?.parts || []
  const show = (parts, complete) => preview(parts, complete, reference)
  if (resume) show(partial)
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
        { quality, effort, retry: attempt > 0, reference, base: prefix.length ? prefix : undefined },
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
      previousUsage = e.usage || {}
      previousPlan = e.planning
      if (
        !partial.length &&
        attempt === 0 &&
        ['provider_timeout', 'invalid_model', 'empty_output'].includes(e.code) &&
        quality !== 'Cepat'
      ) {
        // Retry only after the provider has stopped, preserving the selected effort.
        report({ type: 'retry' })
        note = 'Permintaan awal belum menghasilkan model. Kualitas dipertahankan.'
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
          note:
            e.code === 'output_limit'
              ? 'Batas keluaran tercapai. Draf disimpan.'
              : 'Koneksi atau generasi terputus. Bagian yang sudah diterima tetap tersedia.',
        }
      }
      throw e
    }
  }
  result = {
    ...result,
    previousUsage,
    planning: result.planning || previousPlan,
    brief,
    quality,
    reference,
    effort,
  }
  if (result.directFallback) note += ' Batas waktu reasoning tercapai. Penyusunan dilanjutkan langsung.'
  if (result.planning && result.planning.state !== 'ready')
    note += ' Perencanaan ukuran tidak selesai. AI langsung menyusun dari deskripsi.'
  signal.throwIfAborted()
  // Quality gate: Detail and Ultra promise a part budget. A result far
  // below it (a boxy 17-part Ultra car) is regenerated once, then
  // enriched with continuation passes that only add missing layers.
  // Explicit small counts and tiny objects are left alone.
  const explicitSmall =
    /\b\d+\s*(bagian|part)\b|sedikit bagian|minimalis|sesederhana mungkin/i.test(brief) ||
    /\b(map|peta|kota|city)\b/i.test(brief)
  const targetParts = quality === 'Ultra' ? 200 : quality === 'Detail' ? 140 : 0
  const stats = (list) => ({
    count: list.length,
    kinds: new Set(list.map((p) => p.diy)).size,
    cube: list.filter((p) => p.diy === 'Cube').length / Math.max(1, list.length),
  })
  const score = (list) => {
    const st = stats(list)
    return st.count + st.kinds * 6 - st.cube * 40
  }
  if (targetParts && !explicitSmall && !result.grid && result.parts.length >= 8) {
    try {
      if (result.parts.length < targetParts * 0.65 || stats(result.parts).kinds < 8) {
        report({ type: 'enrich', count: result.parts.length, total: targetParts })
        const fresh = await invoke(
          {
            quality,
            effort,
            retry: true,
            reference:
              (reference ? reference + ' ' : '') +
              'Hasil sebelumnya hanya ' + result.parts.length + ' bagian dan terlalu kotak. Bangun ulang lengkap target ' +
              targetParts + '+ bagian: kontur berlapis panel kecil miring dan melengkung, minimal 10 jenis DIY, Cube maksimal seperempat, pasangan kiri kanan lengkap dengan mirror, label arah sesuai posisi, detail kecil khas objek sekitar sepertiga bagian.',
          },
          (e) => report({ ...e, type: e.type === 'part' ? 'enrich' : e.type }),
        )
        if (fresh.parts.length >= 8 && score(fresh.parts) > score(result.parts)) {
          result = { ...result, ...fresh, brief, quality, reference, effort }
          note += ' Hasil awal terlalu sedikit, dibangun ulang lebih detail.'
        }
      }
      for (let pass = 0; pass < 2 && result.parts.length < targetParts; pass++) {
        const st = stats(result.parts)
        report({ type: 'enrich', count: st.count, total: targetParts })
        const extra = await invoke(
          {
            quality,
            effort,
            base: result.parts,
            reference:
              'Tambahkan hanya lapisan yang masih kurang sampai total sekitar ' + targetParts +
              ' bagian. Sekarang ' + st.count + ' bagian, ' + st.kinds + ' jenis DIY, Cube ' +
              Math.round(st.cube * 100) + '%. Tambahkan panel kontur miring dan melengkung, pasangan kiri kanan yang belum ada, dan detail kecil khas objek yang menempel. Pakai jenis DIY yang belum terpakai bila cocok. Jangan ulangi bagian yang ada, jangan tambah pengisi acak.',
          },
          (e) => report({ ...e, type: e.type === 'part' ? 'enrich' : e.type }),
        )
        const keys = new Set(result.parts.map((p) => JSON.stringify([p.diy, p.pos, p.scale, p.rot])))
        const additions = extra.parts.filter((p) => {
          const key = JSON.stringify([p.diy, p.pos, p.scale, p.rot])
          if (keys.has(key)) return false
          keys.add(key)
          return true
        })
        if (additions.length < 8) break
        result.original ??= result.parts
        result.parts = validateParts([...result.parts, ...additions].slice(0, 300))
        result.usage = extra.usage || result.usage
        note += ' Ditambah ' + additions.length + ' bagian detail agar sesuai mode ' + quality + '.'
        show(result.parts, result)
      }
    } catch (e) {
      signal.throwIfAborted()
      note += ' Penambahan detail tidak tersedia, model awal tetap disimpan.'
    }
  }
  const relabeled = completePairs(relabelDirections(result.parts, brief), brief)
  if (relabeled !== result.parts) {
    result.original ??= result.parts
    result.parts = validateParts(relabeled)
  }
  signal.throwIfAborted()
  const description = [brief, result.title, reference].join(' ')
  const aligned = alignPairs(result.parts, description)
  if (aligned !== result.parts) {
    result.original = result.parts
    result.parts = aligned
    note += ' Posisi pasangan kiri dan kanan diselaraskan.'
  }
  const fitted = fitVehicle(result.parts, description)
  if (fitted !== result.parts) {
    result.original ??= result.parts
    result.parts = fitted
    note += ' Sambungan kendaraan dirapatkan.'
  }
  const grounded = groundVehicle(result.parts, description)
  if (grounded !== result.parts) {
    note += ' Posisi kendaraan disesuaikan ke tanah.'
    result.original ??= result.parts
    result.parts = grounded
  }
  const building = /rumah|gedung|bangunan|house|tower|apartemen|villa|sekolah|kastil|toko|istana/i.test(description)
  if (building && !result.parts[0].module) result.parts = construction(result.parts)
  show(result.parts, result)
  const passes = !reviewEnabled || quality === 'Cepat' ? 0 : quality === 'Ultra' ? 2 : 1
  for (let pass = 1; pass <= passes; pass++) {
    if (signal.aborted) break
    const usageKey = pass === 1 ? 'reviewUsage' : 'followupUsage'
    report({ type: 'review', pass, count: result.parts.length, total: result.parts.length, label: null })
    try {
      const issues = audit(result.parts)
        .slice(0, 25)
        .map((x) => '#' + x.id + ' ' + x.reason)
        .join(', ')
      const screenshot = render(
        result.parts,
        [0, 0.76, [Math.PI / 2, 0], [Math.PI, 0], [-Math.PI / 2, 0], [0, Math.PI / 2]],
        288,
      ).toDataURL('image/jpeg', 0.82)
      const { changes, usage } = await invoke(
        { quality, reference, review: true, image: screenshot, base: result.parts, issues },
        special('review'),
      )
      result[usageKey] = usage || {}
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
      if (!count || pass === passes || !audit(result.parts).some((issue) => !issue.other)) break
      show(result.parts, result)
    } catch (e) {
      result[usageKey] = e.usage || {}
      note += signal.aborted
        ? ' Pemeriksaan dihentikan. Model tetap disimpan.'
        : ' Pemeriksaan visual AI tidak tersedia. Model tetap disimpan.'
      break
    }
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
