import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3, Euler, MathUtils } from 'three'
import { expandRow, parseModelReply } from '../lib/build-core.js'
import { physicalSize, recipe } from '../lib/recipe.js'
import { DEFAULT_MODEL as GLM_MODEL, DEEPSEEK_MODEL } from '../lib/model.js'
import { tracker } from '../lib/live.js'
import { taskMessages } from '../lib/tasks.js'
import { createGenerateHandler } from '../lib/server-generate.js'
import { build } from '../src/pipeline.js'
const arch = {d:'Thin Arch',l:'Spakbor kanan',p:[.91,.38,1.2],archFill:[.43,.29,.91],mirror:'x'}
const rim = {d:'Square board',l:'Palang kanan',p:[1,.38,1.2],spokes:[7,.25,.03],mirror:'x'}
const shell = {d:'Square board',p:[0,.77,-.2],loft:[[1.6,2.5,.5],[1.3,.98,-.09]],trim:'#cd2c37',c:'#1b2d33'}
const near = (a,b)=>assert.ok(Math.abs(a-b)<.00001, a+' != '+b)
function world(p,offset) {
  return new Vector3(...offset).applyEuler(new Euler(...p.rot.map(MathUtils.degToRad))).add(new Vector3(...p.pos))
}
test('Spoke endpoints coincide with hub and rim on both sides for distinct designs',()=>{
  for(const count of [3,7,12]){
    const parts=recipe(expandRow)({...rim,spokes:[count,.25,.03]})
    assert.equal(parts.length,count*2)
    for(const p of parts){
      const center=new Vector3(p.pos[0],.38,1.2)
      const ends=[-.125,.125].map(x=>world(p,[x,0,0]).distanceTo(center))
      near(Math.min(...ends),0)
      near(Math.max(...ends),.25)
      near(physicalSize(p)[1],.03)
    }
  }
})
test('Arch chords preserve clearance and touch neighboring segments at the shared edge',()=>{
  for(const r of [.18,.3,.418,.425,.62]){
    const parts=expandRow({...arch,archFill:[r,.24,1.2]})
    assert.equal(parts.length,r>=.419?13:9)
    let previous
    for(const p of parts.filter(p=>p.diy==='Wedge')){
      const [length,height]=physicalSize(p)
      const [a,b]=[world(p,[-length/2,height/2,0]),world(p,[length/2,-height/2,0])].sort((a,b)=>a.z-b.z)
      if(previous)near(a.distanceTo(previous),0)
      else near(a.z,1.2-r)
      const delta=b.clone().sub(a)
      const center=new Vector3(.91,.38,1.2)
      const u=MathUtils.clamp(center.clone().sub(a).dot(delta)/delta.lengthSq(),0,1)
      assert.ok(a.clone().addScaledVector(delta,u).distanceTo(center)>r/1.14)
      previous=b
    }
    near(previous.z,1.2+r)
  }
})
test('Sloped shell uses design offsets, colors and common endpoints',()=>{
  const parts=expandRow(shell)
  assert.equal(parts.length,18)
  const front=parts.find(p=>p.label==="depan"),len=physicalSize(front)[2]
  near(world(front,[0,0,len/2]).z,1.05)
  near(world(front,[0,0,len/2]).y,.77)
  near(world(front,[0,0,-len/2]).y,1.27)
  near(world(front,[0,0,-len/2]).z,.20)
  assert.equal(front.color,shell.c)
  assert.equal(parts.at(-1).color,shell.trim)
  near(parts.at(-1).pos[2],-.29)
})
test('Grouped profiles are bounded and consistent in streaming and final parse',()=>{
  const text=JSON.stringify({title:'GT',totalParts:58,parts:[arch,rim,shell]})
  const stream=[]
  const append=tracker(e=>{if(e.part)stream.push(e.part)})
  for(let i=0;i<text.length;i+=11)append(text.slice(i,i+11))
  assert.deepEqual(stream,parseModelReply(text).parts)
  assert.equal(stream.length,58)
  for(const bad of [{...rim,spokes:[100,.5,.02]},{...shell,mirror:'x'},{...arch,archFill:[.4,.28,.5]},{...arch,curve:[]}])
    assert.deepEqual(expandRow(bad),[])
  assert.throws(()=>recipe(expandRow,17)(shell))
})
test('Skill reaches ordinary generations without local example coordinates or deployment instructions',()=>{
  for(const prompt of ['rumah','motor','mobil balap','kapal'])for(const quality of ['Cepat','Detail','Ultra']){
    const system=taskMessages(prompt,{quality})[0].content
    assert.match(system,/Tentukan titik sambung sekali/)
    assert.doesNotMatch(system,/Aruna|1,425|KELONTONG|npm test|sumber-rakit/)
    assert.equal(system.includes('archFill'),prompt==='mobil balap')
  }
})
test('GLM is allowlisted through enhancement and assembly with explicit thinking settings',async()=>{
  const calls=[]
  const handler=createGenerateHandler({env:{KELONTONG_API_KEY:'test'},fetchImpl:async(_,opts)=>{
    const body=JSON.parse(opts.body)
    calls.push(body)
    const reply=calls.length===1?{detail:'Bentuk coupe rendah dengan kaca miring dan garis kap melandai.'}:{parts:[rim]}
    return Response.json({choices:[{message:{content:JSON.stringify(reply)}}]})
  }})
  const res={setHeader(){},end(body){this.body=JSON.parse(body)}}
  const send=model=>handler({method:'POST',body:{model,prompt:'mobil sport',quality:'Ultra',effort:'high',enhance:true}},res)
  await send(GLM_MODEL)
  assert.equal(res.body.model,GLM_MODEL)
  assert.equal(res.body.parts.length,14)
  assert.equal(calls.length,2)
  assert.ok(calls.every(c=>c.model===GLM_MODEL))
  assert.equal(calls[0].reasoning_effort,'low')
  assert.ok(calls.every(c=>c.thinking?.type !== 'disabled'))
  assert.equal(calls[1].reasoning_effort,'high')
  assert.equal(calls[1].max_tokens,131072)
  await send(DEEPSEEK_MODEL)
  assert.equal(calls[3].model,DEEPSEEK_MODEL)
  assert.equal(calls[3].max_tokens,32768)
  await send('__proto__')
  assert.equal(res.statusCode,400)
  assert.equal(calls.length,4)
})
test('GLM draft resumes on GLM and comparison never spends on a retry',async t=>{
  const models=[]
  t.mock.method(globalThis,'fetch',async(_,opts)=>{
    models.push(JSON.parse(opts.body).model)
    return Response.json({code:'invalid_model',error:'test'},{status:502})
  })
  await assert.rejects(build({brief:'mobil',resume:{aiModel:GLM_MODEL,parts:expandRow(rim)},aiModel:DEEPSEEK_MODEL,
    quality:'Ultra',signal:new AbortController().signal,report(){},preview(){},singleAttempt:true}))
  assert.deepEqual(models,[GLM_MODEL])
})