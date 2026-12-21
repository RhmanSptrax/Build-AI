import { isProfile } from './profiles.js'
import { surfacePart } from './placement.js'
import { Euler, Matrix4, Vector3 } from 'three'
import { diyGeometry } from '../src/diy.js'
import { DIY_CATALOG, DIY_SET } from './diy-catalog.js'
import { UNI_BASIC_PALETTE } from './palette.js'
import { UNI_TEXTURES } from './textures.js'

const deg = Math.PI / 180
const round = (n) => {
  const v = Math.round(n * 1e6) / 1e6
  return Object.is(v, -0) ? 0 : v
}
const axes = ['x', 'y', 'z']
const vector = (a) => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite)
const axisIndex = (a) => axes.indexOf(String(a).toLowerCase())
const validCount = (n) => Number.isInteger(n) && n >= 1 && n <= 300
// Reflect across a plane that preserves the local profile, even after rotation.
const depthSymmetry = new Set([
  'Wedge', 'Corner wedge', 'Quarter prism', 'Regular prism', 'Half U-shaped table',
  'Right angle triangle', 'Equilateral triangle', 'Arched', 'Thin Arch', 'Thick Arch',
  'Arrowhead', 'Pentagram', 'Heart', 'Moon', 'Four-leaf clover',
])
const upright = new Set([
  'Hemisphere', 'Pyramid', 'Square frustum', 'Cone', 'Cone frustum',
  'Hollow Frustum', 'Thin Hollow Frustum', 'Thick Hollow Frustum',
])
function symmetryAxis(diy, axis) {
  if (depthSymmetry.has(diy)) return 2
  if (diy === 'Quarter disc') return 1
  if (diy === 'Semi tube' && axis === 2) return 0
  if (upright.has(diy) && axis === 1) return 0
  return axis
}
function mirroredLabel(label, axis) {
  const [a, b] = [['kiri', 'kanan'], ['atas', 'bawah'], ['depan', 'belakang']][axis]
  return label.replace(/\b(kiri|kanan|atas|bawah|depan|belakang)\b/gi, (word) => {
    const lower = word.toLowerCase()
    if (lower !== a && lower !== b) return word
    const next = lower === a ? b : a
    if (word === word.toUpperCase()) return next.toUpperCase()
    return word === lower ? next : next[0].toUpperCase() + next.slice(1)
  }).slice(0, 60)
}
function rotation(p, transform, reflect) {
  const m = new Matrix4()
    .makeRotationFromEuler(new Euler(...p.rot.map((v) => v * deg)))
    .premultiply(transform)
  // A reflection reverses handedness. Restore it using a local symmetry
  // plane (the depth plane for an asymmetric wedge profile).
  if (reflect !== undefined) {
    const k = symmetryAxis(p.diy, reflect)
    if (p.diy === 'Eighth ball') {
      // The octant has no axis-aligned mirror plane. Swap X and Z
      // (and their scales) instead of turning its curved corner inward.
      m.multiply(new Matrix4().set(0,0,1,0, 0,1,0,0, 1,0,0,0, 0,0,0,1))
    } else m.multiply(new Matrix4().makeScale(...axes.map((_, i) => (i === k ? -1 : 1))))
  }
  return new Euler()
    .setFromRotationMatrix(m)
    .toArray()
    .slice(0, 3)
    .map((n) => round(n / deg))
}
// Compact rows use physical dimensions. Stored parts and manual edits
// always use catalog multipliers. Measure the exact preview geometry once.
const dimensions = new Map()
export function unitSize(diy) {
  if (!dimensions.has(diy)) {
    if (!DIY_SET.has(diy)) throw Error('DIY tidak terdaftar')
    const g = diyGeometry(diy)
    if (!g.boundingBox) g.computeBoundingBox()
    dimensions.set(
      diy,
      g.boundingBox
        .getSize(new Vector3())
        .toArray()
        .map((v) => round(v) || 1),
    )
  }
  return dimensions.get(diy)
}
// Keep legacy multiplier limits, allowing thin profiles the same 30 m reach as Cube.
export function maxScale(diy, axis) {
  return Math.max(30, round(30 / unitSize(diy)[axis]))
}
export function physicalSize(p) {
  return unitSize(p.diy).map((span, i) => round(span * p.scale[i]))
}
// Half extents of the rotated local box along the world axes.
export function halfExtents(p) {
  const m = new Matrix4().makeRotationFromEuler(new Euler(...p.rot.map((v) => v * deg)))
  const size = physicalSize(p)
  return axes.map((_, i) =>
    size.reduce((sum, length, j) => sum + Math.abs(m.elements[4 * j + i]) * length / 2, 0),
  )
}
export function diyScale(diy, size) {
  return unitSize(diy).map((span, i) => round(size[i] / span))
}
function decode(a, stage) {
  const [shape, label, x, y, z, w, h, d, c, r = 0, tx = 1, tiling = {}] = a
  const diy = Number.isInteger(shape) ? DIY_CATALOG[shape - 1] : shape
  const color = Number.isInteger(c) ? UNI_BASIC_PALETTE[c - 1] : c
  const texture = Number.isInteger(tx) ? UNI_TEXTURES[tx - 1] : UNI_TEXTURES.find((t) => t.name === tx)
  if (
    !DIY_SET.has(diy) ||
    !color ||
    !texture ||
    ![x, y, z, w, h, d].every(Number.isFinite) ||
    ![w, h, d].every((v) => v > 0) ||
    (r !== 0 && !vector(r))
  )
    return null
  const { tm, tv, ox, oy, tx: tilingX, ty: tilingY } = tiling || {}
  return {
    ...stage,
    diy,
    label,
    pos: [x, y, z],
    scale: diyScale(diy, [w, h, d]),
    color,
    rot: r || [0, 0, 0],
    texture: texture.name,
    textureSlug: texture.slug,
    tm,
    tv,
    ox,
    oy,
    tilingX,
    tilingY,
  }
}

// One interpreter per response, used both while streaming and on completion.
// Commands can only address prior data. No code, recursion or arbitrary loops.
export function recipe(expand, limit = 300) {
  const groups = new Map()
  const named = new Map()
  let open = null,
    stage = { step: 1 },
    last = [],
    used = 0
  return (row, finalTotal) => {
    if (used >= limit) return []
    let batch = []
    if (!Array.isArray(row)) {
      batch = expand(row)
      if (row?.mount !== undefined) {
        last = []
        if (!Array.isArray(row.mount) || batch.length !== 1 || row.ends || row.curve) return []
        const [key, face, local, inset] = row.mount
        const target = named.get(key)
        const mounted = surfacePart(target, batch[0], face, local, inset)
        if (!mounted) return []
        batch = [mounted]
      }
      if (batch.length === 1 && typeof row?.key === 'string' && row.key.length <= 48 && !named.has(row.key))
        named.set(row.key, batch[0])
      if (batch.length && !row?.q && typeof row?.mirror === 'string') {
        const k = axisIndex(row.mirror)
        if (k >= 0) {
          const reflected = batch.filter(p => Math.abs(p.pos[k]) > .000001).map(p => mirroredPart(p, k))
          batch.push(...reflected)
        }
      }
      if (batch.length && (row?.mirror || row?.curve || row?.outline || isProfile(row)) && batch.length > limit - used)
        throw Error('Satu kelompok utuh melebihi kapasitas model.')
    } else {
      const [op, id, ...args] = row
      if (op === 'step') {
        if (Number.isInteger(id) && id > 0 && id <= 12)
          stage = { step: id, stepName: String(args[0] || 'Tahap ' + id).slice(0, 60) }
        return []
      }
      if (op === 'group') {
        if (!open && id && ['string', 'number'].includes(typeof id) && !groups.has(id))
          open = { id, parts: [] }
        return []
      }
      if (op === 'end') {
        if (open?.parts.length) groups.set(open.id, open.parts)
        open = null
        return []
      }
      if (op === 'attach') {
        const source = id === 0 ? last : groups.get(id)
        const [face, overlap, child] = args
        if (!source?.length || !Array.isArray(child) || typeof face !== 'string' || !/^[+-][xyz]$/i.test(face)) return []
        const decoded = decode(child, stage)
        const part = decoded && expand(decoded)[0]
        if (!part || !Number.isFinite(overlap) || overlap < 0) return []
        const axis = axisIndex(face[1])
        const sign = face[0] === '+' ? 1 : -1
        const extent = halfExtents(part)
        // A group may contain several separate supports. Only use those
        // beneath the child's footprint on the other two world axes.
        let edge = -Infinity
        for (const parent of source) {
          const half = halfExtents(parent)
          if (parent.pos.every((v, i) => i === axis || Math.abs(v - part.pos[i]) < half[i] + extent[i]))
            edge = Math.max(edge, sign * parent.pos[axis] + half[axis])
        }
        const coord = round(sign * (edge + extent[axis] - Math.min(overlap, extent[axis])))
        if (Math.abs(coord) > 60) return []
        part.pos[axis] = coord
        batch = [part]
      } else if (['copy', 'repeat', 'array', 'mirror', 'radial'].includes(op)) {
        const source = id === 0 ? last : groups.get(id)
        if (!source?.length) return []
        const add = (fn) => {
          if (used + batch.length + source.length > limit)
            throw Error('Jumlah salinan melebihi kapasitas model.')
          const copies = source.map(fn)
          if (copies.some((p) => p.pos.some((n) => !Number.isFinite(n) || Math.abs(n) > 60))) return
          batch.push(...copies)
        }
        const move = (offset) => add((p) => ({ ...p, pos: p.pos.map((v, i) => round(v + offset[i])) }))
        if (op === 'copy' && vector(args)) move(args)
        if (op === 'repeat' && validCount(args[0]) && vector(args.slice(1))) {
          // Only reconcile a final repeat when the declared total differs
          // by exactly one source group. Earlier repeats have no such evidence.
          const n =
            validCount(finalTotal) && finalTotal === used + args[0] * source.length ? args[0] + 1 : args[0]
          for (let i = 1; i < n; i++) move(args.slice(1).map((n) => i * n))
        }
        if (op === 'array') {
          const [nx, nz, dx, dz] = args
          if (validCount(nx) && validCount(nz) && nx * nz <= limit && [dx, dz].every(Number.isFinite)) {
            for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) if (x || z) move([x * dx, 0, z * dz])
          }
        }
        const k = axisIndex(args[0])
        if (op === 'mirror' && k >= 0 && Number.isFinite(args[1] ?? 0)) {
          add(p => mirroredPart(p, k, args[1] ?? 0))
        }
        if (op === 'radial' && k >= 0 && validCount(args[1]) && vector(args.slice(2))) {
          const center = new Vector3(...args.slice(2)),
            axis = new Vector3().setComponent(k, 1)
          for (let i = 1; i < args[1]; i++) {
            const m = new Matrix4().makeRotationAxis(axis, (2 * Math.PI * i) / args[1])
            add((p) => ({
              ...p,
              pos: new Vector3(...p.pos).sub(center).applyMatrix4(m).add(center).toArray().map(round),
              rot: rotation(p, m),
            }))
          }
        }
        const seen = new Set(source.map((p) => JSON.stringify([p.diy, p.pos, p.rot, p.scale])))
        batch = batch.filter((p) => {
          const key = JSON.stringify([p.diy, p.pos, p.rot, p.scale])
          if (seen.has(key)) return false
          seen.add(key)
          return true
        })
      } else {
        const part = decode(row, stage)
        batch = part ? expand(part) : []
      }
    }
    last = batch.slice(0, limit - used)
    used += last.length
    if (open) open.parts.push(...last)
    return last
  }
}

export const recipeHelp = `Format padat wajib. Balas JSON tanpa penjelasan:
{"title":"Contoh","totalParts":2,"parts":[["step",1,"Roda"],[2,"Ban",1,0.4,0,0.8,0.3,0.8,6,[0,0,90]],["mirror",0,"x"]]}
Sambungan datar: ["attach",0,"+y",0.01,[1,"Atas",0,0,0,1,0.1,1,6]] memasang satu komponen pada bagian terakhir, masuk 0.01 m. Sumber 0 atau nama grup tertutup. Arah dunia +x,-x,+y,-y,+z,-z. Isi posisi absolut dua sumbu lain agar bertumpu pada sumber. Koordinat sumbu sambungan dihitung otomatis dari batas setelah rotasi. Hanya untuk muka datar sejajar sumbu.
Setiap baris parts adalah array. ["step",nomor,"nama tahap"] sekali per tahap. Komponen [idDIY,"label pendek",x,y,z,sx,sy,sz,idWarna,rot,idTekstur,tiling]. sx,sy,sz adalah DIMENSI lokal penuh dalam meter sebelum rotasi, aplikasi menghitung pengali DIY. Hilangkan nilai default di ujung. rot=[rx,ry,rz] atau 0, idTekstur default 1, tiling objek {tm,tv,tx,ty,ox,oy} hanya jika perlu. Nomor katalog mulai 1. Hex resmi juga boleh.
Hemat output: tulis satu sisi atau satu modul saja. ["group","g"] membuka grup, ["end"] menutupnya. Jangan bersarang. Sumber g adalah nama grup tertutup atau angka 0 untuk baris komponen terakhir. ["copy",g,dx,dy,dz] geser relatif. ["mirror",g,"x",0] cermin terhadap x=0. ["repeat",g,n,dx,dy,dz] baris dengan n TOTAL termasuk asli. Contoh 8 tiang selang 1 meter: satu tiang lalu ["repeat",0,8,1,0,0], jangan kurangi n. ["array",g,nx,nz,dx,dz] kisi XZ. ["radial",g,"z",n,cx,cy,cz] lingkaran penuh mengitari pusat. Sumbu x/y/z. n termasuk asli. totalParts menghitung semua hasil, bukan perintah. Jangan tulis ulang hasil salinan. Pakai mirror hanya untuk bentuk simetris pada sumbu lokal. Gunakan angka JSON valid.`

// Mirror one validated part across a world axis plane, keeping its
// profile handedness and swapping its direction label.
export function mirroredPart(p, axis = 0, at = 0) {
  const m = new Matrix4().makeScale(...axes.map((_, i) => (i === axis ? -1 : 1)))
  return {
    ...p,
    pos: p.pos.map((v, i) => (i === axis ? round(2 * at - v) : v)),
    scale: p.diy === 'Eighth ball' ? [...p.scale].reverse() : p.scale,
    rot: rotation(p, m, axis),
    label: mirroredLabel(p.label, axis),
  }
}
