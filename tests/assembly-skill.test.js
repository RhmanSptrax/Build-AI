import test from 'node:test'
import assert from 'node:assert/strict'
import {taskMessages} from '../lib/tasks.js'
import {orientation,assemblySkill,worldDirection} from '../lib/assembly-skill.js'
import {diyGeometry} from '../src/diy.js'
import {validateParts} from '../lib/build-core.js'

test('Direction rules reach the provider and reviewer with actual world axes',()=>{
  const base=validateParts([{diy:'Wedge',rot:[0,-90,0]}])
  const [gen]=taskMessages('kap mobil',{quality:'Detail'})
  assert.ok(gen.content.includes(assemblySkill))
  for(const job of [{},{revise:true,base},{target:1,base},{review:true,base,validator:{}}]){
    const [system,user]=taskMessages('kap mobil',job)
    assert.ok(system.content.includes(orientation))
    if(job.review)assert.ok(JSON.stringify(user.content).replaceAll('\\','').includes('"arah":["turun",0,0,1]'))
  }
})
test('Slope sign agrees with high edge of each actual DIY mesh',()=>{
  for(const diy of ['Wedge','Corner wedge','Quarter prism']){
    const p=diyGeometry(diy).attributes.position
    const top=Array.from({length:p.count},(_,i)=>i).filter(i=>p.getY(i)>0)
    const high=Math.sign(top.reduce((a,i)=>a+p.getX(i),0))
    assert.equal(worldDirection({diy,rot:[0,0,0]})[1],-high)
    assert.deepEqual(worldDirection({diy,rot:[0,90*high,0]}),['turun',0,0,1])
  }
})
