import {expandRow,validateParts} from '../lib/build-core.js'
import {UNI_BASIC_PALETTE_ROWS as palette} from '../lib/palette.js'
import {measure} from './mechanical.js'
import {inspection} from './geometry.js'

// A shared chassis coordinate system for plain passenger cars. Leave
// custom silhouettes, counts, references and edits to the full recipe.
export function passengerCar({brief,rencana,parts,quality,reference,grid}){
  const words=brief.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]
  if(reference||grid||quality==='Cepat'||!words.some(w=>/^(mobil|sedan|car)$/.test(w))||
    !words.every(w=>/^(buat|buatkan|bikin|tolong|sebuah|mobil|sedan|car|warna|berwarna|merah|putih|hitam|biru|kuning|hijau|red|black|white|green|blue|yellow|detail|rapi|bagus|detailed|a|make)$/.test(w))||
    parts.some(p=>p.locked||p.module))return
  const {panjang:L,lebar:width,tinggi:H}=rencana?.ukuran||{}
  const W=width-.16 // reserve 8 cm on each side for the mirrors
  if(![L,W,H].every(Number.isFinite)||L<3.4||L>5.6||W/L<.31||W/L>.51||H/W<.66||H/W>1.14)return
  const [white,,silver,,grey,black]=palette[0]
  const colors=[[0,'merah','red'],[2,'kuning','yellow'],[3,'hijau','green'],[4,'biru','blue']]
  const wanted=colors.find(([,a,b])=>words.includes(a)||words.includes(b))
  const paint=wanted?palette[1][wanted[0]]:words.some(w=>/^(putih|white)$/.test(w))?white:
    words.some(w=>/^(hitam|black)$/.test(w))?black:parts.find(p=>/bodi|body|kap mesin/i.test(p.label))?.color
  if(!paint)return
  const glass=parts.find(p=>/^(kaca|windshield|window)/i.test(p.label)&&p.color!==paint)?.color||(parts.length?grey:palette[1][4])
  const rows=[]
  const steps=['Roda dan sasis','Pelek','Panel bodi','Lengkung roda','Kabin dan atap','Kap dan bagasi','Lampu dan bumper','Detail pintu']
  function add(t,l,c,p,size,r,d='Cube',params={}){
    rows.push(...expandRow({d,l,c,p,size,r,t,n:steps[t-1],...params}))
  }
  const r=Math.min(.082*L,.19*W,.228*H), arch=1.15*r, axle=.304*L
  const half=W/2, depth=.135*W, core=half-depth, side=half-depth/2
  const bottom=.55*r, cap=Math.max(2.15*r+.055,.555*H), end=L/2-.1
  const base=.54*L, center=-.036*L, roof=.307*L, h=H-cap-.054
  const mid=(cap+bottom)/2
  add(1,'Bodi tengah',paint,[0,mid,0],[2*core,cap-bottom,2*end])
  add(5,'Kaca',glass,[0,cap-.002,center],undefined,undefined,'Square board',
    {loft:[[.9*W,base,h],[.74*W,roof,-.026*L]],trim:paint})
  for(const s of [-1,1]){
    const name=s>0?'kanan':'kiri'
    const span=2*(axle-arch)
    const lean=.08*W
    add(8,'Pilar tengah '+name,grey,[s*(.41*W+.024),cap+h/2,center-.026*L],[Math.hypot(lean,h),.053,.068],[0,0,90+s*Math.atan2(lean,h)*180/Math.PI],'Square board')
    add(8,'Spion '+name,paint,[s*(half-.01),cap+.039,.126*L],[.18,.08,.092],undefined,'Round rectangle')
    add(3,'Pintu '+name,paint,[s*side,mid,0],[depth,cap-bottom,span])
    add(8,'Ambang '+name,grey,[s*(half-.04),bottom-.025,0],[.08,.05,span])
    for(const k of [-1,1]){
      const face=k>0?'depan':'belakang', tag=face+' '+name,z=k*axle
      add(1,'Ban '+tag,black,[s*(side-.025),r,z],[2*r,depth-.05,2*r],[0,0,90],'Cylinder')
      add(2,'Pelek '+tag,grey,[s*(half-.025),r,z],[1.33*r,.05,1.33*r],[0,0,90],'Cylinder')
      add(2,'Jari pelek '+tag,silver,[s*(half+.002),r,z],undefined,undefined,'Square board',
        {spokes:[quality==='Ultra'?9:6,.61*r,.036]})
      add(4,'Spakbor '+tag,paint,[s*side,r,z],undefined,undefined,'Thin Arch',{archFill:[arch,depth,cap]})
      add(3,'Panel '+tag,paint,[s*side,mid,k*(end+axle+arch)/2],[depth,cap-bottom,end-axle-arch])
      add(7,'Lampu '+tag,k>0?white:palette[1][0],[s*.361*W,cap-.085,k*(end+.029)],
        [.228*W,.113,.06],undefined,'Round rectangle')
      add(8,'Gagang '+tag,silver,[s*(half+.012),cap-.11,k*.087*L-.084],[.03,.035,.13],undefined,'Square board')
    }
    const run=end-base/2-s*center
    add(6,s>0?'Kap mesin':'Bagasi',paint,[0,cap+.043,s*(end-run/2)],[run,.086,W*.96],[0,-90*s,0],'Wedge')
    add(7,s>0?'Bumper depan':'Bumper belakang',grey,[0,bottom+.078,s*(end+.05)],
      [W*.99,.156,.1],undefined,'Round rectangle')
    add(7,s>0?'Gril':'Panel belakang',black,[0,cap-.1,s*(end+.025)],[.463*W,.16,.05])
    add(7,s>0?'Pelat depan':'Pelat belakang',silver,[0,cap-.124,s*(end+.06)],[.238*W,.08,.02],undefined,'Square board')
  }
  const candidate=validateParts(rows.sort((a,b)=>a.step-b.step))
  if(candidate && !measure(candidate,rencana,quality,brief).cost && !inspection(candidate).length)return candidate
}
