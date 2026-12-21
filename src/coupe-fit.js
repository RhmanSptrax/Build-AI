import { expandRow, validateParts } from '../lib/build-core.js'
import { halfExtents, physicalSize } from '../lib/recipe.js'

const match = (p,re) => re.test(p.label)
const top = p => p.pos[1]+halfExtents(p)[1]
const center = p => Math.abs(p.pos[0])<.01
const flat = p => p.rot.every(a=>Math.abs(a)<.01)
const isStripe = p => match(p,/strip|garis balap/i)
const single = list => list.length===1 ? list[0] : null

// Recover only an enclosed coupe whose roof markings have no supporting
// shell, or whose front and rear posts lean across the glass. All anchors
// come from the current build. Keep custom cabins, maps and edits intact.
export function fitCoupe(parts, brief) {
  if (!/\bcoup[e\u00e9]\b/i.test(brief) ||
      /terbuka|tanpa (atap|kaca|kabin)|convertible|roadster|cabrio|exploded|asimetris|\d+\s*(bagian|parts?|komponen)/i.test(brief) ||
      parts.some(p=>p.locked || p.module || match(p,/sudut kaca|kaca sudut|sunroof|kanopi/i))) return parts
  const body=single(parts.filter(p=>center(p) && flat(p) && p.diy==='Cube' && match(p,/bodi tengah|body shell|badan utama/i)))
  const stripes=parts.filter(p=>isStripe(p) && flat(p) && match(p,/atap|roof/i))
  if (!body || stripes.length!==2 || !stripes.some(p=>p.pos[0]<0) ||
      Math.abs(stripes[0].pos[0]+stripes[1].pos[0])>.005 ||
      Math.abs(stripes[0].pos[1]-stripes[1].pos[1])>.005) return parts
  const lid=parts.find(p=>center(p) && match(p,/^kap (depan|mesin)|^hood/i))
  const deck=parts.find(p=>center(p) && match(p,/^(dek bagasi|bagasi atas|rear deck)/i))
  if (!lid || !deck) return parts
  const roof=single(parts.filter(p=>center(p) && flat(p) && /^(atap|roof)$/i.test(p.label)))
  const panes=parts.filter(p=>/^kaca (depan|belakang)$/i.test(p.label))
  const posts=parts.filter(p=>/^pilar (depan|belakang)/i.test(p.label))
  const crossed=roof && panes.length===2 && posts.length===4 &&
    posts.every(p=>p.rot[0]*p.pos[2]>0 && Math.abs(p.rot[0])<75 && !p.rot[1] && !p.rot[2])
  const missing=!roof && !posts.length && !panes.length &&
    !parts.some(p=>!isStripe(p) && match(p,/kabin|kaca samping|jendela|atap|roof|windshield|canopy/i))
  if (!missing && !crossed) return parts
  const y=top(body)-.003
  const [x,sy,sz]=stripes[0].pos
  const height=sy-halfExtents(stripes[0])[1]-y-.052
  const width=physicalSize(body)[0]
  const length=roof ? physicalSize(roof)[2] : physicalSize(stripes[0])[2]
  const z=roof?.pos[2] ?? sz
  const topWidth=roof ? physicalSize(roof)[0] : Math.min(width,halfExtents(deck)[0]*2)-height/2
  const baseWidth=panes.length ? Math.max(...panes.map(p=>physicalSize(p)[0])) : width-.06
  const front=Math.max(z+length/2+height,lid.pos[2]-halfExtents(lid)[2])
  const rear=Math.min(z-length/2-height,deck.pos[2]+halfExtents(deck)[2])
  if (height<.18 || height>width*.5 || length<.35 || Math.abs(x)>=topWidth/2 ||
      front>body.pos[2]+halfExtents(body)[2] || rear<body.pos[2]-halfExtents(body)[2]) return parts
  const shell=expandRow({d:'Square board',l:'Kaca',p:[0,y,(front+rear)/2],
    loft:[[baseWidth,front-rear,height],[topWidth,length,z-(front+rear)/2]],
    trim:roof?.color ?? body.color,c:panes[0]?.color ?? '#1b2d33',
    t:roof?.step ?? stripes[0].step,n:roof?.stepName ?? stripes[0].stepName})
  if (!shell.length) return parts
  const out=[]
  for(const p of parts){
    if (crossed && (p===roof || panes.includes(p) || posts.includes(p) ||
        match(p,/^(kaca samping|kusen kaca (depan|belakang)|trim kaca samping)/i))) continue
    let [px,py,pz]=p.pos
    let rot=p.rot
    const [hx,hy,hz]=halfExtents(p)
    if (isStripe(p) && match(p,/kap|bagasi/i) && py<y) {
      py=y+.003+physicalSize(p)[1]/2-.002
      rot=[0,0,0]
    }
    if (match(p,/^antena/i) && Math.abs(px)+hx<topWidth/2 && Math.abs(pz-z)<length*.8){
      pz=z+Math.sign(pz-z)*(length/2-hz)
      py=top(shell.at(-1))+hy-.005
    }
    if (match(p,/^lis depan atas/i) && pz>lid.pos[2]+halfExtents(lid)[2]) {
      pz=lid.pos[2]+halfExtents(lid)[2]-.01
      py=lid.pos[1]-Math.sin(lid.rot[0]*Math.PI/180)*halfExtents(lid)[2]
    }
    if (match(p,/^bibir spa[tk]bor/i)) {
      const fender=parts.find(q=>/^spa[tk]bor/i.test(q.label) && q.diy==='Round rectangle' &&
        Math.abs(q.pos[2]-pz)<.02 && Math.abs(q.pos[0]-px)<.15)
      if(fender && py-hy>top(fender)) {
        py=top(fender)+hy-.014
        px=Math.sign(px)*(Math.abs(fender.pos[0])+halfExtents(fender)[0]-hx)
      }
    }
    out.push({...p,pos:[px,py,pz],rot})
  }
  if (out.length+shell.length>300) return parts
  const index=out.findIndex(p=>p.step>=shell[0].step)
  out.splice(index<0 ? out.length : index,0,...shell)
  return validateParts(fitRims(out, brief))
}

// Move a buried spoke layer to the wheel face. Infer its radius and
// finish from the designed rim, and only create a new set if requested.
function fitRims(parts, brief) {
  const requested=brief.match(/\b(tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|[3-9]|1[0-6])\s+(?:palang|spokes?)\b/i)
  const count=requested && (Number(requested[1]) ||
    3+['tiga','empat','lima','enam','tujuh','delapan','sembilan','sepuluh'].indexOf(requested[1].toLowerCase()))
  if (!count) return parts
  const wheels=parts.filter(p=>p.diy==='Cylinder' && /^ban\b/i.test(p.label) &&
    Math.abs(Math.abs(p.rot[2])-90)<.001 && Math.abs(p.pos[0])>.3)
  const hubs=new Set()
  const replace=new Map()
  for(const wheel of wheels){
    const [x,y,z]=wheel.pos, side=Math.sign(x)
    const near=p=>Math.abs(p.pos[0]-x)<.18 && Math.abs(p.pos[2]-z)<.01 && Math.abs(p.pos[1]-y)<.01
    if(hubs.has(wheel.pos.join())) continue
    hubs.add(wheel.pos.join())
    const rim=parts.find(p=>near(p) && p.diy==='Cylinder' && /^(pelek|velg|rim)\b/i.test(p.label))
    const hub=parts.find(p=>near(p) && p.diy==='Cylinder' && /^hub\b/i.test(p.label))
    if (!rim || !hub) continue
    const r=halfExtents(rim)[1]
    const face=Math.max(Math.abs(x)+halfExtents(wheel)[0],Math.abs(rim.pos[0])+halfExtents(rim)[0])
    const spokes=parts.filter(p=>/^palang/i.test(p.label) && Math.abs(p.pos[0]-x)<.18 &&
      Math.hypot(p.pos[1]-y,p.pos[2]-z)<r)
    if (r<.12 || r>=halfExtents(wheel)[1] || (spokes.length && spokes.length!==count) ||
        spokes.some(p=>Math.abs(p.pos[0])+halfExtents(p)[0]>face)) continue
    const common={t:rim.step,n:rim.stepName}
    const batch=expandRow({...common,d:'Square board',l:'Palang '+rim.label,
      p:[side*(face+.005),y,z],spokes:[count,r,Math.min(.045,r*.2)],c:spokes[0]?.color ?? rim.color})
    if(batch.length!==count) continue
    const disc=expandRow({...common,d:'Circle',l:'Cakram '+rim.label,
      p:[side*(face+.004),y,z],size:[2*r,.012,2*r],r:[0,0,90],c:'#3c3c3c'})
    const lip=expandRow({...common,d:'Thin Ring',l:'Lis '+rim.label,
      p:[side*(face+.016),y,z],size:[2*r,.035,2*r],r:[0,0,90],c:rim.color})
    for(const p of spokes)replace.set(p,[])
    replace.set(rim,[rim,...disc,...lip,...batch])
    const hx=halfExtents(hub)[0]
    if (Math.abs(hub.pos[0])+hx<face+.04)
      replace.set(hub,[{...hub,pos:[side*(face+.04-hx),y,z]}])
  }
  const result=parts.flatMap(p=>replace.get(p) ?? [p])
  return result.length<=300 ? result : parts
}
