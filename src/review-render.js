import * as T from 'three'
import {makeDiyMesh} from './diy.js'
import {positionPart} from './scene-fit.js'
import {render} from './geometry.js'

const views=[0,.76,[Math.PI/2,0],[Math.PI,0],[-Math.PI/2,0],[0,Math.PI/2],[0,-Math.PI/2],[-2.38,.3]]
const names=['Depan','Serong depan','Kanan','Belakang','Kiri','Atas','Bawah','Serong belakang']

async function capture(parts,size){
  if(typeof WebGLRenderingContext==='undefined')return null
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
  const scene=new T.Scene(), group=new T.Group()
  try {
    renderer.setSize(size,size,false)
    renderer.outputColorSpace=T.SRGBColorSpace
    scene.background=new T.Color('#e7edf7')
    scene.add(group,new T.HemisphereLight('#ffffff','#c2c9d2',1.55))
    for(const [intensity,x,y,z] of [[2.2,1,2,1.3],[.72,-2,1,-1]]){
      const light=new T.DirectionalLight('#ffffff',intensity)
      light.position.set(x,y,z)
      scene.add(light)
    }
    for(const p of parts)group.add(positionPart(makeDiyMesh(p.diy,p.color,p.texture,p,p.scale),p))
    const maps=group.children.map(m=>m.material.map).filter(Boolean)
    const ready=()=>maps.every(t=>t.image?.width)
    for(let i=0;i<80&&!ready();i++)await new Promise(resolve=>setTimeout(resolve,50))
    if(!ready())return null
    for(const map of maps)map.needsUpdate=true
    const box=new T.Box3().setFromObject(group,true)
    const center=box.getCenter(new T.Vector3())
    const radius=Math.max(.01,box.getSize(new T.Vector3()).length()/2)
    const canvas=document.createElement('canvas')
    canvas.width=size*4;canvas.height=size*2
    const ctx=canvas.getContext('2d')
    const camera=new T.OrthographicCamera(-1,1,1,-1,.001,8*radius)
    for(const [i,v] of views.entries()){
      const [az,el]=Array.isArray(v)?v:[v,v ? .34 : 0]
      camera.position.setFromSphericalCoords(radius*4,Math.PI/2-el,az).add(center)
      camera.up.set(0,1,0)
      if(Math.abs(el)===Math.PI/2)camera.up.set(0,0,-Math.sign(el))
      camera.lookAt(center)
      camera.updateMatrixWorld()
      const dims=box.clone().applyMatrix4(camera.matrixWorldInverse).getSize(new T.Vector3())
      const edge=Math.max(.01,dims.x,dims.y)*.60
      Object.assign(camera,{left:-edge,right:edge,top:edge,bottom:-edge})
      camera.updateProjectionMatrix()
      renderer.render(scene,camera)
      if(renderer.getContext().isContextLost())return null
      ctx.drawImage(renderer.domElement,(i%4)*size,Math.floor(i/4)*size)
    }
    return canvas
  } finally {
    for(const mesh of group.children){
      mesh.material.map?.dispose()
      mesh.material.dispose()
      if(mesh.geometry.userData.privateUV)mesh.geometry.dispose()
    }
    renderer.dispose()
    renderer.forceContextLoss()
  }
}

export async function reviewFrame(parts){
  const size=768
  let canvas
  try{canvas=await capture(parts,size)}catch{canvas=null}
  const mode=canvas?'Three.js · WebGL':'Ringan · tanpa tekstur'
  canvas??=render(parts,views,size,null,4)
  const ctx=canvas.getContext('2d')
  // The code is only in the image, never in the request text.
  const code=String(1000+Math.floor(Math.random()*9000))
  if(ctx.fillText){
    ctx.font='bold 34px sans-serif'
    for(const [i,name] of names.entries()){
      ctx.fillStyle='#172136'
      ctx.fillText((i+1)+' '+name,(i%4)*size+12,Math.floor(i/4)*size+31)
    }
    ctx.fillStyle='#172136'
    ctx.fillRect(canvas.width-255,0,255,62)
    ctx.font='bold 52px monospace'
    ctx.fillStyle='white'
    ctx.fillText('ID '+code,canvas.width-234,50)
  }
  let image
  for(const quality of [.92,.85,.74,.6,.45]){
    image=canvas.toDataURL('image/jpeg',quality)
    if(image.length<2200000)break
  }
  if(!image.startsWith('data:image/jpeg;base64,/9j/')||image.length>2200000)throw Error('Render tidak valid')
  const small=document.createElement('canvas')
  small.width=960;small.height=480
  small.getContext('2d').drawImage?.(canvas,0,0,960,480)
  return {image,mode,code,thumbnail:small.toDataURL('image/jpeg',.76)}
}
