import test from 'node:test'
import assert from 'node:assert/strict'
import {fitEnvelope} from '../src/envelope-fit.js'
import {diyScale,halfExtents} from '../lib/recipe.js'
import {newBuildMessages} from '../lib/new-build.js'

function item(label,pos,size,diy='Cube',rot=[0,0,0]){
  return {label,pos,scale:diyScale(diy,size),diy,rot,step:12,color:'#454545'}
}
const indexed=parts=>parts.map((p,i)=>({...p,id:i+1}))

for(const axis of [0,2])test('Close the two high edges on a translated slab along axis '+axis,()=>{
  const parts=indexed([item('Ceiling',[3,3,-2],[8,.2,6]),
    ...[-1,1].map(s=>item('Roof',[3+(axis===0?s*2:0),3.5,-2+(axis===2?s*2:0)],[2,.8,5],'Wedge',[0,axis===2?-90*s:0,0])),
    item('Ridge',[3,4,-2],axis===2?[.2,.15,6]:[6,.15,.2])])
  const original=structuredClone(parts)
  const fitted=fitEnvelope(parts)
  assert.deepEqual(parts,original)
  assert.equal(fitted.issues.length,3)
  for(const slope of fitted.parts.slice(1,3)){
    assert.ok(Math.abs(Math.abs(slope.pos[axis]-parts[0].pos[axis])-halfExtents(slope)[axis])<.00001)
    assert.ok(halfExtents(slope)[2-axis]>=halfExtents(parts[0])[2-axis])
  }
  assert.ok(halfExtents(fitted.parts[3])[axis]<.2)
  assert.equal(fitEnvelope(fitted.parts).parts,fitted.parts)
  assert.ok(fitted.parts.every(p=>p.step<=12))
  assert.equal(fitEnvelope(parts,'exploded').parts,parts)
  parts[1].locked=true
  assert.equal(fitEnvelope(parts).parts,parts)
})

test('An upright frame cannot have a horizontal glass shelf',()=>{
  const parts=indexed([item('Wall',[0,2,-3],[6,3,.2]),item('Frame',[1,2,-3.11],[1.6,1.4,.1]),
    item('Window pane',[1,2,-3.16],[1.4,.03,1.2],'Square board')])
  const fitted=fitEnvelope(parts)
  assert.equal(fitted.issues[0].id,3)
  assert.ok(halfExtents(fitted.parts[2])[2]<.02)
  assert.deepEqual(fitEnvelope(fitted.parts).issues,[])
})

test('A rail needs both ends supported and no model is created from a prompt alone',()=>{
  const parts=indexed([item('Papan teras',[0,.45,2],[5,.1,1]),item('Pagar teras',[1,1.2,2.4],[2,.1,.1]),
    item('Tiang',[0,.9,2.4],[.1,.8,.1])])
  assert.equal(fitEnvelope(parts).issues[0].id,2)
  assert.deepEqual(fitEnvelope(fitEnvelope(parts).parts).issues,[])
  assert.deepEqual(fitEnvelope([],'rumah jepang').parts,[])
  for(const base of [undefined,parts])assert.match(newBuildMessages('rumah',{base})[0].content,/seperempat kedalaman/)
})
