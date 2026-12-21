import { effortFor } from './model.js'

// Keep stored drafts and old clients compatible. The composer only needs a brief.
export function buildProfile(prompt, { image, previous } = {}) {
  if (previous?.quality) {
    return { quality: previous.quality, effort: effortFor(previous.quality, previous.effort) }
  }
  const text = prompt.toLowerCase().replace(/\s+/g, ' ')
  const spare =
    /\b(tanpa|tidak usah|gak usah|nggak usah|ga usah|jangan|no) (terlalu |banyak |pakai )?(detail|ornamen|hiasan|rumit|ribet|kompleks|ramai|rame)\b/
  const style = positiveStyle(text)
  const simple =
    spare.test(text) ||
    /\b(simpel|simple|sederhana|ringkas|polos|basic|low[ -]?poly|kotak[ -]?kotak|voxel|seadanya)\b/.test(style)
  const rich =
    /\b(bagus+|bagis|keren|cantik|mewah|rapi|detail\w*|realisti\w*|presisi|halus|smooth|hd|kompleks|lengkap|berkualitas|rinci|mendetail|terperinci)\b/.test(
      text,
    )
  // A part count is a constraint, never a target to pad with decoration.
  const count = Number(text.match(/\b(\d+)\s*(?:part[s]?|bagian|komponen|diy)\b/)?.[1])
  if ((simple && !count) || count <= 45) return { quality: 'Cepat', effort: 'low' }
  if (count <= 90) return { quality: 'Detail', effort: rich ? 'high' : 'low' }
  return { quality: 'Ultra', effort: rich || image || text.length > 140 ? 'high' : 'low' }
}

export function positiveStyle(text) {
  return text
    .toLowerCase()
    .replace(
      /\b(jangan|bukan|hindari|tidak|gak|nggak|ga|not|no) (terlalu |pakai |dibuat |yang )*(simpel|simple|sederhana|low[ -]?poly|kotak[ -]?kotak|voxel|basic)\b/g,
      '',
    )
}
