import { DEFAULT_MODEL, generationOptions } from './model.js'
import { modelJson } from './model-json.js'

// Planning is a small structured JSON task. Reasoning models spent the
// whole token budget thinking and returned no plan at all, so the plan
// always runs without reasoning and finishes in seconds.
const limits = new Map([
  ['low', [1024, 15]],
  ['high', [1536, 20]],
  ['max', [2048, 25]],
])

// Derive world-space contact planes from a few measured envelopes.
export function measuredPlan(content) {
  const start = content.indexOf('{')
  if (start < 0) return content.trim().slice(0, 600)
  let plan
  try {
    plan = modelJson(content.slice(start, content.lastIndexOf('}') + 1))
  } catch {
    return null
  }
  const point = (p) => Array.isArray(p) && p.length === 3 &&
    p.every((v) => Number.isFinite(v) && Math.abs(v) <= 60)
  const size = (p) => point(p) && p.every((v) => v > 0)
  if (!size(plan?.size) || !Array.isArray(plan.groups)) return null
  const groups = []
  for (const row of plan.groups.slice(0, 12)) {
    if (!Array.isArray(row)) continue
    const [name, center, span, support] = row
    if (typeof name !== 'string' || !point(center) || !size(span)) continue
    const edge = (sign) => center.map((v, i) => +(v + sign * span[i] / 2).toFixed(4))
    const min = edge(-1), max = edge(1)
    if (!point(min) || !point(max)) continue
    groups.push({ name: name.slice(0, 44), center, min, max, support: String(support || '').slice(0, 44) })
  }
  if (!groups.length) return null
  return JSON.stringify({ size: plan.size, groups, silhouette: String(plan.silhouette || '').slice(0, 300) })
}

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
        ...generationOptions(model),
        stream: false,
        max_tokens: tokens,
        messages: [
          {
            role: 'system',
            content:
              'Rancang proporsi model DIY dalam meter. Jawab JSON saja {"size":[lebar,tinggi,panjang],"groups":[["nama",[x,y,z],[lebar,tinggi,panjang],"penopang"]],"silhouette":"kontur, pasangan simetris dan ciri khas"}. ' +
              'Semua angka XYZ dalam sumbu dunia setelah rotasi, pusat kelompok absolut, tanah Y=0, depan +Z, kanan +X. Bidang kontak antar kelompok harus bertemu. ' +
              'Untuk kendaraan tetapkan pusat gandar depan dan belakang, radius roda, lebar jejak dan batas kabin. Untuk bangunan tetapkan elevasi lantai, dinding, bukaan dan atap. ' +
              'Hanya kelompok utama, maksimal ' + ({ low: 4, high: 8, max: 12 })[job.effort] +
              '. Hormati ukuran pengguna dan jangan menambahkan latar yang tidak diminta.',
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
    const brief = measuredPlan(content)
    return brief ? { state: 'ready', brief, usage } : { state: 'limited', usage }
  } catch {
    signal.throwIfAborted()
    return { state: child.signal.aborted ? 'limited' : 'unavailable' }
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', cancel)
  }
}
