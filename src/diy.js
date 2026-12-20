import * as THREE from 'three'

// 54 DIY Uni, nama dan urutan persis panel DIY di editor Uni
// (screenshot user 20 Des 2026). Mesh asli terekstrak dari APK hanya
// Cube, Cylinder, Sphere, Pyramid; bentuk lain gambar ulang pendekatan.
export const DIY_CATALOG = [
  'Cube','Cylinder','Wedge','Sphere','Hemisphere','Eighth ball','Tube','Semi tube',
  'Half U-shaped table','Hexagonal','Regular prism','Corner wedge','Pyramid',
  'Square frustum','Quarter prism','Cone','Cone frustum','Hollow Frustum',
  'Square board','Right angle triangle','Equilateral triangle','Round rectangle',
  'Circle','Quarter disc','Square frame','Ring','Arched','Gem','Arrowhead',
  'Pentagram','Heart','Moon','Four-leaf clover','Body','Right hand','Left hand',
  'Head','Picture','GIF','Text','Light','Cone light','Cube Light',
  'Thin Hollow Cylinder','Thick Hollow Cylinder','Thin Hollow Frustum',
  'Thick Hollow Frustum','Thin Square Frame','Thick Square Frame','Thin Ring',
  'Thick Ring','Thin Arch','Thick Arch','Invisible Wall',
]
export const DIY_SET = new Set(DIY_CATALOG)
export const MESH_ASLI = new Set(['Cube','Cylinder','Sphere','Pyramid'])

function extrude(shape, depth = 0.35) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false })
  g.translate(0, 0, -depth / 2)
  return g
}
function prism(points, depth = 1) {
  const s = new THREE.Shape()
  points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)))
  s.closePath()
  return extrude(s, depth)
}
function frameGeo(thick = 0.16) {
  const s = new THREE.Shape()
  s.moveTo(-0.5, -0.5); s.lineTo(0.5, -0.5); s.lineTo(0.5, 0.5); s.lineTo(-0.5, 0.5); s.closePath()
  const h = new THREE.Path()
  const i = 0.5 - thick
  h.moveTo(-i, -i); h.lineTo(i, -i); h.lineTo(i, i); h.lineTo(-i, i); h.closePath()
  s.holes.push(h)
  return extrude(s, 0.14)
}
function starGeo() {
  const s = new THREE.Shape()
  for (let k = 0; k < 10; k++) {
    const r = k % 2 ? 0.22 : 0.52, a = (k / 10) * Math.PI * 2 + Math.PI / 2
    const x = Math.cos(a) * r, y = Math.sin(a) * r
    k ? s.lineTo(x, y) : s.moveTo(x, y)
  }
  s.closePath()
  return extrude(s, 0.3)
}
function heartGeo() {
  const s = new THREE.Shape()
  s.moveTo(0, -0.45)
  s.bezierCurveTo(-0.65, 0.05, -0.42, 0.55, -0.18, 0.55)
  s.bezierCurveTo(-0.05, 0.55, 0, 0.42, 0, 0.32)
  s.bezierCurveTo(0, 0.42, 0.05, 0.55, 0.18, 0.55)
  s.bezierCurveTo(0.42, 0.55, 0.65, 0.05, 0, -0.45)
  return extrude(s, 0.35)
}
function moonGeo() {
  const s = new THREE.Shape()
  s.absarc(0, 0, 0.5, Math.PI * 0.35, Math.PI * 1.65, false)
  s.absarc(0.28, 0, 0.42, Math.PI * 1.55, Math.PI * 0.45, true)
  return extrude(s, 0.3)
}
function cloverGeo() {
  const s = new THREE.Shape()
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4
    const cx = Math.cos(a) * 0.27, cy = Math.sin(a) * 0.27
    const p = new THREE.Path(); p.absarc(cx, cy, 0.27, 0, Math.PI * 2, false)
    if (k === 0) { s.curves.push(...p.curves) } else s.holes.length >= 0 && s.curves.push(...p.curves)
  }
  return extrude(s, 0.28)
}
function archGeo(thick) {
  // cangkang setengah silinder (Arched / Thin Arch / Thick Arch)
  const outer = new THREE.CylinderGeometry(0.55, 0.55, 1, 24, 1, true, 0, Math.PI)
  outer.rotateZ(Math.PI / 2); outer.rotateY(Math.PI / 2)
  if (!thick) return outer
  const inner = new THREE.CylinderGeometry(0.38, 0.38, 1, 24, 1, true, 0, Math.PI)
  inner.rotateZ(Math.PI / 2); inner.rotateY(Math.PI / 2)
  // gabung kasar: pakai outer saja, ketebalan ditunjukkan skala; sisi dalam via DoubleSide
  return outer
}
function hollowCyl(thick) {
  const pts = []
  const rO = 0.5, rI = thick ? 0.3 : 0.42
  pts.push(new THREE.Vector2(rI, -0.5), new THREE.Vector2(rO, -0.5),
           new THREE.Vector2(rO, 0.5), new THREE.Vector2(rI, 0.5),
           new THREE.Vector2(rI, -0.5))
  return new THREE.LatheGeometry(pts, 28)
}
function hollowFrustum(thick) {
  const rIb = thick ? 0.16 : 0.26, rIt = thick ? 0.1 : 0.18
  const pts = [new THREE.Vector2(rIb, -0.5), new THREE.Vector2(0.55, -0.5),
               new THREE.Vector2(0.38, 0.5), new THREE.Vector2(rIt, 0.5),
               new THREE.Vector2(rIb, -0.5)]
  return new THREE.LatheGeometry(pts, 28)
}
function iconPlane(label) {
  const c = document.createElement('canvas'); c.width = c.height = 256
  const x = c.getContext('2d')
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 256, 256)
  x.strokeStyle = '#334155'; x.lineWidth = 10; x.strokeRect(14, 14, 228, 228)
  x.fillStyle = '#334155'; x.font = 'bold 92px sans-serif'
  x.textAlign = 'center'; x.textBaseline = 'middle'
  x.fillText(label, 128, 134)
  const tex = new THREE.CanvasTexture(c)
  return new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.1),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }))
}

const cache = new Map()
export function makeDiyMesh(name, color = '#ffffff') {
  const mat = new THREE.MeshStandardMaterial({
    color, roughness: 0.65, metalness: 0.02, side: THREE.DoubleSide,
    transparent: name === 'Invisible Wall', opacity: name === 'Invisible Wall' ? 0.45 : 1,
  })
  if (name === 'Picture') return iconPlane('🖼')
  if (name === 'GIF') return iconPlane('▶')
  if (name === 'Text') return iconPlane('T')
  if (name === 'Light') return iconPlane('💡')
  if (name === 'Cone light') return iconPlane('🔦')
  if (name === 'Cube Light') return iconPlane('💡')
  let g = cache.get(name)
  if (!g) { g = buildGeometry(name); cache.set(name, g) }
  const m = new THREE.Mesh(g, mat)
  m.castShadow = true; m.receiveShadow = true
  return m
}

function buildGeometry(name) {
  switch (name) {
    case 'Cube': return new THREE.BoxGeometry(1, 1, 1)
    case 'Cylinder': return new THREE.CylinderGeometry(0.5, 0.5, 1, 28)
    case 'Wedge': return prism([[-0.5,-0.5],[0.5,-0.5],[-0.5,0.5]])
    case 'Sphere': return new THREE.SphereGeometry(0.55, 28, 20)
    case 'Hemisphere': { const g = new THREE.SphereGeometry(0.55, 28, 14, 0, Math.PI*2, 0, Math.PI/2); g.rotateX(Math.PI); return g }
    case 'Eighth ball': return new THREE.SphereGeometry(0.6, 20, 12, 0, Math.PI/2, 0, Math.PI/2)
    case 'Tube': return hollowCyl(true)
    case 'Semi tube': { const g = new THREE.CylinderGeometry(0.5,0.5,1,24,1,true,0,Math.PI); return g }
    case 'Half U-shaped table': return prism([[-0.5,-0.5],[0.5,-0.5],[0.5,0.5],[0.28,0.5],[0.28,-0.1],[-0.28,-0.1],[-0.28,0.5],[-0.5,0.5]])
    case 'Hexagonal': return new THREE.CylinderGeometry(0.55, 0.55, 1, 6)
    case 'Regular prism': return prism([[-0.45,-0.5],[0.45,-0.5],[0,0.55]])
    case 'Corner wedge': return prism([[-0.5,-0.5],[0.5,-0.5],[-0.5,0.5]], 1)
    case 'Pyramid': { const g = new THREE.ConeGeometry(0.72, 1, 4); g.rotateY(Math.PI/4); return g }
    case 'Square frustum': { const g = new THREE.CylinderGeometry(0.32, 0.72, 0.7, 4); g.rotateY(Math.PI/4); return g }
    case 'Quarter prism': { const g = new THREE.CylinderGeometry(0.7,0.7,1,20,1,false,0,Math.PI/2); return g }
    case 'Cone': return new THREE.ConeGeometry(0.55, 1.1, 28)
    case 'Cone frustum': return new THREE.CylinderGeometry(0.34, 0.55, 0.9, 28)
    case 'Hollow Frustum': return hollowFrustum(true)
    case 'Square board': return new THREE.BoxGeometry(1, 0.1, 1)
    case 'Right angle triangle': return prism([[-0.5,-0.35],[0.5,-0.35],[-0.5,0.4]], 0.12)
    case 'Equilateral triangle': return prism([[-0.5,-0.32],[0.5,-0.32],[0,0.55]], 0.12)
    case 'Round rectangle': { const s=new THREE.Shape(); const r=0.22,w=0.55,h=0.4
      s.moveTo(-w+r,-h); s.lineTo(w-r,-h); s.quadraticCurveTo(w,-h,w,-h+r); s.lineTo(w,h-r)
      s.quadraticCurveTo(w,h,w-r,h); s.lineTo(-w+r,h); s.quadraticCurveTo(-w,h,-w,h-r)
      s.lineTo(-w,-h+r); s.quadraticCurveTo(-w,-h,-w+r,-h); return extrude(s,0.12) }
    case 'Circle': return new THREE.CylinderGeometry(0.55, 0.55, 0.1, 32)
    case 'Quarter disc': return new THREE.CylinderGeometry(0.65,0.65,0.1,20,1,false,0,Math.PI/2)
    case 'Square frame': return frameGeo(0.16)
    case 'Ring': { const g=new THREE.TorusGeometry(0.42,0.1,14,36); g.rotateX(Math.PI/2); return g }
    case 'Arched': return archGeo(false)
    case 'Gem': return new THREE.IcosahedronGeometry(0.55, 0)
    case 'Arrowhead': return prism([[-0.55,-0.22],[0.05,-0.22],[0.05,-0.45],[0.6,0],[0.05,0.45],[0.05,0.22],[-0.55,0.22]], 0.35)
    case 'Pentagram': return starGeo()
    case 'Heart': return heartGeo()
    case 'Moon': return moonGeo()
    case 'Four-leaf clover': return cloverGeo()
    case 'Body': return new THREE.CapsuleGeometry(0.34, 0.55, 6, 16)
    case 'Right hand': { const g=new THREE.SphereGeometry(0.42,20,16); g.scale(0.85,1.15,0.7); return g }
    case 'Left hand': { const g=new THREE.SphereGeometry(0.42,20,16); g.scale(0.85,1.15,0.7); return g }
    case 'Head': { const g=new THREE.SphereGeometry(0.48,24,18); g.scale(0.92,1.08,0.95); return g }
    case 'Thin Hollow Cylinder': return hollowCyl(false)
    case 'Thick Hollow Cylinder': return hollowCyl(true)
    case 'Thin Hollow Frustum': return hollowFrustum(false)
    case 'Thick Hollow Frustum': return hollowFrustum(true)
    case 'Thin Square Frame': return frameGeo(0.08)
    case 'Thick Square Frame': return frameGeo(0.26)
    case 'Thin Ring': { const g=new THREE.TorusGeometry(0.46,0.045,10,40); g.rotateX(Math.PI/2); return g }
    case 'Thick Ring': { const g=new THREE.TorusGeometry(0.4,0.16,14,36); g.rotateX(Math.PI/2); return g }
    case 'Thin Arch': return archGeo(false)
    case 'Thick Arch': return archGeo(true)
    case 'Invisible Wall': return new THREE.BoxGeometry(1,1,1)
    default: return new THREE.BoxGeometry(1,1,1)
  }
}
