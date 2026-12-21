import test from 'node:test'
import assert from 'node:assert/strict'
import { parseModelReply } from '../lib/build-core.js'
import { halfExtents } from '../lib/recipe.js'
import { fitWheelOpenings, openSolidArches, wheelWarnings } from '../src/wheel-openings.js'
import { dedupeParts, inspection, looseParts } from '../src/geometry.js'
import { build, refineSaved } from '../src/pipeline.js'

// Measurements from the compact red car that passed the box audit despite
// its long, solid side panels covering the upper half of each tyre.
function car(){
  const parts=[
    {d:'Cube',l:'Bodi bawah',p:[0,.62,0],size:[1.72,.44,3.78]},
    {d:'Cube',l:'Pinggir bodi kiri',p:[-.86,.62,0],size:[.12,.42,3.5],mirror:'x'},
    {d:'Cube',l:'Bodi bahu depan',p:[0,.82,1.3],size:[1.66,.2,1.1]},
    {d:'Wedge',l:'Kap depan kiri',p:[-.42,.86,1.72],size:[.84,.24,.62],mirror:'x'},
    {d:'Cube',l:'Lis kap kiri',p:[-.5,.945,1.55],size:[.05,.05,.7],mirror:'x'},
    ...[1.2,-1.18].flatMap(z=>{
      const name=z>0?'depan':'belakang'
      return [
        {d:'Thin Arch',l:'Lengkung fender '+name+' kiri',p:[-.76,.4,z],archFill:[.4,.16,.86],mirror:'x'},
        {d:'Cube',l:'Bibir fender '+name+' kiri',p:[-.9035,.68,z],size:[.091,.12,.84],mirror:'x'},
        {d:'Cylinder',l:'Ban '+name+' kiri',p:[-.78,.34,z],size:[.68,.2,.68],r:[0,0,90],mirror:'x'},
        {d:'Cylinder',l:'Ban '+name+' kanan',p:[.78,.34,z],size:[.68,.2,.68],r:[0,0,90],mirror:'x'},
      ]
    })
  ]
  return parseModelReply(JSON.stringify({parts})).parts
}
test('Opposite signed axle rotations do not stack duplicate tyres',()=>{
  const parts=car()
  assert.equal(parts.filter(p=>p.diy==='Cylinder').length,8)
  assert.equal(dedupeParts(parts).filter(p=>p.diy==='Cylinder').length,4)
})
function check(out){
  const tyres=out.filter(p=>p.diy==='Cylinder')
  assert.equal(tyres.length,4)
  for (const wheel of tyres) {
    const [x,y,z]=wheel.pos
    for (const p of out.filter(p=>p.diy==='Cube' && /bodi|fender/i.test(p.label))) {
      const [w,h,d]=halfExtents(p)
      if (Math.abs(p.pos[0]-x)>=w+.095) continue
      const distance=Math.hypot(Math.max(0,Math.abs(p.pos[1]-y)-h),Math.max(0,Math.abs(p.pos[2]-z)-d))
      assert.ok(distance>.34,p.label+' at '+p.pos+' intersects tyre at '+wheel.pos)
    }
    const arch=out.find(p=>p.diy==='Thin Arch' && p.pos[0]*x>0 && Math.abs(p.pos[2]-z)<.01)
    assert.ok(Math.abs(arch.pos[1]-halfExtents(arch)[1]-y)<.00001)
  }
  assert.ok(out.filter(p=>p.label.startsWith('Kap')).every(p=>Math.abs(p.rot[1])===90))
  assert.deepEqual(looseParts(out).map(p=>p.label),[])
}
test('Measured openings and paired slopes are fitted without moving tyres',()=>{
  assert.ok(inspection(car()).some(x=>x.reason.includes('menutupi')))
  const initial=dedupeParts(car())
  const fixed=fitWheelOpenings(initial,'Mobil merah')
  check(fixed)
  assert.ok(inspection(initial).some(x=>x.reason.includes('menutupi')))
  assert.deepEqual(inspection(fixed),[])
  assert.ok(inspection(fixed).length<=inspection(initial).length)
  for (const title of ['mobil F1','mobil asimetris','garasi mobil','mobil 60 bagian'])
    assert.equal(fitWheelOpenings(initial,title),initial)
  initial[1].locked=true
  assert.equal(fitWheelOpenings(initial,'mobil'),initial)
})
test('Full build keeps the corrected openings after final alignment',async t=>{
  t.mock.method(globalThis,'fetch',async()=>Response.json({title:'Mobil merah kompak',parts:car()}))
  const {result}=await build({autoFit:true,brief:'Mobil merah kompak',quality:'Detail',singleAttempt:true,
    reviewEnabled:false,report(){},preview(){},signal:new AbortController().signal})
  check(result.parts)
})

test('Repair from history preserves the original, locked builds and draft state',()=>{
  const model={brief:'Mobil merah',parts:car(),quality:'Detail',source:'server'}
  const initial=structuredClone(model)
  const update=refineSaved(model)
  check(update.parts)
  assert.deepEqual(model,initial)
  assert.equal(new Set(update.parts.map(p=>p.uid)).size,update.parts.length)
  assert.equal(refineSaved({...model,source:'draft'}),undefined)
  model.parts[0].locked=true
  assert.equal(refineSaved(model),undefined)
})

test('Wheel arches are open and centred on the matching axle, never a second solid tyre',()=>{
  const parts=parseModelReply(JSON.stringify({parts:[
    {d:'Cube',l:'Bodi',p:[0,.6,0],size:[1.84,.65,4.1]},
    {d:'Cylinder',l:'Ban depan kanan',p:[.92,.34,1.3],size:[.68,.25,.68],r:[0,0,-90]},
    {d:'Cylinder',l:'Lengkung roda depan kanan',p:[.92,.62,1.3],size:[.78,.16,.78],r:[0,0,-90]},
    {d:'Cylinder',l:'Pelek depan kanan',p:[1.055,.34,1.3],size:[.42,.05,.42],r:[0,0,-90]}
  ]})).parts
  assert.equal(wheelWarnings(parts)[0].id,3)
  const fixed=openSolidArches(parts,'mobil')
  const arch=fixed[2]
  assert.equal(arch.diy,'Thin Arch')
  assert.deepEqual(arch.rot,[0,90,0])
  assert.ok(Math.abs(arch.pos[1]-halfExtents(arch)[1]-.34)<.00001)
  assert.ok(halfExtents(arch)[2]*.515/.55>.34)
  assert.equal(fixed[1],parts[1])
  assert.equal(fixed[3],parts[3])
  assert.equal(openSolidArches(fixed,'mobil'),fixed)
  parts[2].locked=true
  assert.equal(openSolidArches(parts,'mobil'),parts)
})
