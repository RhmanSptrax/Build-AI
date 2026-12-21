import {Euler,MathUtils,Vector3} from 'three'
import {halfExtents,physicalSize,diyScale} from '../lib/recipe.js'

const edge=(p,k,s=1)=>p.pos[k]+s*halfExtents(p)[k]
const panel=p=>['Cube','Square board','Round rectangle'].includes(p.diy)
const glass=p=>panel(p)&&/kaca|jendela|window|windshield|windscreen|glass/i.test(p.label)&&
  !/spion|pilar|sudut|bingkai|lis |lampu|wiper|atas|atap/i.test(p.label)
const side=p=>Math.abs(p.pos[0])>.08&&!/windshield|windscreen/i.test(p.label)
function frame(parts){
  if(!parts.some(p=>/^(ban|roda|tyre|tire|wheel)\b/i.test(p.label)))return
  const roofs=parts.filter(p=>panel(p)&&/^(atap|roof)\b/i.test(p.label)&&Math.abs(p.pos[0])<.04&&
    halfExtents(p)[1]<halfExtents(p)[0]*.35)
  if(roofs.length!==1)return
  const roof=roofs[0],top=edge(roof,1,-1),panes=parts.filter(glass)
  const body=parts.filter(p=>panel(p)&&/bodi|body|badan|sabuk|beltline|bahu|dudukan kabin/i.test(p.label)&&
    halfExtents(p)[0]>.75*halfExtents(roof)[0]&&Math.abs(p.pos[0])<.05&&
    Math.abs(p.pos[2]-roof.pos[2])<=halfExtents(p)[2]&&edge(p,1)<top-.08)
    .sort((a,b)=>edge(b,1)-edge(a,1))[0]
  if(!body||!panes.length)return
  const bottom=edge(body,1), height=top-bottom
  if(height<.12||height>halfExtents(body)[0]*1.3)return
  return {roof,body,panes,top,bottom,height}
}

// Check the glass itself, not just whether one corner touches any part.
export function windowWarnings(parts){
  const f=frame(parts)
  if(!f)return []
  const {panes,roof,body,height,bottom}=f
  const margin=Math.max(.025,height*.07)
  const issues=[]
  for(const p of panes){
    let reason
    if(edge(p,1)>edge(roof,1)+margin)reason='Kaca melewati atap'
    else if(edge(p,1,-1)<bottom-margin)reason='Kaca menembus ambang bodi'
    else if(side(p)){
      const size=physicalSize(p),rot=new Euler(...p.rot.map(MathUtils.degToRad))
      const axes=size.map((n,i)=>new Vector3().setComponent(i,n).applyEuler(rot))
      const along=axes.sort((a,b)=>Math.abs(b.z)-Math.abs(a.z))[0]
      if(Math.abs(along.z)>height*.7&&Math.abs(along.y)>margin*2)
        reason='Tepi kaca samping miring terhadap ambang'
      else if(Math.abs(p.pos[0])>halfExtents(body)[0]+margin)reason='Kaca di luar sisi bodi'
    }
    if(reason)issues.push({id:p.id,reason})
  }
  return issues
}

export function seatWindows(parts,brief){
  if(!windowWarnings(parts).length||/terbuka|asimetris|terpisah|convertible|tanpa atap|garasi|koleksi/i.test(brief)||
    parts.some(p=>p.module||p.locked||p.joint))return parts
  const {roof,body,panes,top,bottom,height}=frame(parts)
  const width=Math.min(halfExtents(body)[0],halfExtents(roof)[0])
  const start=edge(roof,2,-1),end=edge(roof,2)
  const replacements=new Map()
  const inserts=[]
  const fill=!/\d+\s*(bagian|part|komponen)/i.test(brief)&&parts.length<=296&&
    !parts.some(p=>/kabin|cabin|sudut|segitiga|quarter glass/i.test(p.label))
  const fit=(p,pos,size,rot)=>replacements.set(p,{...p,diy:'Square board',pos,
    scale:diyScale('Square board',size),rot})
  const thickness=p=>MathUtils.clamp(Math.min(...physicalSize(p)),.018,.06)
  const y=(top+bottom)/2
  for(const sign of [-1,1]){
    const row=panes.filter(p=>side(p)&&sign*p.pos[0]>0).sort((a,b)=>a.pos[2]-b.pos[2])
    if(row.length>3)return parts
    const step=(end-start)/row.length
    row.forEach((p,i)=>fit(p,[sign*(width-.012),y,start+(i+.5)*step],
      [height+.004,thickness(p),step],[0,0,sign*90]))
    const faces=panes.filter(p=>!side(p)&&sign*(p.pos[2]-roof.pos[2])>0)
    if(faces.length!==1)continue
    const p=faces[0],upper=sign>0?end:start
    const available=sign*(edge(body,2,sign)-upper)
    const run=Math.max(0,Math.min(available,height*1.6,Math.max(height*.22,sign*(edge(p,2,sign)-upper))))
    const angle=sign*MathUtils.radToDeg(Math.atan2(height,run))
    fit(p,[roof.pos[0],y,upper+sign*run/2],[2*width,thickness(p),Math.hypot(height,run)+.004],[angle,0,0])
    if(fill&&run>=.055)for(const sideSign of [-1,1]){
      const donor=panes.find(q=>side(q)&&q.pos[0]*sideSign>0)
      if(!donor)continue
      const {uid,anchor,nodeKey,...spec}=donor
      inserts.push({...spec,id:parts.length+inserts.length+1,step:parts.at(-1).step,stepName:parts.at(-1).stepName,
        label:'Sudut '+(sign>0?'depan':'belakang')+(sideSign>0?' kanan':' kiri'),diy:'Right angle triangle',
        pos:[sideSign*(width-.012),y,upper+sign*run/2],rot:[0,-90*sign,0],
        scale:diyScale('Right angle triangle',[run,height,thickness(donor)])})
    }
    for(const pillar of parts.filter(q=>panel(q)&&/^pilar (A|C|depan|belakang)\b/i.test(q.label)&&
      sign*(q.pos[2]-roof.pos[2])>0&&Math.abs(q.pos[0])>width*.6)){
      const thick=MathUtils.clamp(Math.min(...physicalSize(pillar)),.05,.09)
      replacements.set(pillar,{...pillar,diy:'Cube',pos:[Math.sign(pillar.pos[0])*width,y,upper+sign*run/2],
        scale:[thick,thick,Math.hypot(height,run)+.004],rot:[angle,0,0]})
    }
  }
  return [...parts.map(p=>replacements.get(p)||p),...inserts]
}
