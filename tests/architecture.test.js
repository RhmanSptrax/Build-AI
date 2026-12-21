import test from 'node:test'
import assert from 'node:assert/strict'
import {parseModelReply,validateParts} from '../lib/build-core.js'
import {tracker} from '../lib/live.js'
import {physicalSize} from '../lib/recipe.js'
import {reviewCandidate,visualScore} from '../src/quality.js'
import {parseChanges,taskMessages} from '../lib/tasks.js'
const compile=parts=>parseModelReply(JSON.stringify({parts})).parts

test('32 rotated cubes close a ring in three planes with the same geometry during streaming',()=>{
  for(const axis of ['x','y','z']){
    const rows=[['vars',{R:1}],['anchor','O',[0,'R+1',0]],{d:'Cube',p:'O',orbit:['R',.08,.2],axis,segments:32}]
    const parts=compile(rows)
    assert.equal(parts.length,32)
    const streamed=[]
    const append=tracker(e=>{if(e.part)streamed.push(e.part)})
    append(JSON.stringify({parts:rows}))
    assert.deepEqual(streamed,parts)
    for(const p of parts){
      const [x,y,z]=p.pos
      assert.ok(Math.abs(Math.hypot(x,y-2,z)-1)<1e-6)
      assert.ok(Math.abs(physicalSize(p)[0]-2.08*Math.tan(Math.PI/32))<1e-6)
    }
  }
})
test('Measured spans, nonplanar sweeps and adaptive curves compile to catalog parts',()=>{
  const a=['anchor','a',[0,0,0]],b=['anchor','b',[0,1,0]]
  const parts=compile([a,b,{d:'Cube',size:[1,.1,.1],sweep:['a','b',[1,1,0],[1,1,1]]}])
  assert.equal(parts.length,3)
  assert.ok(parts.every(p=>p.rot.every(Number.isFinite)))
  const curve=h=>compile([{d:'Square board',size:[1,.04,.3],curve:[[0,0,0],[1,h,0],[2,0,0]]}])
  assert.ok(curve(1).length>curve(.03).length)
  assert.throws(()=>compile([{d:'Cube',p:[0,0,0],orbit:[1,.1,.1],axis:'z',segments:999}]))
})
test('Visual evaluation is optional and cannot authorize unrelated additions',()=>{
  assert.equal(visualScore([100,0,0,0,0,0,0,0]),25)
  assert.equal(visualScore([101,1,1,1,1,1,1,1]),null)
  const base=validateParts([{diy:'Cube',pos:[0,.5,0]}])
  const patch=parseChanges(JSON.stringify({changes:[],scores:Array(8).fill(84),remove:[1],
    add:[{d:'Cube',l:'Extra',p:[10,10,10],s:[1,1,1]}]}),{review:true,base})
  assert.equal(patch.scores,undefined)
  assert.deepEqual(patch.changes,[])
  assert.equal(reviewCandidate(base,{changes:[],scores:Array(8).fill(84),remove:[1],
    add:[{diy:'Cube',pos:[10,10,10],scale:[1,1,1]}]},'Detail','rumah'),base)
})
test('Different subjects share the slim early prompt, no car template or forced variety',()=>{
  for(const subject of ['mobil merah','motor','pesawat','kapal','rumah','kursi','robot','pedang','kubah']){
    const prompt=taskMessages(subject,{quality:'Ultra'})[0].content
    assert.match(prompt,/Rancang siluet dan proporsi dahulu/)
    assert.doesNotMatch(prompt,/orbit:|vars|anchor/)
    assert.doesNotMatch(prompt,/Minimal \d+ jenis DIY|maksimal seperempat|Aruna|Hitung s =/)
  }
})
test('A replacement can restore the outermost layer but must contact the support',()=>{
  const base=validateParts([{diy:'Cube',pos:[0,.5,0]},{diy:'Cube',pos:[0,1.6,0]}])
  const replace=y=>reviewCandidate(base,{remove:[2],add:validateParts([{diy:'Cube',pos:[0,y,0]}])},'Detail','rumah')
  assert.equal(replace(1.5)[1].pos[1],1.5)
  assert.equal(replace(3),base)
})

import {groundVehicle,looseParts} from '../src/geometry.js'
import {fitVehicleSurfaces} from '../src/vehicle-surfaces.js'
import {seatDoors} from '../src/building-fit.js'
test('A 2 cm gap under a grounded vehicle must not invalidate every connected panel',()=>{
  const parts=validateParts([{diy:'Cube',pos:[0,.52,0]},{diy:'Cube',pos:[0,1.52,0]}])
  assert.equal(looseParts(parts).length,2)
  assert.equal(looseParts(groundVehicle(parts,'mobil coupe')).length,0)
  assert.equal(groundVehicle(parts,'mobil melayang'),parts)
})
test('Rim face clears the tyre and hood trim follows the slope',()=>{
  const parts=validateParts([
    ...[-1,1].flatMap(x=>[-1,1].map(z=>({diy:'Cylinder',label:'Ban',pos:[x,.3,z],scale:[.6,.2,.6],rot:[0,0,90]}))),
    {diy:'Cylinder',label:'Pelek',pos:[1,.3,1],scale:[.4,.16,.4],rot:[0,0,90]},
    {diy:'Cube',label:'Kap depan',pos:[0,.7,1],scale:[1,.1,1],rot:[6,0,0]},
    {diy:'Cube',label:'Ventilasi kap',pos:[0,.84,1.2],scale:[.2,.02,.1]}])
  const fitted=fitVehicleSurfaces(parts,'mobil')
  assert.ok(fitted[4].pos[0]>1.1)
  assert.ok(fitted[6].pos[1]<.76)
  assert.deepEqual(fitted[6].rot,[6,0,0])
  assert.equal(fitVehicleSurfaces(parts,'mobil terpisah'),parts)
})
test('Door mounting removes deep penetration without displacing the front face',()=>{
  const parts=validateParts([{diy:'Cube',label:'Kusen pintu depan',pos:[0,1,2.52],scale:[1.2,2,.06]},
    {diy:'Cube',label:'Pintu depan',pos:[0,1,2.55],scale:[1,2,.08]}])
  const door=seatDoors(parts)[1]
  assert.ok(Math.abs(door.pos[2]+physicalSize(door)[2]/2-2.59)<1e-6)
  assert.ok(physicalSize(door)[2]<.05)
})
