import {windowWarnings} from './window-frame.js'
import { positionPart, instanceBatch, configureSun, updateDepth } from './scene-fit.js'
import { physicalSize } from '../lib/recipe.js'
import { serialize, deserialize } from './archive.js'
import { copyGroups } from './city.js'
import BuildStatus, { updateStatus } from './BuildStatus.jsx'
import { effortFor, DEFAULT_MODEL, modelNames } from '../lib/model.js'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import * as THREE from 'three'
import { DIY_DISPLAY_CATALOG, makeDiyMesh } from './diy.js'
import { build, refineSaved } from './pipeline.js'
import { inspection, reference } from './geometry.js'
import { clipboardImageFile } from '../lib/clipboard-image.js'
import { FlatView, Options, PartEditor } from './Tools.jsx'
import { MAX_IMPORT_BYTES, parseImportedJsonText, restoreParts as restore } from '../lib/import-model.js'
import { textureLabel } from '../lib/textures.js'
import { applyChanges } from '../lib/edits.js'
import { formatTiling } from '../lib/tiling.js'
import { AXIS_FACES, axisCubeQuaternion, axisCubeViewport } from '../lib/axis-cube.js'

// Wajah kubus arah sumbu: kotak warna per sumbu dengan label putih,
// seperti kubus kecil di pojok editor Uni.
function axisFaceTexture({ label, color }) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = color
  ctx.fillRect(0, 0, 256, 256)
  ctx.strokeStyle = 'rgba(255,255,255,0.4)'
  ctx.lineWidth = 6
  ctx.strokeRect(3, 3, 250, 250)
  ctx.fillStyle = '#ffffff'
  ctx.font = '700 104px Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, 128, 134)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function releaseMesh(mesh) {
  if (mesh.isInstancedMesh) mesh.dispose()
  mesh.material.map?.dispose()
  mesh.material.dispose()
  if (mesh.geometry.userData.privateUV) mesh.geometry.dispose()
}

function ReviewHistory({model}){
  const popup=useRef(null)
  if(model.source!=='server'||model.verified==null)return null
  const rounds=model.reviews||[]
  const glazing=windowWarnings(model.parts)
  const passed=model.verified&&!glazing.length
  return <section className="review-log">
    <strong className={passed?'pass':'check'}>{passed?'✓ Lolos pemeriksaan':'Perlu ditinjau'}</strong>
    {!!glazing.length&&<small>{glazing[0].reason}. Buka Cek bagian untuk merapikan tanpa token.</small>}
    {rounds.length>0 ? <>
      <button onClick={()=>popup.current.showModal()}>Lihat {rounds.length} tinjauan</button>
      <dialog ref={popup} aria-label="Riwayat pemeriksaan">
        <div className="setting-title"><h2>Riwayat pemeriksaan</h2><button onClick={()=>popup.current.close()}>Tutup</button></div>
        <p>Setiap gambar menampilkan delapan sudut. Kode yang cocok menandakan AI berhasil membaca ID pada gambar.</p>
        {rounds.map(r=><section key={r.pass}>
          <strong>Putaran {r.pass} · {r.effort} {r.score!=null?' · '+r.score+'/100':''}</strong>
          <small>{r.mode} · {r.read?'Kode terbaca':'Kode belum terkonfirmasi'}</small>
          {r.image?.startsWith('data:image/jpeg;base64,') && <img loading="lazy" src={r.image} alt={'Delapan sudut putaran '+r.pass}/>}
          {r.count && <small>{r.count} bagian · {r.issues} peringatan geometris</small>}
          {r.accepted&&<p>Koreksi sebelumnya diterima.</p>}
          {r.findings?.map((f,i)=><p key={i}>{f}</p>)}
          <p>{r.reason}</p>
        </section>)}
      </dialog>
    </>:<small>{model.reviewSkipped||"Tidak ada rekaman tinjauan visual."}</small>}
  </section>
}

function Scene({ ghost, commands, parts, progress, selectedId, onSelect }) {
  const [failed, setFailed] = useState(false)
  const mountRef = useRef(null)
  const stateRef = useRef({})
  useEffect(() => {
    const mount = mountRef.current
    let renderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true })
    } catch {
      setFailed(true)
      return
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.shadowMap.enabled = true
    renderer.outputColorSpace = THREE.SRGBColorSpace
    const anisotropy = Math.min(8,renderer.capabilities.getMaxAnisotropy())
    mount.appendChild(renderer.domElement)
    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#e7edf7')
    scene.fog = new THREE.Fog('#e7edf7', 65, 180)
    const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 1200)
    scene.add(new THREE.HemisphereLight('#ffffff', '#c2c9d2', 1.55))
    const rim = new THREE.DirectionalLight('#ffffff', .72)
    rim.position.set(-2,1,-1)
    scene.add(rim)
    const sun = new THREE.DirectionalLight('#ffffff', 2.2)
    sun.position.set(14, 20, 10)
    sun.castShadow = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    sun.shadow.autoUpdate = false
    const shadowSize = Math.min(renderer.capabilities.maxTextureSize, 2048)
    sun.shadow.mapSize.set(shadowSize,shadowSize)
    scene.add(sun)
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(500, 500),
      new THREE.ShadowMaterial({ opacity: 0.16 }),
    )
    ground.rotation.x = -Math.PI / 2
    ground.position.y = -0.015
    ground.receiveShadow = true
    const grid = new THREE.GridHelper(240, 240, 0x97adcc, 0xbccde5)
    grid.material.transparent = true
    grid.material.opacity = 0.52
    grid.position.y = -0.01
    scene.add(ground, grid, sun.target)
    const group = new THREE.Group()
    scene.add(group)
    const el = renderer.domElement
    const controls = new OrbitControls(camera, el)
    controls.maxPolarAngle = Math.PI / 2 - 0.03
    controls.minDistance = 0.5
    controls.maxDistance = 850
    // Kubus arah sumbu (X merah, Y hijau, Z biru) di pojok kanan
    // atas, digambar sebagai overlay sesudah scene utama dan
    // berputar mengikuti kamera seperti kubus arah di Uni.
    const axisScene = new THREE.Scene()
    const axisCamera = new THREE.PerspectiveCamera(30, 1, 0.1, 10)
    axisCamera.position.set(0, 0, 3.6)
    axisCamera.lookAt(0, 0, 0)
    const axisCube = new THREE.Mesh(
      new THREE.BoxGeometry(1.05, 1.05, 1.05),
      AXIS_FACES.map((face) => new THREE.MeshBasicMaterial({ map: axisFaceTexture(face) })),
    )
    axisCube.add(
      new THREE.LineSegments(
        new THREE.EdgesGeometry(axisCube.geometry),
        new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }),
      ),
    )
    axisScene.add(axisCube)
    const draw = () => {
      const w = mount.clientWidth
      const h = mount.clientHeight
      if (!w || !h) return
      updateDepth(camera,stateRef.current.center,stateRef.current.radius)
      renderer.setViewport(0, 0, w, h)
      renderer.render(scene, camera)
      const vp = axisCubeViewport(w, h)
      if (w > vp.size + 28 && h > vp.size + 28) {
        const q = axisCubeQuaternion(camera.quaternion)
        axisCube.quaternion.set(q.x, q.y, q.z, q.w)
        renderer.autoClear = false
        renderer.setScissorTest(true)
        renderer.setScissor(vp.x, vp.y, vp.size, vp.size)
        renderer.setViewport(vp.x, vp.y, vp.size, vp.size)
        renderer.clearDepth()
        renderer.render(axisScene, axisCamera)
        renderer.setScissorTest(false)
        renderer.autoClear = true
        renderer.setViewport(0, 0, w, h)
      }
    }
    controls.addEventListener('change', draw)
    window.addEventListener('texture-ready', draw)
    let start
    el.onpointerdown = (e) => {
      start = e.isPrimary ? [e.clientX, e.clientY] : null
    }
    el.onpointerup = (e) => {
      if (start && Math.hypot(e.clientX - start[0], e.clientY - start[1]) < 5) {
        const r = el.getBoundingClientRect()
        // Klik di kubus arah pojok kanan atas bukan memilih bagian.
        const vp = axisCubeViewport(r.width, r.height)
        if (e.clientX - r.left >= vp.x && e.clientY - r.top <= vp.size + 14) {
          start = null
          return
        }
        const mouse = new THREE.Vector2(
          ((e.clientX - r.left) / r.width) * 2 - 1,
          -((e.clientY - r.top) / r.height) * 2 + 1,
        )
        const ray = new THREE.Raycaster()
        camera.updateMatrixWorld()
        group.updateMatrixWorld()
        ray.setFromCamera(mouse, camera)
        const hit = ray.intersectObjects(
          group.children.filter((c) => c.visible),
          false,
        )[0]
        if (hit)
          stateRef.current.onSelect?.(hit.object.userData.ids?.[hit.instanceId] ?? hit.object.userData.partId)
      }
      start = null
    }
    const fit = (front = false) => {
      const { center, radius } = stateRef.current
      if (!center) return
      const half = THREE.MathUtils.degToRad(camera.fov / 2)
      const dist = (radius * 1.07) / Math.sin(Math.min(half, Math.atan(Math.tan(half) * camera.aspect)))
      controls.target.copy(center)
      camera.position
        .copy(front ? new THREE.Vector3(0, 0.03, 1) : new THREE.Vector3(0.58, 0.47, 1))
        .setLength(dist)
        .add(center)
      configureSun(sun,center,radius)
      controls.minDistance = Math.min(.5, radius*.2)
      controls.maxDistance = Math.max(850,dist*2)
      scene.fog.near = dist + radius * 1.25
      scene.fog.far = dist + radius * 5
      controls.update()
      draw()
    }
    commands.current = (action) => {
      if (action?.pos) {
        const direction = camera.position.clone().sub(controls.target).normalize()
        controls.target.set(...action.pos)
        camera.position
          .copy(controls.target)
          .addScaledVector(direction, Math.max(1.5, Math.hypot(...physicalSize(action)) * 2))
        controls.update()
      } else if (typeof action === 'number') {
        camera.position.sub(controls.target).multiplyScalar(action).add(controls.target)
        controls.update()
      } else fit(action === 'front')
    }
    const resize = () => {
      const w = mount.clientWidth,
        h = mount.clientHeight
      if (!w || !h) return
      renderer.setSize(w, h)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      fit()
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(mount)
    stateRef.current = { group, fit, draw, sun, anisotropy }
    return () => {
      window.removeEventListener('texture-ready', draw)
      ro.disconnect()
      controls.removeEventListener('change',draw)
      controls.dispose()
      group.children.forEach(releaseMesh)
      for (const m of [grid, ground]) {
        m.geometry.dispose()
        m.material.dispose()
      }
      axisCube.geometry.dispose()
      axisCube.material.forEach((m) => {
        m.map.dispose()
        m.dispose()
      })
      axisCube.children.forEach((m) => {
        m.geometry.dispose()
        m.material.dispose()
      })
      sun.shadow.dispose()
      renderer.dispose()
      mount.removeChild(el)
    }
  }, [commands])

  useEffect(() => {
    stateRef.current.onSelect = onSelect
  }, [onSelect])

  useEffect(() => {
    const { group } = stateRef.current
    if (!group) return
    const append =
      parts.length <= 300 && group.children.length <= parts.length &&
      group.children.every((m, i) => m.userData.original === parts[i])
    if (!append) {
      group.children.forEach(releaseMesh)
      group.clear()
    }
    const makePart = p => {
      const mesh = makeDiyMesh(p.diy, p.color, p.texture, p, p.scale)
      if (mesh.material.map) mesh.material.map.anisotropy = stateRef.current.anisotropy
      return mesh
    }
    if (parts.length > 300) {
      const batches = new Map()
      for (const p of parts) {
        const key = JSON.stringify([
          p.diy,
          p.color,
          p.texture !== 'No texture' && p.tilingMode === 'Auto' ? p.scale : null,
          p.texture,
          p.textureSlug,
          p.tilingMode,
          p.tilingValue,
          p.tilingX,
          p.tilingY,
          p.offsetX,
          p.offsetY,
        ])
        if (!batches.has(key)) batches.set(key, [])
        batches.get(key).push(p)
      }
      for (const batch of batches.values()) {
        const p = batch[0]
        const mesh = instanceBatch(makePart(p), batch)
        group.add(mesh)
      }
    } else
      parts.forEach((p, i) => {
        if (group.children[i]) return
        const mesh = positionPart(makePart(p),p)
        mesh.userData = {
          original: p,
          opacity: mesh.material.opacity,
          partId: p.id,
          index: i,
          baseY: p.pos[1],
        }
        group.add(mesh)
      })
    const sphere = new THREE.Box3().setFromObject(group).getBoundingSphere(new THREE.Sphere())
    sphere.radius = Math.max(.01,sphere.radius)
    Object.assign(stateRef.current, sphere)
    stateRef.current.fit()
  }, [parts])

  useEffect(() => {
    const { group } = stateRef.current
    if (!group) return
    group.children.forEach((mesh) => {
      if (mesh.isInstancedMesh) {
        const ids = mesh.userData.ids
        let lo = 0,
          hi = ids.length
        while (lo < hi) {
          const mid = (lo + hi) >> 1
          if (ids[mid] <= Math.ceil(progress)) lo = mid + 1
          else hi = mid
        }
        mesh.count = lo
        mesh.visible = lo > 0
        return
      }
      const t = progress - mesh.userData.index // 0..1 animasi jatuh
      mesh.visible = t > 0 || (ghost && t === 0)
      if (ghost && t === 0) {
        mesh.position.y = mesh.userData.baseY
        mesh.material.transparent = true
        mesh.material.opacity = 0.22
      }
      if (t > 0 && t < 1) {
        const e = 1 - Math.pow(1 - t, 3)
        const lift = Math.min(1.5, stateRef.current.radius * .35)
        mesh.position.y = mesh.userData.baseY + (1 - e) * lift
        mesh.material.transparent = true
        mesh.material.opacity = e * mesh.userData.opacity
      } else if (t >= 1) {
        mesh.position.y = mesh.userData.baseY
        if (mesh.material.opacity !== undefined && !mesh.userData.keepOpacity) {
          mesh.material.transparent = mesh.userData.opacity < 1
          mesh.material.opacity = mesh.userData.opacity
        }
      }
      mesh.material.depthWrite = !mesh.material.transparent
      mesh.castShadow = mesh.visible && !(ghost && t===0)
      const sel = mesh.userData.partId === selectedId
      if (mesh.material.emissive) {
        mesh.material.emissive.copy(mesh.material.color)
        mesh.material.emissiveIntensity = sel ? 0.6 : mesh.userData.original.texture === 'Glowing' ? 1 : 0
      }
    })
    stateRef.current.sun.shadow.needsUpdate = true
    stateRef.current.draw()
  }, [progress, selectedId, parts, ghost])

  return (
    <div
      ref={mountRef}
      className="scene"
      role="img"
      aria-label="Tampilan 3D. Kubus arah di pojok kanan atas: X merah, Y hijau, Z biru, mengikuti rotasi kamera."
      title="Kubus arah: X merah · Y hijau · Z biru"
    >
      {failed && <FlatView commands={commands} parts={parts} progress={progress} selected={selectedId} />}
    </div>
  )
}

function Catalog({ usedCounts, onPick }) {
  const [thumbs, setThumbs] = useState({})
  useEffect(() => {
    let renderer
    try {
      // preserveDrawingBuffer wajib: tanpa itu toDataURL mengambil
      // kanvas kosong dan semua thumbnail katalog tampil blank.
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
    } catch {
      return
    }
    renderer.setSize(220, 180)
    const scene = new THREE.Scene()
    scene.add(new THREE.HemisphereLight('#ffffff', '#555f6e', 1.55))
    const sun = new THREE.DirectionalLight('#ffffff', 2.6)
    sun.position.set(3, 5, 4)
    scene.add(sun)
    const fill = new THREE.DirectionalLight('#dbe7ff', 0.9)
    fill.position.set(-4, 2, -3)
    scene.add(fill)
    const camera = new THREE.PerspectiveCamera(36, 220 / 180, 0.1, 50)
    camera.position.set(2.15, 1.65, 2.75)
    camera.lookAt(0, 0, 0)
    // Sudut ikon mengikuti panel Uni: lempeng dan rangka rebah,
    // prisma segitiga tegak. Arch diputar menghadap kamera supaya
    // wajah ujung lengkungnya terlihat: ketebalan Thin/Thick Arch
    // dan busur dangkal Arched langsung terbaca di thumbnail kecil.
    // Rotasi Y negatif menyembunyikan wajah itu di balik lembaran
    // lengkungnya, sehingga ketiganya tampak sama persis.
    const view = {
      'Right angle triangle': [-1.25, 0, 0.25],
      'Equilateral triangle': [-1.25, 0, 0.25],
      'Round rectangle': [-0.9, 0.65, 0],
      'Square frame': [-1.25, 0.6, 0],
      'Thin Square Frame': [-1.25, 0.6, 0],
      'Thick Square Frame': [-1.25, 0.6, 0],
      'Regular prism': [1.45, 0, 0],
      Wedge: [0, 0.55, 0],
      'Corner wedge': [0, 0.45, 0],
      Arched: [-0.18, 0.38, 0],
      'Thin Arch': [-0.18, 0.38, 0],
      'Thick Arch': [-0.18, 0.38, 0],
      'Eighth ball': [0, -0.7, 0],
      Arrowhead: [0, 0.45, 0],
      // Ramp setengah-U diputar supaya permukaan cekung dan ujung
      // depan runcingnya menghadap kamera, bukan belakang tegaknya.
      'Half U-shaped table': [-0.12, 1.85, 0],
      Pentagram: [0, 0.55, 0.12],
      Heart: [0, 0.55, -0.2],
      Moon: [0, 0.55, 0.15],
      'Four-leaf clover': [0, 0.55, 0.1],
    }
    const out = {}
    DIY_DISPLAY_CATALOG.forEach((name) => {
      const mesh = makeDiyMesh(name, '#ffffff')
      mesh.geometry.computeBoundingBox()
      const size = mesh.geometry.boundingBox.getSize(new THREE.Vector3())
      const fit = 1.22 / Math.max(size.x, size.y, size.z)
      mesh.scale.setScalar(fit)
      mesh.rotation.set(...(view[name] || [0, 0, 0]))
      scene.add(mesh)
      renderer.render(scene, camera)
      out[name] = renderer.domElement.toDataURL()
      scene.remove(mesh)
      releaseMesh(mesh)
    })
    renderer.dispose()
    setThumbs(out)
  }, [])
  return (
    <div className="catalog">
      <div className="catalog-head">DIY · {DIY_DISPLAY_CATALOG.length} bentuk</div>
      <div className="catalog-grid">
        {DIY_DISPLAY_CATALOG.map((name) => {
          const count = usedCounts[name] || 0
          return (
            <button
              disabled={!count}
              key={name}
              className={'diy-cell' + (count ? ' used' : '')}
              onClick={() => onPick(name)}
              title={name}
            >
              {thumbs[name] ? <img src={thumbs[name]} alt={name} /> : <span className="diy-wait" />}
              <span className="diy-name">{name}</span>
              <span className="diy-count">{count ? 'dipakai ×' + count : 'belum dipakai'}</span>
            </button>
          )
        })}
      </div>
      <p className="catalog-note">Pilih bentuk yang dipakai untuk melihat posisinya di model.</p>
    </div>
  )
}

const ideas = [
  'Rumah dua lantai atap biru',
  'Mobil merah',
  'Kapal layar',
  'Kastil',
  'Map kota kecil',
  'Robot lucu',
]
const format = (values) => values.map((v) => Number(v.toFixed(5))).join(' / ')
const source = {
  draft: 'Draf',
  manual: 'Edit manual',
  fitted: 'Sambungan dirapikan',
  server: 'AI server',
}

function guideRows(parts) {
  const copies = copyGroups(parts),
    rows = []
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i],
      copy = copies.get(p.id)
    if (copy) {
      rows.push({
        ...p,
        copy,
        label:
          'Grup & Salin #' +
          copy.base +
          '–' +
          (copy.base + copy.end - p.id) +
          ' · geser ' +
          format(copy.delta) +
          ' m',
      })
      i = copy.end - 1
    } else rows.push(p)
  }
  return rows
}
function linesFor(model) {
  return guideRows(model.parts).map((p) =>
    p.copy
      ? p.id + '. ' + p.label
      : [
          p.id +
            '. ' +
            p.label +
            ' — ' +
            p.diy +
            ' ' +
            p.color +
            (p.texture && p.texture !== 'No texture'
              ? ' · tekstur ' + textureLabel(p) + ' · ' + formatTiling(p)
              : ''),
          'Tahap ' + p.step + ' • ' + p.stepName,
          'Posisi ' + format(p.pos) + ' | Skala ' + format(p.scale) + ' | Rotasi ' + format(p.rot),
        ].join('\n'),
  )
}
function DiagnosticExport({model}) {
  const [status,setStatus]=useState('')
  const pending=status==='Menyiapkan gambar…'
  async function save(){
    const note=window.prompt('Bagian mana yang salah? Contoh: #24 kusen kiri terbalik. Opsional. ZIP berisi prompt, model lengkap, audit dan 8 sudut. Hanya diunduh ke perangkat.')
    if(note===null)return
    setStatus('Menyiapkan gambar…')
    try{
      const {downloadDiagnostics}=await import('./diagnostics.js')
      await downloadDiagnostics(model,note.slice(0,1000))
      setStatus('ZIP siap. Kirim file ZIP ke chat untuk diperiksa.')
    }catch{
      setStatus('Gambar gagal dibuat. Gunakan Ekspor JSON dan sertakan tangkapan layar.')
    }
  }
  return <><button disabled={pending||model.parts.length>300} onClick={save}>Ekspor diagnostik · ZIP</button>
    <small role="status">{model.parts.length>300?'Diagnostik tersedia hingga 300 bagian.':status}</small></>
}

function download(model) {
  const rows = linesFor(model)
  const link = document.createElement('a')
  link.href = URL.createObjectURL(
    new Blob(
      [
        [model.title, 'Urutan X / Y / Z. Posisi pusat (m), skala DIY, rotasi (°). Y ke atas.', ...rows].join(
          '\n\n',
        ),
      ],
      { type: 'text/plain;charset=utf-8' },
    ),
  )
  link.download = 'Panduan-DIY.txt'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

function exportJson(model) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify({ title: model.title, brief: model.brief, parts: model.parts, ...(model.source==="server"?{reviews:model.reviews,verified:model.verified}:{}), ...(!model.changed && model.pemeriksaan ? {rencana:model.rencana,pemeriksaan:model.pemeriksaan,koreksi:model.koreksi}: {}) })], {
      type: 'application/json',
    }),
  )
  link.download = 'Build-AI.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
const emptyModel = { parts: [], brief: '' }
const prefix = 'buildai.chat.'
function loadHistory() {
  const rows = []
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix)) continue
      try {
        const item = deserialize(localStorage.getItem(key))
        if (
          key === prefix + item.id &&
          Array.isArray(item.messages) &&
          item.messages[0]?.user &&
          typeof item.messages[0].text === 'string' &&
          item.messages.every(
            (m) =>
              typeof m.text === 'string' &&
              (!m.result ||
                (typeof m.result.brief === 'string' &&
                  typeof m.result.title === 'string' &&
                  Array.isArray(m.result.parts) &&
                  m.result.parts.length &&
                  m.result.parts.every(
                    (p) =>
                      p &&
                      typeof p.label === 'string' &&
                      [p.pos, p.scale, p.rot].every(
                        (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite),
                      ),
                  ))),
          )
        ) {
          for (const m of item.messages)
            if (m.result) {
              m.result.parts = restore(m.result.parts)
              if (m.result.original) m.result.original = restore(m.result.original)
            }
          rows.push(item)
        }
      } catch {}
    }
  } catch {}
  return rows.sort((a, b) => b.updated - a.updated)
}

export default function App() {
  const [model, setModel] = useState(emptyModel)
  const [history, setHistory] = useState(loadHistory)
  const [chatId, setChatId] = useState(() => crypto.randomUUID())
  const [warning, setWarning] = useState('')
  const [draggingJson, setDraggingJson] = useState(false)
  const dragDepth = useRef(0)
  const archive = useRef(null),
    importFile = useRef(null)
  const dirty = useRef(false)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState(null)
  const request = useRef(null)
  const [tab, setTab] = useState('Chat')
  const [revise, setRevise] = useState(false)
  const [progress, setProgress] = useState(model.parts.length)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [focus, setFocus] = useState(null)
  const chat = useRef(null),
    commands = useRef(null),
    active = useRef(null)
  const [effort, setEffort] = useState('low')
  const [enhance, setEnhance] = useState(true)
  const [reviewEnabled, setReviewEnabled] = useState(true)
  const [quality, setQuality] = useState('Detail')
  const [image, setImage] = useState(null)
  const [imageError, setImageError] = useState('')
  const [reading, setReading] = useState(false)
  const [draft, setDraft] = useState(null)
  const [fitNotice,setFitNotice] = useState('')
  const [editing, setEditing] = useState(null)
  const editor = useRef(null),
    checks = useRef(null)
  const parts = draft ?? model.parts
  const guide = useMemo(() => guideRows(parts), [parts])
  const nextCopy = useMemo(() => new Map(guide.filter((p) => p.copy).map((p) => [p.id, p.copy.end])), [guide])
  const issues = useMemo(() => {
    if (busy) return []
    const warnings = inspection(parts)
    if (!draft && !model.changed) {
      for (const id of model.pemeriksaan?.terkubur || []) {
        if (parts[id-1]) warnings.push({id, reason:'Tertutup penuh oleh bagian lain'})
      }
    }
    return warnings
  }, [parts, busy, draft, model.changed, model.pemeriksaan])
  const showing = draft ? parts.length : progress
  useEffect(() => {
    if (editing) editor.current.showModal()
  }, [editing])
  const index = Math.min(parts.length - 1, Math.max(0, Math.ceil(showing) - 1))
  const current = parts[index]
  const selected = focus || (tab === 'Panduan' && progress > 0 ? current?.id : null)
  const counts = useMemo(() => parts.reduce((c, p) => ({ ...c, [p.diy]: (c[p.diy] || 0) + 1 }), {}), [parts])
  const steps = useMemo(() => parts.filter((p, i) => p.step !== parts[i - 1]?.step), [parts])
  const limit = 500
  const [compare, setCompare] = useState(false)
  const [onlyChanges, setOnlyChanges] = useState(false)
  useEffect(() => {
    if (tab !== 'Panduan') setCompare(false)
  }, [tab])
  const versions = messages.flatMap((m) => (m.result ? [m.result] : []))
  const version = versions.indexOf(model)
  const chosen = parts[selected - 1]
  const scopeId = focus || (progress > 0 && progress < parts.length ? Math.ceil(progress) : null)
  useEffect(() => {
    if (!busy && !playing && model.parts.length && version >= 0) {
      try {
        localStorage.setItem('guide:' + chatId, JSON.stringify([version, Math.ceil(progress)]))
      } catch {}
    }
  }, [version, model, chatId, progress, playing, busy])
  async function importJsonFile(file) {
    if (!file || busy) return
    try {
      if (file.size > MAX_IMPORT_BYTES) throw Error('File JSON terlalu besar (maksimal 10 MB).')
      const result = parseImportedJsonText(await file.text(), file.name)
      switchChat()
      dirty.current = true
      setWarning('')
      setMessages([
        { user: true, text: result.title },
        { text: 'Diimpor dari JSON · ' + result.parts.length + ' bagian', result },
      ])
      open(result)
    } catch (error) {
      archive.current?.close()
      setWarning(error?.message || 'File JSON tidak valid.')
    }
  }
  function importJson(e) {
    const file = e.target.files[0]
    e.target.value = ''
    importJsonFile(file)
  }
  function jsonDragFile(e) {
    return [...(e.dataTransfer?.files || [])].find(
      (f) => f.type === 'application/json' || /\.json$/i.test(f.name),
    )
  }
  function onJsonDragEnter(e) {
    if (![...(e.dataTransfer?.types || [])].includes('Files')) return
    e.preventDefault()
    dragDepth.current += 1
    setDraggingJson(true)
  }
  function onJsonDragLeave(e) {
    if (![...(e.dataTransfer?.types || [])].includes('Files')) return
    dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (!dragDepth.current) setDraggingJson(false)
  }
  function onJsonDrop(e) {
    if (![...(e.dataTransfer?.types || [])].includes('Files')) return
    e.preventDefault()
    dragDepth.current = 0
    setDraggingJson(false)
    const file = jsonDragFile(e)
    if (file) importJsonFile(file)
    else setWarning('File yang dijatuhkan bukan JSON. Jatuhkan file .json model Build AI.')
  }

  useEffect(() => {
    try {
      localStorage.removeItem('buildai.apiKey')
    } catch {}
  }, [])
  useEffect(() => {
    if (chat.current) chat.current.scrollTop = chat.current.scrollHeight
  }, [messages, tab, busy])
  useEffect(() => {
    if (tab === 'Panduan') active.current?.scrollIntoView({ block: 'nearest' })
  }, [tab, index, selected])
  useEffect(() => {
    if (!playing) return
    let frame,
      last = performance.now()
    const tick = (now) => {
      const dt = Math.min(100, now - last) / 1000
      last = now
      setProgress((p) => Math.min(parts.length, nextCopy.get(Math.floor(p) + 1) ?? p + dt * speed))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, speed, parts, nextCopy])
  useEffect(() => {
    if (progress >= parts.length) setPlaying(false)
  }, [progress, parts])

  useEffect(() => {
    if (!dirty.current || !messages.length || busy) return
    dirty.current = false
    const item = {
      id: chatId,
      name: history.find((h) => h.id === chatId)?.name,
      updated: Date.now(),
      messages,
    }
    setHistory((old) => [item, ...old.filter((c) => c.id !== chatId)])
    try {
      localStorage.setItem(prefix + chatId, serialize(item))
      setWarning('')
    } catch {
      setWarning('Riwayat terbaru belum tersimpan. Periksa ruang penyimpanan browser.')
    }
  }, [messages, busy, chatId])

  async function attachImage(file) {
    setReading(true)
    setImageError('')
    try {
      setImage(await reference(file))
    } catch (err) {
      setImageError(err.message)
    } finally {
      setReading(false)
    }
  }
  // Ctrl+V gambar: nempel sebagai thumbnail di atas kotak ketik,
  // tanpa upload manual. Paste teks biasa tidak diganggu.
  function handlePaste(e) {
    if (busy || reading) return
    const file = clipboardImageFile(e.clipboardData)
    if (!file) return
    e.preventDefault()
    attachImage(file)
  }
  useEffect(() => {
    if (tab !== 'Chat' || busy || reading) return
    const onPaste = (e) => {
      // Di dalam composer ditangani onPaste form; di dialog/input lain
      // (mis. API key) jangan rebut paste pengguna.
      if (e.target.closest?.('.composer, dialog, input, select, textarea, [contenteditable]')) return
      handlePaste(e)
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  })
  function switchChat(item) {
    if (busy) return
    if (!item) {
      setEnhance(true)
      setReviewEnabled(true)
    }
    setImage(null)
    const thread = item?.messages || []
    setChatId(item?.id || crypto.randomUUID())
    setMessages(thread)
    const builds = thread.flatMap((m) => (m.result ? [m.result] : []))
    let saved
    try {
      saved = JSON.parse(localStorage.getItem('guide:' + item?.id))
    } catch {}
    open(builds[saved?.[0]] || builds.at(-1) || emptyModel)
    if (builds[saved?.[0]] && Number.isInteger(saved[1]))
      setProgress(Math.max(0, Math.min(saved[1], builds[saved[0]].parts.length)))
    setTab('Chat')
    setInput('')
    archive.current.close()
  }
  function removeChat(item) {
    if (!window.confirm('Hapus percakapan dan semua hasil build di dalamnya?')) return
    try {
      localStorage.removeItem('guide:' + item.id)
      localStorage.removeItem(prefix + item.id)
    } catch {
      window.alert('Riwayat gagal dihapus.')
      return
    }
    setHistory((old) => old.filter((c) => c.id !== item.id))
    if (item.id === chatId) switchChat()
  }
  function seek(n) {
    setPlaying(false)
    setFocus(null)
    setProgress(Math.max(0, Math.min(parts.length, n)))
  }
  function inspectCopy(p) {
    seek(p.copy.end)
    setFocus(p.id)
  }
  function inspect(id) {
    if (busy) return
    seek(Math.max(id, Math.ceil(progress)))
    setFocus(id)
    setTab('Panduan')
  }
  function open(result) {
    setCompare(false)
    setOnlyChanges(false)
    setModel(result)
    setProgress(result.parts.length)
    setFocus(null)
    setPlaying(false)
    setRevise(false)
  }
  function record(result, text) {
    dirty.current = true
    open(result)
    setTab('Chat')
    setMessages((m) => [...m, { text, result }])
  }
  async function send(value = input, target = null, resume = null, recheck = false) {
    const prompt = value.trim() || (image ? 'Buat model DIY sesuai gambar referensi.' : '')
    if (!prompt || busy || reading || prompt.length > (target || resume ? 500 : limit)) return
    const brief = prompt
    const mode = resume?.quality || quality
    const fresh = !target && !revise && !resume && !recheck
    if(!recheck)setInput('')
    setPlaying(false)
    setTab('Chat')
    setCompare(false)
    setFocus(null)
    dirty.current = true
    const controller = new AbortController()
    request.current = controller
    const start = Date.now()
    setStatus({ start, contact: start, activity: start, phase: 'sending' })
    const report = (event) => setStatus((prev) => updateStatus(prev, event))
    setBusy(true)
    const user = {
      text:
        (recheck ? 'Tinjau ulang · ' : target ? 'Revisi #' + target + ' · ' : resume ? 'Lanjutkan · ' : revise ? 'Revisi · ' : '') + prompt,
      user: true,
    }
    setMessages((m) => [...m, user])
    let last = 0
    const preview = (partial, complete, reference, enhancement) => {
      // Latar: jangan tampilkan draf/tinjauan yang belum selesai.
      // Model baru terbuka sesudah build() selesai 100%.
      if (!complete && Date.now() - last < 1200 && partial.length !== 1) return
      last = Date.now()
      const checkpoint = complete || {
        title: 'Draf belum lengkap',
        brief,
        source: 'draft',
        parts: partial,
        quality: mode,
        aiModel: DEFAULT_MODEL,
        effort: effortFor(mode, resume?.effort || effort),
        reviewEnabled,
        reference,
        enhancement,
        needsImage: !!image && !reference,
      }
      try {
        localStorage.setItem(
          prefix + chatId,
          serialize({
            id: chatId,
            name: history.find((h) => h.id === chatId)?.name,
            updated: last,
            messages: [
              ...messages,
              user,
              { text: complete ? 'Model sebelum tinjauan AI' : 'Draf otomatis', result: checkpoint },
            ],
          }),
        )
      } catch {
        setWarning('Draf belum tersimpan. Periksa ruang penyimpanan browser.')
      }
    }
    try {
      const { result, note } = await build({
        brief,
        quality: mode,
        effort: effortFor(mode, resume?.effort || effort),
        reviewEnabled:recheck||reviewEnabled,
        recheck,
        enhance,
        base: target || revise || recheck ? model : undefined,
        scope: scopeId,
        revise: revise && !resume && !target && !recheck,
        image: target || recheck ? null : image,
        signal: controller.signal,
        report,
        preview,
        target,
        resume,
      })
      let uid = Math.max(0, ...model.parts.map((p) => p.uid || p.id))
      result.parts = result.parts.map((p, i) => (p.uid ? p : { ...p, uid: target || revise ? ++uid : i + 1 }))
      open(result)
      if (!target && !recheck) setImage(null)
      setMessages((m) => [...m, { text: note, result, seconds: Math.ceil((Date.now() - start) / 1000) }])
    } catch (e) {
      setInput(target ? '' : prompt)
      setMessages((m) => [
        ...m,
        {
          error: true,
          text:
            (controller.signal.aborted
              ? controller.signal.reason?.name === 'TimeoutError'
                ? 'Waktu tunggu habis. Coba lagi.'
                : 'Pembuatan dibatalkan.'
              : e.message) + (parts.length ? ' Pratinjau tetap seperti sebelumnya.' : ''),
        },
      ])
    } finally {
      setDraft(null)
      request.current = null
      setBusy(false)
    }
  }

  return (
    <div
      className={'app' + (draggingJson ? ' drop-json' : '')}
      onDragEnter={onJsonDragEnter}
      onDragOver={(e) => {
        if ([...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault()
      }}
      onDragLeave={onJsonDragLeave}
      onDrop={onJsonDrop}
    >
      {draggingJson && <div className="drop-json-note">Lepaskan file JSON untuk mengimpor model</div>}
      <header>
        <svg width="34" height="36" viewBox="0 0 34 36" aria-hidden="true">
          <path fill="#947fff" d="M17 0 33 9 17 18 1 9Z" />
          <path fill="#6849ee" d="M1 11 16 20V36L1 27Z" />
          <path fill="#432abb" d="M33 11 18 20V36L33 27Z" />
        </svg>
        <strong>
          Build <em>AI</em>
        </strong>
        <small>DIY Studio</small>
        <div className="actions">
          <button disabled={busy} className="primary" onClick={() => switchChat()}>
            + Chat baru
          </button>
          <button disabled={busy} onClick={() => importFile.current.click()} title="Impor model dari file JSON">
            Impor JSON
          </button>
          <input hidden ref={importFile} type="file" accept=".json,application/json" onChange={importJson} />
          <button disabled={busy} onClick={() => archive.current.showModal()}>
            Riwayat
          </button>
        </div>
      </header>
      <dialog ref={archive} className="archive">
        <div>
          <h2>Riwayat chat</h2>
          <button disabled={busy} onClick={() => importFile.current.click()}>
            Impor JSON
          </button>
          <button onClick={() => archive.current.close()}>Tutup</button>
        </div>
        <p>
          Chat dan hasil build tersimpan di browser ini. Siapa pun yang memakai profil browser ini bisa
          melihatnya.
        </p>
        {!history.length && <p>Belum ada percakapan.</p>}
        {history.map((item) => (
          <div key={item.id}>
            <button aria-pressed={item.id === chatId} onClick={() => switchChat(item)}>
              {item.name || item.messages[0].text}
              <small>
                {new Date(item.updated).toLocaleString('id-ID')} ·{' '}
                {item.messages.filter((m) => m.result).length} build
              </small>
            </button>
            <button
              onClick={() => {
                const name = window
                  .prompt('Nama chat', item.name || item.messages[0].text)
                  ?.trim()
                  .slice(0, 80)
                if (!name) return
                const updated = { ...item, name }
                try {
                  localStorage.setItem(prefix + item.id, serialize(updated))
                  setHistory((h) => h.map((c) => (c.id === item.id ? updated : c)))
                } catch {
                  setWarning('Nama belum tersimpan.')
                }
              }}
            >
              Ubah nama
            </button>
            <button onClick={() => removeChat(item)}>Hapus</button>
          </div>
        ))}
      </dialog>
      <dialog ref={editor} onClose={() => setEditing(null)}>
        <button onClick={() => editor.current.close()}>Tutup</button>
        {editing && (
          <PartEditor
            part={editing}
            save={(patch) => {
              let parts
              try { parts=applyChanges(model.parts,[patch],editing.id) }
              catch(error){setWarning(error.message);editor.current.close();return}
              const changed=parts.filter((p,i)=>JSON.stringify(p)!==JSON.stringify(model.parts[i])).map(p=>p.id)
              editor.current.close()
              record(
                { ...model, parts, changed, original: undefined, source: 'manual' },
                'Perubahan #' + editing.id + ' · ' + editing.label,
              )
            }}
            ask={(value) => {
              editor.current.close()
              send(value, editing.id)
            }}
          />
        )}
      </dialog>
      <dialog ref={checks} className="checks" onClose={()=>setFitNotice('')}>
        <button onClick={() => checks.current.close()}>Tutup</button>
        <h2>Pemeriksaan bagian</h2>
        <p>
          Perkiraan dari bentuk, jarak, dan sambungan ke tanah. Pilih peringatan untuk melihat bagiannya.
        </p>
        {parts.length <= 300 && model.source !== 'draft' && !parts.some(p=>p.locked || p.module) && (
          <button className="primary" onClick={()=>{
            const updated=refineSaved(model)
            if (!updated) {
              setFitNotice('Tidak ada penyesuaian aman yang ditemukan.')
              return
            }
            checks.current.close()
            record(updated,'Sambungan dirapikan. Versi sebelumnya tetap tersedia di chat.')
          }}>Rapikan sambungan</button>
        )}
        {parts.length<=300 && !busy && model.source!=='draft' && !parts.some(p=>p.module||p.locked) &&
          <button onClick={()=>{
            checks.current.close()
            send((model.brief||model.title).slice(0,500),null,null,true)
          }}>Tinjau ulang dengan AI · token ekstra</button>}
        {fitNotice && <p role="status">{fitNotice}</p>}
        {!issues.length && <p>Tidak ada peringatan.</p>}
        {issues.slice(0, 100).map((x) => (
          <button
            key={x.id + '-' + x.reason}
            onClick={() => {
              checks.current.close()
              inspect(x.id)
            }}
          >
            #{x.id} {parts[x.id - 1]?.label} · {x.reason}
          </button>
        ))}
        {issues.length > 100 && <p>100 peringatan pertama dari {issues.length}</p>}
      </dialog>
      <main className={parts.length ? '' : 'welcome'}>
        <aside>
          {warning && (
            <p role="alert" className="error">
              {warning}
            </p>
          )}
          <nav>
            {(parts.length ? ['Chat', 'Panduan', 'Katalog'] : ['Chat', 'Katalog']).map((t) => (
              <button disabled={busy} key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
                {t}
              </button>
            ))}
          </nav>
          {busy && <BuildStatus status={status} cancel={() => request.current?.abort()} />}
          {tab === 'Chat' && (
            <>
              <div className="messages" ref={chat} role="log">
                {!messages.length && (
                  <div className="intro">
                    <svg className="stack-mark" viewBox="0 0 100 86" aria-hidden="true">
                      <path d="m10 58 40 21 40-21-40-21z" fill="#eeeaff" stroke="#b2a3ff" strokeDasharray="3 3"/>
                      {[36,22,8].map((y,i)=><g key={y} transform={'translate(50 '+y+')'}>
                        <path d="M-30 15 0 30v8l-30-15Z" fill={['#c0b2ff','#a494ff','#7957f5'][i]}/>
                        <path d="M30 15 0 30v8l30-15Z" fill={['#9984ff','#7755eb','#5030cb'][i]}/>
                        <path d="M-30 15 0 0l30 15L0 30Z" fill={['#ded6ff','#c9bbff','#aa94ff'][i]}/>
                      </g>)}
                      <path d="M82 1q0 10 9 10-9 0-9 10 0-10-9-10 9 0 9-10M14 27q0 6 6 6-6 0-6 6 0-6-6-6 6 0 6-6" fill="#7459ef"/>
                    </svg>
                    <h2>Mau bikin apa hari ini?</h2>
                    <p>Tulis idemu, tambahkan gambar, atau impor file JSON model untuk melihat model 3D dan panduan merakitnya.</p>
                    {!messages.length && (
                      <div className="ideas">
                        {ideas.map((v) => (
                          <button key={v} onClick={() => send(v)}>
                            {v} ↗
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {messages.map((m, i) => (
                  <div key={i} className={m.user ? 'user' : m.error ? 'error' : 'answer'}>
                    {m.result?.source === 'server' && m.text.length > 95
                      ? <details className="build-notes"><summary>Catatan proses</summary>{m.text}</details>
                      : m.text}
                    {m.result && (
                      <div className="result">
                        <strong>{m.result.title}</strong>
                        {m.result.enhancement && !m.result.changed && (
                          m.result.enhancement.detail ? (
                            <details>
                              <summary>Prompt yang digunakan</summary>
                              <p>{m.result.brief}</p>
                              <p>{m.result.enhancement.detail}</p>
                            </details>
                          ) : <small>Perincian prompt tidak tersedia. Prompt asli digunakan.</small>
                        )}
                        {m.result.reference && (
                          <details>
                            <summary>Analisis gambar</summary>
                            {m.result.reference}
                          </details>
                        )}
                        <small>
                          {modelNames[m.result.aiModel] || source[m.result.source] || 'Arsip'} {m.result.quality}{' '}
                          {m.result.effort && ' · ' + m.result.effort} · {m.result.parts.length} bagian
                        </small>
                        {m.seconds && m.result.source === 'server' && <small className="done">Durasi {m.seconds} dtk</small>}
                          <ReviewHistory model={m.result} />
                          {m.result.pemeriksaan && !m.result.changed && (
                            <details>
                              <summary>Audit geometri dan koreksi</summary>
                              <small>{m.result.pemeriksaan.komponen.length} kelompok / {m.result.pemeriksaan.terisolasi.length} terisolasi / {m.result.pemeriksaan.tanpa_penopang.length} tanpa penopang</small>
                              {m.result.koreksi?.map(round=>(
                                <div key={round.pass} style={{overflowX:'auto'}}>
                                  <table>
                                    <caption>Koreksi putaran {round.pass}</caption>
                                    <thead><tr><th>ID</th><th>Tindakan</th><th>Sebelum</th><th>Sesudah</th><th>Alasan</th></tr></thead>
                                    <tbody>{round.table.map(row=><tr key={row.id}><td>{row.id}</td><td>{row.tindakan}</td><td>{JSON.stringify(row.lama)}</td><td>{JSON.stringify(row.baru)}</td><td>{row.alasan}</td></tr>)}</tbody>
                                  </table>
                                </div>
                              ))}
                              <pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',maxHeight:260,overflow:'auto'}}>{JSON.stringify({
                                rencana:m.result.rencana, pemeriksaan:m.result.pemeriksaan,
                                koreksi:m.result.koreksi, parts:m.result.parts
                              },null,2)}</pre>
                            </details>
                          )}
                          {m.result.qualityCheck?.visualScore != null && !m.result.changed && (
                            <small>Penilaian visual AI {m.result.qualityCheck.visualScore}/100</small>
                          )}
                        {m.result.source === 'server' && <details className="usage"><summary>Pemakaian token</summary>
                          {m.result.source === 'server' && Number.isSafeInteger(m.result.usage?.output) && (
                            <span className="done">
                              Penyusunan · {m.result.usage.output.toLocaleString('id-ID')} token output
                              {m.result.requestedTokens && ' dari batas permintaan ' + m.result.requestedTokens.toLocaleString('id-ID')}
                              {Number.isSafeInteger(m.result.usage.reasoning)
                                ? ' (termasuk ' +
                                  m.result.usage.reasoning.toLocaleString('id-ID') +
                                  ' reasoning)'
                                : ''}
                            </span>
                          )}
                          {m.result.source === 'server' && m.result.planning && (
                            <span className="done">
                              Perencanaan ·{' '}
                              {Number.isSafeInteger(m.result.planning.usage?.output)
                                ? m.result.planning.usage.output.toLocaleString('id-ID') + ' token output'
                                : 'token tidak dilaporkan'}
                            </span>
                          )}
                          {m.result.source === 'server' &&
                            [
                              ['Perincian prompt', !m.result.changed && m.result.enhancement?.usage],
                              ['Analisis gambar', m.result.imageUsage],
                              ['Percobaan awal', m.result.previousUsage],
                              ['Detail tambahan', m.result.detailUsage],
                              ['Kandidat lain 1',m.result.alternativeUsage?.[0]],
                              ['Kandidat lain 2',m.result.alternativeUsage?.[1]],
                              ['Tinjauan', m.result.reviewUsage],
                              ['Tinjauan kedua', m.result.followupUsage],
                              ['Tinjauan ketiga', m.result.thirdUsage],
                              ['Tinjauan keempat', m.result.fourthUsage],
                            ].map(
                              ([name, u]) =>
                                u && (
                                  <span className="done" key={name}>
                                    {name} ·{' '}
                                    {Number.isSafeInteger(u.output)
                                      ? u.output.toLocaleString('id-ID') + ' token output'
                                      : 'token tidak dilaporkan'}
                                  </span>
                                ),
                            )}
                        </details>}
                        {m.result.source === 'draft' && (
                          <>
                            {m.result.needsImage && !image && (
                              <small>Pasang kembali gambar untuk melanjutkan.</small>
                            )}
                            <button
                              disabled={busy || reading || (m.result.needsImage && !image)}
                              onClick={() => send(m.result.brief, null, m.result)}
                            >
                              Lanjutkan draf
                            </button>
                          </>
                        )}
                        {m.result.original && (
                          <button
                            disabled={busy}
                            onClick={() =>
                              record(
                                { ...m.result, parts: m.result.original, verified:false,reviews:[],qualityCheck:undefined,pemeriksaan:undefined,original: undefined },
                                'Versi sebelum koreksi',
                              )
                            }
                          >
                            Pulihkan versi awal
                          </button>
                        )}
                        <button
                          disabled={busy}
                          onClick={() => {
                            open(m.result)
                            seekFirst()
                          }}
                        >
                          Mulai panduan →
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {!busy && (
                <form
                  className="composer"
                  onPaste={handlePaste}
                  onSubmit={(e) => {
                    e.preventDefault()
                    send()
                  }}
                >
                  {parts.length > 0 && (
                    <label>
                      <input
                        type="checkbox"
                        checked={revise}
                        disabled={busy}
                        onChange={(e) => setRevise(e.target.checked)}
                      />{' '}
                      Revisi model aktif{' '}
                      {parts.length > 300
                        ? scopeId
                          ? ' · ' + (parts[scopeId - 1]?.module || '#' + scopeId)
                          : ' · pilih blok di peta'
                        : ''}
                    </label>
                  )}
                  {(image || reading) && (
                    <div className="pasted-image">
                      {image && <img src={image} alt="Gambar referensi yang ditempel" />}
                      {reading && <span>Membaca gambar…</span>}
                      {image && !reading && (
                        <button
                          type="button"
                          aria-label="Hapus gambar"
                          title="Hapus gambar"
                          disabled={busy}
                          onClick={() => setImage(null)}
                        >
                          ×
                        </button>
                      )}
                    </div>
                  )}
                  {imageError && (
                    <p role="alert" className="paste-error">
                      {imageError}
                    </p>
                  )}
                  <textarea
                    aria-label="Deskripsi build"
                    rows="2"
                    value={input}
                    disabled={busy}
                    placeholder={
                      revise
                        ? 'Misalnya, ubah warna atap jadi biru…'
                        : 'Jelaskan model 3D yang ingin kamu buat…'
                    }
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                        e.preventDefault()
                        send()
                      }
                    }}
                  />
                  <Options
                    quality={quality}
                    effort={effort}
                    setEffort={setEffort}
                    showEnhance={!revise}
                    enhance={enhance}
                    setEnhance={setEnhance}
                    reviewEnabled={reviewEnabled}
                    setReviewEnabled={setReviewEnabled}
                    setQuality={setQuality}
                    image={image}
                    setImage={setImage}
                    setReading={setReading}
                    busy={busy || reading}
                  >
                    <small className={input.length>limit?'over-limit':''}>{input.length}/{limit}</small>
                    <button
                      className="primary" aria-label="Kirim"
                      disabled={busy || reading || (!input.trim() && !image) || input.length > limit}
                    >
                      <span>Kirim</span>
                      <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M12 20V4m-7 7 7-7 7 7" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    </button>
                  </Options>
                </form>
              )}
            </>
          )}
          {tab === 'Panduan' && (
            <>
              <div className="guide">
                <button className="primary" onClick={seekFirst}>
                  Mulai dari awal
                </button>
                <button onClick={() => download(model)}>TXT</button>
                <button onClick={() => exportJson(model)}>Ekspor JSON</button>
                <button onClick={() => window.print()}>PDF</button>
                <DiagnosticExport model={model} />
                {version > 0 && (
                  <button aria-pressed={compare} onClick={() => setCompare(!compare)}>
                    {compare ? 'Kembali ke hasil' : 'Bandingkan'}
                  </button>
                )}
                {versions.length > 1 && (
                  <>
                    <button disabled={version < 1} onClick={() => open(versions[version - 1])}>
                      Urungkan
                    </button>
                    <button
                      disabled={version < 0 || version >= versions.length - 1}
                      onClick={() => open(versions[version + 1])}
                    >
                      Ulangi
                    </button>
                  </>
                )}
                {model.changed?.length > 0 && (
                  <button aria-pressed={onlyChanges} onClick={() => setOnlyChanges(!onlyChanges)}>
                    {onlyChanges ? 'Semua bagian' : 'Hanya revisi'}
                  </button>
                )}
                {chosen && (
                  <>
                    <button onClick={() => commands.current?.(chosen)}>Fokus</button>
                    <button
                      onClick={() =>
                        record(
                          {
                            ...model,
                            parts: parts.map((p) => (p === chosen ? { ...p, locked: !p.locked } : p)),
                            changed: [selected],
                          },
                          chosen.label + (chosen.locked ? ' dibuka' : ' dikunci'),
                        )
                      }
                    >
                      {chosen.locked ? 'Buka kunci' : 'Kunci'}
                    </button>
                  </>
                )}
                <button
                  disabled={!selected || chosen?.locked}
                  onClick={() => setEditing(parts[selected - 1])}
                >
                  Edit #{selected || '–'}
                </button>
                <p>Urutan X / Y / Z · Y ke atas. Pilih bagian untuk melihatnya di model.</p>
              </div>
              <div className="list">
                {guide.map((p, i) =>
                  onlyChanges && !model.changed?.includes(p.id) ? null : (
                    <React.Fragment key={p.id}>
                      {(p.step !== guide[i - 1]?.step || (p.module !== guide[i - 1]?.module && !p.copy)) && (
                        <h3>
                          {p.step} · {p.stepName}
                        </h3>
                      )}
                      <button
                        className="row"
                        ref={p.id === selected ? active : null}
                        aria-pressed={p.id === selected}
                        onClick={() => (p.copy ? inspectCopy(p) : seek(p.id))}
                      >
                        <span>
                          {p.id}. {p.label} {p.locked ? '🔒' : ''}
                        </span>
                        <small>{p.diy}</small>
                        {p.id === selected && (
                          <section>
                            {p.anchor === 0 && <span>Menapak di tanah</span>}
                            {p.anchor > 0 && parts[p.anchor - 1] && (
                              <>
                                Dari #{p.anchor} ·{' '}
                                {format(p.pos.map((x, k) => x - parts[p.anchor - 1].pos[k]))} m<br />
                              </>
                            )}
                            Posisi pusat (m)　{format(p.pos)}
                            <br />
                            Skala DIY　{format(p.scale)}
                            <br />
                            Rotasi (°)　{format(p.rot)}
                            <br />
                            <i style={{ background: p.color }} /> {p.color}
                            {p.texture && p.texture !== 'No texture' ? ' · ' + textureLabel(p) : ''}
                            {formatTiling(p) && (
                              <>
                                <br />
                                {formatTiling(p)}
                              </>
                            )}
                          </section>
                        )}
                      </button>
                    </React.Fragment>
                  ),
                )}
              </div>
            </>
          )}
          {tab === 'Katalog' && (
            <Catalog usedCounts={counts} onPick={(name) => inspect(parts.find((p) => p.diy === name).id)} />
          )}
        </aside>
        {parts.length > 0 && (
          <article>
            <div className="head">
              <div>
                <h2>{draft ? 'Sedang dirakit' : model.title}</h2>
                <small>
                  {parts.length} bagian ·{' '}
                  {parts[0]?.module ? guide.length + ' langkah' : steps.length + ' tahap'} ·{' '}
                  {Object.keys(counts).length} jenis DIY
                </small>
              </div>
              {busy ? (
                <b>Langsung</b>
              ) : (
                <button onClick={() => checks.current.showModal()}>Cek bagian · {issues.length}</button>
              )}
            </div>
            <div className="view">
              <Scene
                ghost={tab === 'Panduan' && !playing && !busy}
                commands={commands}
                parts={compare && version > 0 ? versions[version - 1].parts : parts}
                progress={compare && version > 0 ? versions[version - 1].parts.length : showing}
                selectedId={selected}
                onSelect={compare ? () => {} : inspect}
              />
              <div className="tools">
                <button
                  aria-label="Layar penuh"
                  title="Layar penuh"
                  onClick={(e) =>
                    document.fullscreenElement
                      ? document.exitFullscreen()
                      : e.currentTarget.closest('.view').requestFullscreen?.()
                  }
                >
                  ⛶
                </button>
                {[
                  ['Perbesar', 0.8, '+'],
                  ['Perkecil', 1.25, '−'],
                  ['Tampak depan', 'front', 'Depan'],
                  ['Atur ulang kamera', 'home', 'Reset'],
                ].map(([title, action, label]) => (
                  <button
                    key={title}
                    aria-label={title}
                    title={title}
                    onClick={() => commands.current?.(action)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <small>{compare ? 'Versi sebelumnya' : 'Seret untuk memutar · Klik bagian untuk detail'}</small>
            </div>
            {!busy && (
              <div className="playback">
                <div>
                  <strong>{progress ? current.step + ' · ' + current.stepName : 'Siap merakit'}</strong>
                  <small>
                    {Math.ceil(progress)} / {parts.length}
                  </small>
                </div>
                <input
                  aria-label="Bagian terlihat"
                  type="range"
                  min="0"
                  max={parts.length}
                  value={Math.ceil(progress)}
                  onChange={(e) => seek(+e.target.value)}
                />
                <div>
                  <button
                    className="primary"
                    onClick={() => {
                      if (progress >= parts.length) setProgress(0)
                      setFocus(null)
                      setPlaying(!playing)
                    }}
                  >
                    {playing ? 'Ⅱ Jeda' : '▶ Putar'}
                  </button>
                  <button
                    aria-label="Bagian sebelumnya"
                    disabled={!progress}
                    onClick={() => seek(Math.ceil(progress) - 1)}
                  >
                    ‹
                  </button>
                  <button
                    aria-label="Bagian berikutnya"
                    disabled={progress >= parts.length}
                    onClick={() => seek(nextCopy.get(Math.floor(progress) + 1) ?? Math.floor(progress) + 1)}
                  >
                    ›
                  </button>
                  <select aria-label="Kecepatan" value={speed} onChange={(e) => setSpeed(+e.target.value)}>
                    {[0.25, 0.5, 1, 2, 4].map((v) => (
                      <option key={v} value={v}>
                        {v}×
                      </option>
                    ))}
                  </select>
                  <button className="go" onClick={tab === 'Panduan' ? () => seek(parts.length) : seekFirst}>
                    {tab === 'Panduan' ? 'Hasil akhir' : 'Panduan →'}
                  </button>
                </div>
              </div>
            )}
          </article>
        )}
      </main>
      {tab === 'Panduan' && (
        <div className="print-guide">
          <h2>{model.title}</h2>
          <p>Posisi pusat X / Y / Z dalam meter · Y ke atas</p>
          {linesFor(model).map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>
      )}
    </div>
  )

  function seekFirst() {
    seek(1)
    setTab('Panduan')
  }
}
