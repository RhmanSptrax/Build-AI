import BuildStatus, { updateStatus } from './BuildStatus.jsx'
import { DEFAULT_MODEL, effortFor } from '../lib/model.js'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import * as THREE from 'three'
import { DIY_DISPLAY_CATALOG, MESH_ASLI, makeDiyMesh } from './diy.js'
import { build } from './pipeline.js'
import { audit, reference } from './geometry.js'
import { clipboardImageFile } from '../lib/clipboard-image.js'
import { FlatView, Options, PartEditor } from './Tools.jsx'
import { applyChanges } from '../lib/tasks.js'
import { formatTiling } from '../lib/tiling.js'

function releaseMesh(mesh) {
  mesh.material.map?.dispose()
  mesh.material.dispose()
  if (mesh.material.map) mesh.geometry.dispose()
}

function Scene({ commands, parts, progress, selectedId, onSelect }) {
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
    mount.appendChild(renderer.domElement)
    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#e7edf7')
    scene.fog = new THREE.Fog('#e7edf7', 65, 180)
    const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 1200)
    scene.add(new THREE.HemisphereLight('#ffffff', '#8a9a6a', 1.9))
    const sun = new THREE.DirectionalLight('#ffffff', 2.2)
    sun.position.set(14, 20, 10)
    sun.castShadow = true
    sun.shadow.normalBias = 0.025
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.camera.left = -18
    sun.shadow.camera.right = 18
    sun.shadow.camera.top = 18
    sun.shadow.camera.bottom = -18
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
    const draw = () => renderer.render(scene, camera)
    controls.addEventListener('change', draw)
    let start
    el.onpointerdown = (e) => {
      start = e.isPrimary ? [e.clientX, e.clientY] : null
    }
    el.onpointerup = (e) => {
      if (start && Math.hypot(e.clientX - start[0], e.clientY - start[1]) < 5) {
        const r = el.getBoundingClientRect()
        const mouse = new THREE.Vector2(
          ((e.clientX - r.left) / r.width) * 2 - 1,
          -((e.clientY - r.top) / r.height) * 2 + 1,
        )
        const ray = new THREE.Raycaster()
        ray.setFromCamera(mouse, camera)
        const hit = ray.intersectObjects(
          group.children.filter((c) => c.visible),
          false,
        )[0]
        if (hit) stateRef.current.onSelect?.(hit.object.userData.partId)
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
      sun.target.position.copy(center)
      sun.position.copy(center).add(new THREE.Vector3(1, 2, 1.3).multiplyScalar(radius * 2))
      Object.assign(sun.shadow.camera, {
        left: -radius,
        right: radius,
        top: radius,
        bottom: -radius,
        far: radius * 10,
      })
      sun.shadow.camera.updateProjectionMatrix()
      scene.fog.near = dist + radius * 1.25
      scene.fog.far = dist + radius * 5
      controls.update()
      draw()
    }
    commands.current = (action) => {
      if (typeof action === 'number') {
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
    stateRef.current = { group, fit, draw }
    return () => {
      ro.disconnect()
      controls.dispose()
      group.children.forEach(releaseMesh)
      for (const m of [grid, ground]) {
        m.geometry.dispose()
        m.material.dispose()
      }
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
      group.children.length <= parts.length &&
      group.children.every((m, i) => m.userData.original === parts[i])
    if (!append) {
      group.children.forEach(releaseMesh)
      group.clear()
    }
    parts.forEach((p, i) => {
      if (group.children[i]) return
      const mesh = makeDiyMesh(p.diy, p.color, p.texture, p, p.scale)
      mesh.position.set(...p.pos)
      mesh.scale.set(...p.scale)
      mesh.rotation.set(...p.rot.map((d) => (d * Math.PI) / 180))
      mesh.userData = { original: p, opacity: mesh.material.opacity, partId: p.id, index: i, baseY: p.pos[1] }
      group.add(mesh)
    })
    const sphere = new THREE.Box3().setFromObject(group).getBoundingSphere(new THREE.Sphere())
    Object.assign(stateRef.current, sphere)
    stateRef.current.fit()
  }, [parts])

  useEffect(() => {
    const { group } = stateRef.current
    if (!group) return
    group.children.forEach((mesh) => {
      const t = progress - mesh.userData.index // 0..1 animasi jatuh
      mesh.visible = t > 0
      if (t > 0 && t < 1) {
        const e = 1 - Math.pow(1 - t, 3)
        mesh.position.y = mesh.userData.baseY + (1 - e) * 6
        mesh.material.transparent = true
        mesh.material.opacity = e * mesh.userData.opacity
      } else if (t >= 1) {
        mesh.position.y = mesh.userData.baseY
        if (mesh.material.opacity !== undefined && !mesh.userData.keepOpacity) {
          mesh.material.transparent = mesh.userData.opacity < 1
          mesh.material.opacity = mesh.userData.opacity
        }
      }
      const sel = mesh.userData.partId === selectedId
      if (mesh.material.emissive) mesh.material.emissive.set(sel ? '#6044ae' : '#000000')
    })
    stateRef.current.draw()
  }, [progress, selectedId, parts])

  return (
    <div ref={mountRef} className="scene">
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
      'Equilateral triangle': [-1.25, 0, 0.25], 'Round rectangle': [-0.9, 0.65, 0],
      'Square frame': [-1.25, 0.6, 0], 'Thin Square Frame': [-1.25, 0.6, 0],
      'Thick Square Frame': [-1.25, 0.6, 0], 'Regular prism': [1.45, 0, 0],
      'Wedge': [0, 0.55, 0], 'Corner wedge': [0, 0.45, 0],
      'Arched': [-0.18, 0.38, 0], 'Thin Arch': [-0.18, 0.38, 0], 'Thick Arch': [-0.18, 0.38, 0],
      'Eighth ball': [0, -0.7, 0], 'Arrowhead': [0, 0.45, 0],
      // Ramp setengah-U diputar supaya permukaan cekung dan ujung
      // depan runcingnya menghadap kamera, bukan belakang tegaknya.
      'Half U-shaped table': [-0.12, 1.85, 0],
      'Pentagram': [0, 0.55, 0.12], 'Heart': [0, 0.55, -0.2],
      'Moon': [0, 0.55, 0.15], 'Four-leaf clover': [0, 0.55, 0.1],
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
              title={MESH_ASLI.has(name) ? 'Mesh asli terekstrak' : 'Digambar ulang dari tangkapan layar'}
            >
              {thumbs[name] ? <img src={thumbs[name]} alt={name} /> : <span className="diy-wait" />}
              <span className="diy-name">{name}</span>
              <span className="diy-count">{count ? 'dipakai ×' + count : 'belum dipakai'}</span>
            </button>
          )
        })}
      </div>
      <p className="catalog-note">
        Bentuk karakter, ikon, lampu, dan Invisible Wall disembunyikan dari katalog. Cube, Cylinder,
        Sphere, dan Pyramid menggunakan mesh asli. Bentuk lainnya digambar ulang dari tangkapan layar.
      </p>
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
const format = (values) => values.map((v) => Number(v.toFixed(3))).join(' / ')
const source = {
  formula: 'F1 lokal',
  draft: 'Draf',
  manual: 'Edit manual',
  lokal: 'Contoh lokal',
  server: 'AI server',
  byok: 'AI pribadi',
}

function download(model) {
  const rows = model.parts.map((p) =>
    [
      p.id + '. ' + p.label + ' — ' + p.diy + ' ' + p.color + (p.texture && p.texture !== 'No texture' ? ' · tekstur ' + p.texture + ' · ' + formatTiling(p) : ''),
      'Tahap ' + p.step + ' • ' + p.stepName,
      'Posisi ' + format(p.pos) + ' | Skala ' + format(p.scale) + ' | Rotasi ' + format(p.rot),
    ].join('\n'),
  )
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
  link.download = 'Panduan-Uni.txt'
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
        const item = JSON.parse(localStorage.getItem(key))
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
        )
          rows.push(item)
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
  const archive = useRef(null)
  const dirty = useRef(false)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState(null)
  const request = useRef(null)
  const [tab, setTab] = useState('Chat')
  const [revise, setRevise] = useState(false)
  const [cfg, setCfg] = useState({
    baseUrl: 'https://api.kelontongai.id/v1',
    model: DEFAULT_MODEL,
    apiKey: '',
  })
  const [progress, setProgress] = useState(model.parts.length)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [focus, setFocus] = useState(null)
  const chat = useRef(null),
    commands = useRef(null),
    settings = useRef(null),
    active = useRef(null)
  const [effort, setEffort] = useState('auto')
  const [reviewEnabled, setReviewEnabled] = useState(true)
  const [quality, setQuality] = useState('Ultra')
  const [image, setImage] = useState(null)
  const [imageError, setImageError] = useState('')
  const [reading, setReading] = useState(false)
  const [draft, setDraft] = useState([])
  const [editing, setEditing] = useState(null)
  const editor = useRef(null),
    checks = useRef(null)
  const parts = draft.length ? draft : model.parts
  const issues = useMemo(() => (busy ? [] : audit(parts)), [parts, busy])
  const showing = draft.length ? parts.length : progress
  useEffect(() => {
    if (editing) editor.current.showModal()
  }, [editing])
  const index = Math.min(parts.length - 1, Math.max(0, Math.ceil(showing) - 1))
  const current = parts[index]
  const selected = focus || (tab === 'Panduan' && progress > 0 ? current.id : null)
  const counts = useMemo(() => parts.reduce((c, p) => ({ ...c, [p.diy]: (c[p.diy] || 0) + 1 }), {}), [parts])
  const steps = useMemo(() => parts.filter((p, i) => p.step !== parts[i - 1]?.step), [parts])
  const context = revise ? 'Desain sebelumnya: ' + model.brief + '\nRevisi: ' : ''
  const limit = 500 - context.length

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
      setProgress((p) => Math.min(parts.length, p + dt * speed))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, speed, parts])
  useEffect(() => {
    if (progress >= parts.length) setPlaying(false)
  }, [progress, parts])

  useEffect(() => {
    if (!dirty.current || !messages.length || busy) return
    dirty.current = false
    const item = { id: chatId, updated: Date.now(), messages }
    setHistory((old) => [item, ...old.filter((c) => c.id !== chatId)])
    try {
      localStorage.setItem(prefix + chatId, JSON.stringify(item))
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
    setImage(null)
    const thread = item?.messages || []
    setChatId(item?.id || crypto.randomUUID())
    setMessages(thread)
    open([...thread].reverse().find((m) => m.result)?.result || emptyModel)
    setTab('Chat')
    setInput('')
    archive.current.close()
  }
  function removeChat(item) {
    if (!window.confirm('Hapus percakapan dan semua hasil build di dalamnya?')) return
    try {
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
  function inspect(id) {
    if (busy) return
    seek(Math.max(id, Math.ceil(progress)))
    setFocus(id)
    setTab('Panduan')
  }
  function open(result) {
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
  async function send(value = input, target = null, resume = null) {
    const prompt = value.trim() || (image ? 'Buat model DIY sesuai gambar referensi.' : '')
    if (!prompt || busy || reading || prompt.length > (target || resume ? 500 : limit)) return
    const brief = target || resume ? prompt : context + prompt
    const mode = resume?.quality || quality
    setInput('')
    setPlaying(false)
    setTab('Chat')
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
        (target ? 'Revisi #' + target + ' · ' : resume ? 'Lanjutkan · ' : revise ? 'Revisi · ' : '') + prompt,
      user: true,
    }
    setMessages((m) => [...m, user])
    let last = 0
    const preview = (partial, complete, reference) => {
      setDraft(partial)
      if (!complete && Date.now() - last < 1200 && partial.length !== 1) return
      last = Date.now()
      const checkpoint = complete || {
        title: 'Draf belum lengkap',
        brief,
        source: 'draft',
        parts: partial,
        quality: mode,
        effort: resume?.effort || effortFor(mode, effort),
        reviewEnabled,
        reference,
        needsImage: !!image && !reference,
      }
      try {
        localStorage.setItem(
          prefix + chatId,
          JSON.stringify({
            id: chatId,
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
        effort: resume?.effort || effortFor(mode, effort),
        reviewEnabled,
        base: model,
        image: target ? null : image,
        cfg,
        signal: controller.signal,
        report,
        preview,
        target,
        resume,
      })
      open(result)
      if (!target) setImage(null)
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
              : cfg.apiKey.trim()
                ? 'Permintaan AI pribadi gagal. Periksa pengaturan AI.'
                : e.message) + (parts.length ? ' Pratinjau tetap seperti sebelumnya.' : ''),
        },
      ])
    } finally {
      setDraft([])
      request.current = null
      setBusy(false)
    }
  }

  return (
    <div className="app">
      <header>
        <svg width="34" height="36" viewBox="0 0 34 36" aria-hidden="true">
          <path fill="#947fff" d="M17 0 33 9 17 18 1 9Z" />
          <path fill="#6849ee" d="M1 11 16 20V36L1 27Z" />
          <path fill="#432abb" d="M33 11 18 20V36L33 27Z" />
        </svg>
        <strong>
          Build <em>AI</em>
        </strong>
        <small>DIY Uni Studio</small>
        <div className="actions">
          <button disabled={busy} className="primary" onClick={() => switchChat()}>
            + Chat baru
          </button>
          <button disabled={busy} onClick={() => archive.current.showModal()}>
            Riwayat
          </button>
          <button aria-label="Pengaturan AI" onClick={() => settings.current.showModal()}>
            <span>Pengaturan </span>AI
          </button>
        </div>
      </header>
      <dialog ref={archive} className="archive">
        <div>
          <h2>Riwayat chat</h2>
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
              {item.messages[0].text}
              <small>
                {new Date(item.updated).toLocaleString('id-ID')} ·{' '}
                {item.messages.filter((m) => m.result).length} build
              </small>
            </button>
            <button onClick={() => removeChat(item)}>Hapus</button>
          </div>
        ))}
      </dialog>
      <dialog ref={settings}>
        <form method="dialog">
          <h2>AI pribadi</h2>
          <p>
            Kosongkan key untuk memakai server situs. Key pribadi hanya aktif selama halaman terbuka dan
            dikirim langsung ke alamat HTTPS di bawah. Gunakan penyedia tepercaya.
          </p>
          {Object.entries({ baseUrl: 'Alamat API', model: 'Model', apiKey: 'API key' }).map(([k, label]) => (
            <label key={k}>
              {label}
              <input
                type={k === 'apiKey' ? 'password' : 'text'}
                autoComplete="off"
                value={cfg[k]}
                onChange={(e) => setCfg({ ...cfg, [k]: e.target.value })}
              />
            </label>
          ))}
          <button className="primary">Selesai</button>
        </form>
      </dialog>
      <dialog ref={editor} onClose={() => setEditing(null)}>
        <button onClick={() => editor.current.close()}>Tutup</button>
        {editing && (
          <PartEditor
            part={editing}
            save={(patch) => {
              const parts = applyChanges(model.parts, [patch], editing.id)
              editor.current.close()
              record(
                { ...model, parts, original: undefined, source: 'manual' },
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
      <dialog ref={checks} className="checks">
        <button onClick={() => checks.current.close()}>Tutup</button>
        <h2>Pemeriksaan bagian</h2>
        <p>
          Perkiraan berdasarkan kotak batas dan sambungan ke tanah. Beberapa sambungan memang sengaja
          bertumpuk.
        </p>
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
                    <b>✦ &nbsp; ASISTEN BUILD</b>
                    <h2>Mau bikin apa?</h2>
                    <p>
                      Ceritakan bentuk, warna, dan detailnya. Ikuti panduan untuk merakitnya sendiri di Uni.
                    </p>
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
                    {m.text}
                    {m.result && (
                      <div className="result">
                        <strong>{m.result.title}</strong>
                        {m.result.reference && (
                          <details>
                            <summary>Analisis gambar</summary>
                            {m.result.reference}
                          </details>
                        )}
                        <small>
                          {source[m.result.source]} {m.result.quality}{' '}
                          {m.result.effort && ' · ' + m.result.effort} · {m.result.parts.length} bagian
                          {m.seconds && !['lokal', 'draft'].includes(m.result.source) && (
                            <span className="done">100% selesai · {m.seconds} dtk</span>
                          )}
                        </small>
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
                                { ...m.result, parts: m.result.original, original: undefined },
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
                        disabled={busy || model.brief.length > 425}
                        onChange={(e) => setRevise(e.target.checked)}
                      />{' '}
                      Revisi dari deskripsi sebelumnya
                    </label>
                  )}
                  <Options
                    quality={quality}
                    effort={effort}
                    setEffort={setEffort}
                    reviewEnabled={reviewEnabled}
                    setReviewEnabled={setReviewEnabled}
                    setQuality={setQuality}
                    image={image}
                    setImage={setImage}
                    setReading={setReading}
                    busy={busy || reading}
                  />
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
                    rows="3"
                    value={input}
                    disabled={busy}
                    placeholder={
                      revise
                        ? 'Misalnya, ubah warna atap jadi biru…'
                        : 'Misalnya, rumah modern dua lantai… atau tempel gambar (Ctrl+V)'
                    }
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                        e.preventDefault()
                        send()
                      }
                    }}
                  />
                  <div>
                    <small>
                      {input.length} / {limit}
                    </small>
                    <button
                      className="primary"
                      disabled={busy || reading || (!input.trim() && !image) || input.length > limit}
                    >
                      Kirim ↑
                    </button>
                  </div>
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
                <button onClick={() => download(model)}>Unduh TXT</button>
                <button disabled={!selected} onClick={() => setEditing(parts[selected - 1])}>
                  Edit #{selected || '–'}
                </button>
                <p>Urutan X / Y / Z · Y ke atas. Pilih bagian untuk melihatnya di model.</p>
              </div>
              <div className="list">
                {parts.map((p, i) => (
                  <React.Fragment key={p.id}>
                    {p.step !== parts[i - 1]?.step && (
                      <h3>
                        {p.step} · {p.stepName}
                      </h3>
                    )}
                    <button
                      className="row"
                      ref={p.id === selected ? active : null}
                      aria-pressed={p.id === selected}
                      onClick={() => seek(p.id)}
                    >
                      <span>
                        {p.id}. {p.label}
                      </span>
                      <small>{p.diy}</small>
                      {p.id === selected && (
                        <section>
                          Posisi pusat (m)　{format(p.pos)}
                          <br />
                          Skala DIY　{format(p.scale)}
                          <br />
                          Rotasi (°)　{format(p.rot)}
                          <br />
                          <i style={{ background: p.color }} /> {p.color}{p.texture && p.texture !== 'No texture' ? ' · ' + p.texture : ''}
                          {formatTiling(p) && (<><br />{formatTiling(p)}</>)}
                        </section>
                      )}
                    </button>
                  </React.Fragment>
                ))}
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
                <h2>{draft.length ? 'Sedang dirakit' : model.title}</h2>
                <small>
                  {parts.length} bagian · {steps.length} tahap · {Object.keys(counts).length} jenis DIY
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
                commands={commands}
                parts={parts}
                progress={showing}
                selectedId={selected}
                onSelect={inspect}
              />
              <div className="tools">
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
              <small>Seret untuk memutar · Klik bagian untuk detail</small>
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
                    onClick={() => seek(Math.floor(progress) + 1)}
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
    </div>
  )

  function seekFirst() {
    seek(1)
    setTab('Panduan')
  }
}
