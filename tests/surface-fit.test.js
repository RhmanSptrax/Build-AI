import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Vector3, MathUtils, Matrix4, Quaternion, Raycaster, Mesh, MeshBasicMaterial, DoubleSide } from 'three'
import { parseModelReply } from '../lib/build-core.js'
import { physicalSize } from '../lib/recipe.js'
import { reviseParts } from '../lib/edits.js'
import { diyGeometry } from '../src/diy.js'
import { attachedDetails, fitPanels, inspection, looseParts, audit } from '../src/geometry.js'
import { measuredBox } from '../src/surface-bounds.js'
const parse = (...parts) => parseModelReply(JSON.stringify({ parts })).parts
const base = { d:'Cube', l:'Bodi', p:[0,.5,0], size:[2,1,2] }
const trim = { d:'Square board', l:'Lis', p:[.845,1.02,0], size:[.4,.04,.2], r:[0,0,4] }
const near = (a,b) => assert.ok(Math.abs(a-b)<.00001, a+' vs '+b)

test('Trim sits flush within the edge even on a rotated parent',()=>{
  for (const y of [0,30,87]) {
    const p = parse({...base,r:[0,y,0]}, {...trim,
      p:new Vector3(...trim.p).applyAxisAngle(new Vector3(0,1,0),MathUtils.degToRad(y)).toArray(),r:[0,y,4]})
    const fixed = fitPanels(p,'Ultra')
    const local = new Vector3(...fixed[1].pos).applyAxisAngle(new Vector3(0,1,0),-MathUtils.degToRad(y))
    near(local.x + physicalSize(fixed[1])[0]/2, 1)
    near(local.y,1.018)
    near(fixed[1].rot[2],0)
    assert.deepEqual(inspection(fixed),[])
    assert.deepEqual(fitPanels(fixed,'Ultra'),fixed)
    p[1].locked=true
    assert.deepEqual(fitPanels(p,'Ultra'),p)
  }
})
test('An inclined profile cannot support an object in its empty half',()=>{
  const parts=parse({...base,d:'Wedge'}, {d:'Cube',size:[.12,.12,.12],p:[.7,.8,0]})
  assert.deepEqual(looseParts(parts),[parts[1]])
  assert.ok(audit(parts).some(i=>i.id===2))
})
test('Holes and cylindrical corners are not solid mounts',()=>{
  for(const [d,x,z] of [['Tube',0,0],['Cylinder',.85,.85],['Square frame',0,0]]){
    const parts=parse({...base,d}, {d:'Cube',size:[.1,.1,.1],p:[x,.6,z]})
    assert.deepEqual(looseParts(parts),[parts[1]],d)
  }
})
test('An air gap of 8 cm no longer counts as ground support',()=>{
  const parts=parse(base,{d:'Cube',p:[0,1.58,0],size:[1,1,1]})
  assert.equal(audit(parts)[0].id,2)
})
test('Tilted wedge uses its actual vertex bounds for ground clearance',()=>{
  const [p]=parse({...base,d:'Wedge',r:[0,0,-135]})
  const m=new Matrix4().compose(new Vector3(...p.pos),
    new Quaternion().setFromEuler(new Euler(0,0,-3*Math.PI/4)),new Vector3(...p.scale))
  const g=diyGeometry(p.diy)
  const actual=measuredBox(p,g,m)
  assert.ok(actual.min.y>g.boundingBox.clone().applyMatrix4(m).min.y+.5)
})
test('Extra details must attach to the original geometry and stay within its envelope',()=>{
  const body=parse(base)
  const additions=parse({...trim,p:[0,1.02,0],r:[0,0,0]},
    {d:'Cube',l:'Tidak tersambung',p:[4,.1,0],size:[.2,.2,.2]},
    {d:'Cube',l:'Tertanam',p:[0,.5,0],size:[.23,.23,.23]},
    {d:'Cube',l:'Lepas',p:[.5,1.23,.5],size:[.08,.05,.08]},
    {d:'Cube',l:'Keluar batas',p:[0,1.24,0],size:[.25,.5,.25]})
  const merged=attachedDetails(body,additions,'Detail','mobil')
  assert.equal(merged[0],body[0])
  assert.deepEqual(merged.map(p=>p.label),['Bodi','Lis'])
  assert.equal(merged[1].id,2)
})
test('Rotated interior partitions must fit as a whole, even when centered',()=>{
  const house=parse(base)
  const add=parse({d:'Cube',l:'Sekat',size:[.1,.5,3],p:[0,.25,0],r:[0,45,0]})
  assert.throws(()=>reviseParts(house,{add,changes:[]},'tambah sekat'),/keluar/)
})
test('Previously open cut surfaces take real ray hits',()=>{
  const material = new MeshBasicMaterial({side:DoubleSide})
  for (const name of ['Semi tube','Quarter disc']){
    const mesh = new Mesh(diyGeometry(name),material)
    const hit=new Raycaster(new Vector3(0,0,-1),new Vector3(0,0,1)).intersectObject(mesh)[0]
    near(hit.point.z,mesh.geometry.boundingBox.min.z)
  }
})
test('Rotations keep periodicity instead of clamping to one turn',()=>{
  assert.deepEqual(parse({...base,r:[450,-380,0]})[0].rot,[90,-20,0])
})
test('A transverse accent on a shallow slope has a contact face, deep penetration still warns',()=>{
  const r = -Math.atan2(.05,.46)
  const lid={d:'Wedge',l:'Bagasi',size:[.46,.05,.88],r:[0,90,0],p:[-.44,.942,-1.66]}
  const stripe={d:'Cube',l:'Lis bagasi',size:[1,.05,.41],r:[MathUtils.radToDeg(r),0,0],
    p:[0,.942+.023*Math.cos(r),-1.66+.023*Math.sin(r)]}
  const overlap = p => audit(parse(lid,p)).some(i=>i.other)
  assert.equal(overlap(stripe),false)
  assert.equal(overlap({...stripe,p:[0,.942,-1.66]}),true)
})
