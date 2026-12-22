import test from 'node:test'
import assert from 'node:assert/strict'
import {buildReady,modelIssues} from '../src/pipeline.js'
import {validateParts} from '../lib/build-core.js'
import {separateOverlaps} from '../src/assembly-fit.js'
import {completedModels,serialize,deserialize} from '../src/archive.js'

const options={brief:'rumah jepang tradisional',quality:'Ultra',signal:new AbortController().signal,report(){},preview(){},checkpoint(){}}
const row=i=>({diy:'Cube',label:'Bagian '+i,pos:[i%10,.5,Math.floor(i/10)]})
const draft={source:'draft',parts:validateParts(Array.from({length:55},(_,i)=>row(i)))}
const bad=count=>({result:{source:'server',parts:validateParts([row(0),...Array.from({length:count},(_,i)=>({...row(i+1),pos:[i+2,4,0]}))])}})

test('Resume 55 parts, nine findings, then 35: repair automatically without publishing either',async()=>{
  const calls=[]
  const out=await buildReady({...options,resume:draft},async job=>{
    calls.push(job)
    return bad(calls.length===1?9:35)
  })
  assert.equal(calls.length,2)
  assert.equal(calls[0].resume.parts.length,55)
  assert.equal(calls[1].resume,undefined)
  assert.ok(calls[1].geometryFeedback.length)
  assert.equal(out.result.source,'draft')
  assert.ok(out.result.repairPending)
  assert.deepEqual(out.result.parts,bad(9).result.parts)
  assert.deepEqual(completedModels([out]),[])
})

test('For any subject keep the better assembly, never append to a failed complete result',async()=>{
  const opts={...options,brief:'robot',resume:draft}
  let count=0
  const a=await buildReady(opts,async()=>bad(++count===1?9:35))
  assert.equal(a.result.source,'draft')
  assert.equal(a.result.parts.length,10)
  assert.ok(a.result.repairPending)
  const {messages}=deserialize(serialize({messages:[a]}))
  assert.deepEqual(completedModels(messages),[])
  const b=await buildReady({...opts,resume:messages[0].result},async job=>{
    assert.equal(job.resume,undefined)
    assert.ok(job.geometryFeedback.length)
    return bad(0)
  })
  assert.equal(b.result.source,'server')
})

test('A seventh batch can finish the assembly without a manual click',async t=>{
  let calls=0
  t.mock.method(globalThis,'fetch',async()=>Response.json({parts:[row(calls++)],more:calls<7}))
  const {result}=await buildReady({...options,brief:'balok'})
  assert.equal(calls,7)
  assert.equal(result.parts.length,7)
  assert.deepEqual(modelIssues(result),[])
})

test('No substitution for explicit constraints, images or cancellation',async()=>{
  const stop=async()=>({result:{...draft,stopped:true}})
  for(const opts of [{brief:'rumah jepang tradisional 2 lantai'},{image:'jpeg'},{brief:'kapal'}]){
    assert.equal((await buildReady({...options,...opts},stop)).result.source,'draft')
  }
  await assert.rejects(buildReady({...options,signal:AbortSignal.abort()},stop),{name:'AbortError'})
})

test('Overlapping layers are repositioned without deleting either part',()=>{
  const parts=validateParts([{diy:'Cube',pos:[0,.1,0],scale:[2.4,.2,1.4]},
    {diy:'Cube',pos:[0,.16,0],scale:[2.1,.1,1.1]}])
  const fixed=separateOverlaps(parts)
  assert.equal(fixed.length,2)
  assert.equal(parts[1].pos[1],.16)
  assert.ok(fixed[1].pos[1]>.24)
  assert.deepEqual(modelIssues({parts:fixed}),[])
})

test('Even an unconstrained traditional house never switches to a built-in design',async()=>{
  const cutoff={result:{...draft,incomplete:true}}
  const out=await buildReady(options,async()=>cutoff)
  assert.equal(out,cutoff)
  for(const code of ['invalid_model','provider_timeout','provider_unavailable','rate_limited','backend_unreachable']){
    const error=Object.assign(Error(code),{code})
    await assert.rejects(buildReady(options,async()=>{throw error}),e=>e===error)
  }
})
