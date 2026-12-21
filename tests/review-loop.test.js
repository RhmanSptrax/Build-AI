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
    assert.equal(model.reviews.length,1)
  }
})
