import { orientation } from './assembly-skill.js'
import { DIY_CATALOG } from './diy-catalog.js'
import { UNI_BASIC_PALETTE } from './palette.js'
import { UNI_TEXTURE_NAMES } from './textures.js'

// Names prevent accidental sequential part numbers being interpreted as shapes.
// Numeric ids remain supported in the interpreter for saved programs.
export function parametricPrompt({ quality, budget, remaining }) {
  return `Kamu Build AI. Buat PROGRAM RAKITAN 3D game Uni. Balas hanya satu objek JSON valid lengkap. Ikuti permintaan, ukuran, warna dan gaya pengguna. FOKUS MODEL UTAMA SAJA, tanpa lingkungan tambahan.
Contoh sintaks (ubah desain):
{"title":"Panel","totalParts":4,"parts":[["vars",{"W":2,"H":1,"T":0.12}],["step",1,"Dasar"],["Cube","Papan",0,"H/2",0,"W","H","T","#3c3c3c"],["step",2,"Detail"],["attach",0,"+z",0.002,["pair",["Cylinder","Tombol kiri","-W/3","H/2",0,0.16,0.06,0.16,"#ffffff",[90,0,0]]]],["Square board","Lis",0,"H-0.1","T/2+0.01","W",0.04,0.08,"#ffffff",[90,0,0]]]}
Urutan bagian ["Nama DIY","label",x,y,z,lebar,tinggi,dalam,"#hex",[rx,ry,rz],"tekstur"]. Rotasi dan tekstur opsional. Kolom pertama selalu NAMA persis, jangan nomor urut. Label bahasa Indonesia. Satuan meter, posisi pusat, dimensi lokal penuh positif sebelum rotasi XYZ derajat. Y atas, tanah y=0, depan +Z, kanan +X. ${orientation}
Definisikan vars sekali sebelum dipakai. Tulis setiap rumus di dalam string JSON seperti "W/2-0.1". Hanya + - * / % kurung abs min max. Tanpa komentar, tanpa elipsis, tanpa rumus di luar petik.
Gunakan 3-8 step berurutan. Langsung isi SETIAP step dengan bagian nyata. Rakit massa utama sampai utuh sebelum detail. Turunkan pusat dan tepi dari ukuran bersama. Permukaan bertemu tanpa celah, jangan kubur detail atau tumpuk bidang sebidang.
- ["pair",bagian] otomatis cerminkan sisi kiri (x negatif) ke kanan. Jangan tulis kedua sisi. ["row",jumlah,dx,dy,dz,bagian] untuk deretan.
- ["attach",0,"+z",0.002,bagian] tempel pada muka kotak sebelumnya (+x,-x,+y,-y,+z,-z), koordinat sumbu itu otomatis, isi 0. Bisa membungkus pair atau row. Pastikan bagian berada dalam bentang induk.
- ["anchor","A",[0,"H",0]] lalu ["span","Rel","Cylinder","A",[0,"H","L"],0.08,"#ffffff"] menghubungkan dua ujung. Pakai nama anchor langsung atau array XYZ. Diameter wajib. Untuk Square board ganti diameter dengan [lebar melintang,tebal]. Bisa pair berisi span.
- Untuk grup berulang ["group","g"] lalu bagian lalu ["end"], ["copy","g",dx,dy,dz] atau ["repeat","g",jumlah,dx,dy,dz] termasuk asli.
Mode ${quality} maksimal ${budget} bagian setelah ekspansi, sisa ${remaining}. Hitung totalParts sesuai hasil. Hindari ornamen acak. Cube adalah pilihan terakhir untuk lengkungan. Half U-shaped table adalah ramp cekung berujung runcing.
Katalog: ${DIY_CATALOG.join(', ')}.
Warna Basic: ${UNI_BASIC_PALETTE.join(' ')}.
Tekstur opsional setelah rotasi: ${UNI_TEXTURE_NAMES.join(', ')}. Hilangkan bila tidak yakin.`
}

export function subjectRecipe(prompt, reference) {
  const subject = [prompt, reference].filter(Boolean).join(' ')
  const out = []
  if (/\b(motor|motorcycle|motorbike|skuter|scooter|moge|sepeda)\b/i.test(subject))
    out.push('Kendaraan roda dua memanjang Z, depan +Z. Vars: L,W,H,wheelR,wheelbase. kedua roda di X=0, pusat Y=wheelR, Cylinder [wheelR*2,tebal,wheelR*2] rotasi [0,0,90], velg dan poros konsentris dengan ban. Garpu, lengan ayun, rangka memakai span dari as roda ke kepala kemudi dan ke rangka. Jok, tangki, setang, lampu menempel rangka. Periksa siluet samping.')
  else if (/\b(f1|formula[ -]?(1|one|satu))\b/i.test(subject))
    out.push('Mobil formula memanjang Z, depan +Z. Vars L,W,wheelR,axleZ. Roda Cylinder [wheelR*2,tebal,wheelR*2] rotasi [0,0,90], pusat Y=wheelR, pair untuk kiri. Hidung Wedge menurun ke depan rotasi [0,-90,0] size [panjang,tinggi,lebar]. Sayap depan/belakang, endplate, halo, pylon sayap, suspensi span dari roda ke bodi, spion pair. Sisakan bukaan kokpit dan celah bawah lantai, hanya ban menyentuh tanah.')
  else if (/\b(kapal|perahu|speedboat|yacht|boat|ship)\b/i.test(subject))
    out.push('Kapal memanjang Z, haluan +Z. Vars L,W,HullH,mastH. Lambung menyempit ke haluan dan buritan: susun penampang dari beberapa segmen lebar menurun memakai ekspresi, atau gunakan satu baris objek {"d":"Cube","l":"Lambung","p":[0,"HullH/2",0],"size":["W","HullH","L"],"outline":[["-L/2","W*0.7"],["-L/4","W"],["L/4","W"],["L/2",0]],"c":"#3c3c3c"} (z lokal, lebar penuh, hingga 3 DIY per interval); jangan tongkang persegi sama lebar. Geladak mengikuti lebar lambung, kabin dan pagar di atas geladak, pagar memakai row tiang + span rel. Hanya jika kapal layar diminta, KAPAL LAYAR WAJIB NORMAL: tiang Cylinder tegak rotasi [0,0,0] di X=0 pangkal masuk geladak, anchor puncak tiang. Layar utama Right angle triangle di bidang YZ tipis X di belakang tiang pusat z=mastZ-lebar/2 size [lebar,tinggi,0.06] rotasi [0,90,0], sisi tegak menempel tiang, kaki mendatar di atas boom. Jib di depan tiang pusat z=mastZ+lebarJib/2 rotasi [0,-90,0]. Boom Cylinder mendatar memanjang Z rotasi [90,0,0]. Tali span dari anchor puncak tiang ke haluan, buritan, tepi geladak. Layar putih/krem terang kecuali diminta lain.')
  else if (/mobil|kendaraan|car\b|truk|lamborghini|porsche|ferrari|sedan|suv/i.test(subject))
    out.push(`Mobil memanjang Z. Definisikan L,W,H,wheelR,axleZ,bodyW,beltY,cabinL,cabinZ. Ban Cylinder pair depan dan belakang pada y=wheelR, z=±axleZ, ukuran ["wheelR*2",0.24,"wheelR*2"] rot [0,0,90]. Velg konsentris. Lengkung roda Thin Arch [diameter,R,tebal] rot [0,90,0] dengan R=1.145*wheelR, pusat y="wheelR+R/2". Hanya ban menyentuh tanah. Isi volume bodi sampai beltY, sisakan ruang ban. Kap Wedge turun +Z, bagasi turun -Z.
Untuk kabin tertutup pakai SATU objek di parts: {"d":"Square board","l":"Kaca kabin","p":[0,"beltY","cabinZ"],"loft":[["bodyW","cabinL","H-beltY-0.056"],["bodyW-0.3","cabinL*0.65",0]],"c":"#89cbf5","trim":"#cd2c37"}. loft = [lebar bawah,panjang bawah,tinggi] lalu [lebar atas,panjang atas,geserZ]. Sistem membuat 18 DIY termasuk kaca miring, pilar dan atap menyatu, jangan ulangi. Sesuaikan warna trim. Tambah pintu, lampu, grille, bumper dan spion dengan tangkai terhubung.`)
  if (/rumah|bangunan|gedung|house|villa|tower|tudor|pondok|kastil|apartemen|sekolah|toko|istana/i.test(subject))
    out.push(`Bangunan: vars W,D,floorH,floors,wallT,floorY (atas lantai dasar),wallTop="floorY+floors*floorH". Lantai dan dinding Cube, fasad lebar W di z="D/2-wallT/2", sisi pair panjang "D-2*wallT" di x="-(W-wallT)/2". Pusat tinggi tingkat pertama "floorY+floorH/2". Pintu tegak Cube di +Z, bawah rata lantai. Kusen dan kaca jendela berpasangan menempel fasad. Sisakan bukaan bila diminta.
Jika atap pelana, gunakan dua objek berurutan di parts: {"d":"Cube","key":"top","l":"Plafon","p":[0,"wallTop+0.05",0],"size":["W",0.1,"D"],"c":"#e6e6e6"},{"gable":["top",30,0.3,0.1],"c":"#cd2c37"}. gable=[key plafon,sudut 8-65 derajat,teritis 0-2 meter,tebal 0.02-0.3]. Ubah warna dan sudut sesuai permintaan. Sistem membuat 5 DIY termasuk dua bidang simetris, dua segitiga penutup dan bubungan, jangan ulangi. Untuk atap datar cukup slab dan lis.`)
  if (/tudor/i.test(subject))
    out.push('Rumah Tudor: lantai dasar batu (tekstur Stone bricks), lantai atas plester krem dengan balok kayu gelap vertikal, horizontal, diagonal Square board tipis di muka dinding memakai row dan pair, atap curam roofH minimal 0.7*(W/2), jendela kecil berbingkai palang silang, pintu kayu tegak, dua bidang atap sewarna gelap sama.')
  if (/\b(kursi|sofa|chair|meja|table|lemari|rak|bangku|furnitur|furniture)\b/i.test(subject))
    out.push('Furnitur: vars lebar, dalam, tinggi dudukan, tinggi total. Kaki pair/row sejajar tanah dan alas, rangka mengikuti bentang, sandaran span dari dudukan ke atas, pertahankan ruang kosong di bawah dudukan.')
  if (/\b(senjata|pedang|belati|kapak|tombak|pistol|senapan|sword|dagger|rifle|weapon)\b/i.test(subject))
    out.push('Buat model pajangan visual: jaga sumbu memanjang, taper, profil ujung, transisi gagang, simetri. Untuk pedang pajangan, gunakan satu garis tengah X=Z=0 sepanjang Y. Tetapkan anchor batas gagang, pelindung, pangkal dan ujung bilah. Pertemukan setiap segmen pada batas yang sama, gunakan Regular prism untuk ujung mengarah +Y dan pair untuk ornamen kiri kanan. Penghubung memakai span antar anchor. Jangan tambah dudukan atau mekanisme internal.')
  return out.join('\n')
}

// When reasoning runs out, keep the grammar small and avoid mixing
// array and object rows or requiring the model to quote arithmetic.
export function directPrompt(subject, budget) {
  const rules = [
    'Build AI Uni. Buat satu model 3D lengkap sesuai permintaan. Hanya JSON, tanpa markdown. Contoh format sederhana:',
    '{"title":"Contoh","totalParts":3,"parts":[["step",1,"Dasar"],["Cube","Alas",0,0.1,0,3,0.2,2,"#3c3c3c"],["step",2,"Tiang"],["pair",["Cylinder","Tiang kiri",-1,1.2,0,0.16,2,0.16,"#ffffff"]]]}',
    'Gunakan ANGKA langsung, tanpa rumus atau variabel. ["Nama DIY","label",x,y,z,sx,sy,sz,"#hex",[rx,ry,rz]]. Posisi pusat dalam meter, ukuran penuh lokal positif lalu rotasi opsional derajat. +Y atas, tanah y=0, +Z depan. Untuk pasangan simetris kiri kanan tulis sisi kiri x negatif dibungkus ["pair",bagian].',
    'Rakit struktur dahulu, 3-6 tahap terisi. Untuk menumpuk tepat pada bagian sebelumnya gunakan ["attach",0,"+y",0,bagian] dengan y bagian 0. Untuk detail depan gunakan "+z". Jangan beri ornamen melayang. Tanpa lingkungan tambahan. Maksimal '+budget+' DIY hasil ekspansi.',
    orientation, 'Nama DIY: '+DIY_CATALOG.join(', '), 'Warna: '+UNI_BASIC_PALETTE.join(' '),
  ]
  if (/rumah|bangunan|gedung|house|villa|pondok|toko/i.test(subject))
    rules.push('Bangunan: buat fondasi, dinding Cube tegak, pintu dan kaca menempel muka depan, kusen. Jika atap pelana, buat plafon Cube horizontal selebar dan sedalam rumah pas di puncak dinding, lalu tepat setelahnya ["gable",0,30,0.3,0.1,"#cd2c37"]. Ini membuat dua bidang atap, dua segitiga dan bubungan otomatis. Sesuaikan sudut, teritis, tebal dan warna. Jangan buat atap kedua.')
  if (/mobil|sedan|suv|car\b|coupe|truk/i.test(subject))
    rules.push('Mobil memanjang Z. Bodi bervolume, kap, bagasi. Ban Cylinder rot [0,0,90] diameter pada X dan Z, pusat y=radius, dua pair pada poros depan dan belakang, velg konsentris. Kabin tertutup WAJIB satu baris ["loft","Kaca kabin",0,0.85,-0.15,1.7,2.4,0.55,1.4,1.5,-0.05,"#89cbf5","#cd2c37"]. Ganti angka sesuai desain: x,y permukaan atas bodi,z,lebar dasar,panjang dasar,tinggi,lebar atap,panjang atap,geserZ,warna kaca,warna atap. Ini menghasilkan 18 DIY termasuk seluruh kaca, pilar, atap. Lampu, grille dan bumper menempel bodi.')
  if (/kapal|perahu|boat|ship|yacht/i.test(subject))
    rules.push('Kapal memanjang Z. Gunakan ["outline","Lambung",0,0.5,0,1,[[-4,1.6],[-2,2.4],[2,2.4],[4,0]],"#ab947a"] untuk lambung meruncing. Ubah pusat XYZ, tinggi, pasangan [z lokal,lebar penuh] dan warna sesuai desain. Buat geladak mengikuti profil yang sama tepat di atasnya. Bila kapal layar, pasang tiang Cylinder vertikal, layar utama Right angle triangle rot [0,90,0] pusat z=posisi tiang dikurangi setengah lebar layar. Jib rot [0,-90,0] di depan tiang. Sisi tegak kedua layar menempel tiang. Hindari pagar atau tali terlepas.')
  if (/pedang|belati|sword|dagger/i.test(subject))
    rules.push('Pedang pajangan berdiri sumbu Y. Susun dari bawah ke atas: pommel, gagang, pelindung silang, bilah, ujung Regular prism. Semua segmen utama di X=Z=0 menempel ujung ke ujung menggunakan attach +y. Selesaikan seluruh bilah dahulu sebelum ornamen simetris dan permata.')
  return rules.join('\n')
}
