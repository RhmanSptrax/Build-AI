import test from 'node:test'
import assert from 'node:assert/strict'
import {houseDetails} from '../src/house-details.js'
import {diyScale,halfExtents} from '../lib/recipe.js'
import {modelIssues} from '../src/pipeline.js'

function part(label,pos,size,diy='Cube',rot=[0,0,0]){
  return {label,pos,scale:diyScale(diy,size),diy,rot,color:'#3c3c3c',step:1}
}
function repair(rows){
  const parts=rows.map((p,i)=>({...p,id:i+1}))
  const original=structuredClone(parts)
  const out=houseDetails(parts)
  assert.ok(out.issues.length)
  assert.deepEqual(parts,original)
  assert.deepEqual(houseDetails(out.parts).issues,[])
  return out.parts
}

test('Single crossbars use the centre of their own glass, including side windows',()=>{
  const parts=repair([
    part('Kaca jendela belakang',[0,4.02,-3],[2.1,1.1,.06]),
    part('Pembagi lintang Kaca jendela belakang',[0,4.207,-3.04],[2.1,.05,.05]),
    part('Kaca jendela kiri',[-4,1.72,0],[.06,1.4,2]),
    part('Palang horizontal kiri',[-4.04,1.958,0],[.05,.05,2])
  ])
  assert.equal(parts[1].pos[1],4.02)
  assert.equal(parts[3].pos[1],1.72)
})

test('Keep the longitudinal ridge and clip soffits below the roof',()=>{
  const parts=repair([
    part('Atap kiri',[-2.325,6.128,0],[5.174,.12,6.9],'Square board',[0,0,26]),
    part('Atap kanan',[2.325,6.128,0],[5.174,.12,6.9],'Square board',[0,0,-26]),
    part('Balok bubungan',[0,7.29,0],[.168,6.9,.168],'Cylinder',[90,0,0]),
    part('Bubungan',[0,6.14,0],[.14,8.9,.14],'Cylinder',[0,0,90]),
    part('Soffit atap depan',[0,5.28,2.15],[8.4,.08,1.5])
  ])
  assert.equal(parts.length,4)
  assert.ok(halfExtents(parts[2])[2]>3)
  assert.ok(halfExtents(parts[3])[0]<4)
})

test('Balcony returns clear both panes and rods reach the deck and rail',()=>{
  const parts=repair([
    part('Pelat balkon',[0,3.06,3.35],[6.2,.18,1.1]),
    part('Pagar balkon atas',[0,4.06,3.86],[6.2,.1,.1]),
    part('Batang pagar 1',[0,3.62,3.86],[.05,.9,.05],'Cylinder'),
    ...[-1,1].flatMap(d=>[
      part('Kaca jendela depan',[d*2.6,4.02,3.088],[2.3,1.1,.06]),
      part('Pagar balkon '+(d<0?'kiri':'kanan'),[d*3.05,3.61,3.35],[.1,.92,1.1])
    ])
  ])
  assert.ok(halfExtents(parts[0])[0]<1.45)
  const rod=parts[2]
  assert.ok(Math.abs(rod.pos[1]-halfExtents(rod)[1]-3.15)<1e-6)
  assert.ok(Math.abs(rod.pos[1]+halfExtents(rod)[1]-4.01)<1e-6)
  assert.equal(parts.filter(p=>/^Tiang sudut/.test(p.label)).length,4)
})

test('A detached mailbox gets its own grounded support',()=>{
  const parts=repair([part('Kotak surat',[4.65,.9,3.9],[.32,.36,.24]),
    part('Tutup kotak surat',[4.65,1.12,3.9],[.36,.08,.28])])
  assert.equal(parts.length,3)
  assert.deepEqual(modelIssues({parts}),[])
})
