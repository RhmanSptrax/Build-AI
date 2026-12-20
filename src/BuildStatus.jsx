import React, { useEffect, useState } from 'react'

export function updateStatus(previous, event) {
  const now = Date.now()
  if (event.type === 'ping' || event.contactOnly) return { ...previous, contact: now }
  const next = { ...previous, contact: now, activity: now }
  if (event.type === 'activity' && previous.phase === 'part') return next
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
  const percent = total ? Math.min(99, Math.floor((count * 100) / total)) : null
  const title = {
    retry: 'Mencoba lagi dengan kualitas yang sama',
    describe: 'Membaca gambar',
    reference: 'Referensi siap',
    review: 'AI memeriksa render',
    resume: 'Melanjutkan bagian tersimpan',
    edit: 'Merevisi bagian terpilih',
    sending: 'Menghubungi server',
    accepted: 'Menunggu respons AI',
    activity: 'AI sedang menyiapkan desain',
    plan: 'Membaca rencana build',
    part: stage,
    validate: 'Memeriksa hasil DIY',
  }[phase]
  const late = idle >= 20
  return (
    <section className="build-status">
      <div role="status">
        <strong>{title}</strong>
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
              : 'Menunggu data bagian'}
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
            : contact > start
              ? 'Pembaruan langsung'
              : 'Permintaan dikirim'}
        </small>
        <button onClick={cancel}>Batalkan</button>
      </div>
    </section>
  )
}
