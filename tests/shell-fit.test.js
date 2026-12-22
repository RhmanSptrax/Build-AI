import test from 'node:test'
import assert from 'node:assert/strict'
import {parseModelReply} from '../lib/build-core.js'
import {physicalSize} from '../lib/recipe.js'
import {repairShell} from '../src/shell-fit.js'
import {buildReady, modelIssues, refineSaved} from '../src/pipeline.js'

const assemble=parts=>parseModelReply(JSON.stringify({parts})).parts
const options={brief:'rumah jepang',quality:'Ultra',signal:new AbortController().signal,report(){}}

test('Thin ridge as accidental gable support is replaced by the full ceiling',()=>{
  const parts=assemble([
    ['Cube','Dinding',0,1.5,0,8,3,6,1],
    ['Cube','Plafon',0,3.1,0,8,.2,6,1],
    ['Cube','Balok bubungan atas',0,5,0,8,.2,.2,1],
    ['gable',0,30,.3,.12,'#cd2c37']
  ])
  const before=structuredClone(parts)
  const fixed=refineSaved({parts,brief:options.brief})
  assert.deepEqual(parts,before)
  assert.deepEqual(modelIssues(fixed),[])
  assert.deepEqual(fixed.pemeriksaan.tanpa_penopang,[])
  assert.ok(physicalSize(fixed.parts.find(p=>p.label==='Atap kiri'))[2]>6)
  assert.equal(fixed.parts.filter(p=>/bubungan/i.test(p.label)).length,1)
})

test('Wedges keep their footprint with both high edges at the ridge',()=>{
  const parts=assemble([['Wedge','Atap depan',0,.5,1.5,8,1,3,1],['Wedge','Atap belakang',0,.5,-1.5,8,1,3,1,[180,0,0]]])
  const out=repairShell(parts,options.brief)
  assert.deepEqual(out.map(p=>p.rot[1]),[-90,90])
  assert.deepEqual(physicalSize(out[0]),[3,1,8])
})

test('Never publish unresolved issues or silently ignore a buried detail',async()=>{
  const parts=assemble([['Cube','Blok',0,1,0,3,2,3,1],['Cube','Panel',0,1,0,.2,.2,.2,1]])
  const bad=()=>({result:{source:'server',parts,pemeriksaan:{terkubur:[2]}}})
  assert.equal(modelIssues(bad().result).length,1)
  let attempts=0
  await assert.rejects(buildReady({...options,brief:'blok'},()=>{attempts++;return bad()}),/belum ditampilkan/)
  assert.equal(attempts,2)
  const draft={result:{source:'draft',parts}}
  assert.equal(await buildReady(options,()=>draft),draft)
})
