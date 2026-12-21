import documentText from './skill-document.js'

// Only modeling rules belong in the provider request. Deployment notes,
// repository metadata and developer checklists stay out of the conversation.
function section(title) {
  const section = documentText
    .replace(/\r/g, '')
    .split(/^## /m)
    .find((s) => s.startsWith(title + '\n'))
  if (!section) throw Error('Bagian SKILL.md tidak ditemukan: ' + title)
  return section.split('\n').slice(1).join('\n').replaceAll('**', '').trim()
}
const rules = section('Aturan model')
const workflow = section('Cara kerja (urutan yang terbukti)')
function rule(n) {
  const block = rules.split(/\n(?=\d+\. )/).find((s) => s.startsWith(n + '. '))
  if (!block) throw Error('Aturan desain hilang: ' + n)
  return block.replace(/\s+/g, ' ')
}
// Keep worked measurements out of generation. A new design owns its anchors.
const anchors = section('Metode susun dari titik acuan').split(/^### /m)[0]
  .trim().split(/\n(?=\d+\. )/).map(s => s.replace(/\s+/g, ' '))
const transforms = section('Acuan transformasi Three.js')
const common = [...[6,7].map(rule), transforms].join('\n')
export function guideFor({ mode, describe, review, revise, target, remaining }) {
  if (describe)
    return [
      rule(1),
      anchors[0],
      rule(7),
      'Catat siluet, bahan, proporsi dan titik sambung yang tampak saja.',
    ].join('\n')
  if (review || revise || target)
    return (
      [common, anchors[4]].join('\n') +
      '\nTerapkan hanya dalam batas koreksi yang diminta. Pertahankan bagian lain dan format JSON tugas.'
    )
  const detailed = mode !== 'Cepat' && remaining === 300
  return [
    common,
    detailed ? [rule(2),rule(3),rule(4),rule(5)].join('\n') : '',
    anchors[0], anchors[1], anchors[4],
    detailed ? workflow : 'Tentukan siluet dulu, kemudian pilih panel dan detail paling khas.',
    'Gunakan hanya nama persis di katalog. Jumlah bagian eksplisit pengguna didahulukan; ikuti juga permintaan bentuk sederhana. Detail harus khas objek dan menempel, bukan pengisi acak. Gunakan perintah salinan untuk komponen identik. Termasuk salinan, maksimal ' +
      remaining +
      ' bagian tambahan.',
  ].join('\n')
}
