# Data Uni untuk Build AI

- `uni-basic-palette.json` — 246 warna panel Color > Basic Uni (41 baris x 6),
  dari screenshot user 21 Des 2026. Build AI hanya boleh memakai warna ini.
- `uni-textures.json` — 95 entri panel Texture Uni urut panel (Concrete dan
  Stone muncul dua kali), dari 11 screenshot user 21 Des 2026. Gambar
  512x512 ada di `public/textures/`, digambar ulang prosedural semirip
  thumbnail Uni, BUKAN file tekstur asli Uni. Regenerasi:
  `python3 scripts/generate-textures.py`.
- `tilingMode` dan `tilingValue` tiap tekstur sengaja `null`, menunggu
  penjelasan user. Jangan diisi dulu.
