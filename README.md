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
- `BUILD_AI_MODEL` (menggantikan `MODEL`, default `deepseek-v4.1-flash` dengan `reasoning_effort=low`)

Pasang di Vercel: project **build-ai** > Settings > Environment Variables,
isi untuk Production (dan Preview kalau mau), lalu Redeploy. Tanpa env
itu endpoint menjawab jujur `503 server_key_missing` dan frontend
sementara memakai generator lokal dengan label Contoh lokal jika ada pola yang sesuai.

Backend memvalidasi nama bagian ke 54 DIY katalog (nama karangan
dibuang) dan rate limit per IP 8 generate per 10 menit (memori per
instance serverless, rem dasar anti coin habis, bukan kuota global).

Jalan lokal dengan backend: `npx vercel dev` (isi env di `.env.local`,
lihat `.env.example`). `npm run dev` saja hanya frontend, backend
tidak ada sehingga jatuh ke generator lokal dengan pesan jujur.

## API key sendiri (BYOK, opsional)
Klik Pengaturan AI, isi API key, Base URL OpenAI-compatible, dan nama
model. Key hanya aktif di memori halaman sampai dimuat ulang, dikirim langsung ke penyedia HTTPS
dan tidak dikirim ke server proyek ini. Kosongkan untuk memakai AI
server situs.

## Catatan data
Mesh asli terekstrak dari APK hanya Cube, Cylinder, Sphere, Pyramid.
Bentuk DIY lain gambar ulang pendekatan dari screenshot panel Uni.
Hasil preview adalah resep bangun manual di Uni (daftar bagian, ukuran
meter, tahap), belum bisa masuk editor Uni otomatis.
Proyek ini terpisah dari Script AI.

## Panduan interaktif
Klik Panduan untuk memulai dari bagian pertama. Klik model untuk memeriksa bagian, atau pilih baris untuk kembali ke titik tersebut. Unduh TXT menyimpan seluruh urutan. Skala mengalikan bentuk dasar DIY, misalnya Square board memiliki ketebalan awal 0,1 m.
Revisi menggunakan deskripsi sebelumnya, bukan salinan geometri. Batas gabungan 500 karakter. Setiap kunjungan dimulai dengan chat kosong. Riwayat dan hasil build tersimpan di localStorage browser yang sama dan dapat dihapus melalui Riwayat. Tidak ada sinkronisasi akun. Contoh lokal mencakup delapan pola dan hanya mengenali sebagian instruksi.

## Studio DIY
- Default Ultra dengan reasoning LOW dan tinjauan AI aktif. Auto memakai Cepat 18–35 bagian (none), Detail 45–85 (low) dan Ultra 75–125 (low). Reasoning DeepSeek bisa diubah secara terpisah hingga max. Komponen identik dapat memakai q untuk daftar posisi tambahan. Angka merupakan panduan. Permintaan eksplisit diutamakan.
- Gambar JPEG, PNG, WebP hingga 8 MB dikonversi di perangkat menjadi JPEG, sisi panjang maksimal 896 px. Hanya kirim gambar yang boleh diproses penyedia AI. Gambar asli tidak masuk riwayat aplikasi. Analisis gambar memakai panggilan terpisah dan deskripsi disimpan bersama hasil.
- Detail dan Ultra dengan tinjauan aktif mengirim dua sudut render dalam satu JPEG untuk tinjauan tambahan berbiaya token. Pemeriksaan dan revisi tunggal menggunakan reasoning rendah. Penyedia harus menerima image_url. Jika pemeriksaan gagal, hasil awal tetap tersedia.
- Cek bagian memakai perkiraan kontak kotak berorientasi, bukan simulasi fisika. Pilih bagian dalam Panduan untuk mengeditnya. Versi lama tetap di Chat.
- Permintaan F1 sederhana memakai susunan lokal instan, 32/71/105 bagian sesuai mode. Deskripsi khusus atau gambar menggunakan generator.
- Aliran NDJSON membawa tiap komponen yang lolos validasi. Draf disimpan berkala di browser. Jika koneksi gagal sesudah bagian diterima, klien mencoba melanjutkan sekali dan menyimpan draf bila masih gagal. Lanjutan memerlukan panggilan AI baru. Mengunggah kembali gambar diperlukan setelah reload.
- Server menargetkan Vercel Fluid compute dengan batas fungsi 300 detik per panggilan. Klien tidak memasang timer pemutusan. Jika waktu penyedia habis sebelum ada bagian, mode Detail atau Ultra mencoba Cepat sekali. Permintaan pertama, tinjauan dan lanjutan masing-masing memakai kuota API.
