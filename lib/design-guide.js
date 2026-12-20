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
const common = [1, 2, 4, 5, 6, 7, 8, 9].map(rule).join('\n')
export function guideFor({ mode, describe, review, revise, target, remaining }) {
  if (describe)
    return [
      rule(1),
      rule(2),
      rule(7),
      'Catat siluet, bahan, proporsi dan titik sambung yang tampak saja.',
    ].join('\n')
  if (review || revise || target)
    return (
      common +
      '\nTerapkan hanya dalam batas koreksi yang diminta. Pertahankan bagian lain dan format JSON tugas.'
    )
  const detailed = mode !== 'Cepat' && remaining === 300
  return [
    common,
    detailed ? rule(3) : '',
    detailed ? workflow : 'Tentukan siluet dulu, kemudian pilih panel dan detail paling khas.',
    'Gunakan hanya nama persis di katalog. Jumlah bagian eksplisit pengguna didahulukan; kata sederhana tidak menurunkan target Detail atau Ultra. Detail harus khas objek dan menempel, bukan pengisi acak. Gunakan perintah salinan untuk komponen identik. Termasuk salinan, maksimal ' +
      remaining +
      ' bagian tambahan.',
  ].join('\n')
}
