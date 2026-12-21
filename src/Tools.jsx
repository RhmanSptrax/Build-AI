import {reviewLimits,reviewTokens} from '../lib/assembly.js'
import { maxScale, physicalSize, diyScale } from '../lib/recipe.js'
import { modelNames, DEFAULT_MODEL, effortFor } from '../lib/model.js'
import React, { useState, useEffect, useRef } from 'react'
import { render, reference } from './geometry.js'
import { DIY_CATALOG } from './diy.js'
import { UNI_BASIC_PALETTE } from '../lib/palette.js'
import { UNI_TEXTURES, textureLabel } from '../lib/textures.js'
import { TILING_MODES, TILING_RANGES, normalizeTiling } from '../lib/tiling.js'

export function FlatView({ parts, progress, selected, commands }) {
  const [angle, setAngle] = useState(0.76)
  const [zoom, setZoom] = useState(1)
  const mount = useRef(null)
  const n = Math.ceil(progress)
  useEffect(() => {
    commands.current = (action) => {
      if (typeof action === 'number') setZoom((z) => Math.min(3, Math.max(0.4, z / action)))
      else {
        setZoom(1)
        setAngle(action === 'front' ? 0 : 0.76)
      }
    }
    if (!n) {
      mount.current.replaceChildren()
      return
    }
    // Supersample the finished preview. Keep playback and large maps light.
    const size = Math.min(1536, Math.max(640, Math.ceil(mount.current.clientHeight * 2)))
    const canvas = render(parts.slice(0, n), [angle], n === parts.length && n <= 300 ? size : 510, selected)
    canvas.style.transform = 'scale(' + zoom + ')'
    mount.current.replaceChildren(canvas)
  }, [parts, n, angle, selected, zoom, commands])
  return <div className="flat" ref={mount} onClick={() => setAngle((x) => x + Math.PI / 4)} />
}

function Choice({ title, labels, value, change, hint }) {
  return <fieldset>
    <legend>{title}</legend>
    <div className="segments">
      {labels.map(([id, name]) =>
        <button key={id} type="button" aria-pressed={value === id} onClick={() => change(id)}>{name}</button>)}
    </div>
    <small>{hint}</small>
  </fieldset>
}

function Switch({ label, hint, checked, change }) {
  return <label className="setting-switch">
    <span>{label}<small>{hint}</small></span>
    <input type="checkbox" role="switch" checked={checked} onChange={e => change(e.target.checked)} />
  </label>
}

export function Options({
  quality, effort, setEffort, showEnhance, enhance, setEnhance,
  reviewEnabled, setReviewEnabled, setQuality, image, setImage, busy, setReading, children,
}) {
  const [error, setError] = useState('')
  const dialog = useRef(null)
  const level = effortFor(quality, effort)
  const levels = { low:'Low', high:'High', max:'Max' }
  return (
    <>
      <div className="build-actions">
        <label className="upload" title="Unggah gambar atau tempel dengan Ctrl+V">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="9" cy="9" r="2"/>
            <path d="m4 18 4-4 3 3 6-6 4 4"/>
          </svg>
          {image ? 'Ganti' : 'Gambar'}
          <input aria-label="Gambar referensi" type="file" disabled={busy}
            accept="image/jpeg,image/png,image/webp,image/gif,image/bmp"
            onChange={async e => {
              const file = e.target.files[0]
              e.target.value = ''
              if (!file) return
              setReading(true)
              setError('')
              try { setImage(await reference(file)) }
              catch (err) { setError(err.message) }
              finally { setReading(false) }
            }} />
        </label>
        {showEnhance && <button type="button" disabled={busy} className="build-config"
          aria-haspopup="dialog" title="Pengaturan build" aria-label={'Pengaturan build, ' + quality + ', ' + levels[level]}
          onClick={() => dialog.current.showModal()}>
          <svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9" fill="none" aria-hidden="true">
            <path d="M2 7h4m6 0h10M2 17h10m6 0h4"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/>
          </svg>
          {quality} · {levels[level]}
        </button>}
        {children}
      </div>
      {showEnhance && !reviewEnabled && <small>Tinjauan AI nonaktif · hanya cek geometri</small>}
      {showEnhance && reviewEnabled && <small>1 rancangan + hingga {reviewLimits[quality]} tinjauan AI. Token ekstra.</small>}
      {error && <p className="paste-error" role="alert">{error}</p>}
      <dialog ref={dialog} className="build-settings" aria-labelledby="settings-heading">
        <div className="setting-title">
          <div><h2 id="settings-heading">Pengaturan build</h2><small>{modelNames[DEFAULT_MODEL]}</small></div>
          <button type="button" aria-label="Tutup pengaturan" onClick={() => dialog.current.close()}>×</button>
        </div>
        <Choice title="Kualitas model" labels={['Cepat','Detail','Ultra'].map(v=>[v,v])}
          value={quality} change={v=>{setQuality(v);setEffort(effortFor(v))}} hint={{
            Cepat:'Bentuk utama dan sambungan dasar.',
            Detail:'Bentuk, lekukan, dan detail permukaan yang seimbang.',
            Ultra:'Kontur halus dan pemeriksaan sambungan. Proses lebih lama.'
          }[quality]} />
        <Choice title="Penalaran DeepSeek" labels={Object.entries(levels)} value={level} change={setEffort}
          hint={{
            low: quality === 'Cepat' ? 'Langsung menyusun model.' : 'Rencana singkat untuk ukuran dan titik sambung.',
            high:'Perencanaan lebih lama untuk proporsi dan sudut antarbagiannya.',
            max:'Waktu perencanaan terpanjang untuk bentuk kompleks. Token bisa meningkat.',
          }[level]} />
        <Switch label="Perjelas deskripsi singkat" hint="Tambahkan arahan bentuk untuk prompt hingga 12 kata dan 110 karakter."
          checked={enhance} change={setEnhance} />
        <Switch label="Tinjauan AI" hint={'Periksa satu rancangan dari 8 sudut hingga ' + reviewLimits[quality]+' kali. Maksimal '+(reviewLimits[quality]*reviewTokens[level]).toLocaleString('id-ID')+' token output tinjauan.'}
          checked={reviewEnabled} change={setReviewEnabled} />
        <small className="setting-cost">Opsi tambahan menggunakan token ekstra.</small>
        <button className="primary" type="button" onClick={() => dialog.current.close()}>Selesai</button>
      </dialog>
    </>
  )
}

function TilingSlider({ label, field, draft, setDraft }) {
  const range = TILING_RANGES[field]
  const value = draft[field]
  const set = (v) => setDraft({ ...draft, [field]: v })
  // Slider nilai positif skala log seperti panel Uni: 2.00 di tengah,
  // bukan mepet kiri seperti skala lurus 0.10-20.00.
  const log = range.min > 0
  const sliderValue = log
    ? Math.round(
        (Math.log((Number(value) || range.default) / range.min) / Math.log(range.max / range.min)) * 1000,
      )
    : value
  const fromSlider = (v) =>
    log ? Math.round(range.min * Math.pow(range.max / range.min, v / 1000) * 100) / 100 : Number(v)
  return (
    <label className="tiling-row">
      {label}
      <span>
        <input
          aria-label={label}
          type="number"
          step="0.01"
          min={range.min}
          max={range.max}
          value={value}
          onChange={(e) => set(e.target.value)}
          onBlur={(e) => set(normalizeTiling({ ...draft, [field]: e.target.value })[field])}
        />
        <input
          aria-label={label + ' slider'}
          type="range"
          step={log ? 1 : 0.01}
          min={log ? 0 : range.min}
          max={log ? 1000 : range.max}
          value={sliderValue}
          onChange={(e) => set(fromSlider(Number(e.target.value)))}
        />
      </span>
    </label>
  )
}
export function PartEditor({ part, save, ask }) {
  const [draft, setDraft] = useState({ ...part, ...normalizeTiling(part) })
  const [instruction, setInstruction] = useState('')
  return (
    <form
      className="editor"
      onSubmit={(e) => {
        e.preventDefault()
        save(draft)
      }}
    >
      <h2>
        Ubah #{part.id} · {part.label}
      </h2>
      <p>Hanya bagian ini yang berubah. Versi sebelumnya tetap di chat.</p>
      <label>
        Bentuk DIY
        <select value={draft.diy} onChange={e => {
          const diy = e.target.value
          const scale = diyScale(diy, physicalSize(draft)).map((v,i)=>Math.max(.05,Math.min(v,maxScale(diy,i))))
          setDraft({ ...draft, diy, scale })
        }}>
          {DIY_CATALOG.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </label>
      <details>
        <summary><i style={{background:draft.color}}/>Warna · {draft.color}</summary>
        <div className="palette">
          {UNI_BASIC_PALETTE.map((c) => (
            <button
              type="button"
              key={c}
              title={c}
              aria-label={'Warna ' + c}
              className={draft.color === c ? 'sel' : ''}
              style={{ background: c }}
              onClick={() => setDraft({ ...draft, color: c })}
            />
          ))}
        </div>
      </details>
      <details>
        <summary>Tekstur · {textureLabel(draft) || 'No texture'}</summary>
        <div className="textures">
          {UNI_TEXTURES.map((t) => (
            <button
              type="button"
              key={t.slug}
              title={t.name}
              aria-label={'Tekstur ' + t.name}
              className={
                (textureLabel(draft) || 'No texture') ===
                textureLabel({ texture: t.name, textureSlug: t.slug })
                  ? 'sel'
                  : ''
              }
              onClick={() => setDraft({ ...draft, texture: t.name, textureSlug: t.slug })}
            >
              <img src={'/' + t.file} alt="" loading="lazy" />
              <span>{textureLabel({ texture: t.name, textureSlug: t.slug })}</span>
            </button>
          ))}
        </div>
      </details>
      {draft.texture !== 'No texture' && <details className="tiling">
        <summary>Pengulangan tekstur · {draft.tilingMode}</summary>
        <label>
          Tiling Mode
          <select
            aria-label="Tiling Mode"
            value={draft.tilingMode}
            onChange={(e) => setDraft({ ...draft, tilingMode: e.target.value })}
          >
            {TILING_MODES.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        <TilingSlider label="Tiling Value" field="tilingValue" draft={draft} setDraft={setDraft} />
        {draft.tilingMode === 'Manual' && (
          <>
            <TilingSlider label="Tiling_X" field="tilingX" draft={draft} setDraft={setDraft} />
            <TilingSlider label="Tiling_Y" field="tilingY" draft={draft} setDraft={setDraft} />
            <TilingSlider label="Offset_X" field="offsetX" draft={draft} setDraft={setDraft} />
            <TilingSlider label="Offset_Y" field="offsetY" draft={draft} setDraft={setDraft} />
          </>
        )}
        <small>
          {draft.tilingMode === 'Auto'
            ? 'Auto menjaga ukuran pola saat bagian berubah skala.'
            : draft.tilingMode === 'Stretch'
              ? 'Stretch menyesuaikan pola dengan ukuran setiap sisi.'
              : 'Atur pengulangan dan pergeseran pola pada sumbu X dan Y.'}
        </small>
      </details>}
      {Object.entries({ pos: 'Posisi (m)', scale: 'Skala DIY', rot: 'Rotasi (°)' }).map(([key, title]) => (
        <div key={key}>
          {title}
          <div>
            {draft[key].map((v, i) => (
              <label key={i}>
                {'XYZ'[i]}
                <input
                  required
                  type="number"
                  step="any"
                  min={key === 'scale' ? 0.05 : key === 'pos' ? -60 : -360}
                  max={key === 'scale' ? maxScale(draft.diy, i) : key === 'pos' ? 60 : 360}
                  value={v}
                  onChange={(e) =>
                    setDraft({ ...draft, [key]: draft[key].map((x, j) => (i === j ? e.target.value : x)) })
                  }
                />
              </label>
            ))}
          </div>
        </div>
      ))}
      <button className="primary">Simpan perubahan</button>
      <label>
        Atau minta AI merevisi bagian asli
        <input
          maxLength={500}
          placeholder="Misalnya, buat dua kali lebih lebar"
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
        />
      </label>
      <button type="button" disabled={!instruction.trim()} onClick={() => ask(instruction)}>
        Revisi dengan AI
      </button>
    </form>
  )
}
