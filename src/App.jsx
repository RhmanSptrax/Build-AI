import React, { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { DIY_CATALOG, MESH_ASLI, makeDiyMesh } from './diy.js'
import { generateLocal, generateWithAI, generateWithBackend } from './generator.js'

function Scene({ parts, progress, selectedId, onSelect }) {
  const mountRef = useRef(null)
  const stateRef = useRef({})
  useEffect(() => {
    const mount = mountRef.current
    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.shadowMap.enabled = true
    mount.appendChild(renderer.domElement)
    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#bfe3f2')
    scene.fog = new THREE.Fog('#bfe3f2', 45, 90)
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200)
    scene.add(new THREE.HemisphereLight('#ffffff', '#8a9a6a', 1.15))
    const sun = new THREE.DirectionalLight('#ffffff', 2.2)
    sun.position.set(14, 20, 10); sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.camera.left = -18; sun.shadow.camera.right = 18
    sun.shadow.camera.top = 18; sun.shadow.camera.bottom = -18
    scene.add(sun)
    // lantai build kotak-kotak seperti editor Uni
    const fc = document.createElement('canvas'); fc.width = fc.height = 128
    const fx = fc.getContext('2d')
    fx.fillStyle = '#d9e1ee'; fx.fillRect(0, 0, 128, 128)
    fx.fillStyle = '#aebdd4'; fx.fillRect(0, 0, 64, 64); fx.fillRect(64, 64, 64, 64)
    fx.strokeStyle = 'rgba(255,255,255,0.55)'; fx.lineWidth = 2
    fx.strokeRect(0, 0, 64, 64); fx.strokeRect(64, 0, 64, 64)
    fx.strokeRect(0, 64, 64, 64); fx.strokeRect(64, 64, 64, 64)
    const ftex = new THREE.CanvasTexture(fc)
    ftex.wrapS = ftex.wrapT = THREE.RepeatWrapping; ftex.repeat.set(60, 60)
    ftex.anisotropy = 8
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120),
      new THREE.MeshStandardMaterial({ map: ftex, roughness: 1 }))
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true
    scene.add(ground)
    const group = new THREE.Group(); scene.add(group)
    let az = 0.7, pol = 1.05, dist = 24, tx = 0, ty = 2.2
    const applyCam = () => {
      camera.position.set(tx + dist * Math.sin(pol) * Math.sin(az),
        ty + dist * Math.cos(pol), dist * Math.sin(pol) * Math.cos(az))
      camera.lookAt(tx, ty, 0)
    }
    let drag = null
    const el = renderer.domElement
    el.style.touchAction = 'none'; el.style.cursor = 'grab'
    el.onpointerdown = e => { drag = { x: e.clientX, y: e.clientY, moved: 0 }; el.setPointerCapture(e.pointerId) }
    el.onpointermove = e => {
      if (!drag) return
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y
      drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY
      az -= dx * 0.008; pol = Math.min(1.45, Math.max(0.25, pol - dy * 0.006)); applyCam()
    }
    el.onpointerup = e => {
      if (drag && drag.moved < 6) {
        const r = el.getBoundingClientRect()
        const mouse = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1,
          -((e.clientY - r.top) / r.height) * 2 + 1)
        const ray = new THREE.Raycaster(); ray.setFromCamera(mouse, camera)
        const hit = ray.intersectObjects(group.children.filter(c => c.visible), false)[0]
        if (hit) stateRef.current.onSelect?.(hit.object.userData.partId)
      }
      drag = null
    }
    el.onwheel = e => { e.preventDefault(); dist = Math.min(55, Math.max(8, dist + e.deltaY * 0.03)); applyCam() }
    const resize = () => {
      const w = mount.clientWidth, h = mount.clientHeight
      renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix()
    }
    resize(); applyCam()
    const ro = new ResizeObserver(resize); ro.observe(mount)
    let raf
    const loop = () => { renderer.render(scene, camera); raf = requestAnimationFrame(loop) }
    loop()
    stateRef.current = { ...stateRef.current, scene, group, renderer, camera,
      setDist: d => { dist = d; applyCam() } }
    return () => { cancelAnimationFrame(raf); ro.disconnect(); renderer.dispose(); mount.removeChild(el) }
  }, [])

  useEffect(() => { stateRef.current.onSelect = onSelect }, [onSelect])

  useEffect(() => {
    const { group } = stateRef.current
    if (!group) return
    group.clear()
    parts.forEach((p, i) => {
      const mesh = makeDiyMesh(p.diy, p.color)
      mesh.position.set(...p.pos)
      mesh.scale.set(...p.scale)
      mesh.rotation.set(...p.rot.map(d => d * Math.PI / 180))
      mesh.userData = { partId: p.id, index: i, baseY: p.pos[1] }
      group.add(mesh)
    })
    // jarak kamera mengikuti ukuran model
    const box = new THREE.Box3().setFromObject(group)
    const size = box.getSize(new THREE.Vector3()).length()
    stateRef.current.setDist?.(Math.min(50, Math.max(14, size * 1.15)))
  }, [parts])

  useEffect(() => {
    const { group } = stateRef.current
    if (!group) return
    group.children.forEach(mesh => {
      const t = progress - mesh.userData.index // 0..1 animasi jatuh
      mesh.visible = t > 0
      if (t > 0 && t < 1) {
        const e = 1 - Math.pow(1 - t, 3)
        mesh.position.y = mesh.userData.baseY + (1 - e) * 6
        mesh.material.transparent = true; mesh.material.opacity = e
      } else if (t >= 1) {
        mesh.position.y = mesh.userData.baseY
        if (mesh.material.opacity !== undefined && !mesh.userData.keepOpacity) {
          mesh.material.transparent = false; mesh.material.opacity = 1
        }
      }
      const sel = mesh.userData.partId === selectedId
      if (mesh.material.emissive) mesh.material.emissive.set(sel ? '#2f7d32' : '#000000')
    })
  }, [progress, selectedId, parts])

  return <div ref={mountRef} className="scene" />
}

function Catalog({ usedCounts, onPick }) {
  const [thumbs, setThumbs] = useState({})
  useEffect(() => {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
    renderer.setSize(160, 140)
    const scene = new THREE.Scene()
    scene.add(new THREE.HemisphereLight('#ffffff', '#666666', 1.3))
    const sun = new THREE.DirectionalLight('#ffffff', 2.4); sun.position.set(3, 5, 4); scene.add(sun)
    const camera = new THREE.PerspectiveCamera(38, 160 / 140, 0.1, 50)
    camera.position.set(1.9, 1.5, 2.4); camera.lookAt(0, 0, 0)
    const out = {}
    DIY_CATALOG.forEach(name => {
      const mesh = makeDiyMesh(name, name === 'Invisible Wall' ? '#e05252' : '#ffffff')
      scene.add(mesh); renderer.render(scene, camera)
      out[name] = renderer.domElement.toDataURL()
      scene.remove(mesh)
    })
    renderer.dispose()
    setThumbs(out)
  }, [])
  return (
    <div className="catalog">
      <div className="catalog-head">DIY</div>
      <div className="catalog-grid">
        {DIY_CATALOG.map(name => {
          const count = usedCounts[name] || 0
          return (
            <button key={name} className={'diy-cell' + (count ? ' used' : '')}
              onClick={() => onPick(name)} title={MESH_ASLI.has(name) ? 'Mesh asli terekstrak' : 'Gambar ulang dari screenshot'}>
              {thumbs[name] ? <img src={thumbs[name]} alt={name} /> : <span className="diy-wait" />}
              <span className="diy-name">{name}</span>
              <span className="diy-count">{count ? 'dipakai ×' + count : 'belum dipakai'}</span>
            </button>
          )
        })}
      </div>
      <p className="catalog-note">54 bentuk persis panel DIY Uni. Mesh asli terekstrak: Cube, Cylinder, Sphere, Pyramid. Sisanya gambar ulang.</p>
    </div>
  )
}

const CHIPS = ['Buatkan rumah', 'Buatkan mobil sport merah',
  'Buatkan kapal layar', 'Buatkan map kota kecil', 'Buatkan kastil', 'Buatkan jembatan',
  'Buatkan menara jam', 'Buatkan robot lucu']

export default function App() {
  const [messages, setMessages] = useState([
    { role: 'ai', text: 'Halo! Ketik mau dibuatkan apa, misalnya rumah, mobil, kapal, atau map kota. Aku susun dari 54 DIY Uni lewat AI server situs ini, kamu tidak perlu API key. Pengaturan AI hanya opsional kalau mau pakai key sendiri.' },
  ])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [model, setModel] = useState(() => generateLocal('rumah'))
  const [progress, setProgress] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [speed, setSpeed] = useState(0.5)
  const [selectedId, setSelectedId] = useState(null)
  const [showSettings, setShowSettings] = useState(false)
  const [cfg, setCfg] = useState(() => ({
    baseUrl: localStorage.getItem('buildai.baseUrl') || 'https://api.kelontongai.id/v1',
    model: localStorage.getItem('buildai.model') || 'gpt-6.2-sol',
    apiKey: localStorage.getItem('buildai.apiKey') || '',
  }))
  const chatRef = useRef(null)
  const parts = model.parts
  const steps = useMemo(() => [...new Set(parts.map(p => p.step))].sort((a, b) => a - b), [parts])
  const usedCounts = useMemo(() => {
    const c = {}; parts.forEach(p => { c[p.diy] = (c[p.diy] || 0) + 1 }); return c
  }, [parts])
  const currentStep = useMemo(() => {
    const shown = parts.slice(0, Math.ceil(progress))
    return shown.length ? shown[shown.length - 1] : null
  }, [parts, progress])
  const selected = parts.find(p => p.id === selectedId)

  useEffect(() => { setProgress(0); setPlaying(true); setSelectedId(null) }, [model])
  useEffect(() => {
    if (!playing) return
    let raf, last = performance.now()
    const tick = now => {
      const dt = (now - last) / 1000; last = now
      setProgress(p => {
        const next = p + dt * speed * 2.2
        if (next >= parts.length) { setPlaying(false); return parts.length }
        return next
      })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, speed, parts.length])
  useEffect(() => { chatRef.current?.scrollTo({ top: 1e9 }) }, [messages])

  const saveCfg = next => {
    setCfg(next)
    localStorage.setItem('buildai.baseUrl', next.baseUrl)
    localStorage.setItem('buildai.model', next.model)
    localStorage.setItem('buildai.apiKey', next.apiKey)
  }

  async function send(text) {
    const prompt = (text ?? input).trim()
    if (!prompt || busy) return
    setInput(''); setBusy(true)
    setMessages(m => [...m, { role: 'user', text: prompt }])
    try {
      let result
      let note = ''
      if (cfg.apiKey.trim()) {
        result = await generateWithAI(prompt, cfg)
      } else {
        try {
          result = await generateWithBackend(prompt)
        } catch (e) {
          if (e.code === 'rate_limited') throw e
          // Backend belum siap (mis. key server belum dipasang): bilang
          // jujur, lalu tetap beri model generator lokal supaya bisa dicoba.
          note = e.message + ' Sementara ini model dari generator lokal. '
          result = generateLocal(prompt)
        }
      }
      setModel(result)
      const diyUsed = Object.keys(result.parts.reduce((c, p) => (c[p.diy] = 1, c), {})).length
      const sourceText = result.source === 'server' ? 'Dibuat AI server dari katalog DIY.'
        : result.source === 'byok' ? 'Dibuat AI dengan key kamu sendiri.'
        : 'Dibuat generator lokal.'
      setMessages(m => [...m, { role: 'ai', text:
        note + `${result.title} jadi: ${result.parts.length} bagian dari ${diyUsed} jenis DIY, ${new Set(result.parts.map(p => p.step)).size} tahap. ` +
        sourceText +
        ' Tekan Bangun untuk animasi step by step, geser kecepatan untuk memperlambat.' }])
    } catch (e) {
      setMessages(m => [...m, { role: 'ai', text: 'Gagal: ' + e.message +
        (cfg.apiKey.trim() ? ' Cek API key, Base URL, dan nama model di Pengaturan AI.' : '') }])
    } finally { setBusy(false) }
  }

  const jumpStep = dir => {
    setPlaying(false)
    const bounds = steps.map(s => parts.filter(p => p.step <= s).length)
    if (dir > 0) {
      const next = bounds.find(b => b > progress + 0.01)
      setProgress(next ?? parts.length)
    } else {
      const prev = [...bounds].reverse().find(b => b < progress - 0.01)
      setProgress(prev ?? 0)
    }
  }

  return (
    <div className="layout">
      <header>
        <div className="logo">🧱</div>
        <div>
          <h1>Build AI DIY Uni</h1>
          <p>Chat, lalu AI menyusun map, kendaraan, dan bangunan dari 54 DIY Uni</p>
        </div>
        <button className="ghost" onClick={() => setShowSettings(s => !s)}>Pengaturan AI</button>
      </header>

      {showSettings && (
        <section className="settings">
          <label>API key (BYOK, tersimpan di browser ini saja)
            <input type="password" value={cfg.apiKey} placeholder="sk-..."
              onChange={e => saveCfg({ ...cfg, apiKey: e.target.value })} /></label>
          <label>Base URL (OpenAI-compatible)
            <input value={cfg.baseUrl} onChange={e => saveCfg({ ...cfg, baseUrl: e.target.value })} /></label>
          <label>Model
            <input value={cfg.model} onChange={e => saveCfg({ ...cfg, model: e.target.value })} /></label>
          <p>{cfg.apiKey ? 'Mode key sendiri aktif.' : 'Kosong = pakai AI server situs ini, tanpa key pengunjung.'} Key sendiri tersimpan di browser ini saja dan langsung ke penyedia AI, tidak ke server situs.</p>
        </section>
      )}

      <main>
        <section className="chat card">
          <div className="messages" ref={chatRef}>
            {messages.map((m, i) => <div key={i} className={'msg ' + m.role}>{m.text}</div>)}
            {busy && <div className="msg ai">Menyusun DIY…</div>}
          </div>
          <div className="chips">
            {CHIPS.map(c => <button key={c} onClick={() => send(c)} disabled={busy}>{c}</button>)}
          </div>
          <form className="composer" onSubmit={e => { e.preventDefault(); send() }}>
            <input value={input} onChange={e => setInput(e.target.value)}
              placeholder="Minta dibuatkan apa? mis. rumah pohon, mobil, map kota…" />
            <button disabled={busy || !input.trim()}>Kirim</button>
          </form>
        </section>

        <section className="stage card">
          <div className="stage-head">
            <div>
              <h2>{model.title}</h2>
              <p>{Math.min(parts.length, Math.floor(progress))}/{parts.length} bagian
                {currentStep ? ` · Tahap ${currentStep.step}: ${currentStep.stepName}` : ''}</p>
            </div>
            <span className="badge">{model.source === 'server' ? 'AI server' : model.source === 'byok' ? 'Key sendiri' : 'Lokal'}</span>
          </div>
          <Scene parts={parts} progress={progress} selectedId={selectedId} onSelect={setSelectedId} />
          <div className="controls">
            <button onClick={() => { if (progress >= parts.length) setProgress(0); setPlaying(p => !p) }}>
              {playing ? '⏸ Jeda' : '▶ Bangun'}</button>
            <button onClick={() => jumpStep(-1)}>◀ Tahap</button>
            <button onClick={() => jumpStep(1)}>Tahap ▶</button>
            <input type="range" min="0" max={parts.length} step="0.01" value={progress}
              onChange={e => { setPlaying(false); setProgress(+e.target.value) }} />
          </div>
          <div className="controls">
            <label>Kecepatan {speed.toFixed(2)}× {speed <= 0.3 ? '(sangat pelan)' : speed < 1 ? '(pelan)' : ''}
              <input type="range" min="0.15" max="2" step="0.05" value={speed}
                onChange={e => setSpeed(+e.target.value)} /></label>
            <span className="hint">Seret untuk memutar, scroll untuk zoom, klik bagian untuk detail. Satuan dianggap meter.</span>
          </div>
          {selected && (
            <div className="detail">
              <b>{selected.label}</b> · DIY: {selected.diy} · ukuran {selected.scale.map(v => (+v).toFixed(2)).join(' × ')} m
              · posisi {selected.pos.map(v => (+v).toFixed(2)).join(', ')} · tahap {selected.step} {selected.stepName}
            </div>
          )}
          <details className="parts-list">
            <summary>Daftar bagian step by step ({parts.length})</summary>
            <table><thead><tr><th>Tahap</th><th>Bagian</th><th>DIY Uni</th><th>Ukuran (m)</th></tr></thead>
              <tbody>{parts.map(p => (
                <tr key={p.id} className={p.id === selectedId ? 'sel' : ''} onClick={() => setSelectedId(p.id)}>
                  <td>{p.step}. {p.stepName}</td><td>{p.label}</td><td>{p.diy}</td>
                  <td>{p.scale.map(v => (+v).toFixed(2)).join(' × ')}</td></tr>))}
              </tbody></table>
          </details>
        </section>

        <aside className="side card">
          <Catalog usedCounts={usedCounts} onPick={name => {
            const p = parts.find(x => x.diy === name)
            if (p) setSelectedId(p.id)
          }} />
        </aside>
      </main>
      <footer>Proyek terpisah dari Script AI. Hasil preview untuk resep bangun manual di Uni, belum bisa masuk editor Uni otomatis.</footer>
    </div>
  )
}
