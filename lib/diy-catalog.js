// 54 DIY Uni, nama dan urutan persis panel DIY di editor Uni
// (screenshot user 20 Des 2026). Dipakai bersama frontend dan backend
// supaya validasi nama DIY tidak bisa berbeda antara keduanya.
export const DIY_CATALOG = [
  'Cube','Cylinder','Wedge','Sphere','Hemisphere','Eighth ball','Tube','Semi tube',
  'Half U-shaped table','Hexagonal','Regular prism','Corner wedge','Pyramid',
  'Square frustum','Quarter prism','Cone','Cone frustum','Hollow Frustum',
  'Square board','Right angle triangle','Equilateral triangle','Round rectangle',
  'Circle','Quarter disc','Square frame','Ring','Arched','Gem','Arrowhead',
  'Pentagram','Heart','Moon','Four-leaf clover','Body','Right hand','Left hand',
  'Head','Picture','GIF','Text','Light','Cone light','Cube Light',
  'Thin Hollow Cylinder','Thick Hollow Cylinder','Thin Hollow Frustum',
  'Thick Hollow Frustum','Thin Square Frame','Thick Square Frame','Thin Ring',
  'Thick Ring','Thin Arch','Thick Arch','Invisible Wall',
]
export const DIY_SET = new Set(DIY_CATALOG)

// Bagian karakter, ikon, lampu, dan dinding tak terlihat disembunyikan
// dari katalog TAMPIL saja. Generator, prompt, dan validator menerima
// seluruh 54 DIY katalog supaya AI tahu dan bisa memakai semuanya.
export const DIY_HIDDEN = [
  'Body','Right hand','Left hand','Head','Picture','GIF','Text',
  'Light','Cone light','Cube Light','Invisible Wall',
]
export const DIY_DISPLAY_CATALOG = DIY_CATALOG.filter((name) => !DIY_HIDDEN.includes(name))
