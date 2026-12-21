// Ambil file gambar dari clipboard (Ctrl+V). Clipboard bisa berisi
// teks saja, gambar saja, atau campuran (mis. salin gambar dari web
// ikut membawa HTML/teks). Hanya file gambar pertama yang diambil;
// kalau tidak ada gambar, kembalikan null supaya paste teks berjalan
// seperti biasa.
export function clipboardImageFile(data) {
  if (!data) return null
  for (const item of Array.from(data.items || [])) {
    if (item?.kind === 'file' && item.type?.startsWith('image/')) {
      const file = item.getAsFile?.()
      if (file) return file
    }
  }
  for (const file of Array.from(data.files || [])) {
    if (file?.type?.startsWith('image/')) return file
  }
  return null
}
