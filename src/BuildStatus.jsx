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
  const percent = total ? Math.min(99, Math.floor((count * 100) / total)) : null
  const title = {
    direct: 'Batas waktu reasoning tercapai, menyusun langsung',
    retry: 'Mencoba lagi dengan kualitas yang sama',
    enrich: 'Menambah lapisan detail sesuai mode kualitas',
    describe: 'Membaca gambar',
    reference: 'Referensi siap',
    review: status.pass === 2 ? 'AI memeriksa ulang sambungan' : 'AI memeriksa enam sudut',
    resume: 'Melanjutkan bagian tersimpan',
    edit: 'Merevisi bagian terpilih',
    sending: 'Menghubungi server',
    accepted: 'Menunggu respons AI',
    planning: 'Perencanaan ' + status.effort?.toUpperCase() + ' · maksimal ' + status.seconds + ' dtk',
    assembling:
      status.planState === 'ready' ? 'Rencana siap · menyusun model' : 'Langsung menyusun dari deskripsi',
    activity: status.providerStage === 'thinking' ? 'DeepSeek sedang berpikir' : 'Menerima desain dari AI',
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
              : phase === 'activity' && status.providerStage === 'thinking'
                ? 'Belum ada bagian yang dikirim'
                : phase === 'activity' && status.outputChars
                  ? status.outputChars.toLocaleString('id-ID') + ' karakter desain · menunggu bagian pertama'
                  : ['review', 'edit', 'describe', 'validate'].includes(phase)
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
