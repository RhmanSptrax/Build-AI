import test from 'node:test'
import assert from 'node:assert/strict'
import {fitSurfaces} from '../src/surface-fit.js'
import {expandRow,validateParts} from '../lib/build-core.js'
import {worldDirection} from '../lib/assembly-skill.js'
const model=(...rows)=>validateParts(rows.flatMap(([d,l,p,size,r])=>expandRow({d,l,p,size,r})))
test('A vertical frame follows the pane normal on either side',()=>{
  for(const s of [-1,1]){
    const parts=model(['Cube','Window',[s,1,0],[.1,2,1]],['Square frame','Frame',[s*1.04,1,0],[1.2,2.2,.14],[0,0,90]])
    const fixed=fitSurfaces(parts)
    assert.deepEqual(fixed[1].rot,[0,s*90,0])
    assert.equal(fitSurfaces(fixed),fixed)
    parts[1].locked=true
    assert.equal(fitSurfaces(parts),parts)
  }
})
test('Opposite slope profiles drain away from front and rear walls',()=>{
  for(const s of [-1,1])for(const d of ['Wedge','Quarter prism','Corner wedge']){
    const parts=model(['Cube','Wall',[0,1,0],[3,2,2]],[d,'Canopy',[0,1.6,s*1.5],[1,.25,1],[0,s*(d==='Wedge'?90:-90),0]])
    const fixed=fitSurfaces(parts)
    assert.deepEqual(worldDirection(fixed[1]),['turun',0,0,s])
    assert.equal(fitSurfaces(fixed),fixed)
  }
})

import {packDiagnostics} from '../src/diagnostics.js'
import {unzipSync,strFromU8} from 'three/addons/libs/fflate.module.js'
import {parseImportedModel} from '../lib/import-model.js'
test('Diagnostic archive preserves model, JPEG bytes and measured transforms',()=>{
  const parts=model(['Cube','Wall',[0,1,0],[3,2,2]],['Wedge','Canopy',[0,1.6,1.5],[1,.25,1],[0,-90,0]])
  const files=unzipSync(packDiagnostics({parts,title:'Home',reference:'private'},
    {image:'data:image/jpeg;base64,/9j/2Q==',mode:'test'},'cek #2'))
  const info=JSON.parse(strFromU8(files['diagnostics.json']))
  assert.equal(info.note,'cek #2')
  assert.equal(info.detail[1].matrixWorld.length,16)
  assert.deepEqual(info.detail[1].arah,['turun',0,0,1])
  assert.equal(parseImportedModel(JSON.parse(strFromU8(files['model.json']))).parts.length,2)
  assert.deepEqual([...files['views.jpg']],[255,216,255,217])
})
