import test from 'node:test'
import assert from 'node:assert/strict'
import { buildProfile } from '../lib/auto-build.js'
import { newBuildMessages } from '../lib/new-build.js'

test('simple requests prioritize silhouette with both generation paths', () => {
  for (const prompt of [
    'rumah simpel tapi bagus',
    'mobil simple',
    'pedang sederhana',
    'perahu tanpa banyak detail',
    'rumah low-poly',
    'mobil 20 part',
  ]) {
    const profile = buildProfile(prompt)
    assert.equal(profile.quality, 'Cepat')
    for (const direct of [true, false]) {
      const system = newBuildMessages(prompt, { ...profile, direct })[0].content
      assert.match(system, /tanpa ornamen tambahan/)
      assert.doesNotMatch(system, /ULTRA:/)
    }
  }
})
test('unqualified and negated requests retain contour refinement', () => {
  for (const prompt of ['mobil', 'jangan low poly', 'jangan kotak-kotak', 'rumah minimalis bagus', 'jangan sederhana'])
    assert.equal(buildProfile(prompt).quality, 'Ultra')
  for (const prompt of ['rumah bagus', 'mobil bagis', 'kapal realistis', 'pedang detail'])
    assert.equal(buildProfile(prompt).effort, 'high')
  assert.equal(buildProfile('tirukan', { image: true }).effort, 'high')
  assert.equal(buildProfile('mobil sederhana 80 bagian').quality, 'Detail')
})
test('a resumed draft keeps the same budget', () => {
  const previous = { quality: 'Detail', effort: 'max' }
  assert.deepEqual(buildProfile('lanjutkan', { previous }), previous)
})
