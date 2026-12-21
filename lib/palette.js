import palette from '../data/uni-basic-palette.json' with { type: 'json' }
export const UNI_BASIC_PALETTE_ROWS = palette.rows
export const UNI_BASIC_PALETTE = UNI_BASIC_PALETTE_ROWS.flat()
export const UNI_BASIC_SET = new Set(UNI_BASIC_PALETTE)

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const PALETTE_RGB = UNI_BASIC_PALETTE.map(rgb)

// Warna di luar palet digeser ke yang terdekat (bobot persepsi mata),
// supaya hasil AI, model lokal, dan edit manual tidak pernah memakai
// warna yang tidak ada di panel Basic Uni.
export function snapColor(value) {
  if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) return '#ffffff'
  const hex = value.toLowerCase()
  if (UNI_BASIC_SET.has(hex)) return hex
  const [r, g, b] = rgb(hex)
  let best = UNI_BASIC_PALETTE[0]
  let bestDist = Infinity
  for (let i = 0; i < PALETTE_RGB.length; i++) {
    const [pr, pg, pb] = PALETTE_RGB[i]
    const rm = (r + pr) / 2
    const dist = (2 + rm / 256) * (r - pr) ** 2 + 4 * (g - pg) ** 2 + (2 + (255 - rm) / 256) * (b - pb) ** 2
    if (dist < bestDist) {
      bestDist = dist
      best = UNI_BASIC_PALETTE[i]
    }
  }
  return best
}
