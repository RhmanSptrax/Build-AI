import {expandRow,validateParts} from '../lib/build-core.js'
import {UNI_BASIC_PALETTE_ROWS as palette} from '../lib/palette.js'
import {sedanRows} from '../lib/car.js'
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
  const candidate=validateParts(sedanRows({L,width,H,paint,glass,quality}).flatMap(expandRow))
  if(candidate && !measure(candidate,rencana,quality,brief).cost && !inspection(candidate).length)return candidate
}
