import {expandProgram} from '../lib/build-core.js'
import {physicalSize} from '../lib/recipe.js'

// Last resort for an unconstrained request. Never replace a reference,
// explicit dimensions, floor count, edits or a different building style.
export function traditionalBrief(brief){
  const text=brief.toLowerCase().replace(/[.,!?]/g,' ').trim()
  if(!/\brumah\b/.test(text)||!/\bjepang\b/.test(text)||!/\btradisional(?:nya)?\b/.test(text)||
    text.replace(/\b(tolong|buat|buatkan|buatin|bikin|bikinkan|saya|aku|sebuah|rumah|khas|gaya|ala|jepang|tradisional|tradisionalnya|detail|rapi|bagus|yang|ya)\b/g,'').trim())return false
  return true
}

export function rebuildTraditional(brief,parts){
  if(!traditionalBrief(brief))return
  const base=parts.find(p=>p.diy==='Cube'&&/fondasi|pondasi|lantai dasar/i.test(p.label))
  const [width,,depth]=base?physicalSize(base):[9,0,7]
  const x=Math.min(5,Math.max(3.8,width/2)),z=Math.min(4,Math.max(2.8,depth/2))
  const wood='#6b432e',dark='#392620',tile='#3c3c3c',paper='#f1e4c4',wall='#e8dcc9'
  const rows=[]
  let stage=0
  const step=name=>rows.push(['step',++stage,name])
  function panel(label,pos,size,color,rot=[0,0,0],shape='Cube'){
    rows.push([shape,label,...pos,...size,color,rot])
  }
  step('Fondasi batu dan engawa')
  panel('Fondasi batu',[0,.2,.25],[2*x+.6,.4,2*z+1.4],'#8f8f8f')
  panel('Lantai engawa',[0,.46,.25],[2*x+.8,.12,2*z+1.6],wood)
  for(let i=0;i<3;i++)panel('Undakan batu '+(i+1),[0,.085*(i+1),z+1.85-i*.35],[2.6,.17*(i+1),.35],'#b7b7b7')
  step('Dinding dan rangka kayu')
  panel('Ruang utama',[0,1.92,0],[2*x,2.8,2*z],wall)
  for(const a of [-1,1])for(const b of [-1,1])
    panel('Tiang sudut',[a*x,1.92,b*z],[.18,2.8,.18],dark)
  for(const s of [-1,1]){
    for(const y of [.68,3.09]){
      panel('Balok mendatar',[0,y,s*(z+.06)],[2*x,.16,.12],wood)
      panel('Balok sisi',[s*(x+.06),y,0],[.12,.16,2*z],wood)
    }
    for(const t of [1.28,x-.18])panel('Tiang beranda',[s*t,1.92,z+.92],[.16,2.8,.16],wood)
    panel('Pegangan engawa',[s*(x+1.1)/2,1.22,z+.92],[x-1.1,.09,.12],dark)
    for(let i=1;i<8;i++)panel('Jeruji beranda',[s*(1.28+(x-1.46)*i/8),.8475,z+.92],[.055,.655,.055],dark)
  }
  step('Pintu geser dan kisi shoji')
  function screen(name,side,sign,center,w,h,y){
    const point=(u,v,d)=>side?[sign*(x+d),y+v,center+u]:[center+u,y+v,sign*(z+d)]
    const size=(u,v,d)=>side?[d,v,u]:[u,v,d]
    panel(name,point(0,0,.04),size(w,h,.08),paper)
    for(const t of [-1,1]){
      panel('Kusen tegak '+name,point(t*w/2,0,.08),size(.09,h,.12),dark)
      panel('Kusen datar '+name,point(0,t*h/2,.08),size(w+.09,.09,.12),dark)
    }
    for(const t of [-.25,0,.25]){
      panel('Kisi tegak '+name,point(w*t,0,.106),size(.05,h,.052),wood)
      panel('Kisi lintang '+name,point(0,h*t,.11),size(w,.05,.06),wood)
    }
  }
  screen('Pintu geser',false,1,0,2.22,2.35,1.74)
  for(const s of [-1,1]){
    panel('Pegangan pintu',[s*.12,1.6,z+.119],[.055,.24,.08],dark)
    panel('Tangkai lentera',[s*1.65,3.1,z+.63],[.06,.44,.06],dark)
    panel('Lentera kertas',[s*1.65,2.67,z+.63],[.32,.45,.32],'#e3aa4a',[0,0,0],'Cylinder')
    panel('Tutup lentera',[s*1.65,2.43,z+.63],[.26,.06,.26],dark)
  }
  step('Bukaan empat sisi')
  for(const s of [-1,1]){
    for(const t of [-1,1]){
      screen('Jendela muka',false,s,t*x*.62,x*.51,1.52,1.91)
      screen('Jendela sisi',true,s,t*z*.5,z*.64,1.52,1.91)
    }
  }
  step('Atap kirizuma')
  panel('Pelat plafon',[0,3.4,.35],[2*x+.72,.16,2*z+2.1],wall)
  rows.push(['gable',0,27,.48,.14,tile])
  for(const s of [-1,1]){
    panel('Balok teritis',[0,3.37,.35+s*(z+1.11)],[2*x+.74,.16,.12],dark)
    const run=x+.84, angle=27*Math.PI/180
    const peak=3.48+(x+.36)*Math.tan(angle)+.07/Math.cos(angle)-.001
    for(const t of [-1,1]){
      panel('Lis rata genteng',[t*run/2,peak-run*Math.tan(angle)/2,.35+s*(z+1.57)],
        [run/Math.cos(angle),.2,.09],dark,[0,0,-27*t])
    }
    for(let i=-3;i<=3;i++){
      const h=(x+.36-Math.abs(i)) * Math.tan(angle)-.1
      panel('Rangka gunungan',[i,3.48+h/2,.35+s*(z+1.087)],[.09,h,.08],wood)
    }
  }
  return expandProgram(rows)
}
