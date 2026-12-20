import { maxScale } from '../lib/recipe.js'
import { effortsFor, effortFor, modelNames } from '../lib/model.js'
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
    const canvas = render(parts.slice(0, n), [angle], 510, selected)
    canvas.style.transform = 'scale(' + zoom + ')'
    mount.current.replaceChildren(canvas)
  }, [parts, n, angle, selected, zoom, commands])
  return <div className="flat" ref={mount} onClick={() => setAngle((x) => x + Math.PI / 4)} />
}

export function Options({
  aiModel,
  setAiModel,
  quality,
  effort,
  setEffort,
  showEnhance,
  enhance,
  setEnhance,
  reviewEnabled,
  setReviewEnabled,
  setQuality,
  image,
  setImage,
  busy,
  setReading,
}) {
  const [error, setError] = useState('')
  return (
    <>
      <div className="options">
        <select aria-label="Model AI" value={aiModel} disabled={busy}
          onChange={e => {
            const next = e.target.value
            if (!effortsFor(next).includes(effort)) setEffort('auto')
            setAiModel(next)
          }}>
          {Object.entries(modelNames).map(([id,name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <select
          aria-label="Kualitas"
          disabled={busy}
          value={quality}
          onChange={(e) => setQuality(e.target.value)}
        >
          {['Cepat', 'Detail', 'Ultra'].map((q) => (
            <option key={q}>{q}</option>
          ))}
        </select>
        <select
          aria-label="Tingkat reasoning"
          value={effort}
          disabled={busy}
          onChange={(e) => setEffort(e.target.value)}
        >
          <option value="auto">
            Auto · {effortFor(quality,undefined,aiModel) === 'none' ? 'langsung' : effortFor(quality,undefined,aiModel)}
          </option>
          {effortsFor(aiModel).map((n) => (
            <option key={n} value={n}>
              {n === 'none' ? 'Tanpa reasoning' : n.toUpperCase()}
            </option>
          ))}
        </select>
        <label>
          ＋ Gambar
          <input
            aria-label="Gambar referensi"
            type="file"
            disabled={busy}
            accept="image/jpeg,image/png,image/webp,image/gif,image/bmp"
            onChange={async (e) => {
              const file = e.target.files[0]
              e.target.value = ''
              if (!file) return
              setReading(true)
              setError('')
              try {
                setImage(await reference(file))
              } catch (err) {
                setError(err.message)
              } finally {
                setReading(false)
              }
            }}
          />
        </label>
      </div>
      {showEnhance && <label className="review-choice" title="Untuk build baru hingga 12 kata dan 110 karakter">
        <input type="checkbox" checked={enhance} disabled={busy}
          onChange={e => setEnhance(e.target.checked)} />
        Perjelas prompt singkat dengan AI &middot; ekstra token
      </label>}
      {quality !== 'Cepat' && (
        <label className="review-choice">
          <input
            type="checkbox"
            disabled={busy}
            checked={reviewEnabled}
            onChange={(e) => setReviewEnabled(e.target.checked)}
          />{' '}
          Tinjau render dengan AI · {quality === 'Ultra' ? 'maks. 2 kali' : '1 kali'} · ekstra token
        </label>
      )}
      <small>
        {{
          none: 'Langsung menyusun bentuk dan sambungan utama.',
          low: 'LOW memeriksa ukuran dan titik sambung utama.',
          medium: 'MEDIUM memeriksa garis luar dan sambungan sebelum detail.',
          xhigh: 'XHIGH memeriksa penampang, lapisan dan lengkungan dari beberapa sisi.',
          high: 'HIGH memeriksa proporsi dan sudut tiap kelompok dari beberapa sisi. Bisa lebih lama.',
          max: 'MAX membandingkan susunan DIY, kontur dan warna. Waktu dan token bisa meningkat.',
        }[effortFor(quality, effort, aiModel)]}
      </small>
      <small>
        {image
          ? 'Gambar dikirim saat analisis, penyusunan dan tinjauan aktif. Riwayat hanya menyimpan analisis.'
          : (quality === 'Cepat'
              ? 'Ringkas · tanpa tinjauan AI'
              : quality === 'Ultra'
                ? 'Pemeriksaan sambungan dan kemiringan lebih teliti · lebih lama'
                : 'Penyelarasan tepi dan permukaan') + ' · Ctrl+V tempel gambar'}
      </small>
      {error && <p role="alert">{error}</p>}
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
        <select value={draft.diy} onChange={(e) => setDraft({ ...draft, diy: e.target.value })}>
          {DIY_CATALOG.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </label>
      <div>
        Warna Basic · {draft.color}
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
      </div>
      <div>
        Tekstur · {textureLabel(draft) || 'No texture'}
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
      </div>
      <div className="tiling">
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
            ? 'Auto: pola berulang Tiling Value kali per 1 meter, ukuran pola tetap walau bagian diskala.'
            : draft.tilingMode === 'Stretch'
              ? 'Stretch: tekstur ditarik mengikuti wajah bagian, Tiling Value = pengulangan di wajah itu.'
              : 'Manual: Tiling_X/Y pengulangan per wajah, Offset_X/Y menggeser pola.'}
        </small>
      </div>
      {Object.entries({ pos: 'Posisi', scale: 'Skala', rot: 'Rotasi' }).map(([key, title]) => (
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
