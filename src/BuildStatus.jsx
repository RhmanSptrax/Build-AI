import React, { useEffect, useState } from 'react'

export function updateStatus(previous, event) {
  const now = Date.now()
  if (event.type === 'ping' || event.contactOnly) return { ...previous, contact: now }
  const next = { ...previous, contact: now, activity: now }
  if (event.type === 'accepted') return { ...next, phase: 'accepted', providerStage: null, outputChars: 0 }
  if (event.type === 'activity' && ['part', 'plan'].includes(previous.phase))
    return { ...next, outputChars: event.outputChars }
  return { ...next, ...event, phase: event.type }
}

export default function BuildStatus({ status, cancel }) {
  const [clock, setClock] = useState(Date.now)
  useEffect(() => {
    const id = setInterval(() => setClock(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const { start, activity, contact, phase, count = 0, total, label, stage, diy } = status
  const elapsed = Math.max(0, Math.floor((clock - start) / 1000))
  const idle = Math.floor((clock - activity) / 1000)
  const percent = phase === "part" && total && count < total ? Math.floor((count * 100) / total) : null
  const title = {
    direct: 'Menyusun bagian langsung',
    retry: 'Mencoba lagi dengan kualitas yang sama',
    fit: 'Menyelaraskan permukaan dan sambungan',
    describe: 'Membaca gambar',
    reference: 'Referensi siap',
    review: 'Memeriksa 8 sudut, putaran '+status.pass,
    resume: 'Melanjutkan rakitan otomatis',
    detail: 'Menambah detail khas yang kurang',
    repair: 'Sedang diperbaiki · memeriksa ulang sambungan',
    edit: 'Merevisi bagian terpilih',
    sending: 'Menghubungi server',
    accepted: 'Menunggu respons AI',
    enhancing: 'Memperjelas prompt singkat',
    enhanced: 'Menyiapkan arahan desain',
    planning: 'DeepSeek menghitung proporsi dan titik sambung',
    assembling: 'Menyusun model',
    activity: status.providerStage === 'thinking' ? 'AI sedang berpikir' : 'Menerima desain dari AI',
    plan: 'Membaca rencana build',
    part: stage,
    validate: 'Memeriksa hasil DIY',
  }[phase]
  const late = idle >= 20
  return (
    <section className="build-status">
      <div role="status">
        <strong>{count > 0 && ['accepted','assembling','activity','direct'].includes(phase) ? 'Melanjutkan rakitan otomatis' : title}</strong>
        <b>{percent === null ? '…' : '≈ ' + percent + '%'}</b>
      </div>
      <progress aria-label="Perkiraan progres bagian" max={100} value={percent ?? undefined} />
      {status.reference && !label && <small>{status.reference.slice(0, 120)}</small>}
      {label && (
        <p>
          {label} · {diy}
        </p>
      )}
      <div>
        <small>
          {total
            ? count + ' dari ' + total + ' bagian direncanakan'
            : count
              ? count + ' bagian diterima'
              : phase === 'activity' && status.providerStage === 'thinking'
                ? 'Belum ada bagian yang dikirim'
                : phase === 'activity' && status.outputChars
                  ? status.outputChars.toLocaleString('id-ID') + ' karakter desain · menunggu bagian pertama'
                  : ['review', 'edit', 'describe', 'validate', 'repair'].includes(phase)
                    ? 'Menunggu hasil'
                    : 'Menunggu bagian pertama'}
        </small>
        <small>{elapsed} dtk</small>
      </div>
      <div>
        <small className={late ? 'slow' : ''}>
          {late
            ? 'Belum ada data AI selama ' +
              idle +
              ' dtk. ' +
              (clock - contact < 12000 ? 'Server masih terhubung.' : 'Koneksi mungkin terputus.')
            : phase === 'accepted'
              ? 'Server terhubung · menunggu AI'
              : phase === 'activity' && elapsed >= 30 && !count
                ? 'Belum ada bagian lengkap. Waktu tunggu termasuk proses AI.'
                : contact > start
                  ? 'Pembaruan langsung'
                  : 'Permintaan dikirim'}
        </small>
        <button onClick={cancel}>Batalkan</button>
      </div>
    </section>
  )
}
