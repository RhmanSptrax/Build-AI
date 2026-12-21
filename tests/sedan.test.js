import test from 'node:test'
import assert from 'node:assert/strict'
import {passengerCar} from '../src/sedan.js'
import {measure} from '../src/mechanical.js'
import {UNI_BASIC_SET} from '../lib/palette.js'

const request={brief:'Mobil merah',quality:'Detail',parts:[{label:'Kaca depan',color:'#3c3c3c'}]}
for(const [panjang,lebar,tinggi] of [[4.16,1.67,1.4],[4.5,1.8,1.5],[4,2,1.5],[5,2,1.6]]){
  const rencana={ukuran:{panjang,lebar,tinggi}}
  test('Shared sedan seams and exposed lamps at '+panjang,()=>{
    const parts=passengerCar({...request,rencana})
    assert.equal(parts.filter(p=>/^Lampu /.test(p.label)).length,4)
    assert.equal(parts.filter(p=>/^Ban /.test(p.label)).length,4)
    assert.ok(parts.every(p=>UNI_BASIC_SET.has(p.color)))
    const {cost,report}=measure(parts,rencana,'Detail',request.brief)
    assert.equal(cost,0)
    assert.deepEqual(report.ukuran,[lebar,tinggi,panjang])
    assert.deepEqual(report.terkubur,[])
    assert.deepEqual(report.komponen,[parts.length])
  })
}
test('Preserve custom cars and references',()=>{
  const rencana={ukuran:{panjang:4,lebar:1.8,tinggi:1.5}}
  for(const patch of [{brief:'Mobil F1 merah'},{brief:'Mobil merah 30 bagian'},{reference:'coupe'},{parts:[{locked:true}]}])
    assert.equal(passengerCar({...request,rencana,...patch}),undefined)
})
