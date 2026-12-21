import { MathUtils, InstancedMesh } from 'three'

// One transform convention for both interactive models and instanced maps.
// Physical dimensions are converted into catalog scales before this point.
export function positionPart(mesh, part) {
  mesh.position.fromArray(part.pos)
  mesh.scale.fromArray(part.scale)
  mesh.rotation.set(...part.rot.map(MathUtils.degToRad), 'XYZ')
  mesh.updateMatrix()
  return mesh
}

export function instanceBatch(proto, batch) {
  const mesh = new InstancedMesh(proto.geometry, proto.material, batch.length)
  mesh.userData.ids = batch.map(p=>p.id)
  batch.forEach((p,i)=>mesh.setMatrixAt(i, positionPart(proto,p).matrix))
  mesh.instanceMatrix.needsUpdate = true
  // Compute once while all instances are present, including the last
  // stage even if the first frame is only showing the foundation.
  mesh.computeBoundingBox()
  mesh.computeBoundingSphere()
  mesh.receiveShadow = true
  mesh.castShadow = true
  return mesh
}

// Keep depth precision on small decals even when viewing a whole district.
// Re-evaluate on orbit, zoom, focus and pan. The center may be off axis.
export function updateDepth(camera, center, radius) {
  if (!center || !(radius>0)) return
  const distance=camera.position.distanceTo(center)
  const near=Math.max(.001, Math.min(distance*.04, distance-radius*1.15))
  const far=Math.max(12,distance+radius*6)
  if (camera.near===near && camera.far===far) return
  camera.near=near
  camera.far=far
  camera.updateProjectionMatrix()
}

export function configureSun(sun,center,radius) {
  const r=Math.max(.01,radius)
  sun.target.position.copy(center)
  sun.position.set(1,2,1.3).setLength(4*r).add(center)
  const extent=1.05*r
  Object.assign(sun.shadow.camera, {
    left:-extent, right:extent, top:extent, bottom:-extent,
    near:2.8*r, far:5.2*r,
  })
  sun.shadow.normalBias=Math.min(.025,r*.0012)
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.needsUpdate=true
}
