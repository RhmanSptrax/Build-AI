import { DEFAULT_MODEL } from './model.js'
import { taskOptions } from './tasks.js'

const limits = new Map([
  ['low', [1024, 12]],
  ['high', [2048, 22]],
  ['max', [4096, 36]],
])

// Reasoning is reserved for a small design brief. Never ask the planner
// to compute the part list, JSON, or individual transforms.
export async function planBuild({ model, job, prompt, request, signal, emit }) {
  const budget = limits.get(job.effort)
  if (
    model !== DEFAULT_MODEL ||
    !budget ||
    job.image ||
    job.base ||
    job.describe ||
    job.review ||
    job.target ||
    job.revise ||
    job.retry
  )
    return
  const [tokens, seconds] = budget
  emit({ type: 'planning', seconds, effort: job.effort, tokens })
  const child = new AbortController()
  const cancel = () => child.abort()
  signal.addEventListener('abort', cancel, { once: true })
  const timer = setTimeout(cancel, seconds * 1000)
  try {
    signal.throwIfAborted()
    const response = await request(
      {
        ...taskOptions(model, job),
        stream: false,
        max_tokens: tokens,
        messages: [
          {
            role: 'system',
            content:
              'Tulis hanya brief visual DIY maksimal 60 kata untuk perakit 3D. Sebutkan siluet khas, proporsi utama, titik sambung dan kelompok simetris. Tanpa koordinat, perhitungan, JSON, daftar komponen, kode, atau penjelasan. Jangan tambahkan objek yang tidak diminta.',
          },
          { role: 'user', content: [prompt, job.reference].filter(Boolean).join('\n') },
        ],
      },
      child.signal,
    )
    if (!response.ok) {
      await response.body?.cancel()
      return { state: 'unavailable' }
    }
    const data = await response.json()
    const choice = data.choices?.[0]
    const output = data.usage?.completion_tokens
    const reasoning = data.usage?.completion_tokens_details?.reasoning_tokens
    const usage = Number.isSafeInteger(output)
      ? { output, ...(Number.isSafeInteger(reasoning) ? { reasoning } : {}) }
      : undefined
    const content = choice?.message?.content
    if (
      choice?.finish_reason === 'length' ||
      typeof content !== 'string' ||
      !content.trim() ||
      /<think>/i.test(content)
    )
      return { state: 'limited', usage }
    return { state: 'ready', brief: content.trim().slice(0, 600), usage }
  } catch {
    signal.throwIfAborted()
    return { state: child.signal.aborted ? 'limited' : 'unavailable' }
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', cancel)
  }
}
