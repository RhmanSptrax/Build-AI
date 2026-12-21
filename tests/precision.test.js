import { fitDeck } from '../src/panel-fit.js'
import { orientProfiles, formulaProfiles, orientAxles } from '../src/glazing.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Vector3, MathUtils } from 'three'
import { parseModelReply } from '../lib/build-core.js'
import { physicalSize } from '../lib/recipe.js'
import { tracker } from '../lib/live.js'
import { fitPanels, inspection, looseParts, alignPairs, corrected } from '../src/geometry.js'

const parse = (...parts) => parseModelReply(JSON.stringify({parts})).parts
const near = (a,b) => assert.ok(Math.abs(a-b) < .00001, a+' vs '+b)
const point = (p,x,y,z) => new Vector3(x,y,z)
  .applyEuler(new Euler(...p.rot.map(MathUtils.degToRad))).add(new Vector3(...p.pos))

test('An inclined support sets the normal and inset even with nonuniform scale', () => {
  const rows = [
    { d:'Wedge', key:'slope', size:[2,1,1], p:[0,.5,0] },
    { d:'Square board', l:'Panel kiri', p:[-.2,0,0], size:[.2,.05,.2], mount:['slope','+y','y',.002], mirror:'x' }
  ]
  const parts = parse(...rows)
  const live = []
  const push = tracker(e => { if (e.part) live.push(e.part) })
  for (const c of JSON.stringify({parts:rows})) push(c)
  assert.deepEqual(live, parts)
  const [,a,b] = parts
  near(point(a,0,-.023,0).distanceTo(new Vector3(-.2,.6,0)),0)
  near(a.rot[2],-MathUtils.radToDeg(Math.atan(.5)))
  near(b.rot[2],-a.rot[2])
  near(b.pos[0],-a.pos[0])
  assert.equal(b.label,'Panel kanan')
})

test('No stale mount target between builds or invented face across a hole', () => {
  const child = {d:'Cube',p:[0,0,0],size:[.2,.2,.2],mount:['a','+y','y']}
  assert.equal(parse({d:'Cube',key:'a'},child).length,2)
  assert.equal(parse({d:'Cube'},child).length,1)
  assert.equal(parse({d:'Tube',key:'a'},child).length,1)
})

test('Rod ends and cubic S profile preserve measured endpoints and miter joints', () => {
  const [rod,...strip] = parse(
    {d:'Cylinder',ends:[[-1,.2,2],[2,2,1]],size:[.1,1,.1]},
    {d:'Square board',curve:[[0,1,0],[1,2,0],[2,0,0],[3,1,0]],segments:12,size:[1,.05,1]}
  )
  const half = physicalSize(rod)[1]/2
  near(point(rod,0,-half,0).distanceTo(new Vector3(-1,.2,2)),0)
  near(point(rod,0,half,0).distanceTo(new Vector3(2,2,1)),0)
  assert.equal(strip.length,12)
  for (let i=1;i<strip.length;i++) {
    const a=strip[i-1], b=strip[i]
    near(Math.min(...[-.025,.025].map(y => point(a,physicalSize(a)[0]/2,y,0)
      .distanceTo(point(b,-physicalSize(b)[0]/2,y,0)))),0)
  }
})

const desk = () => parse(
  {d:'Cube',l:'Kaki',p:[-.7,.4,0],size:[.15,.8,.5],mirror:'x'},
  {d:'Cube',l:'Meja',p:[0,.92,0],size:[2,.2,.9]},
  {d:'Cube',l:'Kotak',p:[0,1.17,0],size:[.3,.3,.3]}
)
for (const quality of ['Cepat','Detail','Ultra']) {
  test(quality+' closes a hidden 20 mm gap without moving the load relative to the top', () => {
    const p = desk()
    assert.equal(looseParts(p).length,2)
    assert.equal(inspection(p).length,2)
    const out = fitPanels(p,quality)
    near(out[2].pos[1],.9)
    near(out[3].pos[1],1.15)
    assert.equal(looseParts(out).length,0)
    assert.deepEqual(fitPanels(out,quality),out)
    assert.deepEqual(fitPanels(p,quality,'kotak melayang'),p)
    p[3].locked = true
    assert.deepEqual(fitPanels(p,quality),p)
  })
}

test('Small mirrored angular drift is corrected and protected against one-sided review', () => {
  const p = parse(
    {d:'Cube',l:'Kaki kiri',p:[-1,.4,0],r:[0,23,0]},
    {d:'Cube',l:'Kaki kanan',p:[1,.4,0],r:[0,-25,0]}
  )
  const out = alignPairs(p,'meja')
  near(out[1].rot[1],-23)
  assert.equal(corrected(out,[{id:2,rot:[0,15,0]}]),out)
  assert.equal(alignPairs(p,'asimetris'),p)
})

test('Two rotated blocks close along the common face normal even when world boxes overlap', () => {
  const h = Math.sqrt(.5)
  const p = parse(
    {d:'Cube',p:[0,h,0],r:[0,0,45],size:[1,1,1]},
    {d:'Cube',p:[1.02*h,2.02*h,0],r:[0,0,45],size:[1,1,1]}
  )
  const out = fitPanels(p,'Cepat')
  near(out[1].pos[0],h)
  near(out[1].pos[1],2*h)
  assert.deepEqual(out[1].rot,p[1].rot)
  assert.equal(inspection(out).length,0)
})

test('A misplaced longitudinal wedge follows the actual roof and body, leaving correct profiles alone', () => {
  const rows = parse(
    {d:'Cube',l:'Bodi',p:[0,.35,0],size:[2,.5,4]},
    {d:'Cube',l:'Atap',p:[0,1.25,0],size:[1.7,.1,1]},
    {d:'Cube',l:'Kaca samping kiri',p:[-.85,.9,0],size:[.06,.6,1],mirror:'x'},
    {d:'Wedge',l:'Kaca depan',p:[0,.9,.8],size:[.6,.6,1.7],r:[-30,0,0]},
    {d:'Wedge',l:'Kap depan',p:[0,.6,1.55],size:[.9,.2,2],r:[-10,0,0]}
  )
  const fixed = orientProfiles(rows,'mobil')
  const pane = fixed[4], half = physicalSize(pane)[2]/2
  near(point(pane,0,0,-half).distanceTo(new Vector3(0,1.2,.5)),0)
  near(point(pane,0,0,half).distanceTo(new Vector3(0,.6,1.1)),0)
  assert.deepEqual(fixed[5].rot,[0,-90,0])
  assert.equal(orientProfiles(fixed,'mobil'),fixed)
  assert.equal(orientProfiles(rows,'mobil terpisah'),rows)
  assert.equal(orientProfiles(rows,'meja'),rows)
})

test('Wheel arches clear the tire only when radius and center really fit', () => {
  const parts = parse(
    {d:'Cube',l:'Bodi',p:[0,.3,0],size:[2,.6,4]},
    {d:'Cylinder',l:'Roda',p:[1,.35,1],size:[.7,.24,.7],r:[0,0,90]},
    {d:'Thin Hollow Cylinder',l:'Lengkung roda',p:[1,.5,1],size:[.78,.14,.78],r:[0,0,90]}
  )
  const out = orientProfiles(parts,'mobil')
  assert.equal(out[2].diy,'Thin Arch')
  assert.equal(inspection(out).length,0)
  out[2].pos[1] -= .12
  assert.ok(inspection(out).some(w => w.id === 3 && w.other === 2))
})

test('An underbody cover seats below the measured sump and respects ground clearance', () => {
  const parts = parse(
    {d:'Cube',l:'Bak engkol',p:[0,.42,-.12],size:[.38,.22,.52]},
    {d:'Cube',l:'Bak oli',p:[0,.28,-.12],size:[.3,.1,.34]},
    {d:'Cube',l:'Belly pan',p:[0,.36,-.02],size:[.36,.1,.48]}
  )
  const out = fitPanels(parts,'Ultra','motor')
  near(out[2].pos[1],.183)
  assert.ok(!inspection(out).some(w=>w.other))
  parts[2].locked = true
  assert.deepEqual(fitPanels(parts,'Ultra','motor')[2],parts[2])
})

test('Mirrored triangular ornaments seat against the sloped faces, not the empty box corners', () => {
  const parts = parse(
    {d:'Cube',l:'Alas',p:[0,.34,0],size:[.72,.68,.13]},
    {d:'Corner wedge',l:'Ornamen kiri',p:[-.36,.76,0],size:[.22,.18,.11],mirror:'x'},
    {d:'Wedge',l:'Ujung kiri',p:[-.54,.83,0],size:[.18,.12,.1],r:[0,0,14],mirror:'x'}
  )
  const out = fitPanels(parts,'Cepat')
  assert.ok(out[3].pos[0] > -.43 && out[3].pos[0] < -.4)
  near(out[3].pos[0],-out[4].pos[0])
  assert.deepEqual(fitPanels(out,'Cepat'),out)
  parts[3].locked = true
  assert.deepEqual(fitPanels(parts,'Cepat'),parts)
})

test('A shallow miter strip retains every angle through all fit passes and review', () => {
  const parts = parse({d:'Square board',l:'Kulit',size:[1,.05,1.5],
    curve:[[-2,1,0],[0,1.2,0],[2,1,0]],segments:12})
  for (const mode of ['Cepat','Detail','Ultra']) {
    const out = fitPanels(parts,mode)
    assert.deepEqual(out,parts)
    for (let i=0;i<6;i++) near(out[i].rot[2],-out[11-i].rot[2])
    assert.equal(corrected(out,[{id:3,rot:out[1].rot}]),out)
  }
})

test('A thin box preserves physical dimensions and world orientation on every axis', () => {
  for (let i=0;i<3;i++) {
    const size = [1,.8,.7], r = [25,13,-32]
    size[i] = .012
    const [p] = parse({d:'Cube',p:[0,0,0],size,r})
    assert.equal(p.diy,'Square board')
    const expected = new Vector3().setComponent(i,.006).applyEuler(new Euler(...r.map(MathUtils.degToRad)))
    near(point(p,0,physicalSize(p)[1]/2,0).distanceTo(expected),0)
    assert.deepEqual(physicalSize(p).sort(),size.sort())
  }
  assert.equal(parse({d:'Cube',s:[1,.05,1]})[0].diy,'Cube')
})

test('Measured sections join at design widths and stream as identical catalog pieces', () => {
  const row = {d:'Cube',p:[0,.15,0],outline:[[-2,1],[-1,1.5],[.25,1.5],[1.25,1],[2,0]],size:[1,.3,1]}
  const parts = parse(row)
  assert.equal(parts.length,9)
  assert.deepEqual(inspection(parts),[])
  const live = []
  const push = tracker(e => {if(e.part) live.push(e.part)})
  for (const ch of JSON.stringify({parts:[row]})) push(ch)
  assert.deepEqual(live,parts)
  const end = parts.at(-1)
  near(point(end,.375,-.25,0).distanceTo(new Vector3(0,.15,2)),0)
  near(point(end,-.375,.25,0).distanceTo(new Vector3(.5,.15,1.25)),0)
  assert.throws(()=>parse({...row,outline:[[0,1],[0,0]]}))
  assert.throws(()=>parse({...row,outline:[[0,1],[1,-3]]}))
})

test('An inclined support keeps its upper joint fixed and meets the floor without lowering the assembly', () => {
  const parts = parse(
    {d:'Cube',p:[0,.1,0],size:[1,.2,1]},
    {d:'Cylinder',l:'Pylon',ends:[[0,.55,0],[0,.86,-.27]],size:[.06,1,.06]},
    {d:'Square board',l:'Sayap',p:[0,.88,-.27],size:[1.1,.04,.4]}
  )
  const out = fitPanels(parts,'Ultra')
  const h = physicalSize(out[1])[1]/2
  near(point(out[1],0,h,0).distanceTo(new Vector3(0,.86,-.27)),0)
  near(point(out[1],0,-h,0).y,.199)
  assert.deepEqual(out[2],parts[2])
  assert.deepEqual(inspection(out),[])
  parts[1].locked = true
  assert.deepEqual(fitPanels(parts,'Ultra'),parts)
})

test('A centered span meets both rails and keeps its centerline', () => {
  const parts = parse(
    {d:'Cube',p:[-.57,.5,0],size:[.05,1,.6],mirror:'x'},
    {d:'Square board',p:[0,.9,0],size:[1.05,.03,.2],r:[15,0,0]}
  )
  const out = fitPanels(parts,'Ultra')
  near(physicalSize(out[2])[0],1.09)
  near(out[2].pos[0],0)
  assert.deepEqual(inspection(out),[])
})

test('A pointed deck follows both measured hull sides without inventing a hull for an incomplete model', () => {
  const p = parse(
    {d:'Square board',l:'Lambung kanan',curve:[[1,.5,-1],[.8,.5,.2],[.1,.5,1]],segments:5,
      size:[1,.08,1],mirror:'x'},
    {d:'Arrowhead',l:'Geladak depan',p:[0,.9,0],r:[90,0,0],size:[2,1.8,.1]}
  )
  const deck = fitDeck(p,'kapal')
  assert.ok(deck.length > p.length)
  assert.deepEqual(inspection(deck),[])
  assert.ok(deck.every(part=>part.diy !== 'Arrowhead'))
  assert.equal(fitDeck(p,'kapal 11 bagian'),p)
  const half = p.filter(a=>a.pos[0]>=0)
  assert.equal(fitDeck(half,'kapal'),half)
})

test('All subjects share the same slim early prompt, no subject recipes', async () => {
  const {taskMessages} = await import('../lib/tasks.js')
  const systems = ['mobil Formula 1','kapal cepat','mobil merah'].map(brief =>
    taskMessages(brief,{quality:'Ultra'})[0].content)
  assert.equal(new Set(systems).size, 1)
  assert.doesNotMatch(systems[0],/pylon|haluan|kaca depan belakang dan samping/)
})

test('Open-wheel floor clears the road and nose runs from body to front wing', () => {
  const p = parse(
    {d:'Cube',l:'Lantai dasar',p:[0,.14,0],size:[1.3,.28,3.6]},
    {d:'Cube',l:'Bodi tengah',p:[0,.4,0],size:[.9,.24,2.4]},
    {d:'Wedge',l:'Hidung depan',p:[0,.3,1.95],size:[.6,.28,1.1]},
    {d:'Cube',l:'Sayap depan',p:[0,.12,2.05],size:[1.7,.06,.55]},
    {d:'Cylinder',l:'Ban depan',p:[.78,.34,1.05],size:[.68,.28,.68],r:[0,0,90],mirror:'x'},
    {d:'Cylinder',l:'Ban belakang',p:[.82,.38,-1.25],size:[.76,.32,.76],r:[0,0,90],mirror:'x'}
  )
  const out = formulaProfiles(p,'mobil F1')
  near(out[0].pos[1]-physicalSize(out[0])[1]/2,.09)
  const [length,h] = physicalSize(out[2])
  near(point(out[2],-length/2,h/2,0).distanceTo(new Vector3(0,.52,1.2)),0)
  near(point(out[2],length/2,-h/2,0).distanceTo(new Vector3(0,.148,2.05)),0)
  assert.equal(formulaProfiles(out,'F1'),out)
  assert.equal(formulaProfiles(p,'mobil biasa'),p)
})

test('Axle orientation follows both wheel pairs and their hubs, preserving intentional layouts', () => {
  const rows = [1,-1].map(z=>({d:'Ring',l:'Roda',p:[.9,.35,z],size:[.7,.26,.7],r:[90,0,0],mirror:'x'}))
  const p = parse(...rows,{d:'Circle',l:'Hub',p:[.9,.35,1],size:[.25,.06,.25],r:[90,0,0]})
  const out = orientAxles(p,'F1')
  assert.ok(out.every(part=>part.rot[2]===90 && part.rot[0]===0))
  assert.equal(orientAxles(p,'mobil terpisah'),p)
  assert.equal(orientAxles(out,'mobil'),out)
})

test('A slender strut with a Y placeholder retains its supplied cross section', () => {
  const row={d:'Cube',l:'Tiang sayap',size:[.08,1,.12],ends:[[0,.2,0],[0,.8,.8]]}
  const [a,b] = parse(row,{...row,along:'x'})
  assert.deepEqual(physicalSize(a),[.08,1,.12])
  near(point(a,0,.5,0).distanceTo(new Vector3(0,.8,.8)),0)
  assert.deepEqual(physicalSize(b),[1,1,.12])
})
