import test from 'node:test'
import assert from 'node:assert/strict'
import {parseModelReply,validateParts} from '../lib/build-core.js'
import {tracker} from '../lib/live.js'
import {applyChanges,reviseParts} from '../lib/edits.js'
import {physicalSize} from '../lib/recipe.js'
import {measure} from '../src/mechanical.js'
import {roofWarnings} from '../src/building-fit.js'
import {reflow} from '../lib/joints.js'
const compile=parts=>parseModelReply(JSON.stringify({parts})).parts
const shell={d:'Cube',l:'Dinding utama',key:'shell',size:[6,4,5],p:[0,2,0]}
const windowRow={d:'Cube',key:'frame',l:'Kusen',size:[1,1,.1],join:['shell','+z','z',.5,0]}
const glass={d:'Cube',l:'Kaca',size:[.8,.8,.05],join:['frame','+z','z',0,0]}
const roof={gable:['shell',30,.35,.12],key:'roof',t:3}
test('Roof and nested window reflow after changing the wall footprint and height',()=>{
  const rows=[shell,windowRow,glass,roof]
  const parts=compile(rows)
  const updated=applyChanges(parts,[{id:1,scale:[8,6,7],pos:[0,3,0]}],1)
  assert.equal(updated.length,8)
  assert.deepEqual(updated[1].pos,[2,3,3.548])
  assert.deepEqual(updated[2].pos,[2,3,3.621])
  assert.ok(Math.abs(physicalSize(updated[3])[2]-7.7)<.00001)
  assert.equal(updated[7].rot[0],90)
  assert.deepEqual(roofWarnings(updated),[])
  assert.deepEqual(measure(updated).report.tanpa_penopang,[])
  assert.deepEqual(reflow(validateParts(updated)),updated)
  const streamed=[]
  const feed=tracker(e=>{if(e.type==='part')streamed.push(e.part)})
  for(const c of JSON.stringify({parts:rows}))feed(c)
  assert.deepEqual(streamed.map(p=>p.pos),parts.map(p=>p.pos))
})
test('A rotated furniture panel carries its attached hardware and respects locks',()=>{
  const parts=compile([shell,windowRow,glass])
  const updated=applyChanges(parts,[{id:1,rot:[0,90,0]}])
  assert.deepEqual(updated[2].pos,[2.621,2,-1.5])
  assert.ok(Math.abs(updated[2].rot[1]-90)<.001)
  parts[2].locked=true
  assert.throws(()=>applyChanges(parts,[{id:1,rot:[0,90,0]}]),/kunci/)
  assert.throws(()=>reviseParts(parts,{remove:[2],changes:[],add:[]},'hapus kusen'),/Penopang/)
})
test('A hood ornament follows the actual inclined surface of a Wedge',()=>{
  const parts=compile([{d:'Wedge',key:'hood',size:[2,.6,1.5],p:[0,.3,0],r:[0,-90,0]},
    {d:'Square board',l:'Ventilasi',size:[.25,.02,.2],join:['hood','+y','y',.5,0]}])
  const updated=applyChanges(parts,[{id:1,scale:[2,1.5,1]}])
  assert.ok(updated[1].pos[1]<parts[1].pos[1])
  assert.notDeepEqual(parts[1].rot,updated[1].rot)
  assert.deepEqual(measure(updated).report.terisolasi,[])
})
test('Unknown parents, cycles and impossible attachment points fail explicitly',()=>{
  assert.throws(()=>compile([windowRow]),/Sambungan/)
  assert.throws(()=>compile([shell,{...windowRow,join:['shell','+z','z',2,0]}]))
  const parts=compile([shell,windowRow])
  parts[0].joint={...parts[1].joint,parent:'frame'}
  assert.throws(()=>reflow(parts),/berputar/)
})

test('Walls follow the slab footprint and doors stay at floor level after resizing',()=>{
  const p=compile([{d:'Cube',key:'slab',size:[6.4,.2,5.4],p:[0,.1,0]},
    {...shell,join:['slab','+y','y',0,0,0],follow:[-.4,null,-.4]},
    {d:'Cube',l:'Pintu',size:[1,2,.1],join:['shell','+z','z',0,0],edges:[0,-1]},roof])
  const next=applyChanges(p,[{id:1,scale:[8.4,.2,6.4]},{id:2,scale:[6,5,5]}])
  assert.deepEqual(physicalSize(next[1]),[8,5,6])
  assert.equal(next[2].pos[1],1.2)
  assert.deepEqual(roofWarnings(next),[])
})
