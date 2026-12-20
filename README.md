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
- `BUILD_AI_MODEL` (menggantikan `MODEL`, default `deepseek-v4.1-flash`)

Pasang di Vercel: project **build-ai** > Settings > Environment Variables,
isi untuk Production (dan Preview kalau mau), lalu Redeploy. Tanpa env
itu endpoint menjawab `503 server_key_missing`. Semua permintaan build dan revisi AI melalui server.

Backend memvalidasi nama bagian ke 54 DIY katalog (nama karangan
dibuang) dan rate limit per IP 8 generate per 10 menit (memori per
instance serverless, rem dasar anti coin habis, bukan kuota global).

Jalan lokal dengan backend: `npx vercel dev` (isi env di `.env.local`,
lihat `.env.example`). `npm run dev` saja hanya frontend, backend
tidak tersedia untuk menghasilkan model.

## Geometri terukur
- Rencana dapat memuat ukuran XYZ serta pusat dan bentang kelompok. Server menghitung batas min/max untuk membantu menentukan bidang kontak.
- Perintah attach menghitung koordinat satu sumbu dari muka penopang dan dimensi setelah rotasi. Pratinjau dan hasil akhir memakai perhitungan yang sama.
- Untuk mobil penumpang standar, AI dapat mengirim perintah car berisi dimensi, proporsi kabin, ukuran roda dan warna. Aplikasi menguraikannya menjadi bentuk katalog yang bisa diedit. Mode Cepat memakai 44 bagian, Detail 200 dan Ultra 248 untuk perintah ini. Permintaan khusus tetap bisa memakai komponen bebas.
- Koreksi posisi simetris hanya menyelaraskan pasangan bernama kiri dan kanan dengan selisih kecil. Pemeriksaan kontak memakai perkiraan kotak batas.

## Catatan data
Mesh asli terekstrak dari APK hanya Cube, Cylinder, Sphere, Pyramid.
Bentuk DIY lain gambar ulang pendekatan dari screenshot panel Uni.
Hasil preview adalah resep bangun manual di Uni (daftar bagian, ukuran
meter, tahap), belum bisa masuk editor Uni otomatis.
Proyek ini terpisah dari Script AI.

## Panduan interaktif
Klik Panduan untuk memulai dari bagian pertama. Klik model untuk memeriksa bagian, atau pilih baris untuk kembali ke titik tersebut. Unduh TXT menyimpan seluruh urutan. Skala mengalikan bentuk dasar DIY, misalnya Square board memiliki ketebalan awal 0,1 m.
Revisi menggunakan bagian model aktif. Riwayat disimpan di browser. Impor JSON tersedia melalui Riwayat.

## Studio DIY
- Default Ultra dengan reasoning Max dan tinjauan AI aktif. Auto memakai Cepat 18–35 bagian (none), Detail 200–230 (high) dan Ultra 240–298 (max). Reasoning DeepSeek bisa diubah secara terpisah hingga max. Output padat memakai ID katalog mulai 1 dan perintah group, copy, mirror, repeat, array atau radial. Parser lama tetap menerima q. Angka merupakan panduan. Permintaan eksplisit diutamakan.
- Gambar JPEG, PNG, WebP hingga 8 MB dikonversi di perangkat menjadi JPEG, sisi panjang maksimal 896 px. Hanya kirim gambar yang boleh diproses penyedia AI. Gambar asli tidak masuk riwayat aplikasi. Analisis gambar memakai panggilan terpisah dan deskripsi disimpan bersama hasil.
- Detail dan Ultra dengan tinjauan aktif mengirim enam sudut render dalam satu JPEG untuk tinjauan tambahan berbiaya token. Ultra bisa meninjau sekali lagi jika koreksi pertama masih menyisakan bagian terlepas. Reasoning yang dipilih berlaku untuk perencanaan, penyusunan awal, revisi dan analisis. Tinjauan otomatis menggunakan keluaran langsung. Penyedia harus menerima image_url. Jika pemeriksaan gagal, hasil awal tetap tersedia.
- Cek bagian memakai perkiraan kontak kotak berorientasi, bukan simulasi fisika. Pilih bagian dalam Panduan untuk mengeditnya. Versi lama tetap di Chat.
- Aliran NDJSON membawa tiap komponen yang lolos validasi. Draf disimpan berkala di browser. Jika koneksi gagal sesudah bagian diterima, klien mencoba melanjutkan sekali dan menyimpan draf bila masih gagal. Lanjutan memerlukan panggilan AI baru. Mengunggah kembali gambar diperlukan setelah reload.
- Server menargetkan Vercel Fluid compute dengan batas fungsi 300 detik per panggilan. Klien tidak memasang timer pemutusan. Jika waktu penyedia habis sebelum ada bagian, mode Detail atau Ultra mencoba sekali lagi dengan kualitas yang sama. Permintaan pertama, tinjauan dan lanjutan masing-masing memakai kuota API.

- Satu model dibatasi 300 bagian. Peta dapat memakai grid blok rancangan AI hingga 10.000 bagian gabungan. Jumlah token yang ditampilkan berasal dari respons model saat penyedia menyertakan data penggunaan. Biaya panggilan tambahan tidak termasuk.

### Anggaran DeepSeek
Mobil penumpang standar merencanakan dimensi dan menghasilkan perintah car dalam satu panggilan. Build baru lainnya dengan Low, High, atau Max memakai panggilan perencanaan terpisah (1.024/2.048/4.096 token, maksimal 12/22/36 detik). Tanpa reasoning langsung menyusun bagian. Rencana yang tidak selesai dilewati. Penyusunan awal memakai pilihan reasoning pengguna dengan max_tokens 384000. Jika streaming belum mengirim teks model setelah 15/26/42 detik penyusunan, server menghentikan permintaan itu dan menyusun langsung dengan rencana yang tersedia. Percobaan ulang otomatis menyusun langsung untuk membatasi waktu tunggu. Ini batas permintaan, bukan jaminan kapasitas penyedia atau durasi. Lanjutan dan percobaan ulang memakai data yang ada tanpa mengulangi perencanaan. Tinjauan gambar, edit dan analisis memakai batas yang lebih kecil. Durasi fungsi tetap 300 detik per panggilan.
