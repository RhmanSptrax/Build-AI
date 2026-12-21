# Build AI DIY Uni

Mode chat: ketik minta map, kendaraan, atau bangunan. AI menyusun model 3D
dari 54 DIY Uni (nama dan urutan persis panel DIY editor Uni), preview
step by step dengan animasi yang bisa diperlambat, katalog panel DIY
persis Uni dengan tanda bentuk yang dipakai.

## Jalan lokal
npm install
npm run dev

## Backend AI untuk semua pengunjung
Frontend memanggil `POST /api/generate` (Vercel serverless function di
`api/generate.js`). Key pemilik situs dibaca backend dari environment
variable Vercel, tidak pernah dikirim ke browser pengunjung:

- `KELONTONG_API_KEY` (wajib)
- `BASE_URL` (opsional, default `https://api.kelontongai.id/v1`)

Pasang di Vercel: project **build-ai** > Settings > Environment Variables,
isi untuk Production (dan Preview kalau mau), lalu Redeploy. Tanpa env
itu endpoint menjawab `503 server_key_missing`. Semua permintaan build dan revisi AI melalui server.

Backend memvalidasi nama bagian ke 54 DIY katalog (nama karangan
dibuang) dan rate limit per IP 8 generate per 10 menit (memori per
instance serverless, rem dasar anti coin habis, bukan kuota global).

Untuk memakai backend lokal, isi KELONTONG_API_KEY di .env.local sesuai
.env.example lalu jalankan npm run dev. Server Vite meneruskan /api/generate
ke handler yang sama dengan produksi. Mulai ulang setelah mengganti kunci.
Jangan masukkan kunci ke variabel VITE_ atau ke dalam kode aplikasi.

## Pembuatan model

Generator mengambil pedoman desain umum dari SKILL.md. Ukuran contoh
Aruna GT tidak dikirim. Operasi archFill, spokes dan loft diterjemahkan
di lib/profiles.js menjadi bagian DIY biasa. Generator memilih kapan
menggunakannya berdasarkan desain. Hasil tetap tunduk pada batas 300 bagian.

## Perincian prompt
Opsi Perjelas prompt singkat dengan AI aktif secara awal untuk build baru hingga 12 kata dan 110 karakter. Klien mengirim enhance bernilai true ke /api/generate. Server meminta saran visual pada DeepSeek dengan batas 1400 token dan 22 detik. Saran menyertai permintaan asli yang tetap diprioritaskan. Bila ada gambar, saran memakai hasil analisis gambar. Tahap ini tidak mengirim ulang JPEG. Bila perincian gagal, penyusunan berjalan dengan permintaan asli. Buka Prompt yang digunakan untuk melihat teks dan saran. Draf, lanjutan dan tinjauan memakai saran yang sama. Revisi dan prompt panjang melewati perincian.

## Kualitas dan penalaran
Cepat memprioritaskan siluet dan titik sambung. Detail menyelaraskan tepi serta kedalaman. Ultra memeriksa transisi permukaan dari beberapa arah. Pilihan reasoning berlaku terpisah. LOW menekankan ukuran dan titik sambung utama, HIGH memeriksa tiap kelompok dari beberapa tampak, MAX membandingkan susunan dan memeriksa kembali proporsi, warna serta orientasi. Penyedia menentukan pemakaian token aktual.

## Profil dan sambungan
- Untuk volume simetris dengan lebar berubah, AI dapat mengirim outline berupa 2 sampai 13 pasangan [z lokal, lebar penuh] berurutan pada Cube. Titik p menjadi asal lokal dan size[1] menentukan tinggi. Setiap interval dibagi menjadi inti persegi dan dua prisma Wedge saat lebarnya berubah. Ujung dapat meruncing sampai nol. Tidak ada dimensi kendaraan bawaan.
- Sambungan panel bersudut diperiksa lewat tepi luar yang berimpit. Koreksi bidang datar dan saran tinjauan tidak boleh memutus tepi tersebut. Satu dimensi tipis pada kotak dapat dialihkan ke sumbu tipis Square board bila skala katalog memungkinkan.
- Bila penyangga miring terlepas, sistem dapat memperpanjangnya sampai mengenai permukaan sambil mempertahankan ujung atas. Sistem hanya memproses penyangga yang dikenali dan masih dalam batas perubahan ukuran. Dua sisi yang mengapit panel tengah dapat menentukan lebar panel tanpa menggeser pusat.
- Pemeriksaan kotak batas memperkirakan keterhubungan. Jumlah peringatan nol belum mengukur kemiripan dengan referensi atau kehalusan semua kontur.

## Geometri terukur
- Rencana dapat memuat ukuran XYZ serta pusat dan bentang kelompok. Server menghitung batas min/max untuk membantu menentukan bidang kontak.
- AI mengirim size sebagai ukuran lokal dalam meter. Aplikasi menghitung pengali dari mesh DIY. Data lama dengan s atau scale tetap memakai pengali. ends menghubungkan dua titik, sedangkan curve dan segments membagi lengkungan Bezier menjadi panel katalog yang tetap bisa diedit.
- Cepat, Detail dan Ultra menjalankan hingga satu, dua dan tiga putaran penyelarasan panel. Pemeriksaan memakai lima sampel pada permukaan penopang dan menolak perubahan yang memutus sambungan yang terdeteksi. Pemeriksaan ini tidak menjamin semua celah hilang.
- Setiap build baru meminta rancangan komponen baru ke AI tanpa memakai model siap pakai. Riwayat dan draf tetap lokal. Hanya revisi atau lanjutan memakai bagian terdahulu.
- Untuk rangka, ends menghitung posisi dan panjang dari dua titik. Sumbu along mengikuti X pada papan dan Y pada silinder. Profil curve menerima tiga atau empat titik sebidang. Gunakan mirror bernilai "x" untuk mencerminkan posisi, orientasi dan label. Pasangan kiri dan kanan yang ditulis terpisah dapat diselaraskan bila ukuran cocok dan selisih rotasi paling besar 8 derajat.
- Induk dapat diberi key, misalnya "atap". Anak dengan mount ["atap","+y","y",0.002] dibidik dari atas melalui p. Sumbu Y lokalnya mengikuti normal segitiga yang terkena dan alas ditanam 2 mm. Bila sasaran tidak ditemukan, komponen tersebut dilewati. Nama induk hanya berlaku dalam satu respons.
- Untuk model hingga 300 bagian, Cek bagian dan tinjauan visual memeriksa jalur ke tanah memakai kotak berorientasi dengan toleransi 0,5 mm. Kelompok lepas dapat digeser bersama setelah sinar mengenai kedua permukaan di tepi kotak pembatas. Batas pergeseran per putaran untuk Cepat, Detail dan Ultra masing-masing 35, 55 dan 75 mm. Bentuk berongga dan kontak sebagian masih perlu diperiksa secara visual.

## Catatan data
Mesh asli terekstrak dari APK hanya Cube, Cylinder, Sphere, Pyramid.
Bentuk DIY lain gambar ulang pendekatan dari screenshot panel Uni.
Hasil preview adalah resep bangun manual di Uni (daftar bagian, ukuran
meter, tahap), belum bisa masuk editor Uni otomatis.
Proyek ini terpisah dari Script AI.

## Panduan interaktif
Klik Panduan untuk memulai dari bagian pertama. Klik model untuk memeriksa bagian, atau pilih baris untuk kembali ke titik tersebut. Unduh TXT menyimpan seluruh urutan. Skala mengalikan bentuk dasar DIY, misalnya Square board memiliki ketebalan awal 0,1 m.
Revisi menggunakan bagian model aktif. Riwayat disimpan di browser. Impor JSON tersedia lewat tombol Impor JSON di header, dari Riwayat, atau dengan menjatuhkan file .json ke halaman. Format yang diterima: hasil Ekspor JSON Build AI ({title, brief, parts}), file model DIY workspace ({title, totalParts, note, parts}), array bagian langsung, bungkus {model}/{result}/{data}, dan baris ringkas AI (d/l/p/size/c/t/n). Maksimal 10 MB. Model hasil impor langsung tampil, masuk riwayat browser, dan bisa direvisi atau diekspor lagi.

## Studio DIY
- Studio dimulai dengan Detail dan LOW. Pilihan High dan Max tersedia di panel pengaturan build.
- Gambar JPEG, PNG, WebP hingga 8 MB dikonversi di perangkat menjadi JPEG, sisi panjang maksimal 1280 px. Hanya kirim gambar yang boleh diproses penyedia AI. Gambar asli tidak masuk riwayat aplikasi. Analisis gambar memakai panggilan terpisah dan deskripsi disimpan bersama hasil. JPEG yang sama dikirim saat penyusunan dan sebagai pembanding saat tinjauan visual aktif. Lanjutan tanpa unggahan hanya memakai deskripsi tersimpan.
- Detail dan Ultra dengan tinjauan aktif mengirim delapan sudut render 768px per sudut dalam satu JPEG untuk tinjauan tambahan berbiaya token. Putaran tinjauan maksimal Cepat 3, Detail 5, Ultra 8, berhenti lebih awal bila geometri dan skor visual lolos. Koreksi boleh mengubah akar program (vars/anchor) dan dirakit ulang, maksimal 40 perubahan atau 24 tambahan per putaran. Perencanaan dan penulisan koordinat dilakukan terpisah. Penyedia harus menerima image_url. Jika pemeriksaan gagal, hasil awal tetap tersedia.
- Pemeriksaan memakai batas mesh, kotak berorientasi dan uji bidang pemisah pada profil tertentu. Hasilnya tetap perkiraan. Pilih bagian dalam Panduan untuk mengeditnya. Versi lama tetap di Chat.
- Aliran NDJSON membawa tiap komponen yang lolos validasi. Draf disimpan berkala di browser. Jika koneksi gagal sesudah bagian diterima, klien mencoba melanjutkan sekali dan menyimpan draf bila masih gagal. Lanjutan memerlukan panggilan AI baru. Mengunggah kembali gambar diperlukan setelah reload.
- Server menargetkan Vercel Fluid compute dengan batas fungsi 300 detik per panggilan. Klien tidak memasang timer pemutusan. Jika waktu penyedia habis sebelum ada bagian, mode Detail atau Ultra mencoba sekali lagi dengan kualitas yang sama. Permintaan pertama, tinjauan dan lanjutan masing-masing memakai kuota API.

- Satu model dibatasi 300 bagian. Peta dapat memakai grid blok rancangan AI hingga 10.000 bagian gabungan. Jumlah token yang ditampilkan berasal dari respons model saat penyedia menyertakan data penggunaan. Biaya panggilan tambahan tidak termasuk.

### DeepSeek dan anggaran token

DeepSeek V4.1 Flash adalah satu-satunya model server. Batas permintaan penyusunan adalah 32.768 token (batas efektif provider, terprobe 21 Des 2026). Penyedia dan batas waktu fungsi 300 detik tetap berlaku. Low, High dan Max menggunakan rencana ukuran terpisah hingga 1.024, 1.536 dan 2.048 token selama 15, 20 dan 25 detik. Cepat dengan Low langsung menyusun. Jika rencana tidak lengkap, proses berlanjut dengan permintaan pengguna. Penalaran panjang dimatikan saat menulis koordinat. Analisis gambar, edit satu bagian dan tinjauan masing-masing memiliki batas 4.096, 8.192 dan 16.384 token.

### Merapikan model tersimpan

Buka **Cek bagian** lalu **Rapikan sambungan** untuk memeriksa model yang sudah selesai tanpa memakai token tambahan. Perubahan disimpan sebagai versi baru. Fitur ini dilewati untuk draf, peta berulang, model di atas 300 bagian dan model dengan bagian terkunci. Pada mobil simetris, pemeriksaan dapat memisahkan panel datar yang menutup sisi ban dan menyesuaikan spakbor memakai ukuran poros yang tersedia.

### Referensi Three.js

Tujuh panduan proyek di `.agents/skills/` berasal dari
[CloudAI-X/threejs-skills](https://github.com/CloudAI-X/threejs-skills/tree/0e181866f095b5f06d005133876e926515390d95/skills)
dengan lisensi [MIT](.agents/skills/CloudAI-X-LICENSE).
Panduan membahas r186. Aplikasi memakai WebGLRenderer r160. Periksa API terhadap
versi yang terpasang sebelum mengadopsi contoh. Referensi lengkap hanya untuk
pengembangan. DeepSeek menerima aturan transformasi ringkas dari `SKILL.md`
melalui `lib/design-guide.js` saat menyusun, meninjau, atau merevisi model.
Perhitungan 3D tetap di aplikasi. Model mengirim JSON berisi komponen katalog.
