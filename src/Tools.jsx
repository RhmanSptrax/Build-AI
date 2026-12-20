import { effortNames, effortFor } from '../lib/model.js'
import React, { useState, useEffect, useRef } from 'react'
import { render, reference } from './geometry.js'
import { DIY_CATALOG } from './diy.js'
import { UNI_BASIC_PALETTE } from '../lib/palette.js'
import { UNI_TEXTURES } from '../lib/textures.js'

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
  quality,
  effort,
  setEffort,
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
          aria-label="Reasoning DeepSeek"
          value={effort}
          disabled={busy}
          onChange={(e) => setEffort(e.target.value)}
        >
          <option value="auto">Auto · {effortFor(quality)}</option>
          {effortNames.map((n) => (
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
      {quality !== 'Cepat' && (
        <label className="review-choice">
          <input
            type="checkbox"
            disabled={busy}
            checked={reviewEnabled}
            onChange={(e) => setReviewEnabled(e.target.checked)}
          />{' '}
          Tinjau render dengan AI · ekstra token
        </label>
      )}
      <small>
        {image
          ? 'Gambar dikirim ke AI. Riwayat hanya menyimpan analisis.'
          : (quality === 'Cepat'
              ? 'Ringkas · tanpa tinjauan AI'
              : quality === 'Ultra'
                ? 'Lebih banyak detail kecil · lebih lama'
                : 'Komponen kecil dan detail utama') + ' · Ctrl+V tempel gambar'}
      </small>
      {error && <p role="alert">{error}</p>}
    </>
  )
}
export function PartEditor({ part, save, ask }) {
  const [draft, setDraft] = useState(part)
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
        Warna Basic Uni · {draft.color}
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
        Tekstur Uni · {draft.texture || 'No texture'}
        <div className="textures">
          {UNI_TEXTURES.map((t) => (
            <button
              type="button"
              key={t.slug}
              title={t.name}
              aria-label={'Tekstur ' + t.name}
              className={(draft.texture || 'No texture') === t.name ? 'sel' : ''}
              onClick={() => setDraft({ ...draft, texture: t.name })}
            >
              <img src={'/' + t.file} alt="" loading="lazy" />
              <span>{t.name}</span>
            </button>
          ))}
        </div>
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
                  max={key === 'scale' ? 30 : key === 'pos' ? 60 : 360}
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
