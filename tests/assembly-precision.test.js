import test from 'node:test'
import assert from 'node:assert/strict'
import { parseModelReply, expandProgram } from '../lib/build-core.js'
import { halfExtents, physicalSize } from '../lib/recipe.js'
import { tracker } from '../lib/live.js'
import { newBuildMessages } from '../lib/new-build.js'
import { Vector3, Euler, MathUtils } from 'three'

function assemble(parts) {
  const text = JSON.stringify({parts})
  const preview = []
  const append = tracker(e => { if (e.part) preview.push(e.part) })
  for (let i = 0; i < text.length; i += 7) append(text.slice(i,i+7))
  const result = parseModelReply(text)
  assert.deepEqual(preview, result.parts)
  assert.deepEqual(expandProgram(parts), result.parts)
  return result.parts
}

test('Live example compiles, both buttons seat on the front panel', () => {
  const system = newBuildMessages('mobil')[0].content
  const sample = JSON.parse(system.split('\n').find(s => s.startsWith('{"title"')))
  const parts = assemble(sample.parts)
  assert.equal(parts.length, sample.totalParts)
  for (const p of parts.slice(1,3))
    assert.ok(Math.abs(p.pos[2] - halfExtents(p)[2] - .058) < 1e-6)
})

test('Wide paired roof spans actually meet at their shared ridge', () => {
  const parts = assemble([
    ['anchor','ridge',[0,5,0]],
    ['pair',['span','Atap kiri','Square board',[-4,2,0],'ridge',[7,.1],'#cd2c37']],
  ])
  assert.deepEqual(parts.map(p=>p.pos[0]), [-2,2])
  for (const p of parts) {
    const tip = new Vector3(-Math.sign(p.pos[0])*physicalSize(p)[0]/2,0,0)
      .applyEuler(new Euler(...p.rot.map(MathUtils.degToRad))).add(new Vector3(...p.pos))
    assert.ok(tip.distanceTo(new Vector3(0,5,0)) < 1e-5)
  }
})

test('Compact panels preserve thin world dimensions and decimal expressions', () => {
  const [p] = assemble([['vars',{W:1}],['Cube','Lis',0,1,0,'W-.2',.2,.015,1]])
  assert.equal(p.diy, 'Square board')
  assert.ok(Math.abs(halfExtents(p)[2] - .0075) < 1e-6)
  assert.ok(Math.abs(halfExtents(p)[0] - .4) < 1e-6)
})

test('A paired attachment finds both supports independently, or neither', () => {
  const left = ['Cube','Balok kiri',-1,.5,0,1,1,1,1]
  const right = ['Cube','Balok kanan',1,1,0,1,2,1,1]
  const child = ['attach','g','+y',0,['pair',['Cube','Tutup kiri',-1,0,0,.5,.2,.5,1]]]
  const group = [['group','g'],left,right,['end'],child]
  assert.deepEqual(assemble(group).slice(2).map(p=>p.pos[1]),[1.1,2.1])
  assert.equal(assemble([group[0],left,['end'],child]).length,1)
})

test('Nested repetition cannot silently clip a pair at the catalog limit', () => {
  assert.throws(()=>expandProgram([['row',151,0,0,.2,['pair',['Cube','Pagar',-1,.5,0,.1,1,.1,1]]]]),/kapasitas/)
})

test('Reject an empty scaffold, retain legitimate single-stage builds', () => {
  const pair = ['pair',['Cube','Dinding kiri',-2,1,0,.1,2,3,1]]
  const text = parts => JSON.stringify({totalParts:34,parts})
  assert.throws(()=>parseModelReply(text([['step',1],pair,['step',2],['step',3],['step',4]])),{code:'incomplete_program'})
  assert.equal(parseModelReply(text([pair])).parts.length,2)
})

test('Prompt profiles expand into real DIY and keep their construction stage', () => {
  for (const [subject,vars,count] of [
    ['rumah',{W:6,D:5,wallTop:3},6],
    ['mobil',{bodyW:1.8,beltY:.9,cabinZ:0,cabinL:2.3,H:1.5},18],
    ['kapal',{W:3,L:8,HullH:1},6],
  ]) {
    const line = newBuildMessages(subject)[0].content.split('\n').find(s=>s.includes('{"d":'))
    const rows = JSON.parse('['+line.slice(line.indexOf('{"d":'),line.lastIndexOf('}')+1)+']')
    const parts = assemble([['vars',vars],['step',3,'Struktur'],...rows])
    assert.equal(parts.length,count)
    assert.ok(parts.every(p=>p.step===3 && p.stepName==='Struktur'))
  }
})

test('Live compact gable accepts the previous slab label without dangling links', () => {
  const slab = ['Cube','Plafon',0,3,0,6,.1,4,1]
  for (const command of [['gable',['Plafon',30,.3,.1],'#cd2c37'],['gable',0,30,.3,.1,'#cd2c37']]) {
    const parts = assemble([slab,command])
    assert.equal(parts.length,6)
    assert.equal(parts[1].pos[0],-parts[2].pos[0])
    assert.ok(parts.every(p=>!p.joint))
  }
})

test('Direct fallback profile syntax produces the same hull and cabin geometry', () => {
  for (const [prompt,count] of [['kapal',6],['mobil',18]]) {
    const system = newBuildMessages(prompt,{direct:true})[0].content
    const command = system.match(/\["(?:outline|loft)".*?"#[a-f0-9]{6}"\]/)[0]
    assert.equal(assemble([JSON.parse(command)]).length,count)
  }
})
