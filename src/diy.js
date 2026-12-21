import {snapColor} from '../lib/palette.js'
import * as THREE from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { DIY_CATALOG, DIY_DISPLAY_CATALOG, DIY_SET } from '../lib/diy-catalog.js'
import { textureByName } from '../lib/textures.js'
import { normalizeTiling } from '../lib/tiling.js'

// Katalog 54 DIY tinggal di lib/diy-catalog.js, dipakai bersama backend.
// Mesh asli terekstrak dari APK hanya Cube, Cylinder, Sphere, Pyramid.
// Bentuk lain digambar ulang mengikuti screenshot panel DIY Uni user
// 20 Des 2026, jadi semirip yang bisa dibuktikan dari gambar itu,
// bukan mesh asli Uni.
export { DIY_CATALOG, DIY_DISPLAY_CATALOG, DIY_SET }
export const MESH_ASLI = new Set(['Cube','Cylinder','Sphere','Pyramid'])

function extrude(shape, depth = 0.35, bevel = 0) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel,
    bevelSegments: 5, curveSegments: 48,
  })
  g.translate(0, 0, -depth / 2)
  // Average normals only across gentle turns. Preserve the sharp rims of
  // panels and the flat shading of straight-sided wedge profiles.
  return bevel || shape.curves.some(c => !c.isLineCurve)
    ? toCreasedNormals(g, THREE.MathUtils.degToRad(32)) : g
}
function prism(points, depth = 1) {
  const s = new THREE.Shape()
  points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)))
  s.closePath()
  return extrude(s, depth)
}
function frameGeo(thick = 0.16, depth = 0.14) {
  const s = new THREE.Shape()
  s.moveTo(-0.5, -0.5); s.lineTo(0.5, -0.5); s.lineTo(0.5, 0.5); s.lineTo(-0.5, 0.5); s.closePath()
  const h = new THREE.Path()
  const i = 0.5 - thick
  h.moveTo(-i, -i); h.lineTo(i, -i); h.lineTo(i, i); h.lineTo(-i, i); h.closePath()
  s.holes.push(h)
  return extrude(s, depth)
}
function starGeo() {
  const s = new THREE.Shape()
  for (let k = 0; k < 10; k++) {
    const r = k % 2 ? 0.23 : 0.54, a = (k / 10) * Math.PI * 2 + Math.PI / 2
    const x = Math.cos(a) * r, y = Math.sin(a) * r
    k ? s.lineTo(x, y) : s.moveTo(x, y)
  }
  s.closePath()
  return extrude(s, 0.34, 0.035)
}
function heartGeo() {
  const s = new THREE.Shape()
  s.moveTo(0, -0.48)
  s.bezierCurveTo(-0.68, 0.02, -0.45, 0.55, -0.19, 0.55)
  s.bezierCurveTo(-0.05, 0.55, 0, 0.42, 0, 0.31)
  s.bezierCurveTo(0, 0.42, 0.05, 0.55, 0.19, 0.55)
  s.bezierCurveTo(0.45, 0.55, 0.68, 0.02, 0, -0.48)
  return extrude(s, 0.24, 0.11)
}
function moonGeo() {
  const s = new THREE.Shape()
  s.absarc(-0.08, 0, 0.54, Math.PI * 0.32, Math.PI * 1.68, false)
  s.absarc(0.22, 0, 0.44, Math.PI * 1.58, Math.PI * 0.42, true)
  s.closePath()
  return extrude(s, 0.26, 0.025)
}
function cloverOutline(scale) {
  const pts = []
  for (let k = 0; k <= 96; k++) {
    const a = (k / 96) * Math.PI * 2
    const r = (0.43 + 0.14 * Math.cos(4 * a - Math.PI / 2)) * scale
    pts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r))
  }
  return pts
}
function cloverGeo() {
  // Di Uni bentuk ini rangka semanggi berongga, bukan lempeng padat.
  const s = new THREE.Shape(cloverOutline(1))
  s.holes.push(new THREE.Path(cloverOutline(0.66).reverse()))
  return extrude(s, 0.3, 0.02)
}
// Lembaran lengkung berketebalan nyata. Tiga arch Uni berbeda:
// Arched busur dangkal tebal sedang, Thin Arch setengah lingkaran
// sangat tipis, Thick Arch setengah lingkaran tebal padat.
function archGeo(kind) {
  const spec = {
    arched: { arc: Math.PI * 0.78, thick: 0.085, depth: 0.78 },
    thin: { arc: Math.PI, thick: 0.035, depth: 1 },
    thick: { arc: Math.PI, thick: 0.24, depth: 0.92 },
  }[kind]
  const rO = 0.55, rI = rO - spec.thick
  const start = Math.PI / 2 - spec.arc / 2, end = Math.PI / 2 + spec.arc / 2
  const s = new THREE.Shape()
  s.absarc(0, 0, rO, start, end, false)
  s.absarc(0, 0, rI, end, start, true)
  s.closePath()
  const g = extrude(s, spec.depth)
  // Samakan kotak batas dengan arch lama (1.1 x 0.55) supaya model
  // yang sudah memakai arch tidak berubah ukuran.
  g.computeBoundingBox()
  const size = g.boundingBox.getSize(new THREE.Vector3())
  const center = g.boundingBox.getCenter(new THREE.Vector3())
  g.translate(-center.x, -center.y, 0)
  g.scale(1.1 / size.x, 0.55 / size.y, 1)
  return g
}
// Lathe profiles share vertices across hard rims, which smears the shading.
const crease = g => toCreasedNormals(g, THREE.MathUtils.degToRad(32))
function hollowCyl(rI) {
  const pts = [new THREE.Vector2(rI, -0.5), new THREE.Vector2(0.5, -0.5),
               new THREE.Vector2(0.5, 0.5), new THREE.Vector2(rI, 0.5),
               new THREE.Vector2(rI, -0.5)]
  return crease(new THREE.LatheGeometry(pts, 64))
}
function hollowFrustum(rIb, rIt) {
  const pts = [new THREE.Vector2(rIb, -0.5), new THREE.Vector2(0.55, -0.5),
               new THREE.Vector2(0.38, 0.5), new THREE.Vector2(rIt, 0.5),
               new THREE.Vector2(rIb, -0.5)]
  return crease(new THREE.LatheGeometry(pts, 64))
}
function hemisphereGeo() {
  // Mangkuk setengah bola terbuka ke atas seperti ikon Uni.
  const pts = []
  for (let k = 0; k <= 16; k++) {
    const a = -Math.PI / 2 + (k / 16) * (Math.PI / 2)
    pts.push(new THREE.Vector2(Math.max(0.001, Math.cos(a) * 0.55), Math.sin(a) * 0.55))
  }
  for (let k = 16; k >= 0; k--) {
    const a = -Math.PI / 2 + (k / 16) * (Math.PI / 2)
    pts.push(new THREE.Vector2(Math.max(0.001, Math.cos(a) * 0.47), Math.sin(a) * 0.47 + 0.03))
  }
  const g = new THREE.LatheGeometry(pts, 40)
  g.translate(0, 0.26, 0)
  return crease(g)
}
function eighthBallGeo() {
  // Seperdelapan bola padat: permukaan lengkung plus tiga wajah datar
  // seperempat lingkaran, seperti ikon Uni.
  const r = 0.62, seg = 24, pos = [], idx = []
  for (let j = 0; j <= seg; j++) {
    const theta = (j / seg) * (Math.PI / 2)
    for (let i = 0; i <= seg; i++) {
      const phi = (i / seg) * (Math.PI / 2)
      pos.push(r * Math.sin(theta) * Math.cos(phi), r * Math.cos(theta), r * Math.sin(theta) * Math.sin(phi))
    }
  }
  for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) {
    const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1
    idx.push(a, b, c, b, d, c)
  }
  const curved = new THREE.BufferGeometry()
  curved.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  curved.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(pos.length / 3 * 2).fill(0), 2))
  curved.setIndex(idx)
  curved.computeVertexNormals()
  const bottom = new THREE.CircleGeometry(r, seg, 0, Math.PI / 2)
  bottom.rotateX(Math.PI / 2)
  const sideZ = new THREE.CircleGeometry(r, seg, 0, Math.PI / 2)
  const index = sideZ.index.array
  for (let i=0;i<index.length;i+=3) [index[i],index[i+1]] = [index[i+1],index[i]]
  sideZ.computeVertexNormals()
  const sideX = new THREE.CircleGeometry(r, seg, 0, Math.PI / 2)
  sideX.rotateY(-Math.PI / 2)
  const g = mergeGeometries([curved.toNonIndexed(), bottom.toNonIndexed(), sideZ.toNonIndexed(), sideX.toNonIndexed()])
  g.translate(-r / 2, -r / 2, -r / 2)
  return g
}
function semiTubeGeo() {
  // Setengah silinder padat, sisi datar di belakang, lengkung ke depan.
  const hull = new THREE.CylinderGeometry(.5, .5, 1, 64, 1, false, 0, Math.PI)
  hull.rotateY(-Math.PI / 2)
  const back = new THREE.PlaneGeometry(1,1).rotateY(Math.PI)
  return mergeGeometries([hull, back])
}
function quarterDiscGeo() {
  const arc = new THREE.CylinderGeometry(.66,.66,.09,48,1,false,0,Math.PI/2)
  const side = new THREE.PlaneGeometry(.66,.09).rotateY(-Math.PI/2).translate(0,0,.33)
  const back = new THREE.PlaneGeometry(.66,.09).rotateY(Math.PI).translate(.33,0,0)
  return mergeGeometries([arc,side,back])
}
function halfUTableGeo() {
  // Screenshot asli Uni user 21 Des 2026: bukan balok beralur tengah,
  // melainkan ramp padat setengah-U. Belakangnya tegak persegi,
  // permukaannya cekung seperempat lingkaran melengkung turun dari
  // tepi atas belakang sampai ujung depan bawah yang runcing, dan
  // wajah ujungnya segitiga berhipotenusa cekung. Busur berpusat di
  // sudut atas depan (-0.5, 0.5) berjari-jari 1: datar di ujung
  // depan bawah, tegak di tepi atas belakang.
  const s = new THREE.Shape()
  s.moveTo(-0.5, -0.5); s.lineTo(0.5, -0.5); s.lineTo(0.5, 0.5)
  s.absarc(-0.5, 0.5, 1, 0, -Math.PI / 2, true)
  s.closePath()
  return extrude(s, 0.92)
}
const cache = new Map()
export function diyGeometry(name) {
  if (!cache.has(name)) cache.set(name, buildGeometry(name).center())
  return cache.get(name)
}
const texLoader = new THREE.TextureLoader()
const texCache = new Map()
function loadTexture(textureName,slug) {
  const entry = textureByName(textureName,slug)
  if (!entry || entry.name === 'No texture') return null
  if (!texCache.has(entry.slug)) {
    const tex = texLoader.load('/' + entry.file,()=>window.dispatchEvent(new Event('texture-ready')))
    tex.colorSpace = THREE.SRGBColorSpace
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.anisotropy = 8
    texCache.set(entry.slug, tex)
  }
  return texCache.get(entry.slug)
}
// UV Auto: pola berulang tilingValue kali per 1 satuan ukuran di
// tiap wajah, dihitung dari koordinat lokal x skala bagian, jadi
// pola tidak ikut memanjang saat bagian diskala (panel Uni Auto).
// Stretch/Manual memakai UV asli geometri: tekstur ditarik
// mengikuti wajah, pengulangan diatur repeat/offset tekstur.
export function autoUvGeometry(geometry, scale, tilingValue) {
  // A triangle has one projection plane. Smooth vertex normals can select
  // three different planes on a curved mesh and stretch a texture across
  // the seam. Split shared vertices for UVs, retaining the shading normals.
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone()
  g.userData.privateUV = true
  const pos = g.attributes.position
  const uv = new Float32Array(pos.count * 2)
  const dims = new THREE.Vector3(...scale)
  const face = [new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()]
  const normal = new THREE.Vector3()
  for (let i = 0; i < pos.count; i+=3) {
    for(let k=0;k<3;k++) face[k].fromBufferAttribute(pos,i+k).multiply(dims)
    THREE.Triangle.getNormal(...face,normal)
    const nx=Math.abs(normal.x), ny=Math.abs(normal.y), nz=Math.abs(normal.z)
    const axis=nx>=ny && nx>=nz ? 0 : ny>=nz ? 1 : 2
    for(let k=0;k<3;k++){
      const {x,y,z}=face[k]
      uv[(i+k)*2] = (axis===0 ? z : x)*tilingValue
      uv[(i+k)*2+1] = (axis===1 ? z : y)*tilingValue
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return g
}
export function makeDiyMesh(name, color = '#ffffff', textureName = 'No texture', tiling = null, scale = [1, 1, 1]) {
  color=snapColor(color)
  const t = normalizeTiling(tiling || {})
  const base = loadTexture(textureName,tiling?.textureSlug)
  // Clone supaya repeat/offset tiap bagian tidak menimpa bagian lain
  // yang memakai tekstur sama.
  const map = base ? base.clone() : null
  if (map) {
    map.needsUpdate = true
    if (t.tilingMode === 'Stretch') {
      map.repeat.set(t.tilingValue, t.tilingValue)
      map.offset.set(0, 0)
    } else if (t.tilingMode === 'Manual') {
      map.repeat.set(t.tilingX, t.tilingY)
      map.offset.set(t.offsetX, t.offsetY)
    } else {
      map.repeat.set(1, 1)
      map.offset.set(0, 0)
    }
  }
  const mat = new THREE.MeshStandardMaterial({
    color, map, roughness: textureName === 'Glowing' ? 0.35 : 0.65,
    metalness: ['Gold','Silver','Alloy','Aluminum foil'].includes(textureName) ? 0.55 : 0.02,
    emissive: textureName === 'Glowing' || ['Light','Cone light','Cube Light'].includes(name) ? color : 0,
    emissiveIntensity: ['Light','Cone light','Cube Light'].includes(name) ? 0.85 : 1,
    side: THREE.DoubleSide,
    depthWrite: name !== 'Invisible Wall' && textureName !== 'Translucent',
    transparent: name === 'Invisible Wall' || textureName === 'Translucent', opacity: name === 'Invisible Wall' ? 0.45 : textureName === 'Translucent' ? 0.55 : 1,
  })
  const geometry = map && t.tilingMode === 'Auto'
    ? autoUvGeometry(diyGeometry(name), scale, t.tilingValue)
    : diyGeometry(name)
  const m = new THREE.Mesh(geometry, mat)
  m.castShadow = true; m.receiveShadow = true
  return m
}

function buildGeometry(name) {
  switch (name) {
    case 'Cube': return new THREE.BoxGeometry(1, 1, 1)
    case 'Cylinder': return new THREE.CylinderGeometry(0.5, 0.5, 1, 64)
    // Wedge landai lebar, Corner wedge segitiga tinggi memanjang.
    case 'Wedge': return prism([[-0.55,-0.4],[0.55,-0.4],[-0.55,0.4]], 1.05)
    case 'Sphere': return new THREE.SphereGeometry(0.55, 56, 36)
    case 'Hemisphere': return hemisphereGeo()
    case 'Eighth ball': return eighthBallGeo()
    case 'Tube': return hollowCyl(0.34)
    case 'Semi tube': return semiTubeGeo()
    case 'Half U-shaped table': return halfUTableGeo()
    case 'Hexagonal': { const g = new THREE.CylinderGeometry(0.55, 0.55, 1, 6); g.rotateY(Math.PI / 6); return g }
    case 'Regular prism': return prism([[-0.3,-0.32],[0.3,-0.32],[0,0.34]], 1.15)
    case 'Corner wedge': return prism([[-0.6,-0.5],[0.6,-0.5],[0.6,0.5]], 0.72)
    case 'Pyramid': { const g = new THREE.ConeGeometry(0.72, 1, 4); g.rotateY(Math.PI/4); return g }
    case 'Square frustum': { const g = new THREE.CylinderGeometry(0.3, 0.72, 0.55, 4); g.rotateY(Math.PI/4); return g }
    // Ikon Uni: prisma berprofil trapesium, sisi belakang tegak,
    // atas datar pendek, depan miring turun.
    case 'Quarter prism': return prism([[-0.55,-0.5],[0.5,-0.5],[0.5,0.5],[-0.05,0.5]], 0.85)
    case 'Cone': return new THREE.ConeGeometry(0.55, 1.1, 36)
    case 'Cone frustum': return new THREE.CylinderGeometry(0.34, 0.55, 0.9, 36)
    case 'Hollow Frustum': return hollowFrustum(0.24, 0.17)
    case 'Square board': return new THREE.BoxGeometry(1.05, 0.1, 1.05)
    case 'Right angle triangle': return prism([[-0.55,-0.38],[0.55,-0.38],[-0.55,0.42]], 0.1)
    case 'Equilateral triangle': return prism([[-0.52,-0.34],[0.52,-0.34],[0,0.56]], 0.1)
    case 'Round rectangle': { const s=new THREE.Shape(); const r=0.24,w=0.56,h=0.42
      s.moveTo(-w+r,-h); s.lineTo(w-r,-h); s.quadraticCurveTo(w,-h,w,-h+r); s.lineTo(w,h-r)
      s.quadraticCurveTo(w,h,w-r,h); s.lineTo(-w+r,h); s.quadraticCurveTo(-w,h,-w,h-r)
      s.lineTo(-w,-h+r); s.quadraticCurveTo(-w,-h,-w+r,-h); return extrude(s,0.12,0.02) }
    case 'Circle': return new THREE.CylinderGeometry(0.56, 0.56, 0.1, 40)
    case 'Quarter disc': return quarterDiscGeo()
    case 'Square frame': return frameGeo(0.13, 0.12)
    case 'Ring': { const g=new THREE.TorusGeometry(0.44,0.065,14,48); g.rotateX(Math.PI/2); return g }
    case 'Arched': return archGeo('arched')
    case 'Gem': return new THREE.DodecahedronGeometry(0.56, 0)
    case 'Arrowhead': return prism([[-0.58,-0.2],[0.02,-0.2],[0.02,-0.46],[0.62,0],[0.02,0.46],[0.02,0.2],[-0.58,0.2]], 0.42)
    case 'Pentagram': return starGeo()
    case 'Heart': return heartGeo()
    case 'Moon': return moonGeo()
    case 'Four-leaf clover': return cloverGeo()
    case 'Body': return new THREE.CapsuleGeometry(0.29, 0.62, 8, 20)
    case 'Right hand': { const g=new THREE.SphereGeometry(0.42,24,18); g.scale(0.82,1.12,0.72); return g }
    case 'Left hand': { const g=new THREE.SphereGeometry(0.42,24,18); g.scale(0.82,1.12,0.72); return g }
    case 'Head': { const g=new THREE.SphereGeometry(0.47,28,22); g.scale(0.9,1.1,0.94); return g }
    case 'Picture': return new THREE.BoxGeometry(1, 0.75, 0.06)
    case 'GIF': return new THREE.BoxGeometry(1, 0.75, 0.06)
    case 'Text': return new THREE.BoxGeometry(1, 0.32, 0.06)
    case 'Light': return new THREE.SphereGeometry(0.42, 28, 20)
    case 'Cone light': return new THREE.ConeGeometry(0.55, 1, 36)
    case 'Cube Light': return new THREE.BoxGeometry(0.85, 0.85, 0.85)
    case 'Thin Hollow Cylinder': return hollowCyl(0.43)
    case 'Thick Hollow Cylinder': return hollowCyl(0.25)
    case 'Thin Hollow Frustum': return hollowFrustum(0.3, 0.22)
    case 'Thick Hollow Frustum': return hollowFrustum(0.18, 0.12)
    case 'Thin Square Frame': return frameGeo(0.07, 0.08)
    case 'Thick Square Frame': return frameGeo(0.27, 0.16)
    case 'Thin Ring': { const g=new THREE.TorusGeometry(0.48,0.028,10,56); g.rotateX(Math.PI/2); return g }
    case 'Thick Ring': { const g=new THREE.TorusGeometry(0.4,0.15,16,48); g.rotateX(Math.PI/2); return g }
    case 'Thin Arch': return archGeo('thin')
    case 'Thick Arch': return archGeo('thick')
    case 'Invisible Wall': return new THREE.BoxGeometry(1,1,1)
    default: return new THREE.BoxGeometry(1,1,1)
  }
}
