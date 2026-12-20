// Tiling tekstur Uni, dari screenshot editor user 21 Des 2026
// (Cube 1x1x1, tekstur Chip circuits):
// - Default Tiling Mode "Auto", Tiling Value 2.00.
// - Tiling Value 0.10 sampai 20.00. Auto: nilai = pengulangan
//   tekstur per 1 satuan ukuran, jadi pola tetap sama besar di
//   dunia walau bagian diskala (0.10 pola sangat besar/zoom,
//   20 pola sangat kecil rapat).
// - Stretch: tekstur ditarik mengikuti wajah bagian, Tiling Value
//   = jumlah pengulangan di wajah itu, jadi pola ikut memanjang
//   kalau bagiannya panjang.
// - Manual: Tiling_X dan Tiling_Y = pengulangan absolut per wajah
//   (default 1.00, minimum 0.10 dari screenshot; maksimum tidak
//   terlihat di screenshot, dibatasi 20 mengikuti Tiling Value),
//   Offset_X dan Offset_Y menggeser pola, -1.00 sampai 1.00
//   (default 0.00, kedua ujung terlihat di screenshot).
// Di mode Manual Tiling Value tetap tampil di panel Uni, tetapi
// pengulangan yang bekerja adalah Tiling_X/Tiling_Y.
export const TILING_MODES = ['Auto', 'Stretch', 'Manual']
export const TILING_RANGES = {
  tilingValue: { min: 0.1, max: 20, default: 2 },
  tilingX: { min: 0.1, max: 20, default: 1 },
  tilingY: { min: 0.1, max: 20, default: 1 },
  offsetX: { min: -1, max: 1, default: 0 },
  offsetY: { min: -1, max: 1, default: 0 },
}
export const TILING_DEFAULTS = {
  tilingMode: 'Auto',
  tilingValue: 2,
  tilingX: 1,
  tilingY: 1,
  offsetX: 0,
  offsetY: 0,
}

function clampField(value, range) {
  const n = Number(value)
  if (!Number.isFinite(n)) return range.default
  return Math.round(Math.min(range.max, Math.max(range.min, n)) * 100) / 100
}

// Terima nama panjang (tilingMode, ...) dan kunci singkat AI
// (tm, tv, tx, ty, ox, oy). Nilai lama null/kosong jadi default Uni.
export function normalizeTiling(raw = {}) {
  const mode = raw.tilingMode ?? raw.tm
  return {
    tilingMode: TILING_MODES.includes(mode) ? mode : 'Auto',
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
      ' · Tiling_X ' + fmt(t.tilingX) +
      ' · Tiling_Y ' + fmt(t.tilingY) +
      ' · Offset_X ' + fmt(t.offsetX) +
      ' · Offset_Y ' + fmt(t.offsetY)
  }
  return s
}
