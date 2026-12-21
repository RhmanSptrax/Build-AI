import test from 'node:test'
import assert from 'node:assert/strict'
import { expandRow,validateParts } from '../lib/build-core.js'
import { halfExtents } from '../lib/recipe.js'
import { fitCarEnvelope } from '../src/car-envelope.js'
import { inspection } from '../src/geometry.js'

const part=(d,l,p,size,r)=>expandRow({d,l,p,size,r})[0]
function sample(){
  return validateParts([
    part('Cube','Bodi utama',[0,.42,0],[1.8,.5,4.5]),
    part('Cylinder','Bumper depan',[0,.4,2.32],[.1,1.75,.12],[0,90,0]),
    part('Wedge','Kap depan',[0,.73,2],[2.1,.75,1.5],[0,-90,0]),
    part('Thin Arch','Lengkung roda kanan depan',[.85,.31,1.45],[.72,.05,.06],[0,90,0]),
    ...[-1,1].flatMap(k=>[-1,1].map(s=>
      part('Tube','Roda',[k*.88,.31,s*1.45],[.62,.24,.62],[0,0,k*90]))),
  ])
}
test('Upright bumper, projected hood and flattened arch fit measured wheel and body bounds',()=>{
  const input=sample()
  const result=fitCarEnvelope(input,'Mobil merah ramping')
  const [,bumper,hood,arch]=result
  assert.deepEqual(bumper.rot,[0,0,90])
  assert.equal(halfExtents(bumper)[0],.875)
  assert.ok(Math.abs(hood.pos[2]+halfExtents(hood)[2]-2.25)<.00001)
  assert.equal(arch.pos[1],.49)
  assert.deepEqual(inspection(result),[])
  assert.equal(fitCarEnvelope(result,'mobil'),result)
  for(const description of ['mobil F1','mobil 8 bagian','mobil kap menonjol','motor'])
    assert.equal(fitCarEnvelope(input,description),input)
  const missing=input.slice(0,-1)
  assert.equal(fitCarEnvelope(missing,'mobil'),missing)
  input[0].locked=true
  assert.equal(fitCarEnvelope(input,'mobil'),input)
})
test('Tube touching the actual arch still produces an overlap warning',()=>{
  const fitted=fitCarEnvelope(sample(),'mobil')
  fitted[3].pos[1]-=.12
  assert.ok(inspection(fitted).some(w=>w.other && [w.id,w.other].includes(4)))
})
test('Detached paired glazing and an undersized roof yield a single supported shell',()=>{
  const input=validateParts([...sample(),
    part('Square board','Kaca depan',[0,1.05,1.15],[1.42,.03,.72],[24,0,0]),
    part('Square board','Kaca belakang',[0,1.02,-1.12],[1.36,.03,.66],[-27,0,0]),
    ...[-1,1].map(k=>part('Square board','Kaca pintu',[k*.82,1.12,.15],[.3,.02,1.15],[0,0,90])),
    part('Round rectangle','Atap',[0,1.28,.4],[1,.044,.6]),
  ])
  const result=fitCarEnvelope(input,'mobil')
  assert.equal(result.length,input.length+13)
  assert.equal(result.filter(p=>p.label.includes('pilar')).length,4)
  assert.deepEqual(inspection(result),[])
})