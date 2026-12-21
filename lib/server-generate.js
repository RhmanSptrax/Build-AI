import { planBuild } from './planner.js'
import { enhancePrompt } from './enhance.js'
import { readProvider } from './live.js'
import { DEFAULT_MODEL, generationOptions, modelNames, outputLimits } from './model.js'
import { cleanJob, taskMessages, taskOptions, parseChanges } from './tasks.js'

// Backend Build AI: key hanya hidup di environment variable server
// (Vercel), tidak pernah dikirim ke browser pengunjung.
//
// Env yang dibaca:
//   KELONTONG_API_KEY  wajib, key Kelontong pemilik situs
//   BASE_URL           opsional, default https://api.kelontongai.id/v1
//
// Rate limit per IP disimpan di memori instance serverless. Ini rem
// dasar supaya satu pengunjung tidak menghabiskan coin: maksimal
// RATE_MAX generate per RATE_WINDOW_MS per IP. Karena memori per
// instance dan reset saat instance diganti, ini bukan kuota keras
// global — untuk itu perlu store eksternal (belum dipasang).

export const DEFAULT_BASE_URL = 'https://api.kelontongai.id/v1'
export { DEFAULT_MODEL }
export const RATE_MAX = 8
export const RATE_WINDOW_MS = 10 * 60 * 1000
const MAX_PROMPT_CHARS = 500
const PROVIDER_TIMEOUT_MS = 298 * 1000

export function clientIp(req) {
  const fwd = req.headers?.['x-forwarded-for']
  if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim()
  if (Array.isArray(fwd) && fwd.length) return String(fwd[0]).split(',')[0].trim()
  return req.headers?.['x-real-ip'] || req.socket?.remoteAddress || 'unknown'
}

export function createRateLimiter({ max = RATE_MAX, windowMs = RATE_WINDOW_MS, now = Date.now } = {}) {
  const hits = new Map() // ip -> array timestamp
  return function allow(ip) {
    const t = now()
    const recent = (hits.get(ip) || []).filter((ts) => t - ts < windowMs)
    if (recent.length >= max) {
      hits.set(ip, recent)
      const retryAfterSec = Math.max(1, Math.ceil((windowMs - (t - recent[0])) / 1000))
      return { ok: false, retryAfterSec }
    }
    recent.push(t)
    hits.set(ip, recent)
    // cegah Map tumbuh tanpa batas di instance yang hidup lama
    if (hits.size > 5000) {
      for (const [k, v] of hits) if (!v.length || t - v[v.length - 1] >= windowMs) hits.delete(k)
    }
    return { ok: true, remaining: max - recent.length }
  }
}

function sendJson(res, status, body) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(body))
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') return req.body
  if (typeof req.body === 'string' && req.body) return JSON.parse(req.body)
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 2400 * 1024) throw new Error('body terlalu besar')
    chunks.push(chunk)
  }
  if (!chunks.length) return {}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

export function createGenerateHandler({
  env = process.env,
  fetchImpl = globalThis.fetch,
  rateLimiter = createRateLimiter(),
} = {}) {
  return async function handler(req, res) {
    const apiKey = (env.KELONTONG_API_KEY || '').trim()
    const baseUrl = (env.BASE_URL || DEFAULT_BASE_URL).replace(/\/$/, '')
    let model = DEFAULT_MODEL

    if (req.method === 'GET') {
      // status jujur untuk frontend, tanpa membocorkan key
      return sendJson(res, 200, {
        ok: true,
        configured: Boolean(apiKey),
        model,
        reasoning_effort: generationOptions(model).reasoning_effort,
      })
    }
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST')
      return sendJson(res, 405, { error: 'Method tidak didukung.' })
    }
    if (!apiKey) {
      return sendJson(res, 503, {
        code: 'server_key_missing',
        error:
          'Key server belum dipasang di lingkungan server (env KELONTONG_API_KEY), jadi AI server belum bisa dipakai semua orang.',
      })
    }

    let body
    try {
      body = await readJsonBody(req)
    } catch {
      return sendJson(res, 400, { error: 'Body harus JSON valid.' })
    }
    const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : ''
    if (!prompt) return sendJson(res, 400, { error: 'Prompt kosong.' })
    if (prompt.length > MAX_PROMPT_CHARS) {
      return sendJson(res, 400, { error: `Prompt kepanjangan, maksimal ${MAX_PROMPT_CHARS} karakter.` })
    }

    let job
    try {
      if (body.model != null && (typeof body.model !== 'string' || !Object.hasOwn(modelNames, body.model)))
        return sendJson(res,400,{ error: 'Model AI tidak tersedia.' })
      model = body.model ?? DEFAULT_MODEL
      job = cleanJob({ ...body, model })
    } catch {
      return sendJson(res, 400, { error: 'Periksa gambar, mode, dan bagian yang dipilih.' })
    }
    const gate = rateLimiter(clientIp(req))
    if (!gate.ok) {
      res.setHeader('Retry-After', String(gate.retryAfterSec))
      return sendJson(res, 429, {
        code: 'rate_limited',
        error: `Terlalu sering generate dari jaringan ini. Coba lagi sekitar ${Math.ceil(gate.retryAfterSec / 60)} menit lagi.`,
      })
    }

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS)
    const live = body.stream === true
    const requestedTokens = Object.hasOwn(outputLimits,model)
      ? job.describe ? 4096 : job.target ? 8192 : job.review ? 16384 : outputLimits[model]
      : undefined
    let heartbeat, failedUsage
    const emit = (event) => {
      if (live && !res.destroyed && !res.writableEnded) res.write(JSON.stringify(event) + '\n')
    }
    const fail = (code, error) => {
      const details = { code, error, requestedTokens, usage: failedUsage }
      if (!live) return sendJson(res, 502, details)
      emit({ type: 'error', ...details })
      res.end()
    }
    if (live) {
      res.statusCode = 200
      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8')
      res.setHeader('Cache-Control', 'no-store, no-transform')
      res.once?.('close', () => controller.abort())
      emit({ type: 'accepted' })
      heartbeat = setInterval(() => emit({ type: 'ping' }), 5000)
    }
    let providerRes
    try {
      const request = (options, signal) =>
        fetchImpl(baseUrl + '/chat/completions', {
          method: 'POST',
          signal,
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Authorization: 'Bearer ' + apiKey },
          body: JSON.stringify({ model, ...options }),
        })
      const enhancement = body.enhance === true
        ? await enhancePrompt({prompt,job,request,signal:controller.signal,emit})
        : undefined
      if (enhancement) {
        job.design = enhancement.detail
        emit({ type: 'enhanced', enhancement })
      }
      controller.signal.throwIfAborted()
      // Keep reasoning separate from the long coordinate stream.
      const plan = body.effort && !['auto','none'].includes(body.effort) &&
        !(job.quality === 'Cepat' && job.effort === 'low')
        ? await planBuild({ model, job, prompt, request, signal: controller.signal, emit })
        : undefined
      if (plan?.brief) job.anchors = plan.brief
      controller.signal.throwIfAborted()
      emit({ type: 'assembling' })
      const generating = !(job.describe || job.review || job.target || job.revise)
      const providerBody = {
        ...taskOptions(model, job),
        max_tokens: requestedTokens,
        ...(job.review ? { response_format: { type: 'json_object' } } : {}),
        ...(live ? { stream: true, stream_options: { include_usage: true } } : {}),
        messages: taskMessages(prompt, job),
      }
      providerRes = await request(providerBody, controller.signal)
      if (!providerRes.ok && 'temperature' in providerBody) {
        // Some provider routes reject temperature; retry once without it
        // instead of failing the whole build.
        await providerRes.body?.cancel()
        const { temperature, ...withoutTemperature } = providerBody
        providerRes = await request(withoutTemperature, controller.signal)
      }
      if (!providerRes.ok) {
        await providerRes.body?.cancel()
        return fail('provider_error', 'Penyedia AI menolak permintaan (HTTP ' + providerRes.status + ').')
      }
      const parsed = await readProvider(providerRes, emit,
        generating ? undefined : (text) => parseChanges(text, job))
      const result = {
        ...parsed,
        ...(plan ? { planning: { state: plan.state, usage: plan.usage } } : {}),
        ...(enhancement ? {enhancement} : {}),
        requestedTokens,
        source: 'server',
        model,
      }
      if (!live) return sendJson(res, 200, result)
      emit({ type: 'result', result })
      res.end()
    } catch (e) {
      failedUsage = e.usage
      if (res.destroyed) return
      if (controller.signal.aborted)
        return fail('provider_timeout', 'Waktu tunggu AI habis. Coba kurangi detail.')
      if (!providerRes) return fail('provider_unreachable', 'AI server tidak bisa dihubungi.')
      if (e.code === 'output_limit')
        return fail('output_limit', 'Penyedia menghentikan keluaran karena batas panjang' +
          (failedUsage?.output ? ' setelah ' + failedUsage.output.toLocaleString('id-ID') + ' token' : '') +
          (requestedTokens ? ' (batas yang diminta ' + requestedTokens.toLocaleString('id-ID') + ')' : '') + '.')
      if (e.code === 'empty_output')
        return fail('empty_output', 'AI tidak memberikan hasil akhir. Coba lagi.')
      if (job.describe) return fail('invalid_reference', 'AI tidak berhasil membaca gambar.')
      return fail('invalid_model', 'Hasil AI tidak lengkap atau tidak valid. Coba lagi.')
    } finally {
      clearTimeout(timer)
      clearInterval(heartbeat)
    }
  }
}
