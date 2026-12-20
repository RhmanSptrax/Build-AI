import { DIY_CATALOG, DIY_SET } from './diy.js'

// Part: { diy, label, pos:[x,y,z], scale:[x,y,z], rot:[x,y,z] derajat, color, step, stepName }
// Satuan dianggap meter. y = tinggi pusat bagian dari tanah.
let n = 0
const P = (diy, label, pos, scale, color, step, stepName, rot = [0,0,0]) =>
  ({ id: ++n, diy, label, pos, scale, rot, color, step, stepName })

function house() {
  n = 0; const a = []
  a.push(P('Cube','Lantai',[0,0.15,0],[8,0.3,6],'#b08968',1,'Fondasi dan lantai'))
  a.push(P('Cube','Dinding belakang',[0,1.8,-2.85],[8,3,0.3],'#f4e1c1',2,'Dinding'))
  a.push(P('Cube','Dinding kiri',[-3.85,1.8,0],[0.3,3,6],'#f4e1c1',2,'Dinding'))
  a.push(P('Cube','Dinding kanan',[3.85,1.8,0],[0.3,3,6],'#f4e1c1',2,'Dinding'))
  a.push(P('Cube','Dinding depan kiri',[-2.6,1.8,2.85],[2.8,3,0.3],'#f4e1c1',2,'Dinding'))
  a.push(P('Cube','Dinding depan kanan',[2.6,1.8,2.85],[2.8,3,0.3],'#f4e1c1',2,'Dinding'))
  a.push(P('Cube','Ambang pintu',[0,2.9,2.85],[2.4,0.8,0.3],'#f4e1c1',2,'Dinding'))
  a.push(P('Cube','Pintu',[0,1.25,2.85],[1.1,2.2,0.12],'#8b5e3c',3,'Pintu dan jendela'))
  a.push(P('Sphere','Gagang pintu',[0.4,1.25,3.0],[0.16,0.16,0.16],'#f5c542',3,'Pintu dan jendela'))
  ;[-2.6,2.6].forEach(x=>{ a.push(P('Square frame','Bingkai jendela',[x,2.0,3.02],[1.3,1.3,1],'#ffffff',3,'Pintu dan jendela'))
    a.push(P('Square board','Kaca jendela',[x,2.0,2.95],[1.1,1.1,0.4],'#a8d8ea',3,'Pintu dan jendela',[90,0,0])) })
  a.push(P('Thick Arch','Lengkung atas pintu',[0,2.55,3.0],[1.7,1.0,0.5],'#e07a5f',3,'Pintu dan jendela'))
  a.push(P('Wedge','Atap kiri',[-2,4.05,0],[4.6,1.7,6.8],'#c75146',4,'Atap',[0,0,0]))
  a.push(P('Wedge','Atap kanan',[2,4.05,0],[4.6,1.7,6.8],'#c75146',4,'Atap',[0,180,0]))
  a.push(P('Cube','Cerobong',[2.6,5.0,-1.4],[0.7,1.6,0.7],'#9c6644',4,'Atap'))
  return a
}
function car() {
  n = 0; const a = []
  a.push(P('Cube','Bodi bawah',[0,0.75,0],[4.4,0.9,1.9],'#d64541',1,'Bodi'))
  a.push(P('Cube','Kabin',[ -0.2,1.55,0],[2.2,0.85,1.7],'#d64541',2,'Kabin dan kaca'))
  a.push(P('Square board','Kaca depan',[0.95,1.55,0],[0.1,0.7,1.5],'#a8d8ea',2,'Kabin dan kaca'))
  a.push(P('Square board','Kaca belakang',[-1.35,1.55,0],[0.1,0.7,1.5],'#a8d8ea',2,'Kabin dan kaca'))
  ;[[1.45,0.95],[1.45,-0.95],[-1.45,0.95],[-1.45,-0.95]].forEach(([x,z])=>{
    a.push(P('Cylinder','Roda',[x,0.55,z],[1.1,0.45,1.1],'#222222',3,'Roda',[90,0,0]))
    a.push(P('Cylinder','Pelek',[x,0.55,z*1.02],[0.55,0.5,0.55],'#d9d9d9',3,'Roda',[90,0,0]))
    a.push(P('Arched','Spakbor',[x,0.72,z*0.98],[1.5,1.0,0.55],'#b03a37',3,'Roda',[0,z>0?0:180,0]))
  })
  ;[0.6,-0.6].forEach(z=>a.push(P('Sphere','Lampu depan',[2.22,0.85,z],[0.32,0.32,0.32],'#ffe9a3',4,'Lampu dan detail')))
  a.push(P('Cube','Bemper depan',[2.3,0.45,0],[0.3,0.35,2.0],'#888888',4,'Lampu dan detail'))
  a.push(P('Cube','Bemper belakang',[-2.3,0.45,0],[0.3,0.35,2.0],'#888888',4,'Lampu dan detail'))
  return a
}
function ship() {
  n = 0; const a = []
  a.push(P('Cube','Lambung',[0,0.7,0],[7,1.4,2.4],'#8b5e3c',1,'Lambung'))
  a.push(P('Wedge','Haluan',[4.2,0.7,0],[1.8,1.4,2.4],'#8b5e3c',1,'Lambung',[0,180,0]))
  a.push(P('Square board','Dek',[0.3,1.5,0],[7.6,1,2.5],'#cbb79c',2,'Dek dan kabin'))
  a.push(P('Cube','Kabin belakang',[-2.4,2.2,0],[2,1.4,1.8],'#f4e1c1',2,'Dek dan kabin'))
  a.push(P('Pyramid','Atap kabin',[-2.4,3.3,0],[2.4,0.9,2.2],'#c75146',2,'Dek dan kabin'))
  a.push(P('Cylinder','Tiang layar',[0.8,4.2,0],[0.28,5.6,0.28],'#7f5539',3,'Tiang dan layar'))
  a.push(P('Right angle triangle','Layar utama',[0.95,4.4,0.1],[3.2,3.6,1],'#ffffff',3,'Tiang dan layar'))
  a.push(P('Right angle triangle','Layar depan',[2.6,3.6,0.1],[2.0,2.4,1],'#f1fa8c',3,'Tiang dan layar',[0,180,0]))
  return a
}
function tower() {
  n = 0; const a = []
  a.push(P('Cube','Fondasi',[0,0.3,0],[4.6,0.6,4.6],'#9a9a9a',1,'Fondasi'))
  a.push(P('Cube','Badan menara',[0,4.1,0],[3,7,3],'#e8dcc3',2,'Badan menara'))
  ;[2.2,4.2,6.2].forEach(y=>{ a.push(P('Square frame','Jendela',[0,y,1.53],[0.9,1.2,1],'#ffffff',3,'Jendela dan pintu'))
    a.push(P('Square board','Kaca',[0,y,1.5],[0.75,1.05,0.3],'#a8d8ea',3,'Jendela dan pintu',[90,0,0])) })
  a.push(P('Thick Arch','Lengkung pintu',[0,1.7,1.55],[1.4,1.0,0.4],'#c75146',3,'Jendela dan pintu'))
  a.push(P('Cube','Pintu',[0,0.95,1.52],[1,1.9,0.12],'#8b5e3c',3,'Jendela dan pintu'))
  a.push(P('Circle','Muka jam',[0,7.0,1.56],[1.7,1,1.7],'#ffffff',4,'Jam',[90,0,0]))
  a.push(P('Thin Ring','Ring jam',[0,7.0,1.6],[1.75,1.75,1.75],'#333333',4,'Jam'))
  a.push(P('Cube','Jarum jam',[0,7.25,1.66],[0.09,0.55,0.05],'#222222',4,'Jam'))
  a.push(P('Cube','Jarum menit',[0.28,7.0,1.66],[0.6,0.09,0.05],'#222222',4,'Jam'))
  a.push(P('Pyramid','Atap menara',[0,8.6,0],[4.4,2.2,4.4],'#4a6fa5',5,'Atap'))
  a.push(P('Sphere','Puncak',[0,9.85,0],[0.4,0.4,0.4],'#f5c542',5,'Atap'))
  return a
}
function castle() {
  n = 0; const a = []
  a.push(P('Cube','Dinding utama',[0,2.2,0],[9,4.4,1],'#b8b2a7',1,'Dinding benteng'))
  a.push(P('Cube','Dinding kiri',[-4.5,2.2,2.5],[1,4.4,6],'#b8b2a7',1,'Dinding benteng'))
  a.push(P('Cube','Dinding kanan',[4.5,2.2,2.5],[1,4.4,6],'#b8b2a7',1,'Dinding benteng'))
  ;[-4.5,4.5].forEach(x=>{ a.push(P('Cylinder','Menara sudut',[x,3.2,0],[2.2,6.4,2.2],'#a8a29a',2,'Menara'))
    a.push(P('Cone','Atap menara',[x,7.4,0],[2.7,2.2,2.7],'#4a6fa5',2,'Menara')) })
  a.push(P('Thick Arch','Gerbang',[0,2.0,0.55],[2.6,2.4,0.7],'#8a8578',3,'Gerbang'))
  a.push(P('Cube','Pintu gerbang',[0,1.3,0.4],[1.8,2.6,0.2],'#6b4a2f',3,'Gerbang'))
  for (let i=-4;i<=4;i++) a.push(P('Cube','Merlon',[i,4.75,0],[0.6,0.7,1],'#a8a29a',4,'Detail benteng'))
  return a
}
function bridge() {
  n = 0; const a = []
  a.push(P('Cube','Jalan jembatan',[0,2.2,0],[12,0.4,3],'#8d8d8d',1,'Jalan'))
  ;[-5,5].forEach(x=>a.push(P('Cube','Pilar',[x,1.0,0],[1.2,2,2.6],'#a8a29a',2,'Pilar')))
  ;[-1.4,1.4].forEach(z=>{ a.push(P('Cube','Pagar',[0,3.0,z],[12,0.18,0.18],'#c75146',3,'Pagar'))
    for (let i=-5;i<=5;i+=2) a.push(P('Cylinder','Tiang pagar',[i,2.65,z],[0.16,0.7,0.16],'#ffffff',3,'Pagar')) })
  return a
}
function city() {
  n = 0; const a = []
  a.push(P('Square board','Tanah map',[0,0.05,0],[20,1,16],'#8fbf6f',1,'Tanah dan jalan'))
  a.push(P('Cube','Jalan utama',[0,0.16,0],[20,0.12,3],'#555555',1,'Tanah dan jalan'))
  a.push(P('Cube','Jalan silang',[0,0.16,0],[3,0.12,16],'#555555',1,'Tanah dan jalan'))
  const spots=[[-6,-4.5,5,'#e8b4b8'],[6,-4.5,7,'#a8d8ea'],[-6,4.5,4,'#f9e2ae'],[6,4.5,6,'#c3e6c0'],[-2.8,-4.5,3,'#d5c6e0'],[2.8,4.5,3.5,'#f4c6a5']]
  spots.forEach(([x,z,h,c],i)=>{ a.push(P('Cube','Gedung '+(i+1),[x,h/2+0.2,z],[3.2,h,3.2],c,2,'Gedung'))
    a.push(P('Pyramid','Atap gedung',[x,h+0.8,z],[3.8,1.2,3.8],'#c75146',2,'Gedung')) })
  return a
}
function robot() {
  n = 0; const a = []
  a.push(P('Cube','Badan',[0,2.2,0],[2.2,2.4,1.4],'#b8c4ce',1,'Badan'))
  a.push(P('Head','Kepala',[0,4.1,0],[1.7,1.7,1.7],'#d7dee5',2,'Kepala'))
  ;[-0.35,0.35].forEach(x=>a.push(P('Sphere','Mata',[x,4.25,0.78],[0.3,0.3,0.3],'#37c8d9',2,'Kepala')))
  a.push(P('Cylinder','Antena',[0,5.2,0],[0.1,0.9,0.1],'#888888',2,'Kepala'))
  a.push(P('Sphere','Bola antena',[0,5.75,0],[0.34,0.34,0.34],'#d64541',2,'Kepala'))
  ;[-1.55,1.55].forEach(x=>{ a.push(P('Body','Lengan',[x,2.4,0],[1,2.2,1],'#9fb2c1',3,'Lengan dan kaki'))
    a.push(P(x<0?'Left hand':'Right hand','Tangan',[x,1.05,0],[0.9,0.9,0.9],'#d7dee5',3,'Lengan dan kaki')) })
  ;[-0.55,0.55].forEach(x=>{ a.push(P('Body','Kaki',[x,0.65,0],[0.95,1.3,0.95],'#9fb2c1',3,'Lengan dan kaki'))
    a.push(P('Cube','Sepatu',[x,0.14,0.2],[0.85,0.28,1.25],'#555555',3,'Lengan dan kaki')) })
  return a
}

const BUILDERS = [
  [/mobil|car|kendaraan|truk|bus/, car, 'Mobil'],
  [/kapal|perahu|ship|boat|layar/, ship, 'Kapal layar'],
  [/menara|tower|jam/, tower, 'Menara jam'],
  [/kastil|benteng|castle|istana/, castle, 'Kastil'],
  [/jembatan|bridge/, bridge, 'Jembatan'],
  [/kota|map|peta|desa|city|kampung/, city, 'Map kota kecil'],
  [/robot/, robot, 'Robot'],
  [/rumah|house|villa|pondok|gedung|bangunan/, house, 'Rumah'],
]

export function generateLocal(prompt) {
  const q = prompt.toLowerCase()
  for (const [re, fn, name] of BUILDERS) if (re.test(q)) return { title: name, parts: fn(), source: 'lokal' }
  return { title: 'Rumah', parts: house(), source: 'lokal' }
}

export function validateParts(raw) {
  if (!Array.isArray(raw)) return null
  const parts = []
  raw.slice(0, 300).forEach((r, i) => {
    if (!r || !DIY_SET.has(r.diy)) return
    const num = (v, d) => Array.isArray(v) && v.length === 3 && v.every(x => isFinite(+x)) ? v.map(Number) : d
    parts.push({
      id: i + 1, diy: r.diy, label: String(r.label || r.diy).slice(0, 60),
      pos: num(r.pos, [0, 0.5, 0]), scale: num(r.scale, [1, 1, 1]).map(v => Math.min(30, Math.max(0.05, Math.abs(v)))),
      rot: num(r.rot, [0, 0, 0]), color: /^#[0-9a-f]{6}$/i.test(r.color || '') ? r.color : '#ffffff',
      step: Math.max(1, Math.min(12, parseInt(r.step) || 1)),
      stepName: String(r.stepName || 'Tahap ' + (parseInt(r.step) || 1)).slice(0, 60),
    })
  })
  return parts.length ? parts : null
}

export async function generateWithAI(prompt, { baseUrl, apiKey, model }) {
  const url = baseUrl.replace(/\/$/, '') + '/chat/completions'
  const system = `Kamu Build AI untuk game Uni. Susun model 3D HANYA dari 54 DIY ini (nama persis): ${DIY_CATALOG.join(', ')}.
Satuan meter, y ke atas, tanah y=0, pos = pusat bagian. Balas HANYA JSON valid bentuk:
{"title":"nama model","parts":[{"diy":"Cube","label":"Lantai","pos":[0,0.15,0],"scale":[8,0.3,6],"rot":[0,0,0],"color":"#b08968","step":1,"stepName":"Fondasi"}]}
Aturan: FOKUS MODEL UTAMA SAJA. Jangan tambah pohon, jalan, tanah, sungai, lampu jalan, atau dekorasi lingkungan kalau user tidak memintanya secara eksplisit. 20-160 bagian, step berurutan dari fondasi sampai detail, bagian menempel tidak mengambang, scale masuk akal, warna hex. Jangan pakai nama di luar daftar.`
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey },
    body: JSON.stringify({ model, temperature: 0.4, messages: [
      { role: 'system', content: system }, { role: 'user', content: prompt }] }),
  })
  if (!res.ok) throw new Error('API ' + res.status + ': ' + (await res.text()).slice(0, 200))
  const data = await res.json()
  const text = data.choices?.[0]?.message?.content || ''
  const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)
  const parsed = JSON.parse(json)
  const parts = validateParts(parsed.parts)
  if (!parts) throw new Error('AI tidak mengembalikan bagian DIY yang valid.')
  return { title: String(parsed.title || 'Model AI').slice(0, 60), parts, source: 'ai' }
}
