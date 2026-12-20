import { lines, readProvider } from '../lib/live.js'
import { generationOptions } from '../lib/model.js'
import { buildSystemPrompt, validateParts } from '../lib/build-core.js'

export { validateParts }

// Part: { diy, label, pos:[x,y,z], scale:[x,y,z], rot:[x,y,z] derajat, color, step, stepName }
// Satuan dianggap meter. y = tinggi pusat bagian dari tanah.
let n = 0
const P = (diy, label, pos, scale, color, step, stepName, rot = [0,0,0]) =>
  ({ id: ++n, diy, label, pos, scale, rot, color, step, stepName })

function house(q) {
  n = 0
  const parts = []
  const wood = '#975538', trim = '#fff5dc', glass = '#38647b', roof = '#d66242'
  const floors = /\b(2|dua) lantai|bertingkat/.test(q) ? 2 : 1
  const flat = /modern|minimalis|atap datar/.test(q)
  const box = (label,pos,size,color,step,name) => parts.push(P('Cube',label,pos,size,color,step,name))
  box('Fondasi',[0,.15,0],[8.4,.3,6.4],'#86766c',1,'Pasang fondasi dan teras')
  box('Teras',[0,.15,3.6],[3.6,.3,.8],wood,1,'Pasang fondasi dan teras')
  box('Anak tangga',[0,.08,4.25],[2.6,.16,.5],'#cda47d',1,'Pasang fondasi dan teras')
  for (let i=0;i<floors;i++) {
    const y = .3 + i*3, step = 2+i*2
    const wall = (label,x,h,z,w,d) => box(label,[x,y+1.5,z],[w,h,d],'#f6e2bc',step,'Susun dinding lantai '+(i+1))
    wall('Dinding belakang',0,3,-2.85,8,.3)
    for (const side of [-1,1]) {
      const dir = side<0?'kiri':'kanan'
      wall('Dinding '+dir,side*3.85,3,0,.3,5.4)
      wall('Fasad '+dir,side*2.35,3,2.85,3.3,.3)
      const detail = (label,x,h,z,w,t,d,c) => box(label+' '+dir,[x,y+h,z],[w,t,d],c,step+1,'Pasang pintu dan jendela lantai '+(i+1))
      const x = side*2.35
      detail('Tiang sudut',side*3.84,1.5,3.07,.3,3,.16,wood)
      detail('Kusen',x,1.6,3.05,1.94,1.72,.12,wood)
      detail('Kaca',x,1.6,3.13,1.7,1.5,.06,glass)
      detail('Sekat vertikal',x,1.6,3.19,.08,1.5,.06,trim)
      detail('Sekat horizontal',x,1.85,3.19,1.7,.08,.06,trim)
      detail('Ambang',x,.7,3.15,2.16,.14,.36,trim)
      detail('Kusen samping',side*4.05,1.6,0,.12,1.72,2.2,wood)
      detail('Kaca samping',side*4.13,1.6,0,.06,1.5,1.96,glass)
      detail('Sekat samping',side*4.19,1.6,0,.06,1.5,.08,trim)
    }
    box('Panel tengah',[0,y+1.5,2.85],[1.4,3,.3],wood,step,'Susun dinding lantai '+(i+1))
    box(i?'Jendela tengah':'Pintu',[0,y+1.15,3.06],[1.15,2.3,.14],i?glass:'#226a69',step+1,'Pasang pintu dan jendela lantai '+(i+1))
    if (!i) parts.push(P('Sphere','Gagang pintu',[.39,1.4,3.16],[.16,.16,.16],'#ffbd44',3,'Pasang pintu dan jendela lantai 1'))
    box('Lis atas',[0,y+2.88,0],[8.5,.24,6.5],trim,step+1,'Pasang pintu dan jendela lantai '+(i+1))
  }
  const y = .3+floors*3, step = floors*2+2
  box('Tepi atap',[0,y+.12,0],[9,.24,7],flat?'#344456':wood,step,'Tutup atap')
  if (!flat) {
    for (const d of [-1,1]) parts.push(P('Wedge','Atap '+(d<0?'kiri':'kanan'),[d*2.25,y+1.24,0],[4.5,2,7],roof,step,'Tutup atap',[0,d<0?180:0,0]))
    box('Bubungan',[0,y+2.2,0],[.32,.22,7.12],'#963e31',step,'Tutup atap')
    box('Cerobong',[2.6,y+1.75,-1.4],[.7,1.8,.7],wood,step,'Tutup atap')
    box('Tutup cerobong',[2.6,y+2.7,-1.4],[.9,.16,.9],trim,step,'Tutup atap')
  }
  return parts
}
function car() {
  n = 0; const a = []
  a.push(P('Cube','Bodi bawah',[0,0.75,0],[4.4,0.9,1.9],'#d64541',1,'Bodi'))
  a.push(P('Cube','Kabin',[ -0.2,1.55,0],[2.2,0.85,1.7],'#d64541',2,'Kabin dan kaca'))
  a.push(P('Cube','Kaca depan',[0.95,1.55,0],[0.1,0.7,1.5],'#a8d8ea',2,'Kabin dan kaca'))
  a.push(P('Cube','Kaca belakang',[-1.35,1.55,0],[0.1,0.7,1.5],'#a8d8ea',2,'Kabin dan kaca'))
  ;[[1.45,0.95],[1.45,-0.95],[-1.45,0.95],[-1.45,-0.95]].forEach(([x,z])=>{
    a.push(P('Cylinder','Roda',[x,0.55,z],[1.1,0.45,1.1],'#222222',3,'Roda',[90,0,0]))
    a.push(P('Cylinder','Pelek',[x,0.55,z*1.02],[0.55,0.5,0.55],'#d9d9d9',3,'Roda',[90,0,0]))
    a.push(P('Arched','Spakbor',[x,0.72,z*0.98],[1.5,1.0,0.55],'#b03a37',3,'Roda',[0,z>0?0:180,0]))
  })
  ;[0.6,-0.6].forEach(z=>a.push(P('Sphere','Lampu depan',[2.22,0.85,z],[0.32,0.32,0.32],'#ffe9a3',4,'Lampu dan detail')))
  a.push(P('Cube','Bemper depan',[2.3,0.45,0],[0.3,0.35,2.0],'#888888',4,'Lampu dan detail'))
  a.push(P('Cube','Bemper belakang',[-2.3,0.45,0],[0.3,0.35,2.0],'#888888',4,'Lampu dan detail'))
  for (const d of [-1,1]) {
    for (const x of [-.72,.32]) a.push(P('Cube','Kaca samping',[x,1.59,d*.86],[.9,.61,.06],'#284963',2,'Kabin dan kaca'))
    a.push(P('Cube','Lampu rem',[-2.22,.9,d*.61],[.1,.25,.43],'#ff5438',4,'Lampu dan detail'))
    a.push(P('Cube','Spion',[.72,1.37,d*.99],[.28,.16,.32],'#27374a',4,'Lampu dan detail'))
  }
  a.push(P('Cube','Kisi depan',[2.23,.82,0],[.1,.32,.8],'#202e3c',4,'Lampu dan detail'))
  return a
}
function ship() {
  n = 0; const a = []
  a.push(P('Cube','Lambung',[0,0.7,0],[7,1.4,2.4],'#8b5e3c',1,'Lambung'))
  a.push(P('Wedge','Haluan',[4.4,0.7,0],[1.8,1.4,2.4],'#8b5e3c',1,'Lambung',[180,0,0]))
  a.push(P('Square board','Dek',[0.3,1.45,0],[7.6,1,2.5],'#cbb79c',2,'Dek dan kabin'))
  a.push(P('Cube','Kabin belakang',[-2.4,2.2,0],[2,1.4,1.8],'#f4e1c1',2,'Dek dan kabin'))
  a.push(P('Pyramid','Atap kabin',[-2.4,3.3,0],[2.4,0.9,2.2],'#c75146',2,'Dek dan kabin'))
  a.push(P('Cylinder','Tiang layar',[0.8,4.2,0],[0.28,5.6,0.28],'#7f5539',3,'Tiang dan layar'))
  a.push(P('Right angle triangle','Layar utama',[-.8,4.4,0.1],[3.2,3.6,1],'#ffffff',3,'Tiang dan layar',[0,180,0]))
  a.push(P('Right angle triangle','Layar depan',[1.8,3.6,0.1],[2.0,2.4,1],'#f1fa8c',3,'Tiang dan layar'))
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
  a.push(P('Cube','Jalan jembatan',[0,2.2,0],[12,0.4,3],'#8d8d8d',2,'Jalan'))
  ;[-5,5].forEach(x=>a.push(P('Cube','Pilar',[x,1.0,0],[1.2,2,2.6],'#a8a29a',1,'Pilar')))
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
  spots.forEach(([x,z,h,c],i)=>{ a.push(P('Cube','Gedung '+(i+1),[x,h/2+0.1,z],[3.2,h,3.2],c,2,'Gedung'))
    a.push(P('Pyramid','Atap gedung',[x,h+0.7,z],[3.8,1.2,3.8],'#c75146',2,'Gedung')) })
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
  [/mobil|\bcar\b/, car, 'Mobil'],
  [/kapal|perahu|ship|boat|layar/, ship, 'Kapal layar'],
  [/menara|tower/, tower, 'Menara jam'],
  [/kastil|benteng|castle|istana/, castle, 'Kastil'],
  [/jembatan|bridge/, bridge, 'Jembatan'],
  [/kota|city/, city, 'Map kota kecil'],
  [/robot/, robot, 'Robot'],
  [/rumah|house|villa|pondok/, house, 'Rumah'],
]

export function generateLocal(prompt) {
  const q = prompt.toLowerCase()
  const colors = { merah:'#d94242', biru:'#3267bb', hijau:'#28865f', hitam:'#252b38', putih:'#ffffff', kuning:'#f5bd35', ungu:'#8455b8', oranye:'#f18133', pink:'#ed83ac' }
  for (const [re, fn, name] of BUILDERS) {
    if (!new RegExp("\\b(?:" + re.source + ")\\b").test(q)) continue
    const parts = validateParts(fn(q))
    const primary = parts.find(p => /Dinding|Bodi|Lambung|Badan|Jalan|Gedung/.test(p.label))?.color
    const requests = [...q.matchAll(new RegExp('(atap|pintu|dinding|kaca|bodi|roda)?(?: berwarna| warna| jadi| menjadi)? *('+Object.keys(colors).join('|')+')\\b','g'))]
    for (const p of parts) {
      for (const [,target,color] of requests) {
        if (target ? p.label.toLowerCase().startsWith(target) || (target === 'dinding' && p.label.startsWith('Fasad')) : p.color === primary) p.color = colors[color]
      }
    }
    return { title: name, parts, source: 'lokal' }
  }
  throw new Error('Belum ada contoh lokal yang cocok. Coba rumah, mobil, kapal, kastil, kota, jembatan, menara atau robot.')
}

// Jalur utama untuk semua pengunjung: backend Vercel /api/generate.
// Key pemilik situs ada di env server, pengunjung tidak perlu key.
export async function generateWithBackend(prompt, report, signal = AbortSignal.timeout(180000)) {
  let res
  try {
    res = await fetch('/api/generate', {
      method: 'POST', signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, stream: Boolean(report) }),
    })
  } catch {
    const e = new Error('Backend /api/generate tidak bisa dihubungi.')
    e.code = 'backend_unreachable'
    throw e
  }
  let data = null
  if (res.ok && res.headers.get('content-type')?.includes('application/x-ndjson')) {
    for await (const line of lines(res.body)) {
      const event=JSON.parse(line)
      if (event.type==='error') throw Object.assign(Error(event.error),{code:event.code})
      if (event.type==='result') {data=event.result;break}
      report?.(event)
    }
    if (!data) throw Error('Koneksi terputus sebelum build selesai.')
  } else {
    try { data=await res.json() } catch {}
  }
  if (!res.ok || !data) {
    const e = new Error(data?.error || 'Backend /api/generate belum tersedia di alamat ini.')
    e.code = data?.code || 'backend_unavailable'
    e.status = res.status
    throw e
  }
  const parts = validateParts(data.parts)
  if (!parts) {
    const e = new Error('Backend mengembalikan bagian DIY yang tidak valid.')
    e.code = 'invalid_model'
    throw e
  }
  return { title: String(data.title || 'Model AI').slice(0, 60), parts, source: 'server' }
}

// Opsional BYOK: pengunjung memakai key sendiri dari Pengaturan AI,
// langsung dari browser ke penyedia, tidak lewat backend situs.
export async function generateWithAI(prompt, { baseUrl, apiKey, model }, report, signal = AbortSignal.timeout(180000)) {
  const url = baseUrl.replace(/\/$/, '') + '/chat/completions'
  const res = await fetch(url, {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey },
    body: JSON.stringify({ model, stream:Boolean(report), ...generationOptions(model), messages: [
      { role: 'system', content: buildSystemPrompt() }, { role: 'user', content: prompt }] }),
  })
  if (!res.ok) throw new Error('API ' + res.status + ': ' + (await res.text()).slice(0, 200))
  const parsed=await readProvider(res,report || (()=>{}))
  return { ...parsed, source: 'byok' }
}
