import test from 'node:test'
import assert from 'node:assert/strict'
import { parseModelReply } from '../lib/build-core.js'
import { fitCabin, fitWheelOpenings } from '../src/wheel-openings.js'
import { looseParts, inspection } from '../src/geometry.js'
import { refineSaved } from '../src/pipeline.js'

// Reproduction of a live sports car with a gap in front of the roof,
// opposed wedges, solid fenders and trim embedded in the bumper.
const brief='Mobil sport merah dengan garis bodi melengkung dan atap rendah'
function car(){
  const parts=[]
  const add=(l,p,s,d='Cube',r=[0,0,0])=>parts.push({l,p,s,d,r,...(p[0]?{mirror:'x'}:{})})
  add('Lantai bawah',[0,.22,0],[1.6,.12,4.1])
  add('Sasis tengah',[0,.34,0],[1.5,.14,3.8])
  add('Bumper depan bawah',[0,.285,2.2],[1.62,.16,.18])
  add('Bumper belakang bawah',[0,.28,-2.14],[1.62,.16,.18])
  add('Side skirt kiri',[-.92,.26,0],[.08,.14,2.6])
  add('Bodi tengah',[0,.5,0],[1.5,.34,3.4])
  add('Bodi depan',[0,.48,1.55],[1.3,.3,.9])
  add('Bodi belakang',[0,.5,-1.55],[1.36,.32,.9])
  add('Fender depan kiri',[-.78,.56,1.45],[.36,.34,.9])
  add('Fender belakang kiri',[-.8,.58,-1.5],[.38,.38,1])
  add('Fender depan kiri atas',[-.78,.72,1.45],[.36364,.2,.87273],'Sphere')
  add('Fender belakang kiri atas',[-.8,.76,-1.5],[.38182,.23636,.95454],'Sphere')
  add('Kap depan kiri',[-.38,.6,1.95],[.65455,.15,.66667],'Wedge',[0,-8,0])
  add('Kap tengah',[0,.64,1.75],[.9,.1,.8])
  add('Bagasi kiri',[-.36,.62,-1.98],[.61818,.125,.61905],'Wedge',[0,8,0])
  add('Bagasi tengah',[0,.66,-1.8],[.86,.08,.75])
  add('Atap',[0,1.07429,-.55],[.8,.06,.95])
  add('Pilar A kiri',[-.52,.86,.55],[.06,.4,.06],'Cube',[20,0,10])
  add('Pilar B kiri',[-.56,.88,-.3],[.06,.42,.06])
  add('Pilar C kiri',[-.5,.86,-1.05],[.06,.4,.06],'Cube',[-15,0,10])
  add('Bingkai kaca depan',[0,.76,.76],[1.05,.05,.07])
  add('Bingkai kaca belakang',[0,.76,-1.15],[1.05,.05,.07])
  add('Kaca samping kiri',[-.58,.88,-.1],[.4,.2,1.23809],'Square board',[0,0,-90])
  add('Kaca depan',[0,.9,.72],[.90476,.2,.49524],'Square board',[45,0,0])
  add('Kaca belakang',[0,.9,-1],[.90476,.2,.42857],'Square board',[-40,0,0])
  add('Ban depan kiri',[-.86,.36,1.4],[.72,.24,.72],'Cylinder',[0,0,90])
  add('Ban belakang kiri',[-.88,.38,-1.45],[.76,.28,.76],'Cylinder',[0,0,90])
  add('Velg depan kiri',[-.98,.36,1.4],[.46,.05,.46],'Cylinder',[0,0,90])
  add('Velg belakang kiri',[-1.02,.38,-1.45],[.5,.05,.5],'Cylinder',[0,0,90])
  add('Hub depan kiri',[-1,.36,1.4],[.16,.06,.16],'Cylinder',[0,0,90])
  add('Hub belakang kiri',[-1.04,.38,-1.45],[.18,.06,.18],'Cylinder',[0,0,90])
  add('Lampu depan kiri',[-.6,.62,2.22],[.22,.1,.22],'Cylinder',[90,0,0])
  add('Lampu belakang kiri',[-.6,.64,-2.22],[.2,.08,.2],'Cylinder',[90,0,0])
  add('Grille depan',[0,.465,2.28],[.7,.14,.06])
  add('Grille atas',[0,.56,2.26],[.6,.05,.05])
  add('Garis pintu kiri',[-.773,.53,.2],[.05,.28,.05])
  add('Handle pintu kiri',[-.777,.62,-.1],[.056,.05,.16])
  add('Air intake samping kiri',[-.78,.48,-.9],[.11429,.4,.28571],'Square board',[0,0,-90])
  add('Wing belakang',[0,.82,-2.1],[1.2,.05,.22])
  add('Pilar wing kiri',[-.45,.74,-2.1],[.15238,.4,.07619],'Square board',[0,0,-90])
  add('Spion kiri',[-.62,.84,.5],[.12727,.07273,.09091],'Sphere')
  add('Knalpot kiri',[-.45,.28,-2.18],[.08,.12,.08],'Cylinder',[90,0,0])
  add('Intake tengah',[0,.385,2.29],[.47619,.4,.07619],'Square board',[90,0,0])
  add('Plat depan',[0,.365,2.3],[.32381,.2,.09524],'Square board',[90,0,0])
  add('Lis karakter kiri',[-.84,.7,0],[.05,.05,3])
  add('Diffuser belakang',[0,.32,-2.18],[1.1,.08,.08])
  add('Vent kap kiri',[-.25,.68,1.85],[.17143,.2,.20952],'Square board')
  add('Tangkai spion kiri',[-.56,.82,.5],[.05,.1,.05],'Cylinder')
  return parseModelReply(JSON.stringify({parts})).parts
}
test('Repair the separated roof and the four arch openings on a saved sports car',()=>{
  const parts=car()
  const cabin=fitCabin(parts,brief)
  const wheels=fitWheelOpenings(cabin,brief)
  const saved=refineSaved({parts,brief}).parts
  assert.equal(inspection(parts).length,12)
  assert.deepEqual(looseParts(cabin),[])
  assert.deepEqual(inspection(wheels),[])
  assert.deepEqual(inspection(saved),[])
  assert.deepEqual(saved.filter(p=>/^Ban /.test(p.label)).map(p=>p.pos),
    parts.filter(p=>/^Ban /.test(p.label)).map(p=>p.pos))
  assert.notEqual(parts,cabin)
  assert.equal(saved.filter(p=>/lereng dalam$/.test(p.label)).length,4)
  assert.equal(saved.filter(p=>/Fender .* ujung$/.test(p.label)).length,4)
  const doors=saved.filter(p=>p.label.startsWith('Lis karakter'))
  assert.equal(doors.length,2)
  assert.ok(doors.every(p=>Math.abs(p.pos[0])+p.scale[0]/2<=.75 && p.pos[1]-p.scale[1]/2<=.67))
  assert.equal(saved.filter(p=>p.diy==='Thin Arch').length,4)
})

test('Leave custom glazing and open cabins alone',()=>{
  const parts=car()
  for (const title of ['Mobil tanpa atap','Mobil convertible','Mobil 50 bagian'])
    assert.equal(fitCabin(parts,title),parts)
  parts.find(p=>p.label==='Kaca depan').color='#3c3c3c'
  parts.find(p=>p.label==='Kaca belakang').color='#ffffff'
  assert.equal(fitCabin(parts,brief),parts)
})
