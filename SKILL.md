---
name: build-ai-diy-uni
description: Cara membangun model 3D bagus dari DIY Uni di Build AI (repo RhmanSptrax/Build-AI, live build-ai-nu-seven.vercel.app). Pakai saat membuat, memperbaiki, atau menilai model DIY Uni, katalog bentuk, warna, tekstur, tiling, atau prompt generate-nya.
---

# Build AI DIY Uni — Skill Membangun Model Bagus

Utamakan siluet, proporsi dan sambungan. Pilih DIY yang paling dekat dengan
profil permukaan. Tambah bagian hanya untuk memperbaiki bentuk, menopang
komponen, atau memperjelas ciri khas objek.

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
3. **Anggaran bagian.** Batas sistem 300 bagian. Sisakan ruang untuk
   memperbaiki sambungan setelah pemeriksaan dari beberapa sudut.
4. **Pilih berdasarkan profil.** Cube cocok untuk inti datar dan pengisi.
   Gunakan profil yang mengikuti kontur pada permukaan luar.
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
3. **Periksa sambungan sebelum menambah detail.** Pada mode cepat,
   sederhanakan ornamen seperti jumlah palang atau bilah. Pertahankan titik
   sambung, ruang gerak, penyangga dan simetri. Pada mode lebih tinggi,
   gunakan anggaran tambahan untuk kontur, transisi dan pemeriksaan ulang.
4. **Warna dan tekstur terakhir**, dari palet dan daftar tekstur saja.
5. **Panduan meniru harus bisa diikuti**: tiap bagian punya nama DIY,
   ukuran, posisi, rotasi, warna/tekstur, dan tiling, supaya user bisa
   memasangnya satu per satu di Uni tanpa bolak-balik menebak.

## Metode susun dari titik acuan

1. Untuk tiap desain baru, tentukan sumbu, batas ukuran, garis tengah,
   titik tumpu dan ruang kosong yang harus dipertahankan. Untuk referensi
   foto, ukur rasio dari sudut yang paling sedikit terdistorsi dan catat
   asumsi untuk sisi yang tidak terlihat.
2. Tentukan titik sambung sekali. Dua panel bertetangga mengambil ujung
   yang sama. Ubah titik acuan induk dan hitung ulang semua anak jika
   profil berubah. Contohnya bubungan dan kaki atap rumah, sumbu garpu
   dan roda motor, lunas dan penampang kapal.
3. Untuk papan memanjang di Z dari A ke B pada bidang YZ, gunakan pusat
   (A+B)/2, panjang hypot(dY,dZ), rotasi X atan2(-dY,dZ) dalam derajat.
   Urutkan dari Z kecil ke besar. Geser lapisan sepanjang normal lokal
   (0,cos X,sin X) dengan sudut dalam radian, agar sisi luar terlihat dan
   sisi dalam sedikit tertanam. Untuk arah 3D, buat basis ortonormal dari
   arah panjang dan normal, kemudian konversi ke Euler XYZ.
4. Pakai diyScale dari lib/recipe.js pada ukuran fisik lokal sebelum
   rotasi. Cek kembali physicalSize sesudah validateParts. Pakai
   mirroredPart untuk sisi berlawanan agar profil asimetris seperti
   Wedge ikut berbalik dengan benar. Ukur jarak sambungan pada permukaan
   aktual, karena kotak pembatas juga mencakup bagian kosong pada busur.
5. Periksa siluet dan cahaya yang lolos pada sambungan dari kedua sisi,
   depan, belakang dan atas. Pisahkan celah yang disengaja (ruang ban,
   bukaan jendela) dari lubang pada bodi. Periksa kilatan bidang bertumpuk
   sambil memutar kamera. Perbaiki profil dahulu, lalu tambahkan detail.

### Catatan eksperimen lokal Aruna GT

- Sumbu Y ke atas, Z positif ke depan, X nol di tengah. Pusat gandar
  di Y 0,375 m dan Z +/-1,425 m. Diameter ban 0,75 m memberi titik
  sentuh lantai Y nol. Bangun ban, pelek, rem dan hub sepusat.
  Palang memakai sudut 2*pi*j/7 + 0,19 radian.
- Rakit sasis dan roda, monokok, rumah roda, kabin, hidung, pintu,
  buritan, sayap dan corak. Kaca depan, samping dan pilar mengambil
  acuan batas bawah dan atas yang sama. Lebar setengah kabin berubah
  dari 0,786 ke 0,652 m saat tinggi berubah dari 0,774 ke 1,207 m.
- Percobaan awal menyisakan lubang segitiga di atas ban. Perbaikan
  memakai enam interval 30 derajat. Untuk sudut t dari nol hingga pi,
  gunakan Z = Zporos - r*cos(t), Y = Yporos + r*sin(t). Radius profil
  0,418 m melebar ke 0,425 m di kedua ujung agar bertemu bumper dan
  ambang. Tiap interval diisi Cube dari titik tertinggi ke bahu dan
  Wedge terbalik untuk selisih ketinggian. Thin Arch menutup tepi luar.
  Periksa jarak terdekat ke setiap ruas, termasuk tengah ruas.
- Ventilasi dan garis kap mengikuti kemiringan kap dari (Z,Y)
  (1,105 m, 0,778 m) ke (2,282 m, 0,552 m). Perubahan Z menentukan
  tinggi corak melalui interpolasi linear. Periksa sisi dan atas agar
  garis mengikuti bidang tanpa melayang.
- Aruna-GT.html menyimpan kode perakitan yang dapat dibaca di elemen
  script dengan id sumber-rakit. Tombol Unduh JSON memberi seluruh
  transformasi versi warna aktif. Angka di atas khusus eksperimen ini.
  Untuk generator, minta AI menentukan titik dan pilihan DIY baru,
  lalu hitung transformasi secara lokal. Hindari memakai ulang susunan
  mobil sebagai pola bawaan.

## Acuan transformasi Three.js

Gunakan pusat bagian sebagai pivot. Urutan transformasi titik ialah ukuran lokal, rotasi Euler XYZ (derajat di JSON), lalu posisi dunia. Pada panel miring, arahkan sumbu tipis tegak lurus permukaan. Uji kedua ujung dan keempat sudut terhadap tepi bidang penopang. Koreksi panjang atau kemiringan sebelum menggeser pusat. Sisakan ruang untuk seluruh lintasan roda di dalam lengkung.

## Pemeriksaan desain parametrik

- Mulai desain baru dari ukuran dan siluet referensi. Tentukan bidang simetri, garis tanah, batas volume, lalu titik sambungan bersama. Bedakan rongga yang disengaja dari celah salah pasang.
- Nyatakan ukuran fisik dalam meter lewat size. Gunakan vars dan anchors untuk berbagi ukuran dan ujung antarbagian. Periksa arah sumbu lokal DIY sebelum memasang panel.
- Pilih profil bawaan yang paling dekat. Gunakan curve untuk lengkungan, sweep untuk jalur ruang, orbit untuk susunan radial. Pakai mirror hanya pada pasangan simetris. Hindari lapisan ganda yang menutupi kesalahan.
- Semua mode harus menghasilkan struktur utuh. Tambahkan detail hanya bila memperjelas fungsi atau siluet. Tidak ada kuota jenis DIY maupun jumlah minimum dekorasi.
- Periksa delapan sudut saat tinjauan aktif. Nilai siluet, proporsi, sambungan, kontinuitas, orientasi, pilihan DIY, detail dan efisiensi dengan bobot 25/15/20/15/10/5/5/5. Perbaiki kelompok bermasalah saja. Berhenti jika koreksi berulang atau tidak aman.

## Generasi dan koreksi berbasis laporan

Prompt A membatasi hasil setelah ekspansi menjadi 30 bagian untuk Cepat, 60 untuk Detail dan 90 untuk Ultra. Tetapkan ukuran dan 3 sampai 8 massa terlebih dahulu. Katalog generasi hanya memuat 43 bentuk yang terlihat. Ukuran size dalam meter, scale pada JSON akhir adalah pengali mesh.

Pertahankan satu rancangan dari pratinjau sampai hasil akhir. Perbaiki kelompok yang gagal tanpa mengganti desain. Hitung kontak pada toleransi 0,5 mm dan anchor melalui jalur dari tanah. Anchor 0 menandai tanah, null menandai bagian tanpa jalur penopang. Bandingkan tampak depan, kedua sisi, atas, belakang dan sudut miring. Periksa celah, tonjolan dan detail tertutup walaupun tidak ada peringatan.

Prompt B hanya mengubah transformasi bagian yang dilaporkan dan tetangga langsung. Hapus hanya ornamen bermasalah. Pertahankan warna, jarak sumbu roda dan rentang dimensi 3%. Batasi dua putaran untuk Cepat dan Detail serta tiga untuk Ultra. Catat angka sebelum dan sesudah serta alasan. Laporkan masalah tersisa.

### Sambungan antarbagian

Beri penopang key unik. Gunakan join dengan nama penopang, muka lokal, sumbu tebal, dua koordinat relatif dari -1 hingga 1 serta kedalaman pemasangan dalam meter. Jangan masukkan posisi absolut untuk komponen terkait. Susun penopang sebelum turunan. Saat ukuran atau rotasi penopang berubah, perbarui turunan menurut urutan ketergantungan. Periksa bahwa tidak ada siklus atau sambungan yang kehilangan induk.

Pakai follow untuk ukuran relatif terhadap ukuran induk dengan selisih tetap per sumbu dan edges untuk merapatkan sisi tertentu, misalnya ambang bawah ke lantai.

Gunakan gable hanya untuk atap pelana di atas bidang horizontal persegi panjang. Turunkan dua bidang miring, dua dinding segitiga dan satu bubungan dari ukuran bidang penopang. Jangan menggandakan bagian yang dihasilkan. Periksa warna dari referensi dan ukur penetrasi dinding terhadap bidang atap.

## Verifikasi wajib sebelum bilang selesai

- **Screenshot dilihat sendiri ukuran penuh**, minimal sudut miring, depan,
  dan samping/atas. Probe angka saja tidak cukup; mata yang menilai mirip
  atau tidak, ada yang melayang atau tidak, thumbnail terbaca atau tidak.
- Thumbnail katalog: kanvas WebGL wajib `preserveDrawingBuffer`, kalau
  tidak thumbnail kosong semua. Sudut thumbnail harus memperlihatkan ciri
  bentuknya (ketebalan arch, cekungan Half U-shaped table), bukan
  menyembunyikannya.
- Untuk HTML lokal, buka file langsung dengan jaringan dinonaktifkan.
  Uji kamera, panduan, pilihan bagian dan ekspor. Pastikan tidak ada
  ketergantungan server. Patuhi batas lokal yang diminta pengguna.
- Untuk perubahan aplikasi, jalankan npm test dan npm run build.
  Push dan verifikasi live hanya bila publikasi diizinkan pengguna.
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
