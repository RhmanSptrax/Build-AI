import {solveJoint,validKey} from './joints.js'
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
// Parametric expressions: the AI writes assembly code, not free
// coordinates. Dimensions are named once in ["vars",{...}] and every
// position/size is derived from them ("W/2-0.09", "-L/2+wheelR"), the
// same way workspace models are built by hand. This is a tiny safe
// arithmetic parser: numbers, variable names, + - * / %, parentheses,
// unary minus, abs/min/max. No eval, no property access, no calls
// beyond those three functions.
export function evalExpr(value, vars = {}) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string' || value.length > 80) return null
  const tokens = value.match(/(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?|[A-Za-z_][A-Za-z0-9_]*|[-+*/%(),]/g)
  if (!tokens || tokens.join('') !== value.replace(/\s+/g, '')) return null
  let at = 0
  const peek = () => tokens[at]
  function primary() {
    const t = tokens[at++]
    if (t === undefined) return null
    if (t === '-') { const v = primary(); return v === null ? null : -v }
    if (t === '+') return primary()
    if (t === '(') {
      const v = sum()
      if (v === null || tokens[at++] !== ')') return null
      return v
    }
    if (/^[\d.]/.test(t)) return Number(t)
    if (/^[A-Za-z_]/.test(t)) {
      if (peek() === '(') {
        if (!['abs', 'min', 'max'].includes(t)) return null
        at++
        const args = []
        for (;;) {
          const v = sum()
          if (v === null) return null
          args.push(v)
          if (peek() === ',') { at++; continue }
          break
        }
        if (tokens[at++] !== ')') return null
        return t === 'abs' ? Math.abs(args[0]) : Math[t](...args)
      }
      return Object.hasOwn(vars, t) ? vars[t] : null
    }
    return null
  }
  function product() {
    let v = primary()
    while (v !== null && ['*', '/', '%'].includes(peek())) {
      const op = tokens[at++]
      const rhs = primary()
      if (rhs === null || ((op === '/' || op === '%') && rhs === 0)) return null
      v = op === '*' ? v * rhs : op === '/' ? v / rhs : v % rhs
    }
    return v
  }
  function sum() {
    let v = product()
    while (v !== null && ['+', '-'].includes(peek())) {
      const op = tokens[at++]
      const rhs = product()
      if (rhs === null) return null
      v = op === '+' ? v + rhs : v - rhs
    }
    return v
  }
  const result = sum()
  return result !== null && at === tokens.length && Number.isFinite(result) ? round(result) : null
}

function decode(a, stage, ev = (v) => (typeof v === 'number' ? v : null)) {
  // Older continuations sometimes use the nested vectors of the draft
  // context. Only normalize unambiguous catalog rows with real vectors.
  if (vector(a[2]) && vector(a[3])) {
    const swapped = !DIY_SET.has(a[0]) && DIY_SET.has(a[1])
    const rotationFirst = vector(a[4]) || a[4] === 0
    const step = a[6]
    if (Number.isInteger(step) && step >= stage.step && step <= 12) stage = {...stage, step}
    a = [swapped ? a[1] : a[0], swapped ? a[0] : a[1], ...a[2], ...a[3],
      rotationFirst ? a[5] : a[4], rotationFirst ? a[4] : a[5]]
  }
  let [shape, label, rx, ry, rz, rw, rh, rd, c, rawRot = 0, tx = 1, tiling = {}] = a
  if (typeof rawRot === 'string' && a.length === 10) {
    tx = rawRot
    rawRot = 0
  }
  const [x, y, z, w, h, d] = [rx, ry, rz, rw, rh, rd].map(ev)
  const r = Array.isArray(rawRot) ? rawRot.map(ev) : rawRot
  const shapeId = typeof shape === 'string' && /^\d+$/.test(shape) ? Number(shape) : shape
  const diy = Number.isInteger(shapeId) ? DIY_CATALOG[shapeId - 1] : shape
  const color = Number.isInteger(c) ? UNI_BASIC_PALETTE[c - 1] : c
  const texture = Number.isInteger(tx) ? UNI_TEXTURES[tx - 1] : (UNI_TEXTURES.find((t) => t.name === tx) ?? UNI_TEXTURES[0])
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
    // Keep meters until expandRow has fitted thin panels to the catalog.
    size: [w, h, d],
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
  const placed = []
  const vars = {}
  const anchors = new Map()
  const ev = (v) => evalExpr(v, vars)
  const point = (v) => {
    if (typeof v === 'string' && v.trim().startsWith('[')) {
      // The model sometimes writes a span endpoint as one string
      // "[x,y,z]" instead of an array; split on top-level commas.
      const inner = v.trim().slice(1, -1)
      const cells = []
      let depth = 0, cell = ''
      for (const ch of inner) {
        if (ch === '(') depth++
        if (ch === ')') depth--
        if (ch === ',' && !depth) { cells.push(cell); cell = '' } else cell += ch
      }
      cells.push(cell)
      return cells.length === 3 ? point(cells) : null
    }
    if (typeof v === 'string') return anchors.get(v) || null
    if (Array.isArray(v) && v.length === 3) {
      const p = v.map(ev)
      return p.every(Number.isFinite) ? p : null
    }
    return null
  }
  // Expand one parametric op or plain part row into parts. Pair/row/
  // grid/ring wrap a part row (or a pair) so symmetry and repetition
  // are computed here, never re-typed by the model.
  function expandAny(row, depth = 0) {
    if (depth > 3) return []
    if (Array.isArray(row) && ['pair','row','grid','ring','span','at'].includes(row[0])) {
      const [op, ...a] = row
      if (op === 'pair') {
        const parts = expandAny(a[0], depth + 1)
        const out = []
        for (const p of parts) {
          // A sloped panel can end exactly on the centreline. Local
          // length is not world width and never implies a single part.
          const side = Math.abs(p.pos[0]) <= 0.000001 ? null : p.pos[0] < 0 ? 'kiri' : 'kanan'
          const label = side && !/\b(kiri|kanan)\b/i.test(p.label)
            ? { ...p, label: (p.label + ' ' + side).slice(0, 60) } : p
          out.push(label)
          if (side) out.push(mirroredPart(label, 0, 0))
        }
        return out
      }
      if (op === 'row' || op === 'grid' || op === 'ring') {
        const partRow = a[a.length - 1]
        const base = expandAny(partRow, depth + 1)
        if (!base.length) return []
        const out = []
        const checkCapacity = count => {
          if (count * base.length > limit - used)
            throw Error('Satu kelompok utuh melebihi kapasitas model.')
        }
        const place = (offset, index) => {
          for (const p of base)
            out.push({
              ...p,
              pos: p.pos.map((v, i) => round(v + offset[i])),
              label: index && !/\d$/.test(p.label) ? (p.label + ' ' + (index + 1)).slice(0, 60) : p.label,
            })
        }
        if (op === 'row') {
          const n = ev(a[0])
          const step = (Array.isArray(a[1]) ? a[1] : a.slice(1, 4)).map(ev)
          if (!validCount(n) || !vector(step)) return []
          checkCapacity(n)
          for (let i = 0; i < n; i++) place(step.map((v) => v * i), i)
        } else if (op === 'grid') {
          const [nx, nz, dx, dz] = a.slice(0, 4).map(ev)
          if (!validCount(nx) || !validCount(nz) || nx * nz > limit || ![dx, dz].every(Number.isFinite)) return []
          checkCapacity(nx * nz)
          let i = 0
          for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) place([x * dx, 0, z * dz], i++)
        } else {
          const n = ev(a[0])
          const k = axisIndex(a[1])
          const center = point(a.slice(2, 5))
          if (!validCount(n) || k < 0 || !center) return []
          checkCapacity(n)
          const c = new Vector3(...center)
          const axis = new Vector3().setComponent(k, 1)
          for (let i = 0; i < n; i++) {
            const m = new Matrix4().makeRotationAxis(axis, (2 * Math.PI * i) / n)
            for (const p of base)
              out.push({
                ...p,
                pos: new Vector3(...p.pos).sub(c).applyMatrix4(m).add(c).toArray().map(round),
                rot: rotation(p, m),
                label: i && !/\d$/.test(p.label) ? (p.label + ' ' + (i + 1)).slice(0, 60) : p.label,
              })
          }
        }
        return out
      }
      if (op === 'span') {
        // ["span",label,diy,from,to,thickness,color,texture?]
        // from/to: anchor name or [x,y,z]. The connector's centre,
        // length and rotation are computed from the two endpoints, so
        // struts, pillars, rails and roof planes land exactly on their
        // joints. Panel dims are [width across the span, thickness].
        // The model sometimes omits the DIY id: ["span",label,from,to,dims,color]
        const row6 = a.length === 5 ? [a[0], 19, ...a.slice(1)] : a
        const [label, shape, from, to, thick, c, tx] = row6
        const shapeId = typeof shape === 'string' && /^\d+$/.test(shape) ? Number(shape) : shape
        const diy = Number.isInteger(shapeId) ? DIY_CATALOG[shapeId - 1] : shape
        const start = point(from)
        const end = point(to)
        const dims = (Array.isArray(thick) ? thick : [thick, thick]).map(ev)
        if (!DIY_SET.has(diy) || !start || !end || !dims.every((v) => Number.isFinite(v) && v > 0)) return []
        const rod = /Cylinder|Tube|Cone|Frustum|Circle/i.test(diy)
        const size = rod ? [dims[0], 1, dims[0]] : [1, dims[1] ?? dims[0], dims[0]]
        const color = Number.isInteger(c) ? UNI_BASIC_PALETTE[c - 1] : c
        const texture = Number.isInteger(tx) ? UNI_TEXTURES[tx - 1]?.name : tx
        return expand({
          d: diy, l: String(label || diy), ends: [start, end], size,
          c: color, ...(texture ? { x: texture } : {}),
          t: stage.step, n: stage.stepName,
        })
      }
      if (op === 'at') {
        const basePoint = point(a[0])
        const offset = (Array.isArray(a[1]) ? a[1] : a.slice(1, 4)).map(ev)
        const partRow = a[a.length - 1]
        if (!basePoint || !vector(offset)) return []
        return expandAny(partRow, depth + 1).map((p) => ({
          ...p,
          pos: p.pos.map((v, i) => round(v + basePoint[i] + offset[i])),
        }))
      }
      return []
    }
    if (Array.isArray(row)) {
      // Tolerate a literal "idDIY" head the model sometimes invents.
      const clean = row[0] === 'idDIY' ? row.slice(1) : row
      const decoded = decode(clean, stage, ev)
      return decoded ? expand(decoded) : []
    }
    if (row && typeof row === 'object') {
      // Object rows may also carry expressions in p/size/r/ends.
      const mapped = { t: stage.step, n: stage.stepName, ...row }
      for (const key of ['p', 'pos', 'size', 's', 'scale', 'r', 'rot'])
        if (Array.isArray(mapped[key])) mapped[key] = mapped[key].map(ev)
      for(const k of ['orbit','archFill','spokes','p']){
        if(mapped[k]===undefined)continue
        mapped[k]=point(mapped[k])
        if(!mapped[k])return []
      }
      for(const k of ['ends','sweep','curve','loft','q']){
        if(mapped[k]===undefined)continue
        if(!Array.isArray(mapped[k])||mapped[k].length>49)return []
        mapped[k]=mapped[k].map(point)
        if(mapped[k].some(p=>!p))return []
      }
      if (Array.isArray(mapped.outline))
        mapped.outline = mapped.outline.map(pair => Array.isArray(pair) ? pair.map(ev) : pair)
      if (typeof mapped.segments === 'string') mapped.segments = ev(mapped.segments)
      return expand(mapped)
    }
    return []
  }
  let open = null,
    stage = { step: 1 },
    last = [],
    used = 0
  return (row, finalTotal) => {
    if (used >= limit) return []
    let batch = []
    // Compact profile commands use the same geometry as object rows.
    let previousSupport
    if (Array.isArray(row)) {
      const [op, label, x, y, z, ...params] = row
      if (op === 'gable') {
        const spec = Array.isArray(label) ? label : row.slice(1,5)
        if (last.length === 1 && (spec[0] === 0 || spec[0] === last[0].label))
          previousSupport = last[0]
        row = { gable: spec, c: Array.isArray(label) ? x : row[5] }
      } else if (op === 'loft') {
        const [w, length, h, top, roof, shift, c, trim] = params
        row = { d:'Square board', l:label, p:[x,y,z], loft:[[w,length,h],[top,roof,shift]], c, trim }
      } else if (op === 'outline') {
        const [h, outline, c] = params
        row = { d:'Cube', l:label, p:[x,y,z], size:[1,h,1], outline, c }
      }
    }
    if (!Array.isArray(row)) {
      if(row?.gable){
        if(!Array.isArray(row.gable))throw Error('Format atap tidak valid.')
        const [parent,angle,overhang,thickness=.12]=row.gable
        const support=previousSupport ?? named.get(parent)
        if(!support||!['Cube','Square board'].includes(support.diy))throw Error('Atap perlu penopang persegi bernama.')
        batch=['left','right','front','back','ridge'].map((roof,i)=>{
          const d=['Square board','Square board','Regular prism','Regular prism','Cylinder'][i]
          const l=['Atap kiri','Atap kanan','Dinding segitiga depan','Dinding segitiga belakang','Balok bubungan'][i]
          const [p]=expand({d,l,t:row.t ?? stage.step,n:row.n ?? stage.stepName,c:i===2||i===3?support.color:row.c,p:[0,0,0],s:[1,1,1]})
          // An anonymous support has no persistent key. Solve locally
          // without emitting a dangling link during streaming or replay.
          const joint={parent:support.nodeKey ?? 'base',roof,angle:ev(angle),overhang:ev(overhang),thickness:ev(thickness)}
          const next=solveJoint(support,{...p,joint})
          if(!next)throw Error('Dimensi atap di luar batas DIY.')
          if (!support.nodeKey) delete next.joint
          if(validKey(row.key)&&validKey(row.key+'.'+roof)){
            next.nodeKey=row.key+'.'+roof
            named.set(next.nodeKey,next)
          }
          return next
        })
      }else batch = expandAny(row)
      if(row?.join && Array.isArray(row.join)){
        if(!Array.isArray(row.join)||batch.length!==1||row.mirror||row.mount||row.ends||row.gable)
          throw Error('Gunakan satu sambungan untuk satu bagian.')
        const [parent,face,axis,u=0,v=0,inset=.002]=row.join
        const joint={parent,face,axis,u:ev(u),v:ev(v),inset:ev(inset),rot:batch[0].rot,
          ...(row.edges?{edges:row.edges}:{}),...(row.follow?{follow:row.follow}:{})}
        const child=solveJoint(named.get(parent),{...batch[0],joint})
        if(!child)throw Error('Sambungan tidak valid pada '+String(row.l||row.d))
        batch=[child]
      }
      if (row?.mount !== undefined) {
        last = []
        if (!Array.isArray(row.mount) || batch.length !== 1 || row.ends || row.curve) return []
        const [key, face, local, inset] = row.mount
        const target = named.get(key)
        const mounted = surfacePart(target, batch[0], face, local, inset)
        if (!mounted) return []
        batch = [mounted]
      }
      if(batch.length===1 && validKey(row?.key)&&!named.has(row.key)){
        if(!row.mirror)batch[0]={...batch[0],nodeKey:row.key}
        named.set(row.key,batch[0])
      }
      if (batch.length && !row?.q && typeof row?.mirror === 'string') {
        const k = axisIndex(row.mirror)
        if (k >= 0) {
          const reflected = batch.filter(p => Math.abs(p.pos[k]) > .000001).map(p => mirroredPart(p, k))
          batch.push(...reflected)
        }
      }
      if (batch.length && (row?.gable || row?.mirror || row?.curve || row?.outline || row?.orbit || row?.sweep || isProfile(row)) && batch.length > limit - used)
        throw Error('Satu kelompok utuh melebihi kapasitas model.')
    } else {
      const [op, id, ...args] = row
      if (op === 'step') {
        if (Number.isInteger(id) && id > 0 && id <= 12)
          stage = { step: id, stepName: String(args[0] || 'Tahap ' + id).slice(0, 60) }
        return []
      }
      if (op === 'vars') {
        // Named dimensions, defined once. Later vars may derive from
        // earlier ones: {"L":4.6,"W":1.82,"wheelR":0.33,"axleZ":"L*0.32"}
        if (id && typeof id === 'object' && !Array.isArray(id))
          for (const [name, value] of Object.entries(id).slice(0, 64)) {
            if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) continue
            const v = ev(value)
            if (Number.isFinite(v)) vars[name] = v
          }
        return []
      }
      if (op === 'anchor') {
        const p = point(args[0])
        if (typeof id === 'string' && id.length <= 48 && p) anchors.set(id, p)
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
      if (['pair', 'row', 'grid', 'ring', 'span', 'at'].includes(op)) {
        batch = expandAny(row)
        if (batch.length > limit - used) throw Error('Satu kelompok utuh melebihi kapasitas model.')
      } else if (op === 'attach') {
        const source = id === 0 ? last : groups.get(id)
        const [face, rawOverlap, child] = args
        const overlap = ev(rawOverlap)
        if (!source?.length || !Array.isArray(child) || typeof face !== 'string' || !/^[+-][xyz]$/i.test(face)) return []
        if (!Number.isFinite(overlap) || overlap < 0) return []
        const children = expandAny(child)
        if (children.length > limit - used) throw Error('Satu kelompok utuh melebihi kapasitas model.')
        const axis = axisIndex(face[1])
        const sign = face[0] === '+' ? 1 : -1
        const supports = source.map(p => ({ pos: p.pos, half: halfExtents(p) }))
        // Each member of a row or pair can have a different support.
        // Commit only a complete set, never half a symmetric assembly.
        for (const part of children) {
          const extent = halfExtents(part)
          let edge = -Infinity
          for (const { pos, half } of supports) {
            if (pos.every((v, i) => i === axis || Math.abs(v - part.pos[i]) < half[i] + extent[i]))
              edge = Math.max(edge, sign * pos[axis] + half[axis])
          }
          let inset = Math.min(overlap, extent[axis])
          // In live vertical stacks the provider sometimes writes a world
          // height in the inset slot, after adding off-axis decorations.
          // Recover only when a coaxial solid corroborates a contact plane.
          if (id === 0 && face === '+y' && overlap >= Math.max(.15,extent[1]) && part.pos[1] > 0) {
            const bottom = part.pos[1] - extent[1]
            let best = .075001
            for (const p of placed) {
              if (Math.abs(p.pos[0]-part.pos[0]) > .001 || Math.abs(p.pos[2]-part.pos[2]) > .001 ||
                  !['Cube','Square board','Cylinder'].includes(p.diy) || p.rot.some(Boolean)) continue
              const top = p.pos[1] + physicalSize(p)[1]/2
              const error = Math.min(Math.abs(top-bottom), Math.abs(top-overlap))
              if (error < best) {
                best = error
                edge = top
                inset = 0
              }
            }
          }
          if (!Number.isFinite(edge)) return []
          const coord = round(sign * (edge + extent[axis] - inset))
          if (Math.abs(coord) > 60) return []
          part.pos[axis] = coord
          batch.push(part)
        }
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
        const nums = args.map(ev)
        if (op === 'copy' && vector(nums)) move(nums)
        if (op === 'repeat' && validCount(nums[0]) && vector(nums.slice(1))) {
          // Only reconcile a final repeat when the declared total differs
          // by exactly one source group. Earlier repeats have no such evidence.
          const n =
            validCount(finalTotal) && finalTotal === used + nums[0] * source.length ? nums[0] + 1 : nums[0]
          for (let i = 1; i < n; i++) move(nums.slice(1).map((v) => i * v))
        }
        if (op === 'array') {
          const [nx, nz, dx, dz] = nums
          if (validCount(nx) && validCount(nz) && nx * nz <= limit && [dx, dz].every(Number.isFinite)) {
            for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) if (x || z) move([x * dx, 0, z * dz])
          }
        }
        const k = axisIndex(args[0])
        const mirrorAt = args[1] === undefined ? 0 : ev(args[1])
        if (op === 'mirror' && k >= 0 && Number.isFinite(mirrorAt)) {
          add(p => mirroredPart(p, k, mirrorAt))
        }
        const radialN = ev(args[1])
        const radialCenter = args.slice(2).map(ev)
        if (op === 'radial' && k >= 0 && validCount(radialN) && vector(radialCenter)) {
          const center = new Vector3(...radialCenter),
            axis = new Vector3().setComponent(k, 1)
          for (let i = 1; i < radialN; i++) {
            const m = new Matrix4().makeRotationAxis(axis, (2 * Math.PI * i) / radialN)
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
        batch = expandAny(row)
      }
    }
    last = batch.slice(0, limit - used)
    placed.push(...last)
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
