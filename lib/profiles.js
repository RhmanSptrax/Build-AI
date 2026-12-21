import { Vector3, Euler, Matrix4, MathUtils } from 'three'

// Parametric surfaces in world metres. Each operation emits plain catalog
// rows, never another command. Recipe applies mirror after expansion.
const degrees = MathUtils.radToDeg
const point = p => Array.isArray(p) && p.length === 3 &&
  p.every(n => Number.isFinite(n) && Math.abs(n) <= 60)
const basis = (x,y) => new Euler().setFromRotationMatrix(
  new Matrix4().makeBasis(x,y,x.clone().cross(y))
).toArray().slice(0,3).map(degrees)
const names = ['archFill','spokes','loft']
export const isProfile = row => names.some(k => row?.[k] !== undefined)

export function profileRows(row) {
  if (!point(row.p) || names.filter(k => row[k] !== undefined).length !== 1 ||
      ['q','ends','curve','outline','mount'].some(k => row[k] !== undefined)) return []
  const [x,y,z] = row.p
  const rows = []
  function add(d, name, p, size, r, c = row.c) {
    rows.push({ d, l: [row.l,name].filter(Boolean).join(' '), p, size, r, c,
      t:row.t, n:row.n, x:row.x, tm:row.tm, tv:row.tv })
  }
  if (row.archFill !== undefined) {
    // Keep the shortest chord outside the opening. Overlap the outer
    // trim radius with the polygon to avoid visible triangular gaps.
    if (!point(row.archFill)) return []
    const [radius,depth,cap] = row.archFill
    if (row.d !== 'Thin Arch' || radius < .18 || depth < .055 || cap < y+radius+.05) return []
    const count = radius >= .419 ? 6 : 4
    const edge = j => {
      const a = Math.PI*j/count
      const r = j === 0 || j === count ? radius : radius*.98
      return [z-r*Math.cos(a), y+r*Math.sin(a)]
    }
    for (let j=1; j<=count; j++) {
      const [a,u] = edge(j-1), [b,v] = edge(j), h = Math.max(u,v)
      add('Cube','bahu '+j,[x,(h+cap)/2,(a+b)/2],[depth,cap-h,b-a])
      add('Wedge','busur '+j,[x,(u+v)/2,(a+b)/2],[b-a,Math.abs(v-u),depth],
        basis(new Vector3(0,0,u<v?1:-1),new Vector3(0,-1,0)))
    }
    add('Thin Arch','lis',[x,y+radius/2,z],[2*radius,radius,depth+.004],[0,90,0])
  } else if (row.spokes !== undefined) {
    if (!point(row.spokes) || !['Round rectangle','Square board'].includes(row.d)) return []
    const [count,radius,width] = row.spokes
    if (!Number.isInteger(count) || count<3 || count>16 || radius<.08 || width<(row.d === 'Round rectangle' ? .044 : .02) || width>radius/2) return []
    for (let j=0; j<count; j++) {
      const a = j*2*Math.PI/count
      const p = [x,y+radius*Math.cos(a)/2,z+radius*Math.sin(a)/2]
      // Local X runs outward, local Z faces along the axle.
      const r = basis(new Vector3(0,Math.cos(a),Math.sin(a)),new Vector3(0,-Math.sin(a),Math.cos(a)))
      add(row.d,String(j+1),p,[radius,width,.055],r)
    }
  } else {
    // A tapered shell between two horizontal rectangles. End panels and
    // side triangles share a 3-D seam from each base corner to its top.
    if (row.d !== 'Square board' || row.mirror || !Array.isArray(row.loft) || row.loft.length!==2 ||
        !row.loft.every(point)) return []
    const [[w,length,h],[top,roof,shift]] = row.loft
    const lean = (w-top)/2, slope = Math.hypot(lean,h)
    if (top<.12 || roof<.1 || h<.08 || lean<.041 || (length-roof)/2-Math.abs(shift)<.06) return []
    const mid = y+h/2
    const thickness = .056
    for (const k of [-1,1]) {
      const name = k>0?'depan':'belakang'
      const start = z+k*length/2, end = z+shift+k*roof/2
      const center = (start+end)/2, run = Math.abs(start-end), len = Math.hypot(run,h)
      const up = new Vector3(0,h/len,-k*run/len)
      add('Square board',name,[x,mid,center],[top,.032,len],[k*degrees(Math.atan2(h,run)),0,0])
      for (const side of [-1,1]) {
        const label = name+(side>0?' kanan':' kiri')
        const cx = x+side*(w+top)/4
        const inward = new Vector3(-side*lean/slope,h/slope,0)
        add('Wedge','sudut '+label,[cx,mid,center],[len,lean,thickness],
          basis(up,new Vector3(side,0,0)))
        add('Wedge','samping '+label,[cx,mid,center],[run,slope,thickness],
          basis(new Vector3(0,0,k),inward))
        const pole = new Vector3(-side*lean,h,end-start).normalize()
        add('Cylinder','pilar '+label,[cx,mid,center],[.068,Math.hypot(run,slope)+.02,.068],
          basis(new Vector3(pole.y,-pole.x,0).normalize(),pole),row.trim)
      }
    }
    for (const side of [-1,1]) {
      add('Square board',side>0?'kanan':'kiri',[x+side*(w+top)/4,mid,z+shift],
        [slope,thickness,roof],[0,0,90+side*degrees(Math.atan2(lean,h))])
    }
    add('Square board','alas atap',[x,y+h-.012,z+shift],[top+.04,.034,roof+.032],undefined,row.trim)
    add('Round rectangle','atap',[x,y+h+.016,z+shift],[top+.084,roof+.105,.08],[90,0,0],row.trim)
  }
  return rows.every(p=>point(p.p) && p.size.every(n=>n>0 && n<=30)) ? rows : []
}