import { randomUUID } from 'node:crypto'
import { buildProfile } from './auto-build.js'
import {reviewTokens} from './assembly.js'
import {newBuildMessages} from './new-build.js'
import { setTimeout as wait } from 'node:timers/promises'
import { readProvider } from './live.js'
import { DEFAULT_MODEL, generationOptions, modelNames, outputLimits, reasoningCaps } from './model.js'
import { cleanJob, taskMessages, taskOptions, parseChanges } from './tasks.js'

// Backend Build AI: key hanya hidup di environment variable server
// (Vercel), tidak pernah dikirim ke browser pengunjung.
//
// Env yang dibaca:
//   KELONTONG_API_KEY  wajib, key Kelontong pemilik situs
//   BASE_URL           opsional, default https://api.kelontongai.id/v1
//   BUILD_AI_MODEL     opsional, default deepseek-v4.1-flash
//
// Rate limit per IP disimpan di memori instance serverless. Ini rem
// dasar supaya satu pengunjung tidak menghabiskan coin: maksimal
// RATE_MAX generate per RATE_WINDOW_MS per IP. Karena memori per
// instance dan reset saat instance diganti, ini bukan kuota keras
// global — untuk itu perlu store eksternal (belum dipasang).

export const DEFAULT_BASE_URL = 'https://api.kelontongai.id/v1'
export { DEFAULT_MODEL }
// Satu build Ultra = 1 generate + hingga 8 tinjauan; batas harus di atas itu.
export const RATE_MAX = 40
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
    if (size > 3600 * 1024) throw new Error('body terlalu besar')
    chunks.push(chunk)
  }
  if (!chunks.length) return {}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

export function createGenerateHandler({
  env = process.env,
  fetchImpl = globalThis.fetch,
  rateLimiter = createRateLimiter(),
  thinkingMs = { low: 45000, high: 70000, max: 95000 },
} = {}) {
  return async function handler(req, res) {
    const apiKey = (env.KELONTONG_API_KEY || '').trim()
    const baseUrl = (env.BASE_URL || DEFAULT_BASE_URL).replace(/\/$/, '')
    const model = (env.BUILD_AI_MODEL || DEFAULT_MODEL).trim() || DEFAULT_MODEL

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
          'Key server belum dipasang di Vercel (env KELONTONG_API_KEY), jadi AI server belum bisa dipakai semua orang.',
      })
    }

    let body
    try {
      body = await readJsonBody(req)
    } catch {
      return sendJson(res, 400, { error: 'Body harus JSON valid.' })
    }
    if (body?.model != null && (typeof body.model !== 'string' || !Object.hasOwn(modelNames, body.model)))
      return sendJson(res, 400, { error: 'Model tidak tersedia.' })
    const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : ''
    if (!prompt) return sendJson(res, 400, { error: 'Prompt kosong.' })
    if (prompt.length > MAX_PROMPT_CHARS) {
      return sendJson(res, 400, { error: `Prompt kepanjangan, maksimal ${MAX_PROMPT_CHARS} karakter.` })
    }

    let job
    try {
      const automatic = body.quality == null && !body.base && !body.describe && !body.review
      const profile = automatic ? buildProfile(prompt, { image: body.image }) : null
      job = profile ? cleanJob({ ...body, quality: profile.quality, effort: body.effort ?? profile.effort }) : cleanJob(body)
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
    let heartbeat, failedUsage
    const emit = (event) => {
      if (live && !res.destroyed && !res.writableEnded) res.write(JSON.stringify(event) + '\n')
    }
    const fail = (code, error) => {
      if (!live) return sendJson(res, code === 'provider_unavailable' ? 503 : 502, { code, error, requestedTokens: outputLimits[DEFAULT_MODEL], usage: failedUsage })
      emit({ type: 'error', code, error, requestedTokens: outputLimits[DEFAULT_MODEL], usage: failedUsage })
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
    let retried503 = false, retrySeconds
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
      emit({ type: 'assembling' })
      const generating = !(job.describe || job.review || job.target || job.revise)
      // New design per request. Keep the same design ID for transport retries.
      if (generating && !job.base) job.designId = randomUUID()
      const messages = generating ? newBuildMessages(prompt, job) : taskMessages(prompt, job)
      const max_tokens = job.describe || job.target ? 2048 : job.review ? reviewTokens[job.effort] : job.revise ? 8192 : outputLimits[DEFAULT_MODEL]
      const options = {
        ...(model === DEFAULT_MODEL ? { max_tokens } : {}),
        ...(live ? { stream: true, stream_options: { include_usage: true } } : {}),
        ...((job.review && !job.compact) || (generating && model === DEFAULT_MODEL) ? {response_format:{type:'json_object'}} : {}),
        messages,
      }
      let fallback = false
      const assemble = async (fast, signal, progress) => {
        const settings = fast && model === DEFAULT_MODEL
          ? { reasoning_effort: 'none', thinking: { type: 'disabled' } }
          : fast ? generationOptions(model) : taskOptions(model, job)
        const payload = { ...settings, ...options }
        if (fast && generating && !job.base && model === DEFAULT_MODEL)
          payload.messages = newBuildMessages(prompt, { ...job, direct: true })
        providerRes = await request(payload, signal)
        while (providerRes.status === 503) {
          const hint = providerRes.headers?.get('retry-after')?.trim()
          const delay = !hint ? NaN : /^\d+$/.test(hint) ? Number(hint)*1000 : Date.parse(hint)-Date.now()
          const ms = Number.isFinite(delay) ? Math.max(0,delay) : 2000
          retrySeconds = Math.ceil(ms/1000)
          await providerRes.body?.cancel()
          if (retried503 || ms > 10000) {
            if (!live) res.setHeader('Retry-After', String(retrySeconds))
            throw Object.assign(Error('HTTP 503'), {code:'provider_unavailable'})
          }
          retried503 = true
          emit({type:'retry', retryAfterSec:retrySeconds})
          await wait(ms, undefined, {signal})
          providerRes = await request(payload, signal)
        }
        if (!providerRes.ok) {
          await providerRes.body?.cancel()
          throw Object.assign(Error('Permintaan ditolak'), { code: 'provider_error' })
        }
        const cap = generating && !fast && model === DEFAULT_MODEL ? reasoningCaps[job.effort] : 0
        return readProvider(providerRes, progress,
          generating ? undefined : (text) => parseChanges(text, job),
          { reasoningCapChars: cap ? cap * 4 : 0 })
      }
      let parsed
      const limit = generating && live && model === DEFAULT_MODEL && job.effort !== 'none' && thinkingMs[job.effort]
      if (!limit) parsed = await assemble(job.compact===true || job.effort==='none', controller.signal, emit)
      else {
        // Never restart once output has begun. A reasoning-only stream can
        // otherwise consume the entire serverless window without one part.
        const child = new AbortController()
        const cancel = () => child.abort()
        controller.signal.addEventListener('abort', cancel, { once: true })
        const deadline = setTimeout(cancel, limit)
        let outputSeen = false
        try {
          parsed = await assemble(false, child.signal, (event) => {
            if (event.outputChars || ['plan', 'part', 'validate'].includes(event.type)) {
              outputSeen = true
              clearTimeout(deadline)
            }
            emit(event)
          })
        } catch (error) {
          controller.signal.throwIfAborted()
          if (retried503 && child.signal.aborted && providerRes?.status === 503)
            throw Object.assign(Error('HTTP 503'), {code:'provider_unavailable'})
          // Reasoning ceiling hit, or provider cut output before any
          // part: retry once with thinking fully disabled instead of
          // failing the build. Never restart once output has begun.
          const capped = !outputSeen && ['reasoning_cap', 'output_limit'].includes(error.code)
          if (!child.signal.aborted && !capped) throw error
          fallback = true
          emit({ type: 'direct' })
          parsed = await assemble(true, controller.signal, emit)
        } finally {
          clearTimeout(deadline)
          controller.signal.removeEventListener('abort', cancel)
        }
      }
      const result = {
        ...(fallback ? { directFallback: true } : {}),
        ...parsed,
        source: 'server',
        model,
        requestedTokens: max_tokens,
      }
      if (!live) return sendJson(res, 200, result)
      emit({ type: 'result', result })
      res.end()
    } catch (e) {
      failedUsage = e.usage
      if (res.destroyed) return
      if (controller.signal.aborted)
        return fail('provider_timeout', 'Waktu tunggu AI habis. Coba kurangi detail.')
      if (e.code === 'provider_unavailable')
        return fail(e.code, 'Layanan penyedia AI sementara tidak tersedia (HTTP 503). ' +
          (retrySeconds ? 'Coba lagi dalam ' + retrySeconds + ' detik.' : 'Coba lagi nanti.'))
      if (e.code === 'provider_error')
        return fail('provider_error', 'Penyedia AI menolak permintaan (HTTP ' + providerRes.status + ').')
      if (!providerRes) return fail('provider_unreachable', 'AI server tidak bisa dihubungi.')
      if (e.code === 'incomplete_program')
        return fail(e.code, 'Sebagian besar tahap belum berisi komponen DIY.')
      if (e.code === 'output_limit')
        return fail('output_limit', 'Batas keluaran AI tercapai. Bagian yang sudah masuk tetap disimpan.')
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
