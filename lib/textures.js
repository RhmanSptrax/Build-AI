import data from '../data/uni-textures.json' with { type: 'json' }
export const UNI_TEXTURES = data.textures
export const UNI_TEXTURE_NAMES = UNI_TEXTURES.map((t) => t.name)
export const UNI_TEXTURE_SET = new Set(UNI_TEXTURE_NAMES)
export function textureByName(name, slug) {
  return (
    UNI_TEXTURES.find((t) => t.slug === slug && t.name === name) ||
    UNI_TEXTURES.find((t) => t.name === name) ||
    null
  )
}
export function textureLabel(p) {
  const t = textureByName(p.texture, p.textureSlug)
  return t && UNI_TEXTURE_NAMES.indexOf(t.name) !== UNI_TEXTURE_NAMES.lastIndexOf(t.name)
    ? t.name + ' #' + t.order
    : t?.name
}
