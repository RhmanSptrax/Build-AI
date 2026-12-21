import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Vector3, MathUtils } from 'three'
import { parseModelReply, validateParts } from '../lib/build-core.js'
import { tracker } from '../lib/live.js'
import { physicalSize } from '../lib/recipe.js'
import { fitPanels } from '../src/geometry.js'
import { panelChanges } from '../src/panel-fit.js'

const parse = (...parts) => parseModelReply(JSON.stringify({ parts })).parts
const near = (a, b, tolerance = .00001) => assert.ok(Math.abs(a - b) < tolerance, a + ' vs ' + b)
const point = (p, x, y = 0, z = 0) => new Vector3(x,y,z)
  .applyEuler(new Euler(...p.rot.map(MathUtils.degToRad))).add(new Vector3(...p.pos))

test('New meter rows, old multipliers and arbitrary 3D endpoints coexist', () => {
  const [a, b, c] = parse(
    { d: 'Square board', size: [3, .1, 1] },
    { d: 'Square board', s: [3, .1, 1] },
    { d: 'Square board', ends: [[2, 1, 0], [-1, 3, 4]], size: [1, .08, .4] },
  )
  assert.deepEqual(physicalSize(a), [3, .1, 1])
  assert.deepEqual(b.scale, [3, .1, 1])
  const half = physicalSize(c)[0] / 2
  near(point(c, -half).distanceTo(new Vector3(2,1,0)), 0)
  near(point(c, half).distanceTo(new Vector3(-1,3,4)), 0)
  assert.deepEqual(validateParts([a,b,c]), [a,b,c])
})

test('Curve shares outer miter edges across evenly spaced segments, in preview and final', () => {
  const row = { d: 'Square board', l: 'Panel', curve: [[-2,1,0],[0,3,0],[2,1,0]], segments: 8, size: [1,.08,1.5] }
  const parts = parse(row)
  const live = []
  const push = tracker(e => { if (e.part) live.push(e.part) })
  for (const c of JSON.stringify({ parts: [row] })) push(c)
  assert.deepEqual(live, parts)
  assert.equal(parts.length, 8)
  for (let i = 1; i < parts.length; i++) {
    const a = parts[i-1], b = parts[i]
    const gaps = [-.04,.04].map(y => point(a, physicalSize(a)[0]/2, y)
      .distanceTo(point(b, -physicalSize(b)[0]/2, y)))
    near(Math.min(...gaps), 0)
  }
  assert.throws(() => parse({ ...row, segments: 1e9 }))
  assert.throws(() => parse({ ...row, curve: [[0,0,0],[1,0,0],[2,0,0]] }))
})

test('Panel fitting aligns with the actual slope of a wedge, even inside its bounding box', () => {
  const angle = -Math.atan(.5) * 180 / Math.PI
  const parts = parse(
    { d: 'Wedge', p: [0,.5,0], size: [2,1,1] },
    { d: 'Square board', p: [.031,.562,0], size: [1,.08,.6], r: [0,0,angle+2] },
  )
  for (const quality of ['Cepat','Detail','Ultra']) {
    const result = fitPanels(parts, quality)
    near(result[1].rot[2], angle)
    for (const x of [-.5,.5]) {
      const p = point(result[1], x, -.04)
      near((p.y - .5 + .5 * p.x) / Math.sqrt(1.25), -.002)
    }
    assert.deepEqual(fitPanels(result, quality), result)
  }
})

test('Parallel trim snaps flush, closing the gap without shifting the far end', () => {
  const parts = parse(
    { d: 'Square board', size: [1,.1,.5], p: [0,.05,0] },
    { d: 'Square board', size: [1,.1,.5], p: [1.022,.062,0], r: [0,0,1] },
  )
  const result = fitPanels(parts, 'Ultra')
  const half = physicalSize(result[1])[0] / 2
  near(result[1].pos[0] - half, .5)
  near(result[1].pos[0] + half, 1.522)
  near(result[1].pos[1], .05)
  near(result[1].rot[2], 0)
  assert.equal(fitPanels(parts, 'Ultra', 'panel terpisah'), parts)
  parts[1].locked = true
  assert.equal(fitPanels(parts, 'Ultra'), parts)
})

test('No snap onto empty corners, unsupported edges or distant surfaces', () => {
  const parts = parse(
    { d: 'Wedge', p: [0,.5,0], size: [2,1,1] },
    { d: 'Square board', p: [.5,1.05,0], size: [.7,.08,.5] },
  )
  assert.deepEqual(panelChanges(parts,'Ultra','mount'), [])
  assert.equal(fitPanels(parts,'Ultra'), parts)
})

test('A side skin closes its internal gap without shifting the outside trim mounting plane', () => {
  const p = parse(
    { d:'Cube', l:'Bodi inti', p:[0,.5,0], size:[1.5,1,3] },
    { d:'Cube', l:'Panel pintu', p:[.84,.5,0], size:[.06,.5,1.4] },
  )
  const [core,skin] = fitPanels(p, 'Ultra')
  const t = physicalSize(skin)[0]/2
  near(skin.pos[0]-t, physicalSize(core)[0]/2)
  near(skin.pos[0]+t, .87)
})

test('Overlapping thin slats use catalog boards that fit their measured spacing', () => {
  const slats = parse(...[0,1,2].map(i => ({d:'Cube',l:'Bilah '+i,p:[0,.5+i*.02,0],size:[.5,.05,.06]})))
  const out = fitPanels(slats, 'Detail')
  assert.ok(out.every(p => p.diy === 'Square board' && physicalSize(p)[1] < .02))
  assert.deepEqual(out.map(p=>p.pos), slats.map(p=>p.pos))
})

test('Cabin corners follow the provided roof and pane edges, never a stored model', async () => {
  const {joinGlazing} = await import('../src/glazing.js')
  for (const length of [1.3,1.6]) {
    const p = parse(
      {d:'Cube',l:'Bodi',p:[0,.4,0],size:[1.8,.8,4]},
      {d:'Cube',l:'Atap',p:[0,1.35,0],size:[1.4,.1,length]},
      ...[-1,1].map(s=>({d:'Cube',l:'Kaca samping',p:[s*.7,1.05,0],size:[.05,.5,length]})),
      ...[-1,1].map(s=>({d:'Cube',l:s>0?'Kaca depan':'Kaca belakang',
        p:[0,1.05,s*(length/2+.25)],size:[1.4,.05,.707],r:[45*s,0,0]})),
    )
    const joined = joinGlazing(p, 'mobil')
    assert.equal(joined.length, p.length+4)
    for (const insert of joined.slice(p.length)) {
      assert.equal(insert.diy, 'Right angle triangle')
      near(Math.abs(insert.pos[2])-physicalSize(insert)[0]/2,length/2)
    }
    assert.equal(joinGlazing(joined, 'mobil'), joined)
    assert.equal(joinGlazing(p, 'mobil 6 bagian'), p)
    assert.equal(joinGlazing(p.slice(1), 'mobil').length, p.length-1)
    p[1].locked = true
    assert.equal(joinGlazing(p, 'mobil'),p)
  }
})

test('Lower trim meets the bumper lip without sticking beyond its outer face', () => {
  const parts = parse(
    {d:'Cube',l:'Bodi',p:[0,.2,0],size:[2,.4,2]},
    {d:'Cube',l:'Bibir bumper',p:[0,.27,-1.1],size:[1.76,.07,.22]},
    {d:'Cube',l:'Diffuser',p:[0,.3,-1.15],size:[1.3,.1,.14]},
  )
  const [, lip, trim] = fitPanels(parts,'Ultra')
  near(trim.pos[2]-physicalSize(trim)[2]/2,lip.pos[2]-physicalSize(lip)[2]/2)
  near(trim.pos[1]+physicalSize(trim)[1]/2,lip.pos[1]-physicalSize(lip)[1]/2+.003)
  parts[2].locked = true
  assert.equal(fitPanels(parts,'Ultra')[2],parts[2])
})
