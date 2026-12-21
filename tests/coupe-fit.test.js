import test from 'node:test'
import assert from 'node:assert/strict'
import { fitCoupe } from '../src/coupe-fit.js'
import { expandRow,validateParts } from '../lib/build-core.js'
import { halfExtents } from '../lib/recipe.js'

const box=(l,p,size,r)=>expandRow({d:'Cube',l,p,size,r,c:'#cd2c37'})[0]
const base=validateParts([
  box('Bodi tengah',[0,.5,0],[1.6,.5,4]),
  box('Kap depan',[0,.7,1.4],[1.4,.1,1]),
  box('Bagasi atas',[0,.7,-1.5],[1.4,.1,1]),
  ...[-1,1].map(k=>box('Strip atap',[k*.12,1.24,0],[.13,.02,1.1])),
])
test('Only repair unsupported roof markings for closed coupes with measured anchors',()=>{
  const repaired=fitCoupe(base,'mobil coupe')
  assert.equal(repaired.length,base.length+18)
  const roof=repaired.find(p=>p.label==='Kaca atap')
  assert.ok(roof.pos[1]+halfExtents(roof)[1]>1.23)
  assert.equal(fitCoupe(repaired,'mobil coupe'),repaired)
  for(const prompt of ['mobil coupe terbuka','mobil coupe 5 bagian','rumah','coupe tanpa atap'])
    assert.equal(fitCoupe(base,prompt),base)
  const locked=base.map(p=>({...p,locked:true}))
  assert.equal(fitCoupe(locked,'mobil coupe'),locked)
})
test('Replace opposed posts only when both pairs cross their glass',()=>{
  const parts=validateParts([...base,box('Atap',[0,1.2,0],[1.1,.06,1.1]),
    ...[-1,1].flatMap(k=>{
      const end=k>0?'depan':'belakang'
      return [box('Kaca '+end,[0,1,k*.75],[1.42,.02,.58],[k*50,0,0]),
        ...[-1,1].map(side=>box('Pilar '+end,[side*.65,1,k*.75],[.06,.55,.06],[30*k,0,0]))]
    })])
  const result=fitCoupe(parts,'coupe')
  assert.equal(result.filter(p=>p.diy==='Cylinder' && /pilar/.test(p.label)).length,4)
  const straight=parts.map(p=>({...p,rot:[0,0,0]}))
  assert.equal(fitCoupe(straight,'coupe'),straight)
})
test('Spokes reach the visible face of the tire, honoring a requested spoke count',()=>{
  const parts=validateParts([...base,...['Ban','Pelek','Hub'].map((l,i)=>{
    const d=[.64,.44,.12][i]
    return expandRow({d:'Cylinder',l,p:[.85,.32,1.2],size:[d,.22,d],r:[0,0,90]})[0]
  })])
  const fixed=fitCoupe(parts,'mobil coupe lima palang')
  const spokes=fixed.filter(p=>/^Palang/.test(p.label))
  assert.equal(spokes.length,5)
  assert.ok(spokes.every(p=>p.pos[0]>.96))
  assert.ok(!fitCoupe(parts,'mobil coupe').some(p=>/^Palang/.test(p.label)))
})