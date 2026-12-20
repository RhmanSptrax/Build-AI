// Palet warna Basic Uni: 246 warna (41 baris x 6), urut persis panel
// Color > Basic di editor Uni, diekstrak dari 6 screenshot user
// 21 Des 2026. Build AI hanya boleh memakai warna ini; warna lain
// digeser ke warna palet terdekat oleh snapColor().
export const UNI_BASIC_PALETTE_ROWS = [
  ['#ffffff', '#e6e6e6', '#b7b7b7', '#8f8f8f', '#3c3c3c', '#1b1b1b'],
  ['#cd2c37', '#f7a142', '#e5da4f', '#3dc44e', '#2e8fd6', '#6f38a9'],
  ['#fb6b1d', '#e83b3b', '#831c5d', '#c32454', '#f04f78', '#f68181'],
  ['#fca790', '#e3c896', '#ab947a', '#966c6c', '#625565', '#3e3546'],
  ['#236d8f', '#0b8a8f', '#226052', '#52b434', '#dae250', '#e2a13a'],
  ['#cd683d', '#9e4539', '#7a3045', '#6b3e75', '#905ea9', '#a884f3'],
  ['#30e1b9', '#484a77', '#4d65b4', '#4d9be6', '#89cbf5', '#eaaded'],
  ['#ce98b9', '#d36aab', '#d94da3', '#cd3b8f', '#bc347d', '#a32d6c'],
  ['#ce9aa8', '#d36d88', '#d94e75', '#cd3b5d', '#bc344c', '#a32d42'],
  ['#cfa39c', '#d47a6f', '#d96250', '#ce4b3d', '#bc3c34', '#a3352e'],
  ['#d0b69e', '#d4a073', '#db9457', '#cf7e45', '#bd6a3c', '#a45c33'],
  ['#d2c797', '#d7c371', '#dec45f', '#d2b552', '#c0a148', '#a58b3e'],
  ['#c8d298', '#c8d873', '#c8df63', '#bbd357', '#a7c14d', '#90a644'],
  ['#b3d197', '#a5d771', '#9bde60', '#88d253', '#75c04a', '#65a540'],
  ['#a1d196', '#7dd66f', '#70dd5d', '#5ed250', '#4ec047', '#44a53e'],
  ['#95d1a0', '#6ed681', '#5cdd73', '#4fd260', '#47c051', '#3ea547'],
  ['#95d1b5', '#6ed6a8', '#5cdda0', '#4fd28e', '#47c079', '#3ea569'],
  ['#95d1c9', '#6ed6c9', '#5cddcd', '#4fd2be', '#47c0ae', '#3ea596'],
  ['#93c0cf', '#6abcd4', '#53bcdb', '#42a8cf', '#3a97bd', '#3281a3'],
  ['#91adce', '#6394d3', '#4787d8', '#3171cc', '#265cbb', '#2252a1'],
  ['#8f92cd', '#5e68d1', '#3d4ad6', '#2130ca', '#1724b9', '#171ea0'],
  ['#a090cd', '#835fd1', '#6e3fd6', '#5524ca', '#4219b9', '#3b18a1'],
  ['#b690cd', '#a861d2', '#a043d7', '#8c2dcc', '#7724bb', '#6b21a1'],
  ['#cc91ce', '#cd64d3', '#d34bd9', '#c83acd', '#b433bc', '#9c2ca2'],
  ['#a8dce2', '#74b2d4', '#4f83cb', '#3a5eb7', '#2d3c89', '#202159'],
  ['#c18bd8', '#a560d0', '#6f489b', '#492e6f', '#30214b', '#221c37'],
  ['#ddb7b4', '#dd9193', '#dd565e', '#ba2c38', '#79222e', '#4c1b2a'],
  ['#ddad8d', '#bb816f', '#8f564e', '#613838', '#41262e', '#331926'],
  ['#e2ceb0', '#baa98b', '#8f7c60', '#715845', '#5d4638', '#2f2625'],
  ['#e2aa3b', '#da8436', '#c76333', '#a64b2f', '#7b3c30', '#512d2a'],
  ['#e2dca1', '#e2d159', '#caa148', '#9b6d34', '#694426', '#35291e'],
  ['#c2dc5f', '#bebd8b', '#9da56c', '#757f44', '#52532d', '#373521'],
  ['#9dbf3c', '#71932d', '#4c6d24', '#2f491f', '#1d311b', '#1b211a'],
  ['#7cd56c', '#4fb55a', '#3c9655', '#307548', '#25593d', '#1d4336'],
  ['#4dc2a1', '#35927c', '#276b65', '#1f4b4d', '#1b2d33', '#1a2225'],
  ['#ddbed1', '#d58eb0', '#b16579', '#874656', '#5f2d3c', '#4b1d26'],
  ['#e2c68b', '#e2b78b', '#e2876d', '#dd5334', '#b13c2a', '#7d2a26'],
  ['#b0e2b7', '#6ec78b', '#3ca570', '#277b5e', '#1c574b', '#1a3b35'],
  ['#bfdcdc', '#89b8be', '#6891a1', '#4b6b83', '#304463', '#232c47'],
  ['#d1bcb7', '#b59b99', '#927578', '#6d565c', '#4f3b44', '#392936'],
  ['#d992e2', '#bb6cb6', '#8d467f', '#5f3450', '#392938', '#231c22'],
]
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
    if (dist < bestDist) { bestDist = dist; best = UNI_BASIC_PALETTE[i] }
  }
  return best
}
