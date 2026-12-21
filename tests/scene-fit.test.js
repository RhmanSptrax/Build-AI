import test from 'node:test'
import assert from 'node:assert/strict'
import { DirectionalLight, Mesh, PerspectiveCamera, Raycaster, Vector3, Matrix4 } from 'three'
import { configureSun, instanceBatch, positionPart, updateDepth } from '../src/scene-fit.js'
import { autoUvGeometry, diyGeometry } from '../src/diy.js'
import { guideFor } from '../lib/design-guide.js'

test('One Euler convention and valid picking bounds across map playback',()=>{
  const parts=[
    {id:1,pos:[0,.5,0],scale:[1,1,1],rot:[0,0,0]},
    {id:42,pos:[42,1,-2],scale:[2,.5,1],rot:[23,62,-41]},
  ]
  const proto=new Mesh(diyGeometry('Cube'))
  const group=instanceBatch(proto,parts)
  const actual=new Matrix4()
  group.getMatrixAt(1,actual)
  const expected=positionPart(new Mesh(proto.geometry),parts[1]).matrix
  assert.ok(actual.elements.every((v,i)=>Math.abs(expected.elements[i]-v)<1e-5))
  const ray=new Raycaster(new Vector3(42,1,3),new Vector3(0,0,-1))
  group.count=1
  assert.equal(ray.intersectObject(group).length,0)
  group.count=2
  assert.equal(group.userData.ids[ray.intersectObject(group)[0].instanceId],42)
})
test('Depth and shadow camera fit the actual scene at different scales',()=>{
  const origin=new Vector3(2,1,-5)
  const camera=new PerspectiveCamera()
  const light=new DirectionalLight()
  for(const r of [.05,1,130]){
    configureSun(light,origin,r)
    const d=light.position.distanceTo(origin)
    assert.ok(light.shadow.camera.near<d-r && light.shadow.camera.far>d+r)
    assert.ok(light.shadow.needsUpdate)
    for(const z of [.2,4,20]){
      camera.position.copy(origin)
      camera.position.z+=r*z
      updateDepth(camera,origin,r)
      assert.ok(camera.near>0 && camera.near<r*z)
      assert.ok(camera.far>(z+1)*r)
    }
  }
})
test('Auto tiling on curved, nonuniformly scaled faces retains a single projection and original normals',()=>{
  const original=diyGeometry('Sphere')
  const initial=original.attributes.uv.array.slice()
  const scale=[2,.15,1.5]
  const g=autoUvGeometry(original,scale,2)
  const {position,uv,normal}=g.attributes
  assert.equal(position.count,normal.count)
  assert.equal(original.userData.privateUV,undefined)
  assert.deepEqual(original.attributes.uv.array,initial)
  for(let i=0;i<position.count;i+=3){
    const face=[0,1,2].map(k=>new Vector3().fromBufferAttribute(position,i+k).multiply(new Vector3(...scale)))
    const planes=[['z','y'],['x','z'],['x','y']]
    assert.ok(planes.some(([a,b])=>face.every((v,k)=>
      Math.abs(uv.getX(i+k)-v[a]*2)<1e-5 && Math.abs(uv.getY(i+k)-v[b]*2)<1e-5)))
  }
})
test('Generation, review and revision use the short transform rules without development docs',()=>{
  for (const options of [{mode:'Detail',remaining:300},{review:true},{revise:true}]){
    const guide=guideFor(options)
    assert.match(guide,/rotasi Euler XYZ/)
    assert.doesNotMatch(guide,/WebGLRenderer|import |node_modules|CloudAI-X/)
  }
})
