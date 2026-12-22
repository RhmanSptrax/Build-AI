import { lines } from '../lib/live.js'
import { validateParts } from '../lib/build-core.js'
export { validateParts }
export async function generateWithBackend(prompt, report, signal, job = {}) {
  let res
  try {
    res = await fetch('/api/generate', {
      method: 'POST',
      cache: 'no-store',
      signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...job, prompt, stream: Boolean(report) }),
    })
  } catch {
    const e = new Error('Backend /api/generate tidak bisa dihubungi.')
    e.code = 'backend_unreachable'
    throw e
  }
  let data = null
  if (res.ok && res.headers.get('content-type')?.includes('application/x-ndjson')) {
    for await (const line of lines(res.body)) {
      const event = JSON.parse(line)
      if (event.type === 'error')
        throw Object.assign(Error(event.error), {
          code: event.code,
          usage: event.usage,
          requestedTokens: event.requestedTokens,
        })
      if (event.type === 'result') {
        data = event.result
        break
      }
      report?.(event)
    }
    if (!data) throw Object.assign(Error('Koneksi terputus sebelum build selesai.'),{code:'stream_interrupted'})
  } else {
    try {
      data = await res.json()
    } catch {}
  }
  if (!res.ok || !data) {
    const e = new Error(data?.error || 'Backend /api/generate belum tersedia di alamat ini.')
    e.code = data?.code || 'backend_unavailable'
    e.status = res.status
    throw e
  }
  if (job.revise || job.review || job.target || job.describe) return data
  const parts = validateParts(data.parts)
  if (!parts) {
    const e = new Error('Backend mengembalikan bagian DIY yang tidak valid.')
    e.code = 'invalid_model'
    throw e
  }
  return {
    title: String(data.title || 'Model AI').slice(0, 60),
    parts,
    source: 'server',
    ...(data.more === true ? {more:true} : {}),
    ...(data.directFallback ? {directFallback:true} : {}),
    ...(data.model ? { aiModel: data.model } : {}),
    ...(data.requestedTokens ? { requestedTokens: data.requestedTokens } : {}),
    ...(data.enhancement ? { enhancement: data.enhancement } : {}),
    ...(data.planning ? { planning: data.planning } : {}),
    ...(data.grid ? { grid: data.grid } : {}),
    ...(data.rencana ? {rencana:data.rencana} : {}),
    ...(data.program ? { program: data.program } : {}),
    ...(data.usage ? { usage: data.usage } : {}),
  }
}
