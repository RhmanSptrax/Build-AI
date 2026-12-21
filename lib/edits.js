import {reflow} from './joints.js'
import { halfExtents } from './recipe.js'
import {validateParts} from './build-core.js'
export function applyChanges(parts, changes, target) {
  const trial=parts.map((p) => {
    const patch = changes.find((c) => c.id === p.id)
    if (p.locked || !patch || (target && p.id !== target)) return p
    const [next] = validateParts([{ ...p, ...patch }]) || []
    if (!next) return p
    const moved=['pos','rot'].some(k=>next[k].some((v,i)=>Math.abs(v-p[k][i])>.000001))
    if(p.joint && (moved||p.diy!==next.diy||(p.joint.roof&&next.scale.some((v,i)=>v!==p.scale[i]))))
      next.joint=undefined
    return { ...p, ...next, id: p.id, step: p.step, stepName: p.stepName, label: p.label }
  })
  if(!trial.some(p=>p.joint))return trial
  const solved=reflow(trial)
  for(let i=0;i<parts.length;i++){
    const p=parts[i]
    if(p.locked&&['pos','rot','scale'].some(k=>p[k].some((v,j)=>Math.abs(v-solved[i][k][j])>.00001)))
      throw Error('Buka kunci bagian #'+p.id+' sebelum mengubah penopangnya.')
  }
  return solved
}

export function reviseParts(parts, patch, brief) {
  const adding = /kamar|tambah|tambahi|lengkapi|kasih|beri|buatkan|bikin|add |ruang|interior|sekat/i.test(
    brief,
  )
  const protect = /jangan|tanpa|tidak perlu|pertahankan/i.test(brief)
  const deleting = !protect && /\b(hapus(kan)?|buang|hilang(kan)?|remove|delete|copot)\b/i.test(brief)
  const edit =
    (!adding && !deleting) || (!protect && /ubah|ganti|pindah|geser|perbesar|perkecil|warnai/i.test(brief))
  const remove = new Set(deleting ? patch.remove : [])
  const kept = parts.filter((p) => p.locked || !remove.has(p.id))
  if(kept.some(p=>p.joint&&!kept.some(parent=>parent.nodeKey===p.joint.parent)))
    throw Error('Penopang masih digunakan oleh bagian lain.')
  if (!kept.length) throw Error('Revisi tidak boleh menghapus seluruh model.')
  const next = applyChanges(kept, edit ? patch.changes : [])
  const added = deleting && !/tambah|buatkan|add /i.test(brief) ? [] : validateParts(patch.add) || []
  const interior = /ruang|interior|kamar|sekat/i.test(brief)
  if (adding && interior && parts.length) {
    const extents = parts.map(halfExtents)
    const lo = [0, 2].map((k) => Math.min(...parts.map((p, j) => p.pos[k] - extents[j][k])))
    const hi = [0, 2].map((k) => Math.max(...parts.map((p, j) => p.pos[k] + extents[j][k])))
    if (
      added.some(
        (p) =>
          /fondasi|pondasi|atap|fasad|eksterior/i.test(p.label) ||
          [0, 2].some((k, i) => p.pos[k] - halfExtents(p)[k] < lo[i] - .001 || p.pos[k] + halfExtents(p)[k] > hi[i] + .001),
      )
    )
      throw Error('Tambahan keluar dari rumah. Model awal dipertahankan.')
  }
  const seen = new Set(next.map(signature))
  function signature(p) {
    return JSON.stringify([p.diy, p.pos, p.scale, p.rot])
  }
  const fresh = added.filter((p) => {
    if (seen.has(signature(p))) return false
    seen.add(signature(p))
    return true
  })
  if (next.length + fresh.length > 300)
    throw Error('Revisi melebihi 300 bagian. Pilih bagian yang lebih kecil.')
  const changed = next.flatMap((p, i) => (JSON.stringify(p) !== JSON.stringify(kept[i]) ? [i + 1] : []))
  const count = changed.length
  const removed = parts.length - kept.length
  if (!count && !fresh.length && !removed)
    throw Error('Tidak ada perubahan yang sesuai. Model awal tetap tersimpan.')
  const step = next.at(-1).step
  for (const p of fresh) {
    next.push({ ...p, step: Math.min(12, step + 1), stepName: 'Tambahan revisi' })
    changed.push(next.length)
  }
  const ids = new Map(kept.map((p, i) => [p.id, i + 1]))
  return {
    parts: next.map((p, i) => ({ ...p, id: i + 1, ...(p.anchor ? { anchor: ids.get(p.anchor) } : {}) })),
    changed,
    summary: fresh.length + ' ditambahkan · ' + count + ' diubah · ' + removed + ' dihapus.',
  }
}
