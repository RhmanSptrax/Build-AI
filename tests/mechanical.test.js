import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from '../src/pipeline.js'
import {groundAssembly,measure,repair} from '../src/mechanical.js'
import {validateParts,parseModelReply} from '../lib/build-core.js'
import {DIY_HIDDEN} from '../lib/diy-catalog.js'
import {parseChanges,taskMessages} from '../lib/tasks.js'
import {Vector3,Euler} from 'three'
import {makeDiyMesh} from '../src/diy.js'

const cube=(x,y,label='Komponen')=>({diy:'Cube',pos:[x,y,0],label})
const plan={ukuran:{lebar:3,tinggi:2,panjang:1}}
const base=validateParts([{...cube(0,1),scale:[1,2,1]},cube(2,.6,'Lis samping')])
test('Prompt A keeps the plan and accepts all 54 catalog DIY',()=>{
  for(const diy of DIY_HIDDEN){
    assert.equal(validateParts([{diy}])[0].diy,diy)
    assert.ok(parseModelReply(JSON.stringify({parts:[cube(0,.5),{diy,label:diy,pos:[0,.5,0],scale:[1,1,1]}]})).parts.some(p=>p.diy===diy))
  }
  assert.deepEqual(parseModelReply(JSON.stringify({rencana:plan,parts:base})).rencana,plan)
  for(const [quality,n] of Object.entries({Cepat:45,Detail:90,Ultra:150})){
    const system=taskMessages('rumah',{quality})[0].content
    assert.ok(system.includes('Maksimal '+n+' bagian'))
    assert.match(system,/massa_utama/)
  }
})
test('A -90 degree Wedge slopes down towards +Z in the preview mesh',()=>{
  const mesh=makeDiyMesh('Wedge')
  const a=mesh.geometry.attributes.position
  const points=Array.from({length:a.count},(_,i)=>new Vector3().fromBufferAttribute(a,i).applyEuler(new Euler(0,-Math.PI/2,0)))
  assert.ok(points.filter(p=>p.y>0).every(p=>p.z<0))
  assert.ok(points.some(p=>p.y<0&&p.z>0))
})
test('0.5 mm contact and collective grounding yield a real anchor chain',()=>{
  const p=validateParts([cube(0,.52),cube(0,1.5204),cube(0,2.521)])
  const next=groundAssembly(p,'rak')
  assert.deepEqual(measure(next).anchors,[0,1,null])
  assert.deepEqual(measure(next).report.komponen,[2,1])
  assert.equal(next[2].pos[1],2.501)
  assert.equal(groundAssembly(p,'rak melayang'),p)
})
test('Prompt B accepts measured repairs, may recolor, keeps wheelbase',()=>{
  const validator=measure(base,plan,'Detail').report
  assert.deepEqual(validator.boleh_ubah,[2])
  const job={base,review:true,validator}
  assert.match(taskMessages('uji',job)[1].content,/toleransi_mm/)
  const change={id:2,pos:[2,.5,0],color:'#000000',alasan:'Geser 0.1 m'}
  const patch=parseChanges(JSON.stringify({changes:[change,{id:1,pos:[0,.8,0],alasan:'0.2'}],add:[cube(5,5)]}),job)
  const accepted=repair(base,patch,plan,'Detail','rak')
  assert.equal(accepted.parts.length,2)
  assert.notEqual(accepted.parts[1].color,base[1].color)
  assert.deepEqual(accepted.parts[0].pos,base[0].pos)
  assert.equal(accepted.table.length,1)
  assert.equal(repair(base,{changes:[{...change,alasan:''}]},plan,'Detail','rak').parts,base)
  assert.equal(repair(base,{changes:[{...change,pos:[1,.5,0]}]},plan,'Detail','rak').parts,base)
  const wheels=base.map((p,i)=>({...p,label:'Ban '+i}))
  assert.equal(repair(wheels,{changes:[{...change,pos:[2,.5,.01]}]},plan,'Detail','mobil').parts,wheels)
})
test('A single design streams continuously and finishes without any candidate swap',async t=>{
  const visible=[],events=[]
  let calls=0
  t.mock.method(globalThis,'fetch',async()=>{
    const n=++calls
    const parts=[base[0],cube(2,.5)]
    const rows=parts.map((part,i)=>({type:'part',count:i+1,total:2,part}))
    rows.push({type:'result',result:{title:'Rak '+n,parts,rencana:plan}})
    return new Response(rows.map(row=>JSON.stringify(row)).join('\n')+'\n',{headers:{'Content-Type':'application/x-ndjson'}})
  })
  const {result}=await build({brief:'rak',quality:'Detail',signal:new AbortController().signal,
    preview:(p,item)=>visible.push(item?.title??p.length),report:e=>events.push(e)})
  assert.equal(calls,1)
  assert.deepEqual(visible,[1,2,'Rak 1'])
  assert.equal(result.title,'Rak 1')
  assert.deepEqual(result.pemeriksaan.deviasi,[0,0,0])
  assert.deepEqual(result.parts.map(p=>p.anchor),[0,0])
  assert.equal(events.filter(e=>e.type==='part').length,2)
})

test('Every catalog DIY carries geometry hints in both generation and review',async()=>{
  const {DIY_CATALOG:DIY_DISPLAY_CATALOG}=await import('../lib/diy-catalog.js')
  const {shapeHints}=await import('../lib/diy-shapes.js')
  const generate=taskMessages('mobil',{quality:'Detail'})[0].content
  const review=taskMessages('mobil',{review:true,base,validator:measure(base).report})[0].content
  for(const name of DIY_DISPLAY_CATALOG){
    assert.ok(shapeHints[name],name)
    assert.ok(generate.includes(shapeHints[name]),name)
    assert.ok(review.includes(shapeHints[name]),name)
  }
})
