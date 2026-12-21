import {Euler, Vector3} from 'three'

// Shared by the live prompts. Directions describe the centered catalog
// mesh, before scaling and rotation, not the camera or the parent.
export const orientation = `Arah lokal sebelum rotasi XYZ derajat. Wedge tinggi -X turun +X, Corner wedge dan Quarter prism tinggi +X turun -X. Untuk turun menuju +Z gunakan Y=-90 pada Wedge, Y=90 pada kedua profil sebaliknya. Hemisphere mangkuk terbuka +Y, putar X=180 untuk kubah. Square board tipis Y: dinding depan [lebar,tebal,tinggi] rot [90,0,0], samping [tinggi,tebal,panjang] rot [0,0,90]. Round rectangle tipis Z. Cylinder/Tube sumbu Y, putar Z=90 untuk poros X.`

export const assemblySkill = `Jaga kontur dari depan, samping dan atas. Tentukan penampang utama dengan vars, pakai ulang tepi dan titik ujung yang sama pada dua panel bertetangga. Untuk transisi halus samakan kemiringan di sambungan, jangan menumpuk balok bertangga. Pilih dari seluruh katalog sesuai profil: bingkai berlubang untuk bukaan, busur untuk lengkung, frustum untuk perubahan penampang, batang ends untuk dua titik. Sisakan ruang negatif. Tambah detail kecil hanya pada permukaan terlihat.
Untuk pasangan bebas gunakan mirror:"x" sekali tanpa q. join tidak boleh bersama mirror, mount, gable atau ends. Untuk pasangan menempel buat dua join pada induk bernama tunggal dengan muka dan offset yang dicerminkan. Jangan jadikan baris mirror induk join.`

const directions = {
  Wedge:['turun',1,0,0], 'Corner wedge':['turun',-1,0,0], 'Quarter prism':['turun',-1,0,0],
  Hemisphere:['bukaan',0,1,0], 'Thin Arch':['bukaan',0,-1,0], 'Thick Arch':['bukaan',0,-1,0],
  'Square board':['normal',0,1,0], 'Round rectangle':['normal',0,0,1],
  Cylinder:['poros',0,1,0], Tube:['poros',0,1,0],
}

// Send the transformed direction instead of asking the reviewer to
// reconstruct compound rotations from the screenshot.
export function worldDirection({diy,rot}){
  if(!Object.hasOwn(directions,diy)||!Array.isArray(rot))return
  const [kind,x,y,z]=directions[diy]
  const v=new Vector3(x,y,z).applyEuler(new Euler(...rot.map(a=>a*Math.PI/180)))
  return [kind,...v.toArray().map(n=>+n.toFixed(3)||0)]
}
