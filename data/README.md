# Data Uni untuk Build AI

- `uni-basic-palette.json` — 246 warna panel Color > Basic Uni (41 baris x 6),
  dari screenshot user 21 Des 2026. Build AI hanya boleh memakai warna ini.
- `uni-textures.json` — 95 entri panel Texture Uni urut panel (Concrete dan
  Stone muncul dua kali), dari 11 screenshot user 21 Des 2026. Gambar
  512x512 ada di `public/textures/`, digambar ulang prosedural semirip
  thumbnail Uni, BUKAN file tekstur asli Uni. Regenerasi:
  `python3 scripts/generate-textures.py`.
- Tiling tekstur, dari screenshot editor Uni user 21 Des 2026 (Cube 1x1x1,
  Chip circuits): default Tiling Mode `Auto`, Tiling Value `2.00`,
  rentang 0.10–20.00. Auto = pola berulang Tiling Value kali per 1 satuan
  ukuran (0.10 pola sangat besar, 20 pola sangat kecil rapat). Stretch =
  tekstur ditarik mengikuti wajah bagian, Tiling Value = pengulangan di
  wajah itu. Manual = Tiling_X/Tiling_Y pengulangan per wajah (default
  1.00, minimum 0.10; maksimum tidak terlihat di screenshot, di sini
  dibatasi 20 mengikuti Tiling Value) dan Offset_X/Offset_Y menggeser
  pola (default 0.00, rentang -1.00 sampai 1.00). Spesifikasi lengkap ada
  di kunci `tiling` dalam `uni-textures.json` dan `lib/tiling.js`.
