# Build AI DIY Uni

Mode chat: ketik minta map, kendaraan, atau bangunan. AI menyusun model 3D
dari 54 DIY Uni (nama dan urutan persis panel DIY editor Uni), preview
step by step dengan animasi yang bisa diperlambat, katalog panel DIY
persis Uni dengan tanda bentuk yang dipakai.

## Jalan lokal
npm install
npm run dev

## API key (BYOK)
Klik Pengaturan AI, isi API key, Base URL OpenAI-compatible, dan nama model.
Key tersimpan di localStorage browser saja, tidak di-hardcode dan tidak
dikirim ke server proyek ini. Tanpa key, generator lokal yang bekerja.

## Catatan data
Mesh asli terekstrak dari APK hanya Cube, Cylinder, Sphere, Pyramid.
Bentuk DIY lain gambar ulang pendekatan dari screenshot panel Uni.
Hasil preview adalah resep bangun manual di Uni (daftar bagian, ukuran
meter, tahap), belum bisa masuk editor Uni otomatis.
Proyek ini terpisah dari Script AI.
