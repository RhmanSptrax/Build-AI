---
name: build-ai-diy-uni
description: Cara membangun model 3D bagus dari DIY Uni di Build AI (repo RhmanSptrax/Build-AI, live build-ai-nu-seven.vercel.app). Pakai saat membuat, memperbaiki, atau menilai model DIY Uni, katalog bentuk, warna, tekstur, tiling, atau prompt generate-nya.
---

# Build AI DIY Uni — Skill Membangun Model Bagus

Model bagus di Build AI bukan dari satu bentuk besar, tapi dari **banyak part
kecil yang tepat bentuk, tepat skala, dan tepat warna/tekstur**. Patokannya:
F1 dan Lamborghini detail yang dibuat kreator Uni dari DIY saja. Kalau hasil
terlihat kotak-kotak dan low-poly, hampir selalu karena part terlalu sedikit,
terlalu besar, dan terlalu banyak Cube.

## Data wajib (jangan mengarang di luar ini)

Semua data ada di repo ini. Build AI **wajib** memakai data ini saja, dilarang
membuat bentuk, warna, tekstur, atau tiling sendiri.

- **Bentuk DIY**: `lib/diy-catalog.js`. Total 54 nama persis panel DIY Uni,
  yang ditampilkan **43 bentuk**. Disembunyikan dari katalog tampil (tetap
  valid di sistem, model lama tidak rusak): Body, Right hand, Left hand,
  Head, Picture, GIF, Text, Light, Cone light, Cube Light, Invisible Wall.
- **Warna**: `data/uni-basic-palette.json` + `lib/palette.js`. **246 warna
  Basic** Uni (41 baris x 6). Warna di luar palet digeser ke warna palet
  terdekat oleh validasi (`snapColor`). Jangan pernah menulis hex karangan.
- **Tekstur**: `data/uni-textures.json` + `lib/textures.js`, gambar 512x512
  di `public/textures/`. **95 tekstur** urut panel Texture Uni (Concrete dan
  Stone memang muncul dua kali). Warna bagian adalah **tint** di atas
  tekstur: pakai tint putih `#ffffff` kalau tekstur mau tampil apa adanya.
- **Tiling**: `lib/tiling.js`. Default **Auto, Tiling Value 2.00**, rentang
  0.10-20.00.
  - **Auto**: pola berulang Tiling Value kali per 1 satuan ukuran. 0.10 pola
    sangat besar, 20 pola sangat kecil rapat. Pola tidak ikut memanjang saat
    bagian diskala. Ini pilihan utama untuk bahan berulang (bata, kayu,
    lantai, rumput).
  - **Stretch**: tekstur ditarik mengikuti wajah bagian, Tiling Value =
    pengulangan di wajah itu. Untuk motif tunggal yang harus pas satu wajah
    (chip, eyeball, papan nama). Hati-hati: bagian panjang membuat motif
    tertarik gepeng.
  - **Manual**: Tiling_X / Tiling_Y pengulangan absolut per wajah (default
    1.00, minimum 0.10, di sini dibatasi 20), Offset_X / Offset_Y menggeser
    pola (default 0.00, rentang -1.00 sampai 1.00). Hanya bila pengulangan
    X dan Y memang harus beda atau pola harus digeser.
  - Kunci singkat untuk AI: `tm` (mode), `tv` (value), `tx`, `ty`, `ox`,
    `oy`. Nilai default dihilangkan dari output supaya ringkas.

Kejujuran data: mesh asli Uni yang terekstrak hanya Cube, Cylinder, Sphere,
Pyramid. Bentuk lain dan semua gambar tekstur adalah gambar ulang dari
screenshot panel Uni, semirip yang bisa dibuktikan dari gambar itu. **Jangan
klaim 100% identik Uni.**

## Aturan model

1. **Fokus model utama saja.** Jangan tambah pohon, jalan, sungai, atau
   dekorasi lingkungan kalau user tidak minta. Model yang diminta adalah
   bintangnya; lingkungan hanya bila diminta eksplisit (mis. "map kota").
2. **Skala meter.** 1 satuan Uni = 1 meter. Pakai ukuran nyata: mobil
   panjang sekitar 4,5 m, F1 5,6 x 2,0 m wheelbase 3,6 m ban diameter
   0,72 m, pintu 2 m, lantai rumah 8x6 m dinding tinggi 3 m. Skala yang
   benar membuat detail terbaca benar.
3. **Part kecil banyak, bukan part besar sedikit.** Batas sistem 300 part.
   Model detail memakai 200-298 part. Satu bentuk besar polos selalu kalah
   dari puluhan part kecil yang membentuk lekuk, panel, dan detail.
4. **Cube adalah pilihan terakhir.** F1 versi pertama 155 Cube terlihat
   kotak; versi bagus Cube tinggal 3. Sebelum memakai Cube, tanya: bentuk
   melengkung/miring mana yang lebih mirip aslinya?
   - Badan membulat: Sphere, Hemisphere, Eighth ball, Cylinder, Tube,
     Semi tube, ditumpuk dan diskala tidak seragam (X/Y/Z beda).
   - Atap, hidung, sayap miring: Wedge, Corner wedge, Quarter prism,
     Half U-shaped table (ramp cekung berujung runcing).
   - Lengkung dan rangka: Arched (busur dangkal tebal sedang), Thin Arch
     (setengah lingkaran sangat tipis), Thick Arch (setengah lingkaran
     tebal padat) — ketiganya beda, jangan tertukar.
   - Roda dan cincin: Cylinder, Tube, Ring, Thin/Thick Ring, Hollow
     Cylinder/Frustum.
   - Panel tipis: Square board, Circle, Quarter disc, Round rectangle,
     Right angle triangle, Equilateral triangle.
   - Detail khas: Gem, Arrowhead, Pentagram, Heart, Moon, Four-leaf clover,
     Hexagonal, Regular prism, Square frustum, Cone, Cone frustum.
5. **Skala tidak seragam itu alat utama.** Bentuk yang sama diskala X/Y/Z
   berbeda jadi bentuk baru: Sphere gepeng jadi kubah, Cylinder tipis jadi
   piringan, Wedge panjang jadi ramp. Hampir tidak ada part bagus yang
   skalanya 1x1x1.
6. **Detail kecil wajib menempel.** Baut, lampu, spion, pegangan, engsel:
   tanam masuk (overlap) ke bagian induknya, jangan melayang dan jangan
   cuma menyentuh flush. Celah kecil terlihat jelas di screenshot.
7. **Simetri dikerjakan berpasangan.** Kiri-kanan dibuat dari part yang sama
   dicerminkan posisinya, supaya tidak miring sebelah. Cek dari depan dan
   atas, bukan cuma sudut miring yang menyembunyikan kesalahan.
8. **Warna dari palet, tekstur untuk bahan.** Permukaan polos berwarna
   memakai 246 warna Basic. Bahan nyata (kayu, bata, marmer, logam, air,
   magma) memakai tekstur + tint putih, atau tint berwarna untuk variasi.
   Glowing menyala, Gold/Silver/Alloy metalik, Translucent tembus pandang.
9. **Tiling mengikuti bahan.** Bahan berulang: Auto, value disesuaikan
   ukuran pola nyata (bata kecil value besar, ubin besar value kecil).
   Motif tunggal: Stretch. Jangan biarkan tekstur tertarik gepeng tanpa
   sengaja.

## Cara kerja (urutan yang terbukti)

1. **Tentukan siluet dulu.** Ukuran total (meter), proporsi utama, titik
   tertinggi/terlebar. Siluet salah tidak bisa diselamatkan detail.
2. **Bentuk besar membulat/miring dulu**, baru panel, baru detail kecil.
   Urutan tahap ini juga jadi urutan animasi bangun langkah demi langkah.
3. **Isi detail sampai mendekati batas part** untuk model yang memang
   diminta detail: roda berlapis (ban, velg, hub, baut), pengemudi, suspensi,
   sayap berlapis, lampu, grill, knalpot. Detail yang berkaitan dengan
   modelnya, bukan dekorasi acak.
4. **Warna dan tekstur terakhir**, dari palet dan daftar tekstur saja.
5. **Panduan meniru harus bisa diikuti**: tiap bagian punya nama DIY,
   ukuran, posisi, rotasi, warna/tekstur, dan tiling, supaya user bisa
   memasangnya satu per satu di Uni tanpa bolak-balik menebak.

## Verifikasi wajib sebelum bilang selesai

- **Screenshot dilihat sendiri ukuran penuh**, minimal sudut miring, depan,
  dan samping/atas. Probe angka saja tidak cukup; mata yang menilai mirip
  atau tidak, ada yang melayang atau tidak, thumbnail terbaca atau tidak.
- Thumbnail katalog: kanvas WebGL wajib `preserveDrawingBuffer`, kalau
  tidak thumbnail kosong semua. Sudut thumbnail harus memperlihatkan ciri
  bentuknya (ketebalan arch, cekungan Half U-shaped table), bukan
  menyembunyikannya.
- Tes repo lolos (`npm test`), build lolos (`npm run build`), lalu push dan
  verifikasi live: HTTP 200 dan bundle berubah sesuai build lokal.
- Laporkan jujur apa yang belum terbukti: generate AI ujung ke ujung,
  kemiripan 100%, maksimum Tiling_X/Y di Uni asli.

## Batas dan larangan

- Maksimum 300 part per model. Map besar butuh batas ini dinaikkan dulu.
- Jangan push commit map kota lokal tanpa perintah user; map itu sengaja
  disimpan lokal saja (main lokal ahead 1 dari origin).
- Nama DIY, warna, tekstur, tiling hanya dari data di repo. Di luar itu
  adalah karangan dan akan ditolak validasi.
- Backend `/api/generate` membaca `KELONTONG_API_KEY` dari env server;
  jangan pernah menulis nilai key di kode, file, atau chat.
- Komersial: nama dan aset Uni milik Uni. Jualan fitur AI memakai nama/
  katalog Uni berisiko tanpa izin tertulis dev Uni; iklan web biasa di
  situs panduan risikonya paling kecil.
