import test from 'node:test'
import assert from 'node:assert/strict'
import { parseModelReply, validateParts } from '../lib/build-core.js'
import { tracker } from '../lib/live.js'
import { DEFAULT_MODEL } from '../lib/model.js'
import { cleanJob, taskMessages, taskOptions } from '../lib/tasks.js'
import { measuredPlan } from '../lib/planner.js'
import { alignPairs, audit, corrected, fitVehicle } from '../src/geometry.js'
import { build } from '../src/pipeline.js'

test('Legacy inputs and three reasoning levels for all three quality levels', () => {
  for (const [quality, auto] of Object.entries({ Cepat: 'low', Detail: 'low', Ultra: 'high' })) {
    for (const effort of ['auto', 'none', 'low', 'high', 'max']) {
      const job = cleanJob({ quality, effort })
      assert.equal(job.effort, effort==='auto' ? auto : effort)
      const system = taskMessages('mobil merah', job)[0].content
      assert.doesNotMatch(system, /"car"/)
      assert.match(system, /FOKUS MODEL UTAMA/)
    }
    for (const brief of ['mobil F1', 'mobil polisi', 'mobil 10 bagian', 'mobil balap'])
      assert.doesNotMatch(taskMessages(brief, { quality })[0].content, /"car"/)
  }
})

test('Plan derives contact planes and excludes invalid or unbounded groups', () => {
  const data = { size: [4, 3, 6], groups: [
    ['Roof', [0, 2.5, 0], [4, 1, 6], 'Wall'],
    ['Bad', [0, 100, 0], [1, 1, 1]],
  ] }
  const plan = JSON.parse(measuredPlan(JSON.stringify(data)))
  assert.equal(plan.groups.length, 1)
  assert.deepEqual(plan.groups[0].min, [-2, 2, -3])
  assert.deepEqual(plan.groups[0].max, [2, 3, 3])
  assert.equal(measuredPlan('{"size":'), null)
})

function streamed(rows) {
  const text = JSON.stringify({ parts: rows })
  const live = []
  const push = tracker(e => { if (e.part) live.push(e.part) })
  for (const chunk of text.match(/.{1,7}/g)) push(chunk)
  const parts = parseModelReply(text).parts
  assert.deepEqual(parts, live)
  return parts
}

test('Attachment uses the correct support, sign and rotated physical width', () => {
  const p = streamed([
    ['group', 'wall'], [1, 'Wall', 0, 1, 0, 2, 2, 1, 1],
    [1, 'Remote', 10, 4, 0, 2, 8, 1, 1], ['end'],
    ['attach', 'wall', '+y', .01, [19, 'Top', 0, 0, 0, .4, 2, 1, 1, [0, 0, 90]]],
    ['attach', 0, '-x', .02, [1, 'Left', 0, 2.2, 0, .2, .2, .2, 1]],
  ])
  assert.equal(p[2].pos[1], 2.19)
  assert.equal(p[3].pos[0], -1.08)
  assert.deepEqual(audit(p), [])
})

test('Template commands build nothing; unknown commands build nothing', () => {
  assert.throws(() => parseModelReply('{"parts":[["car",{"paint":7}]]}'))
  assert.throws(() => parseModelReply('{"parts":[["house",{"floors":2}]]}'))
  assert.throws(() => parseModelReply('{"parts":[["boat",{}]]}'))
})

test('Small placement errors are repaired without breaking locks or symmetry', () => {
  const parts = validateParts(['kiri', 'kanan'].map((name, i) => ({
    diy: 'Cube', label: 'Lampu ' + name, pos: [i ? 1.06 : -1, .5, 0],
  })))
  const aligned = alignPairs(parts, 'mobil')
  assert.deepEqual(aligned.map(p => p.pos[0]), [-1.03, 1.03])
  assert.equal(corrected(aligned, [{ id: 2, pos: [1.2, .5, 0] }]), aligned)
  assert.equal(alignPairs(parts, 'asimetris'), parts)
  parts[0].locked = true
  assert.equal(alignPairs(parts, 'mobil'), parts)
})

test('Reviews retry numeric scoped corrections while preserving overall dimensions', async (t) => {
  const parts = validateParts([0, 2, 4].map((x) => ({ diy: 'Cube', scale:[1,x?1:2,1],pos: [x,1,0] })))
  let reviews
  t.mock.method(globalThis, 'fetch', async (_, request) => {
    if (!JSON.parse(request.body).review) return Response.json({ parts })
    reviews++
    return Response.json({kodeGambar:"1000",teratasi:true,temuan:["Tampak depan"],scores:Array(8).fill(90),changes: reviews>2?[]:[{ id: reviews + 1, pos: [reviews * 2, .5, 0], alasan: "Turunkan 0.5 meter." }], usage: { output: 10 } })
  })
  t.mock.method(Math,"random",()=>0)
  const original = globalThis.document
  t.after(() => { if (original) globalThis.document = original; else delete globalThis.document })
  globalThis.document = { createElement: () => ({
    getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8Array(w*h*4) }), putImageData() {} }),
    toDataURL: () => 'data:image/jpeg;base64,/9j/test',
  }) }
  for (const [quality, expected] of Object.entries({ Cepat: 3, Detail: 3, Ultra: 3 })) {
    reviews = 0
    const { result } = await build({autoReview:true, brief: 'uji', quality, report() {}, preview() {}, signal: new AbortController().signal })
    assert.equal(reviews, expected)
    assert.equal(audit(result.parts).length, 3 - expected)
    assert.equal(result.followupUsage.output, 10)
  }
})

test('Vehicle repair uses the current AI dimensions and preserves attached modules and locks', () => {
  for (const x of [.73, 1.1]) {
    const parts = validateParts([
      { diy: 'Cube', label: 'Body', pos: [0, .5, 0], scale: [2 * x, .5, 3] },
      { diy: 'Cube', label: 'Side', pos: [x, .2, 0], scale: [.25, .4, .3] },
      { diy: 'Cube', label: 'Side', pos: [3 * x, .2, 0], scale: [.25, .4, .3] },
      { diy: 'Cube', label: 'Trim', pos: [x + .13, .62, 1], scale: [.1, .1, .1] },
    ])
    const fixed = fitVehicle(parts, 'mobil')
    assert.deepEqual(fixed[2].pos, [-x, .2, 0])
    assert.ok(fixed[3].pos[0] < x + .05)
    assert.deepEqual(audit(fixed), [])
    assert.equal(fixed.length, parts.length)
    assert.equal(fitVehicle(fixed, 'mobil'), fixed)
    assert.equal(fitVehicle(parts, 'mobil terpisah'), parts)
    parts[2].locked = true
    assert.equal(fitVehicle(parts, 'mobil')[2], parts[2])
  }
})

test('DeepSeek is retained for reference, assembly and visual review', async t => {
  const calls = []
  t.mock.method(globalThis,'fetch',async (_,request) => {
    const job = JSON.parse(request.body)
    calls.push(job)
    return Response.json(job.describe ? {description:'Perahu'} :
      job.review ? {changes:[]} : {parts:[{diy:'Cube'}],model:job.model})
  })
  const original = globalThis.document
  t.after(() => { if (original) globalThis.document = original; else delete globalThis.document })
  globalThis.document = {createElement:()=>({
    getContext:()=>({createImageData:(w,h)=>({data:new Uint8Array(w*h*4)}),putImageData(){}}),
    toDataURL:()=> 'data:image/jpeg;base64,/9j/test'
  })}
  const {result} = await build({autoReview:true,brief:'uji',quality:'Detail',effort:'high',
    report(){},preview(){},image:'data:image/jpeg;base64,/9j/test',signal:new AbortController().signal})
  assert.equal(result.aiModel,DEFAULT_MODEL)
  assert.equal(calls.length,4)
  assert.equal(calls[3].compact,true)
  for (const job of calls) {
    assert.equal(job.model,DEFAULT_MODEL)
    assert.equal(taskOptions(job.model,cleanJob(job)).reasoning_effort, job.describe ? 'low' : 'high')
  }
})

test('Retry after a streamed design reuses it without another refinement', async t => {
  const detail = 'Sambungkan ujung lambung ke geladak melengkung.'
  const calls = []
  t.mock.method(globalThis,'fetch',async (_,req)=>{
    const body = JSON.parse(req.body)
    calls.push(body)
    if (calls.length === 1) return new Response([
      {type:'enhanced',enhancement:{state:'ready',detail}},
      {type:'error',code:'invalid_model',error:'invalid'}
    ].map(e=>JSON.stringify(e)).join('\n')+'\n',{headers:{'content-type':'application/x-ndjson'}})
    return Response.json({parts:[{diy:'Cube'}]})
  })
  const {result} = await build({brief:'kapal',quality:'Detail',effort:'low',reviewEnabled:false,
    report(){},preview(){},signal:new AbortController().signal})
  assert.equal(calls[0].enhance,true)
  assert.equal(calls[1].enhance,false)
  assert.equal(calls[1].design,detail)
  assert.equal(result.enhancement.detail,detail)
  assert.equal(result.brief,'kapal')
})

test('Old drafts resume on DeepSeek with a supported reasoning setting', async t => {
  const sent = []
  t.mock.method(globalThis,'fetch',async (_,request) => {
    sent.push(JSON.parse(request.body))
    return Response.json({parts:[{diy:'Cube',pos:[0,1.5,0]}],model:DEFAULT_MODEL})
  })
  const resume = {aiModel:'gpt-6-luna',effort:'xhigh',quality:'Detail',parts:validateParts([{diy:'Cube'}])}
  const {result} = await build({brief:'uji',quality:resume.quality,resume,reviewEnabled:false,
    signal:new AbortController().signal,report(){},preview(){}})
  assert.equal(sent.length,1)
  assert.equal(sent[0].model,DEFAULT_MODEL)
  assert.equal(sent[0].effort,cleanJob({quality:'Detail'}).effort)
  assert.equal(result.parts.length,2)
  assert.equal(result.aiModel,DEFAULT_MODEL)
})

test('One generation, eight views, visual-only patches need a better confirmed re-render',async t=>{
  const original=globalThis.document
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document})
  t.mock.method(Math,"random",()=>0)
  const frames=[]
  globalThis.document={createElement:()=>({
    getContext:()=>({createImageData:(w,h)=>({data:new Uint8Array(w*h*4)}),putImageData(_,x,y){frames.push([x,y])}}),
    toDataURL:()=> 'data:image/jpeg;base64,/9j/test'
  })}
  const parts=parseModelReply(JSON.stringify({parts:[
    {d:'Cube',key:'body',size:[2,1,1],p:[0,.5,0]},
    {d:'Cube',size:[.3,.3,.05],join:['body','+z','z',.1,0]}
  ]})).parts
  let calls,reviews,score,confirmed
  t.mock.method(globalThis,'fetch',async(_,req)=>{
    const job=JSON.parse(req.body)
    if(!job.review){calls++;return Response.json({parts})}
    reviews++
    assert.deepEqual(job.validator.boleh_ubah,[])
    if(reviews===1)return Response.json({kodeGambar:"1000",temuan:["Tampak depan"],scores:Array(8).fill(72),changes:[{id:2,sudut:1,uv:[0,0],alasan:'Geser 0.1 m ke tengah.'}]})
    assert.equal(job.validator.verifikasi[0].id,2)
    assert.equal(job.base[1].pos[0],0)
    if(!score)throw Error('provider failed')
    return Response.json({kodeGambar:"1000",temuan:["Tampak depan"],scores:Array(8).fill(score),teratasi:confirmed,changes:[]})
  })
  for(const [n,ok,x,expectedReviews] of [[86,true,0,2],[70,true,0,3],[86,false,0,2],[0,false,.1,2]]){
    calls=reviews=frames.length=0
    score=n;confirmed=ok
    const {result}=await build({autoReview:true,brief:'panel',quality:'Detail',report(){},preview(){},signal:new AbortController().signal})
    assert.equal(calls,1)
    assert.equal(reviews,expectedReviews)
    assert.equal(new Set(frames.map(v=>v.join())).size,8)
    assert.equal(result.parts[1].pos[0],x)
  }
})
