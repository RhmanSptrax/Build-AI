import test from 'node:test'
import assert from 'node:assert/strict'
import {validateParts} from '../lib/build-core.js'
import {alignAxes,checkAxes} from '../src/vehicle-axis.js'
import {repair,measure} from '../src/mechanical.js'
import {reviewDesign} from '../src/review-loop.js'
import {parseChanges,taskMessages} from '../lib/tasks.js'

test('Swapped X/Z on the main body is corrected against measured axles',()=>{
  const parts=validateParts([{diy:'Cube',pos:[0,.8,0],scale:[4,.4,1.6],label:'Bodi tengah'},
    ...[-1,1].flatMap(x=>[-1.2,1.2].map(z=>({diy:'Cylinder',pos:[.85*x,.32,z],scale:[.64,.2,.64],rot:[0,0,90],label:'Ban'})))])
  const aligned=alignAxes(parts,'Mobil merah')
  assert.equal(checkAxes(parts,'Mobil merah').length,1)
  assert.equal(aligned[0].rot[1],90)
  assert.deepEqual(aligned.slice(1),parts.slice(1))
  assert.equal(alignAxes(parts,'mobil asimetris'),parts)
})

test('Corrections can restore target width beyond 3% and attach a missing panel',()=>{
  const base=validateParts([{diy:'Cube',label:'Bodi',pos:[0,.5,0],scale:[3,1,1]}])
  const plan={ukuran:{lebar:2,tinggi:1,panjang:1}}
  const response={changes:[{id:1,scale:[2,1,1],sudut:1,alasan:'Lebar ke 2 m'}]}
  const result=repair(base,response,plan,'Detail','rak',null,true)
  assert.equal(result.parts[0].scale[0],2)
  const rows=validateParts([{diy:'Cube',pos:[0,.5,0]},{diy:'Cube',pos:[0,2.5,0]}])
  const job={review:true,base:rows,validator:measure(rows).report}
  const add={diy:'Cube',induk:1,label:'Tiang',pos:[0,1.5,0],scale:[.1,1,.1],rot:[0,0,0],sudut:1,alasan:'Celah 1 m'}
  const patch=parseChanges(JSON.stringify({changes:[],add:[add]}),job)
  assert.equal(repair(rows,patch,null,'Detail','rak').parts.length,3)
  patch.add[0].pos[0]=5
  assert.equal(repair(rows,patch,null,'Detail','rak').parts,rows)
})
test('Image challenge stays out of the prompt and a wrong code never passes',async t=>{
  const old=globalThis.document
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document})
  let code
  globalThis.document={createElement:()=>({getContext:()=>({
    createImageData:(w,h)=>({data:new Uint8Array(w*h*4)}),putImageData(){},fillRect(){},
    fillText(s){if(s.startsWith('ID '))code=s.slice(3)}
  }),toDataURL:()=> 'data:image/jpeg;base64,/9j/test'})}
  for(const ok of [false,true]){
    const model={parts:validateParts([{diy:'Cube'}])}
    await reviewDesign(model,{brief:'rak',quality:'Detail',effort:'high',signal:new AbortController().signal,
      report(){},show(){},invoke:async job=>{
        const messages=taskMessages('rak',job)
        assert.ok(!messages[0].content.includes('ID '+code))
        assert.ok(!JSON.stringify(job.validator).includes('kodeGambar'))
        return {kodeGambar:ok?code:'x',scores:Array(8).fill(95),temuan:['Bagian 1 sesuai'],changes:[]}
      }})
    assert.equal(model.verified,ok)
    assert.equal(model.reviews.length,ok?1:2)
  }
})

test('Close the 12 cm measured cabin gap without detaching the mirrors',async()=>{
  const {seatCabin}=await import('../src/vehicle-axis.js')
  const {looseParts}=await import('../src/geometry.js')
  const parts=[]
  const add=(label,pos,scale,diy='Cube',rot=[0,0,0])=>parts.push({label,pos,scale,diy,rot})
  add('Bodi tengah',[0,.62,0],[4.2,.32,1.8],'Cube',[0,90,0])
  add('Kabin',[0,1.12,-.2],[2,.44,1.52])
  add('Atap',[0,1.38,-.2],[1.7,.08,1.4])
  add('Kaca depan',[0,1.1,.68],[1.352,.6,.685],'Square board',[-30,0,0])
  add('Kaca belakang',[0,1.1,-1.06],[1.352,.6,.648],'Square board',[30,0,0])
  for(const sign of [-1,1]){
    add('Kaca samping',[sign*1.028,1.12,-.2],[.057,3.4,1.238],'Square board')
    add('Spion',[sign*.95,.92,.62],[.14,.1,.08])
    for(const z of [-1.28,1.28])add('Ban',[sign*.92,.33,z],[.66,.24,.66],'Cylinder',[0,0,90])
  }
  const src=validateParts(parts)
  assert.ok(looseParts(src).length>0)
  const out=seatCabin(src,'Mobil merah')
  assert.deepEqual(looseParts(out).map(p=>p.label),[])
})

test('Reconcile full vehicle dimensions without flattening any tyre',async()=>{
  const {fitDimensions}=await import('../src/size-fit.js')
  const parts=validateParts([{diy:'Cube',pos:[0,.6,0],scale:[4.48,.4,1.8],label:'Bodi',rot:[0,90,0]},
    ...[-1,1].flatMap(x=>[-1.28,1.28].map(z=>({diy:'Cylinder',pos:[.95*x,.33,z],scale:[.66,.32,.66],rot:[0,0,90],label:'Ban'})))])
  const plan={ukuran:{lebar:1.8,tinggi:.8,panjang:4.2}}
  const trial=fitDimensions(parts,plan,'Detail','Mobil merah')
  assert.ok(measure(trial,plan,'Detail').report.deviasi.every(x=>Math.abs(x)<.03))
  assert.ok(trial.slice(1).every(p=>p.scale[0]===p.scale[2]&&p.scale[0]===2*p.pos[1]))
  parts[0].locked=true
  assert.equal(fitDimensions(parts,plan,'Detail','Mobil merah'),parts)
})

test('Review loop budgets: more rounds, bigger part caps, unified limits', async () => {
  const { caps, reviewLimits, reviewChangeLimit, reviewAddLimit, promptB } = await import('../lib/assembly.js')
  assert.deepEqual(caps, { Cepat: 45, Detail: 90, Ultra: 150 })
  assert.deepEqual(reviewLimits, { Cepat: 3, Detail: 5, Ultra: 8 })
  assert.equal(reviewChangeLimit, 40)
  assert.equal(reviewAddLimit, 24)
  assert.match(promptB, /maksimal 40 ID/)
  assert.match(promptB, /program/)
  assert.doesNotMatch(promptB, /Tanpa perubahan warna/)
})

test('Root program is retained and re-expanded for review repair', async () => {
  const { parseModelReply, expandProgram } = await import('../lib/build-core.js')
  const reply = JSON.stringify({ title: 'Uji', totalParts: 2, parts: [
    ['vars', { W: 2, H: 1 }],
    ['anchor', 'puncak', [0, 'H', 0]],
    { d: 'Cube', l: 'Bodi', p: [0, 0.5, 0], size: ['W', 'H', 1], c: '#cd2c37', t: 1, n: 'Rangka' },
  ] })
  const parsed = parseModelReply(reply)
  assert.ok(Array.isArray(parsed.program))
  const rebuilt = expandProgram(parsed.program.map(r => Array.isArray(r) && r[0] === 'vars' ? ['vars', { W: 4, H: 1 }] : r))
  assert.equal(rebuilt.length, 1)
  assert.ok(rebuilt[0].scale[0] > parsed.parts[0].scale[0])
})
