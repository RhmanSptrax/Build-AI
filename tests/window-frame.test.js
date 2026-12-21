import test from 'node:test'
import assert from 'node:assert/strict'
import {validateParts} from '../lib/build-core.js'
import {inspection,looseParts} from '../src/geometry.js'
import {windowWarnings,seatWindows} from '../src/window-frame.js'
import {refineSaved} from '../src/pipeline.js'
import {measure} from '../src/mechanical.js'
import {halfExtents} from '../lib/recipe.js'

function car(){
  const raw=[]
  const add=(label,pos,scale,rot=[0,0,0],diy='Cube')=>raw.push({label,pos,scale,rot,diy})
  add('Bodi',[0,.5,0],[1.8,.5,4])
  add('Atap',[0,1.3,0],[1.5,.1,1.8])
  add('Kaca depan',[0,1.2,1],[1.4,.05,.95],[80,0,0])
  add('Kaca belakang',[0,1,-1],[1.4,.05,.55],[-65,0,0])
  for(const s of [-1,1]){
    add('Pilar B',[s*.73,1,0],[.05,.51,.05])
    add('Kaca samping',[s*.735,1.12,0],[.04,.45,1.8],[13,0,0])
    for(const z of [-1.35,1.35])add('Ban',[s*.9,.3,z],[.6,.22,.6],[0,0,90],'Cylinder')
  }
  return validateParts(raw)
}
test('Glass touching the frame can still protrude or lean across its sill',()=>{
  const parts=car()
  assert.deepEqual(looseParts(parts),[])
  assert.ok(windowWarnings(parts).length>=3)
  assert.ok(inspection(parts).some(w=>w.reason.includes('Kaca')))
  assert.ok(measure(parts).report.orientasi.length>=3)
  const fixed=refineSaved({parts,brief:'Mobil merah'}).parts
  assert.deepEqual(windowWarnings(fixed),[])
  assert.equal(fixed.filter(p=>p.diy==='Right angle triangle').length,4)
  assert.equal(seatWindows(fixed,'mobil merah'),fixed)
  assert.deepEqual(looseParts(fixed),[])
  for(const p of fixed.filter(p=>p.label.startsWith('Kaca'))){
    assert.ok(p.pos[1]+halfExtents(p)[1]<=1.35)
  }
})
test('Protect locks and intentional open designs',()=>{
  const parts=car()
  assert.equal(seatWindows(parts,'mobil terbuka'),parts)
  parts[0].locked=true
  assert.equal(seatWindows(parts,'mobil'),parts)
})
