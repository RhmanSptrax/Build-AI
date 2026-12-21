import {DIY_DISPLAY_CATALOG} from './diy-catalog.js'
import {unitSize} from './recipe.js'

// Local axes and topology of the preview meshes in src/diy.js.
export const shapeHints={
  Cube:'balok padat',
  Cylinder:'silinder padat sumbu Y, ban atau poros, bukan busur',
  Wedge:'prisma siku XY tinggi di -X, tebal Z',
  Sphere:'bola padat',
  Hemisphere:'mangkuk setengah bola terbuka ke +Y',
  'Eighth ball':'oktan bola dengan tiga sisi datar',
  Tube:'pipa berlubang sepanjang Y',
  'Semi tube':'setengah silinder padat sepanjang Y, datar di -Z',
  'Half U-shaped table':'ramp padat melengkung cekung di XY',
  Hexagonal:'prisma segi enam sumbu Y',
  'Regular prism':'prisma segitiga simetris XY puncak +Y, tebal Z',
  'Corner wedge':'prisma siku XY tinggi di +X',
  Pyramid:'limas segi empat puncak +Y',
  'Square frustum':'limas persegi terpancung, lebih kecil di +Y',
  'Quarter prism':'prisma trapesium XY tinggi di +X',
  Cone:'kerucut puncak +Y',
  'Cone frustum':'kerucut terpancung padat menyempit ke +Y',
  'Hollow Frustum':'kerucut terpancung berlubang sumbu Y',
  'Square board':'papan padat tipis Y',
  'Right angle triangle':'segitiga siku XY tinggi di -X tipis Z',
  'Equilateral triangle':'segitiga simetris XY tipis Z',
  'Round rectangle':'panel XY sudut membulat tipis Z',
  Circle:'cakram padat tipis Y',
  'Quarter disc':'seperempat cakram XZ tipis Y',
  'Square frame':'bingkai persegi XY lubang tembus Z',
  Ring:'torus penuh mengelilingi Y',
  Arched:'busur dangkal XY terbuka ke bawah',
  Gem:'polihedron dua belas sisi',
  Arrowhead:'panah XY ke +X',
  Pentagram:'bintang lima XY',
  Heart:'hati XY',
  Moon:'bulan sabit XY',
  'Four-leaf clover':'empat daun XY',
  'Thin Hollow Cylinder':'pipa dinding tipis sumbu Y',
  'Thick Hollow Cylinder':'pipa dinding tebal sumbu Y',
  'Thin Hollow Frustum':'kerucut terpancung berongga tipis sumbu Y',
  'Thick Hollow Frustum':'kerucut terpancung berongga tebal sumbu Y',
  'Thin Square Frame':'bingkai tipis lubang tembus Z',
  'Thick Square Frame':'bingkai tebal lubang tembus Z',
  'Thin Ring':'torus tipis sumbu Y',
  'Thick Ring':'torus tebal sumbu Y',
  'Thin Arch':'busur setengah lingkaran tipis XY terbuka ke -Y, tebal Z',
  'Thick Arch':'busur setengah lingkaran tebal XY terbuka ke -Y, tebal Z'
}
export function shapeGuide(){
  return DIY_DISPLAY_CATALOG.map(d=>d+' '+unitSize(d).join('/')+' '+shapeHints[d]).join('; ')
}
