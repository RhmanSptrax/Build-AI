import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from '../src/pipeline.js'
import { parseModelReply, validateParts } from '../lib/build-core.js'
import { newBuildMessages } from '../lib/new-build.js'

const row = (i, label = 'Bagian '+i) => ({diy:'Cube',label,pos:[i%10,.5,Math.floor(i/10)],step:1})
const cut = (...parts) => new Response([
  ...parts.map((part,i)=>({type:'part',count:i+1,part})),
  {type:'error',code:'output_limit',error:'cut',usage:{output:150}},
].map(e=>JSON.stringify(e)).join('\n'),{headers:{'Content-Type':'application/x-ndjson'}})

async function run(t,reply,options={}) {
 const requests=[],events=[]
 t.mock.method(globalThis,'fetch',async (_,init)=>{
   const body=JSON.parse(init.body)
   requests.push(body)
   return reply(requests.length,body)
 })
 const {result}=await build({brief:'uji',quality:'Ultra',signal:new AbortController().signal,report:e=>events.push(e),preview(){},...options})
 return {requests,result,events}
}

test('20 streamed parts after an empty retry survive another cutoff and a repeated last part',async t=>{
 const prefix=Array.from({length:20},(_,i)=>row(i,'Dinding '+i))
 const {requests,result,events}=await run(t,n=>{
   if(n===1)return cut()
   if(n===2)return cut(...prefix)
   if(n===3)return cut(prefix[19],row(20,'Jendela'))
   return Response.json({parts:[row(20,'Jendela'),row(21,'Atap')]})
 },{brief:'rumah futuristic'})
 assert.deepEqual(requests.map(r=>r.base?.length),[undefined,undefined,20,21])
 assert.equal(requests.at(-1).effort,'none')
 assert.equal(result.source,'server')
 assert.equal(result.previousUsage.output,450)
 assert.equal(result.parts.length,22)
 assert.deepEqual(events.filter(e=>e.type==='resume').map(e=>e.count),[20,21])
})
test('Explicit next batch and roofless continuation are followed until the roof arrives',async t=>{
 const {requests,result}=await run(t,n=>Response.json({parts:[row(n,['','Dinding','Pintu','Atap datar'][n])],more:n===1}),{brief:'buat rumah'})
 assert.equal(requests.length,3)
 assert.equal(result.parts.length,3)
})
test('A repeated tail cannot falsely complete a draft or loop forever',async t=>{
 const {requests,result}=await run(t,n=>n===1?cut(row(0)):Response.json({parts:[row(0)]}))
 assert.equal(requests.length,3)
 assert.equal(result.source,'draft')
 assert.equal(result.parts.length,1)
})
test('Repeated cutoffs stop at the request budget and preserve progress',async t=>{
 const {result,requests}=await run(t,n=>cut(row(n)))
 assert.equal(requests.length,6)
 assert.equal(result.source,'draft')
 assert.equal(result.parts.length,6)
})
test('Do not retry rate limits',async t=>{
 const resume={parts:validateParts([row(0)])}
 const {result,requests}=await run(t,()=>Response.json({code:'rate_limited',error:'Tunggu'},{status:429}),{resume})
 assert.equal(result.source,'draft')
 assert.equal(requests.length,1)
})
test('Continuation prompt uses numeric geometry and structured completion indicator',()=>{
 const base=validateParts([row(1,'Fondasi')])
 const [system,user]=newBuildMessages('rumah futuristic',{quality:'Ultra',base})
 assert.match(system.content,/HANYA tambahan/)
 assert.doesNotMatch(system.content,/Definisikan L,W/)
 assert.match(user.content,/Fondasi/)
 assert.equal(parseModelReply('{"parts":[{"d":"Cube"}],"more":true}').more,true)
})
test('Capacity is reported as an incomplete draft instead of silent success',async t=>{
 const resume={parts:validateParts(Array.from({length:299},(_,i)=>row(i)))}
 const {result,requests}=await run(t,()=>Response.json({parts:[row(299),row(300)]}),{resume})
 assert.equal(result.source,'draft')
 assert.equal(result.parts.length,300)
 assert.equal(requests.length,1)
})
test('Aborting a stream never starts another request',async t=>{
 const controller=new AbortController()
 let n=0
 await assert.rejects(run(t,()=>{n++;controller.abort();return cut(row(0))},{signal:controller.signal}),{name:'AbortError'})
 assert.equal(n,1)
})

test('A closed JSON response with only the lower walls is not a finished house',async t=>{
 const {result,requests}=await run(t,n=>Response.json({parts:[n===1?row(1,'Dinding bawah'):row(2,'Atap datar')]}),{brief:'rumah futuristic'})
 assert.equal(requests.length,2)
 assert.equal(result.source,'server')
 assert.equal(result.parts.at(-1).label,'Atap datar')
})
test('A draft is never a guide version, including after restoring history',async ()=>{
 const {completedModels,serialize,deserialize}=await import('../src/archive.js')
 const good={title:'Model lama',parts:[row(0)],source:'server'}
 const draft={title:'Draf belum lengkap',parts:[row(1)],source:'draft'}
 const {messages}=deserialize(serialize({messages:[{result:good},{text:'uji'},{result:draft}]}))
 assert.deepEqual(completedModels(messages),[good])
 assert.deepEqual(completedModels([{result:draft}]),[])
 assert.equal(messages.at(-1).result.parts.length,1)
})
test('Saved rows use the output syntax and older nested continuation rows remain valid',()=>{
 const base=validateParts([row(1,'Fondasi')])
 const [,user]=newBuildMessages('rumah',{base})
 assert.ok(user.content.includes('["Cube","Fondasi",1,0.5,0,1,1,1,'))
 const parsed=parseModelReply(JSON.stringify({parts:[
   ['Atap','Cube',[0,3,0],[6,.2,4],[0,0,0],'#ffffff',4],
   ['Cube','Panel',[0,2,0],[1,.2,1],'#ffffff',[0,0,0],5]
 ]}))
 assert.deepEqual(parsed.parts.map(p=>[p.label,p.step]),[['Atap',4],['Panel',5]])
})
