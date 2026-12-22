import test from 'node:test'
import assert from 'node:assert/strict'
import {diyScale, physicalSize} from '../lib/recipe.js'
import {endGaps,fitAssembly} from '../src/assembly-fit.js'
import {buildReady,modelIssues,refineSaved} from '../src/pipeline.js'
import {newBuildMessages} from '../lib/new-build.js'
import {cleanJob} from '../lib/tasks.js'

const piece=(pos,size,diy='Cube',rot=[0,0,0])=>({pos,scale:diyScale(diy,size),rot,diy,color:'#3c3c3c'})
const model=(...parts)=>parts.map((p,i)=>({...p,id:i+1,label:'Bagian '+(i+1),step:1}))

// An existing path to ground through one end used to hide this gap.
const bridge=()=>model(
  piece([-1,.5,0],[.2,1,.5]),piece([1,.5,0],[.2,1,.5]),
  piece([-.02,.75,0],[.08,1.76,.08],'Cylinder',[0,0,90])
)
test('Measure both ends on local axes without a subject or meaningful labels',()=>{
  const parts=bridge(), snapshot=structuredClone(parts)
  assert.equal(modelIssues({parts}).length,1)
  assert.match(endGaps(parts)[0].reason,/40 mm/)
  const fixed=refineSaved({parts,brief:'rakitan'})
  assert.deepEqual(modelIssues(fixed),[])
  assert.equal(physicalSize(fixed.parts[2])[1],1.8)
  assert.deepEqual(parts,snapshot)
  assert.equal(fitAssembly(fixed.parts),fixed.parts)
})

test('A gap into a hollow opening is not a missing endpoint',()=>{
  const parts=bridge()
  parts[1]={...parts[1],...piece([1,.75,0],[.6,.2,.6],'Tube',[0,0,90])}
  assert.deepEqual(endGaps(parts),[])
})

test('Rigid group seats on a curved host, preserving local spacing',()=>{
  const parts=model(piece([0,.5,0],[1,1,1],'Sphere'),piece([.25,1.1,0],[.06,.25,.06],'Cylinder'),
    piece([.25,1.25,0],[.08,.06,.08]))
  const fixed=fitAssembly(parts)
  assert.notEqual(fixed,parts)
  assert.deepEqual(modelIssues({parts:fixed}),[])
  assert.ok(Math.abs(fixed[2].pos[1]-fixed[1].pos[1]-.15)<1e-6)
})

test('Keep explicit gaps, locked pieces and authored joints',()=>{
  const parts=bridge()
  assert.equal(fitAssembly(parts,'celah sengaja'),parts)
  for(const key of ['locked','joint','module','copyOf']){
    const p=bridge()
    p[2][key]=true
    assert.equal(fitAssembly(p),p)
  }
})

test('Centimetre-scale disconnected assembly can reach a matching face beyond 75 mm',()=>{
  const parts=model(piece([0,.5,0],[2,1,2]),piece([0,1.2,0],[.6,.2,.6]))
  const fixed=fitAssembly(parts)
  assert.equal(fixed[1].pos[1],1.1)
  assert.deepEqual(modelIssues({parts:fixed}),[])
})

test('Failed validation feeds specific part and reason back to generation',async()=>{
  const bad=model(piece([0,.5,0],[1,1,1]),piece([4,5,0],[.3,.3,.3]))
  const opts={brief:'objek',quality:'Detail',signal:new AbortController().signal,report(){}}
  let count=0
  const out=await buildReady(opts,async job=>{
    count++
    if(count===1)return {result:{parts:bad,source:'server'}}
    const clean=cleanJob({quality:'Detail',geometryFeedback:job.geometryFeedback})
    const messages=newBuildMessages(opts.brief,clean)
    assert.match(messages[1].content,/Bagian 2/)
    assert.match(messages[1].content,/melayang/)
    return {result:{parts:bad.slice(0,1),source:'server'}}
  })
  assert.equal(count,2)
  assert.deepEqual(modelIssues(out.result),[])
})

test('Symmetric details keep their host contacts and deliberate offsets remain',()=>{
  const parts=model(piece([0,.5,0],[2,1,1]),
    piece([-.6,.5,.53],[.2,.2,.06]),piece([.6,.54,.53],[.2,.2,.06]))
  parts[1].label='Sensor kiri'
  parts[2].label='Sensor kanan'
  const aligned=fitAssembly(parts)
  assert.equal(aligned[1].pos[1],.52)
  assert.equal(aligned[2].pos[1],.52)
  assert.deepEqual(modelIssues({parts:aligned}),[])
  assert.equal(fitAssembly(parts,'desain asimetris'),parts)
})

test('Coplanar repeated panels get equal spacing without changing assembly width',()=>{
  const parts=model(piece([0,.5,0],[2,1,1]),...[-.33,0,.33].map(x=>piece([x,.5,.525],[.56,.14,.05])))
  assert.equal(modelIssues({parts}).length,3)
  const out=fitAssembly(parts)
  assert.deepEqual(modelIssues({parts:out}),[])
  const w=physicalSize(out[1])[0]
  assert.ok(out[2].pos[0]-out[1].pos[0]>w)
  assert.ok(Math.abs(out[1].pos[0]-w/2+.61)<.003)
  assert.equal(fitAssembly(parts,'panel bertumpuk'),parts)
})
