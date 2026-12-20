import data from '../data/uni-textures.json' with { type: 'json' }
const { modes, defaultMode, ...ranges } = data.tiling
export const TILING_MODES = modes
export const TILING_RANGES = ranges
export const TILING_DEFAULTS = {
  tilingMode: defaultMode,
  ...Object.fromEntries(Object.entries(ranges).map(([k, r]) => [k, r.default])),
}
function clampField(value, range) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return range.default
  const n = Number(value)
  if (!Number.isFinite(n)) return range.default
  return Math.round(Math.min(range.max, Math.max(range.min, n)) * 100) / 100
}

// Terima nama panjang (tilingMode, ...) dan kunci singkat AI
// (tm, tv, tx, ty, ox, oy). Nilai lama null/kosong jadi default Uni.
export function normalizeTiling(raw = {}) {
  const mode = raw.tilingMode ?? raw.tm
  return {
    tilingMode: TILING_MODES.includes(mode) ? mode : defaultMode,
    tilingValue: clampField(raw.tilingValue ?? raw.tv, TILING_RANGES.tilingValue),
    tilingX: clampField(raw.tilingX ?? raw.tx, TILING_RANGES.tilingX),
    tilingY: clampField(raw.tilingY ?? raw.ty, TILING_RANGES.tilingY),
    offsetX: clampField(raw.offsetX ?? raw.ox, TILING_RANGES.offsetX),
    offsetY: clampField(raw.offsetY ?? raw.oy, TILING_RANGES.offsetY),
  }
}

const fmt = (v) => Number(v).toFixed(2)

// Baris panduan untuk ditiru di editor Uni. Kosong kalau tanpa tekstur.
export function formatTiling(part) {
  if (!part?.texture || part.texture === 'No texture') return ''
  const t = normalizeTiling(part)
  let s = 'Tiling Mode ' + t.tilingMode + ' · Tiling Value ' + fmt(t.tilingValue)
  if (t.tilingMode === 'Manual') {
    s +=
      ' · Tiling_X ' +
      fmt(t.tilingX) +
      ' · Tiling_Y ' +
      fmt(t.tilingY) +
      ' · Offset_X ' +
      fmt(t.offsetX) +
      ' · Offset_Y ' +
      fmt(t.offsetY)
  }
  return s
}
