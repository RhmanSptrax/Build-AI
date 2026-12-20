// Kubus arah sumbu di pojok kanan atas tampilan 3D, seperti kubus
// kecil di editor Uni (screenshot user 21 Des 2026): wajah yang
// menghadap kamera menunjukkan arah sumbu dunia dari sudut pandang
// kamera. X merah, Y hijau, Z biru; wajah negatif (-X, -Y, -Z)
// sedikit lebih gelap supaya arahnya terbaca sekilas.
// Urutan wajah mengikuti urutan material BoxGeometry three.js:
// [+X, -X, +Y, -Y, +Z, -Z].
export const AXIS_FACES = [
  { label: 'X', color: '#d96a5f' },
  { label: '-X', color: '#c25a50' },
  { label: 'Y', color: '#69b84a' },
  { label: '-Y', color: '#579c3c' },
  { label: 'Z', color: '#5b8fd6' },
  { label: '-Z', color: '#4d7ab8' },
]

// Ukuran kubus di layar (px CSS), tetap supaya tombol kamera di
// bawahnya tidak bergeser-geser saat ukuran tampilan berubah.
export function axisCubeSize() {
  return 80
}

// Kotak gambar kubus di pojok kanan atas. Koordinat viewport
// WebGL mulai dari kiri bawah, jadi y dihitung dari bawah.
export function axisCubeViewport(viewWidth, viewHeight) {
  const size = axisCubeSize()
  const margin = 14
  return { x: viewWidth - size - margin, y: viewHeight - size - margin, size }
}

// Rotasi kubus = kebalikan rotasi kamera. Kamera di sisi +X
// melihat wajah X, dari atas melihat Y, dari sisi -Z melihat -Z,
// persis kubus arah di Uni.
export function axisCubeQuaternion(cameraQuaternion) {
  const { x, y, z, w } = cameraQuaternion
  return { x: -x || 0, y: -y || 0, z: -z || 0, w }
}
