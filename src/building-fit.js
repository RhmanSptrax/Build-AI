import { physicalSize, diyScale, halfExtents } from '../lib/recipe.js'

// Deterministic repair for the two building parts users notice first:
// a gabled roof whose two slopes must be one matching pair meeting at
// the ridge, and a front door that must stand upright on the facade.
// The AI still designs the building; this only normalizes geometry
// that came back asymmetric, two-coloured, crossing, or lying down.
const round = (n) => +n.toFixed(6)
const luminance = (hex) => {
  const v = parseInt(String(hex).slice(1), 16)
  return Number.isFinite(v) ? 0.2126 * (v >> 16) + 0.7152 * ((v >> 8) & 255) + 0.0722 * (v & 255) : 255
}
const sized = (p, size) => ({ ...p, scale: diyScale(p.diy, size) })

export function fitBuilding(parts, description = '') {
  if (!parts?.length || parts.length > 300) return parts
  if (!/rumah|gedung|bangunan|house|villa|tower|tudor|pondok|kastil|apartemen|sekolah|toko|istana/i.test(description))
    return parts
  if (/asimetris|asymmetr|terpisah|exploded|melayang|\b(map|peta|kota|city)\b/i.test(description)) return parts

  const structural = parts.filter(
    (p) =>
      /dinding|wall|fasad|gable|atap|roof|jendela|pintu|fondasi|pondasi/i.test(p.label) &&
      !/mobil|roda|ban|velg/i.test(p.label),
  )
  if (structural.length < 4) return parts
  const walls = structural.filter(p => /dinding|wall|fasad/i.test(p.label) &&
    !/segitiga|gable|gunungan|pelana|kanopi|balkon|parapet/i.test(p.label) && p.diy!=='Regular prism')
  const frame = walls.length ? walls : structural
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, wallTop = -Infinity
  for (const p of frame) {
    const h = halfExtents(p)
    minX = Math.min(minX, p.pos[0] - h[0]); maxX = Math.max(maxX, p.pos[0] + h[0])
    minZ = Math.min(minZ, p.pos[2] - h[2]); maxZ = Math.max(maxZ, p.pos[2] + h[2])
    if (/dinding|wall|fasad/i.test(p.label)) wallTop = Math.max(wallTop, p.pos[1] + h[1])
  }
  const width = maxX - minX
  const depth = maxZ - minZ
  if (!(width > 2 && width < 40 && depth > 2 && depth < 40)) return parts
  const centerX = (minX + maxX) / 2
  const centerZ = (minZ + maxZ) / 2
  const frontZ = maxZ
  const floorParts = parts.filter((p) => /fondasi|pondasi|lantai dasar|lantai bawah/i.test(p.label))
  const floorY = floorParts.length
    ? Math.min(0.45, Math.max(0, Math.max(...floorParts.map((p) => p.pos[1] + halfExtents(p)[1]))))
    : 0

  let out = parts.slice()
  let changed = false
  const replace = (p, next) => {
    if (JSON.stringify(p) !== JSON.stringify(next)) changed = true
    out[p.id - 1] = next
  }

  // ---- Roof: one symmetric pair, same colour, meeting at the ridge ----
  const roofLabel = /atap|roof|genteng/i
  const planes = out
    .filter((p) => {
      if (!roofLabel.test(p.label) || /mobil|garasi|strip|lisplang|tepi atap|kanopi|bubungan|nok atap/i.test(p.label) || p.locked) return false
      if (!['Square board', 'Cube', 'Round rectangle', 'Wedge'].includes(p.diy)) return false
      const s = physicalSize(p)
      if (Math.abs(p.rot[2]) >= 8 && Math.abs(p.rot[2]) <= 75)
        return Math.max(...s) >= 2 && Math.min(...s) <= 0.6
      // Pasangan Wedge pelana rotasi Y: sisi tinggi sering terbalik
      // keluar sehingga atap jadi lembah di tengah. Tetap bidang atap.
      return p.diy === 'Wedge' && !/dormer/i.test(p.label) && s[0] >= 2 && s[2] >= 2 && s[1] >= 0.5
    })
    .sort((a, b) => physicalSize(b)[0] * physicalSize(b)[2] - physicalSize(a)[0] * physicalSize(a)[2])
  // Bidang menyilang bisa sama-sama melewati tengah; ambil dua
  // terbesar, sisi ditentukan dari urutan X, bukan tanda posisi.
  const byX = planes.slice(0, 2).sort((a, b) => a.pos[0] - b.pos[0])
  const left = byX[0]
  const right = byX[1]
  let ridgeY = null
  let eaveY = null
  let eaveHalf = null
  let angle = null
  if (left && right && !/limas|mansard|bertingkat ganda|multi.gable/i.test(description)) {
    // Bidang atap besar ketiga dst adalah duplikat menyilang; buang.
    for (const extra of planes.slice(2)) { out[extra.id - 1] = null; changed = true }
    const tudor = /tudor/i.test(description)
    const slopeAngle = (p) => Math.abs(p.rot[2]) >= 8
      ? Math.abs(p.rot[2])
      : Math.atan2(physicalSize(p)[1], physicalSize(p)[0]) * 180 / Math.PI
    angle = Math.min(56, Math.max(tudor ? 38 : 28, (slopeAngle(left) + slopeAngle(right)) / 2))
    const rad = (angle * Math.PI) / 180
    const eaves = [left, right].map((p) => p.pos[1] - (physicalSize(p)[0] / 2) * Math.sin(rad))
    eaveY = eaves.reduce((a, b) => a + b, 0) / 2
    // The underside at the outside wall edge meets the wall top.
    // Eaves extend beyond that edge and must sit lower, not at wall height.
    const overhang = Math.min(.55,Math.max(.15,width*.055))
    eaveHalf = width / 2 + overhang
    if (Number.isFinite(wallTop)) eaveY = wallTop + .07/Math.cos(rad) - overhang*Math.tan(rad) - .002
    ridgeY = eaveY + eaveHalf * Math.tan(rad)
    const slope = eaveHalf / Math.cos(rad)
    const roofDepth = depth + 0.7
    const darker = luminance(left.color) <= luminance(right.color) ? left : right
    const finish = { color: darker.color, texture: darker.texture, textureSlug: darker.textureSlug }
    if (/brick|bata|bathroom|tile|polka|rainbow|eyeball/i.test(finish.texture)) {
      finish.texture = 'No texture'; finish.textureSlug = 'no-texture'
    }
    const rgb = parseInt(finish.color.slice(1), 16)
    if ((rgb & 255) > (rgb >> 16) && !/ungu|biru|purple|blue|violet/i.test(description))
      finish.color = '#512d2a'
    for (const [p, sign, name] of [[left, -1, 'Atap kiri'], [right, 1, 'Atap kanan']]) {
      const base = { ...p, diy: 'Square board', label: name, ...finish,
        pos: [round(centerX + (sign * eaveHalf) / 2), round((eaveY + ridgeY) / 2), round(centerZ)],
        rot: [0, 0, round(-sign * angle)] }
      replace(p, sized(base, [slope, 0.14, roofDepth]))
    }
    // Ridge beam, fascia, gables and chimney follow the same measured roof.
    for (const p of out.slice()) {
      if (!p || p.locked || p === out[left.id - 1] || p === out[right.id - 1]) continue
      if (/bubungan|ridge|wuwung|nok atap|atap nok|puncak atap/i.test(p.label)) {
        const base = { ...p, diy: ['Tube', 'Cylinder'].includes(p.diy) ? p.diy : 'Tube', ...finish,
          pos: [round(centerX), round(ridgeY + 0.04), round(centerZ)], rot: [90, 0, 0] }
        replace(p, sized(base, [0.2, roofDepth, 0.2]))
      } else if (/lisplang|fascia|tepi atap/i.test(p.label)) {
        const sign = p.pos[0] < centerX ? -1 : 1
        const base = { ...p, diy: 'Square board',
          pos: [round(centerX + sign * eaveHalf), round(eaveY - 0.06), round(centerZ)], rot: [0, 0, 0] }
        replace(p, sized(base, [0.12, 0.24, roofDepth]))
      } else if (/gable|dinding segitiga|segitiga atap|gunungan/i.test(p.label)) {
        const front = p.pos[2] >= centerZ
        const bottom = Number.isFinite(wallTop) ? wallTop-.002 : eaveY
        const rise = ridgeY - .07/Math.cos(rad) - bottom + .003
        const base = { ...p, diy: 'Regular prism',
          pos: [round(centerX), round(bottom+rise/2), round(front ? maxZ - 0.09 : minZ + 0.09)],
          rot: [0, 0, 0] }
        replace(p, sized(base, [width, rise, 0.18]))
      } else if (/cerobong|chimney/i.test(p.label)) {
        const s = physicalSize(p)
        const x = Math.min(maxX - 0.5, Math.max(minX + 0.5, p.pos[0]))
        const roofAtX = ridgeY - Math.abs(x - centerX) * Math.tan(rad)
        if (/tutup|cap/i.test(p.label)) {
          const base = { ...p, pos: [round(x), round(roofAtX + 0.9), round(p.pos[2])], rot: [0, 0, 0] }
          replace(p, sized(base, [0.85, 0.14, 0.85]))
        } else if (/puncak|frustum|atas/i.test(p.label)) {
          const base = { ...p, pos: [round(x), round(roofAtX + 0.72), round(p.pos[2])], rot: [0, 0, 0] }
          replace(p, sized(base, [0.72, 0.34, 0.72]))
        } else {
          const base = { ...p, pos: [round(x), round(roofAtX + 0.1), round(p.pos[2])], rot: [0, 0, 0] }
          replace(p, sized(base, [Math.min(0.8, Math.max(0.45, s[0])), 1.5, Math.min(0.8, Math.max(0.45, s[2]))]))
        }
      } else if (/dormer/i.test(p.label) && p.diy === 'Wedge' && /atap/i.test(p.label)) {
        // Sisi tinggi Wedge dormer harus di sisi dalam (bubungan kecil).
        const rotY = /kiri/i.test(p.label) ? 180 : /kanan/i.test(p.label) ? 0 : p.rot[1]
        if (rotY !== p.rot[1]) replace(p, { ...p, rot: [p.rot[0], rotY, p.rot[2]] })
      } else if (/serambi|kanopi|porch/i.test(p.label) && !/serambi|kanopi|porch|teras/i.test(description)) {
        // An invented porch roof hides the front door; drop it and its posts.
        out[p.id - 1] = null
        changed = true
      } else if (/lis atap/i.test(p.label) && Math.abs(p.pos[0] - centerX) < eaveHalf * 0.6) {
        out[p.id - 1] = null
        changed = true
      } else if (!walls.includes(p) && roofLabel.test(p.label) && !/mobil|garasi|lumut|moss/i.test(p.label)) {
        // Tile rows / extra roof strips: same finish as the slopes, and
        // drop strips that stick past the ridge or the eaves. A flat
        // full-width roof slab under fitted slopes is a leftover too.
        const s = physicalSize(p)
        if (p.pos[1] > ridgeY + 0.05 || Math.abs(p.pos[0] - centerX) > eaveHalf + 0.1 ||
            (!p.rot[2] && s[0] >= width * 0.8 && s[2] >= depth * 0.8 &&
             p.pos[1] > (Number.isFinite(wallTop) ? wallTop : eaveY) - 0.1)) {
          out[p.id - 1] = null
          changed = true
        } else if (p.color !== finish.color || p.texture !== finish.texture) {
          replace(p, { ...p, ...finish })
        }
      }
    }
  }

  if (left && right && ridgeY && Number.isFinite(wallTop) &&
      !/limas|mansard|bertingkat ganda|multi.gable/i.test(description)) {
    const rad = (angle * Math.PI) / 180
    // Segitiga gable kosong bikin atap terlihat melayang dari depan.
    if (!out.some((p) => p && /gable|dinding segitiga|segitiga atap|gunungan/i.test(p.label)) &&
        out.filter(Boolean).length <= 298) {
      const bottom = wallTop - 0.002
      const rise = ridgeY - 0.07 / Math.cos(rad) - bottom + 0.003
      if (rise > 0.3) {
        const wall = walls[0] || frame[0]
        for (const [name, z] of [['Gable depan', maxZ - 0.09], ['Gable belakang', minZ + 0.09]]) {
          out.push(sized({ ...wall, diy: 'Regular prism', label: name, locked: undefined,
            pos: [round(centerX), round(bottom + rise / 2), round(z)], rot: [0, 0, 0],
            step: left.step, stepName: left.stepName }, [width, rise, 0.18]))
          changed = true
        }
      }
    }
    // Dormer di ujung gable (menghadap +Z) tertanam di bawah bidang
    // atap; pindahkan kelompoknya ke bidang samping menghadap keluar.
    const dormer = out.filter((p) => p && /dormer/i.test(p.label) && !p.locked)
    if (dormer.length >= 3) {
      const cx = dormer.reduce((a, p) => a + p.pos[0], 0) / dormer.length
      const cz = dormer.reduce((a, p) => a + p.pos[2], 0) / dormer.length
      if (Math.abs(cz - centerZ) > depth * 0.25 && Math.abs(cx - centerX) < width * 0.3) {
        const sign = cx >= centerX ? 1 : -1
        const baseY = Math.min(...dormer.map((p) => p.pos[1] - halfExtents(p)[1]))
        const dy = wallTop - baseY
        for (const p of dormer) {
          const dx = p.pos[0] - cx, dz = p.pos[2] - cz
          const s = physicalSize(p)
          const next = { ...p,
            pos: [round(centerX + sign * (eaveHalf - 0.75) + sign * dz),
              round(p.pos[1] + dy), round(centerZ - sign * dx)],
            rot: [p.rot[0], p.rot[1] + (sign > 0 ? -90 : 90), p.rot[2]] }
          replace(p, sized(next, [s[2], s[1], s[0]]))
        }
      }
    }
  }

  // ---- Door: upright leaf on the front facade, frame and handle ----
  const doorLabel = /pintu|door/i
  const notLeaf = /kusen|frame|handle|gagang|engsel|lengkung|arch|ambang|lintel|tangga|step|jendela|panel|hiasan|atas/i
  const leaves = out.filter(
    (p) => p && doorLabel.test(p.label) && !notLeaf.test(p.label) && !p.locked &&
      !/mobil|garasi|dinding|wall|fasad/i.test(p.label),
  ).sort((a, b) => {
    const rank = (p) => (/daun pintu|pintu utama/i.test(p.label) ? 2 : /^pintu/i.test(p.label) ? 1 : 0)
    const area = (p) => { const s = physicalSize(p); return s[0] * s[1] }
    return rank(b) - rank(a) || area(b) - area(a)
  })
  const leaf = leaves[0]
  const house = /rumah|house|villa|pondok|tudor|kastil/i.test(description)
  if ((leaf || house) && out.filter(Boolean).length <= 295) {
    let doorX = centerX
    if (leaf && Math.abs(leaf.pos[0] - centerX) <= width * 0.35)
      doorX = Math.min(maxX - 0.8, Math.max(minX + 0.8, leaf.pos[0]))
    const template = leaf || structural[0]
    const doorBase = leaf
      ? { ...leaf, diy: ['Square board', 'Cube', 'Round rectangle'].includes(leaf.diy) ? leaf.diy : 'Square board',
          label: /depan/i.test(leaf.label) ? leaf.label : 'Pintu utama depan' }
      : { ...template, diy: 'Square board', label: 'Pintu utama depan', color: '#5f4632',
          texture: 'No texture', textureSlug: 'no-texture', locked: undefined,
          step: 3, stepName: 'Pintu dan jendela' }
    const doorRgb = parseInt(doorBase.color.slice(1), 16)
    if ((luminance(doorBase.color) > 60 || (doorRgb & 255) > ((doorRgb >> 8) & 255)) &&
        !/pintu (putih|merah|biru|hijau|kuning|ungu|pink)/i.test(description)) {
      doorBase.color = '#694426'; doorBase.texture = 'No texture'; doorBase.textureSlug = 'no-texture'
    }
    const door = sized({ ...doorBase,
      pos: [round(doorX), round(floorY + 1.06), round(frontZ + 0.045)], rot: [0, 0, 0] },
      [0.98, 2.12, 0.09])
    if (leaf) replace(leaf, door)
    else { out.push(door); changed = true }
    for (const extra of leaves.slice(1)) { out[extra.id - 1] = null; changed = true }

    const frames = out.filter((p) => p && doorLabel.test(p.label) && /kusen|frame/i.test(p.label) && !/mobil|garasi/i.test(p.label) && !p.locked)
    const lintels = out.filter((p) => p && doorLabel.test(p.label) && /ambang|lintel|atas/i.test(p.label) && !/mobil|garasi/i.test(p.label) &&
      !/lengkung|arch/i.test(p.label) && !p.locked)
    const frameColor = frames[0]?.color || '#3c3c3c'
    const jamb = (sign, from) => sized({ ...(from || doorBase), diy: 'Square board',
      label: sign < 0 ? 'Kusen pintu kiri' : 'Kusen pintu kanan', color: frameColor,
      pos: [round(doorX + sign * 0.56), round(floorY + 1.12), round(frontZ + 0.05)], rot: [0, 0, 0] },
      [0.14, 2.24, 0.16])
    const leftFrame = frames.find((p) => /kiri/i.test(p.label)) || frames.find((p) => p.pos[0] < doorX)
    const rightFrame = frames.find((p) => p !== leftFrame && (/kanan/i.test(p.label) || p.pos[0] > doorX))
    if (leftFrame) replace(leftFrame, jamb(-1, leftFrame))
    else if (out.filter(Boolean).length < 300) { out.push(jamb(-1)); changed = true }
    if (rightFrame) replace(rightFrame, jamb(1, rightFrame))
    else if (out.filter(Boolean).length < 300) { out.push(jamb(1)); changed = true }
    const lintel = (from) => sized({ ...(from || doorBase), diy: 'Square board',
      label: 'Ambang atas pintu', color: frameColor,
      pos: [round(doorX), round(floorY + 2.2), round(frontZ + 0.05)], rot: [0, 0, 0] },
      [1.26, 0.16, 0.16])
    if (lintels[0]) replace(lintels[0], lintel(lintels[0]))
    else if (out.filter(Boolean).length < 300) { out.push(lintel()); changed = true }
    for (const extra of lintels.slice(1)) { out[extra.id - 1] = null; changed = true }
    for (const extra of frames.filter((f) => f !== leftFrame && f !== rightFrame)) {
      out[extra.id - 1] = null; changed = true
    }

    const handles = out.filter((p) => p && doorLabel.test(p.label) && /handle|gagang/i.test(p.label) && !/mobil|garasi/i.test(p.label) && !p.locked)
    const handle = (from) => sized({ ...(from || doorBase), diy: 'Cube', label: 'Gagang pintu depan',
      color: from?.color || '#3c3c3c',
      pos: [round(doorX + 0.34), round(floorY + 1.05), round(frontZ + 0.11)], rot: [0, 0, 0] },
      [0.18, 0.05, 0.06])
    if (handles[0]) replace(handles[0], handle(handles[0]))
    else if (out.filter(Boolean).length < 300) { out.push(handle()); changed = true }
    for (const extra of handles.slice(1)) { out[extra.id - 1] = null; changed = true }

    for (const p of out.slice()) {
      if (!p || p.locked) continue
      if (doorLabel.test(p.label) && /lengkung|arch/i.test(p.label) && !/mobil/i.test(p.label)) {
        // The arch is decoration above the lintel, never the door leaf.
        const base = { ...p, diy: ['Arched', 'Thin Arch', 'Thick Arch'].includes(p.diy) ? p.diy : 'Arched',
          pos: [round(doorX), round(floorY + 2.45), round(frontZ + 0.04)], rot: [0, 0, 0] }
        replace(p, sized(base, [1.3, 0.38, 0.14]))
      } else if (/anak tangga|tangga depan|step depan/i.test(p.label)) {
        const base = { ...p, diy: 'Square board',
          pos: [round(doorX), 0.07, round(frontZ + 0.34)], rot: [0, 0, 0] }
        replace(p, sized(base, [1.5, 0.14, 0.52]))
      } else if (doorLabel.test(p.label) && /panel|hiasan/i.test(p.label) && !/mobil/i.test(p.label)) {
        const base = { ...p, pos: [round(Math.min(doorX + 0.3, Math.max(doorX - 0.3, p.pos[0]))),
          round(Math.min(floorY + 1.85, Math.max(floorY + 0.3, p.pos[1]))), round(frontZ + 0.1)], rot: [0, 0, 0] }
        replace(p, base)
      }
    }
  }

  if (!changed) return parts
  return out.filter(Boolean).map((p, i) => ({ ...p, id: i + 1 }))
}

// Preserve the outside face and handle while reducing penetration into a backing board.
export function seatDoors(parts) {
  let changed=false
  const result=parts.map(p=>{
    if(p.locked||p.module||p.diy!=='Cube'||!/^pintu depan/i.test(p.label)||p.rot.some(Boolean))return p
    const frame=parts.find(q=>/^kusen pintu depan/i.test(q.label)&&q.diy==='Cube'&&!q.rot.some(Boolean)&&
      Math.abs(q.pos[0]-p.pos[0])<.01&&Math.abs(q.pos[1]-p.pos[1])<.15&&Math.abs(q.pos[2]-p.pos[2])<.1)
    if(!frame)return p
    const [w,h,d]=physicalSize(p)
    const outer=p.pos[2]+d/2
    const depth=outer-frame.pos[2]-halfExtents(frame)[2]+.002
    if(depth<.02||depth>=d*.8||d>.2||physicalSize(frame)[0]<w)return p
    changed=true
    return {...sized(p,[w,h,depth]),pos:[p.pos[0],p.pos[1],round(outer-depth/2)]}
  })
  return changed?result:parts
}

// Check both wall corners against the upper surface of a simple pitched roof.
// These defects can exist even when every part belongs to one contact graph.
export function roofWarnings(parts) {
  const slopes=parts.filter(p=>/atap|roof|genteng/i.test(p.label)&&
    !/strip|lisplang|kanopi|tepi atap|garasi|mobil/i.test(p.label)&&
    ['Cube','Square board'].includes(p.diy)&&Math.abs(p.rot[2])>=8&&Math.abs(p.rot[2])<=75&&
    !p.rot[0]&&!p.rot[1]&&physicalSize(p)[0]>=1.5&&physicalSize(p)[1]<=.3)
    .sort((a,b)=>a.pos[0]-b.pos[0])
  if(slopes.length!==2)return []
  const [left,right]=slopes
  const warnings=[]
  const edge=(p,side)=>{
    const a=p.rot[2]*Math.PI/180,r=physicalSize(p)[0]/2
    return [p.pos[0]+side*r*Math.cos(a),p.pos[1]+side*r*Math.sin(a)]
  }
  const [x,y]=edge(left,1),[u,v]=edge(right,-1)
  if(left.rot[2]<0||right.rot[2]>0||Math.hypot(x-u,y-v)>.02)
    warnings.push({id:left.id,other:right.id,reason:'Bidang atap tidak bertemu di bubungan'})
  for(const p of parts){
    const h=halfExtents(p)
    if(/bubungan|ridge|wuwung|nok atap|atap nok|puncak atap/i.test(p.label)&&h[1]>Math.max(.25,h[2]))
      warnings.push({id:p.id,reason:'Bubungan tegak, periksa sumbu panjangnya'})
    if(!/dinding|wall|fasad/i.test(p.label)||/segitiga|gable|gunungan|pelana|balkon|parapet|dormer/i.test(p.label)||
       !['Cube','Square board'].includes(p.diy))continue
    for(const panel of slopes){
      if(Math.abs(p.pos[2]-panel.pos[2])>h[2]+halfExtents(panel)[2])continue
      const a=panel.rot[2]*Math.PI/180
      const corner=p.pos[0]+(panel===left?-1:1)*h[0]
      if(corner<edge(panel,-1)[0]||corner>edge(panel,1)[0])continue
      const top=panel.pos[1]+Math.tan(a)*(corner-panel.pos[0])+physicalSize(panel)[1]/(2*Math.cos(a))
      const excess=p.pos[1]+h[1]-top
      if(excess>.0005){
        warnings.push({id:p.id,other:panel.id,reason:'Dinding melewati permukaan atap '+Math.round(excess*1000)+' mm'})
        break
      }
    }
  }
  return warnings
}
