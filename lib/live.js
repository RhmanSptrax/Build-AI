import { modelJson } from './model-json.js'
import { recipe } from './recipe.js'
import { parseModelReply, expandRow } from './build-core.js'

// Decode across network boundaries, including UTF-8 characters split over chunks.
export async function* lines(body) {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let tail = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      const rows = (tail + decoder.decode(value, { stream: !done })).split('\n')
      tail = rows.pop()
      if (tail.length > 2000000) throw Error('Respons terlalu besar.')
      for (const row of rows) if (row.trim()) yield row.trim()
      if (done) break
    }
    if (tail.trim()) yield tail.trim()
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

// Count complete catalog objects only. Partial strings, escaped quotes and
// braces inside labels must never advance the progress bar.
export function tracker(emit) {
  const decode = recipe(expandRow)
  let text = '',
    cursor = 0,
    start = -1,
    depth = 0,
    quoted = false,
    escape = false
  let count = 0,
    total = null,
    finished = false
  let pending
  function output(row, finalTotal) {
    for (const part of decode(row, finalTotal)) {
      if (count >= 300) break
      count++
      if (count > total) total = null
      emit({
        type: 'part',
        part: { ...part, id: count },
        count,
        total,
        label: part.label,
        stage: part.stepName,
        diy: part.diy,
      })
    }
  }
  return (chunk) => {
    text += chunk
    if (text.length > 3000000) throw Error('Respons terlalu besar.')
    if (finished) return text
    if (!cursor) {
      const match = /"parts"\s*:\s*\[/.exec(text)
      if (!match) return text
      cursor = match.index + match[0].length
      const planned = Number(/"totalParts"\s*:\s*(\d+)/.exec(text.slice(0, match.index))?.[1])
      if (planned > 0 && planned <= 300) total = planned
      emit({ type: 'plan', total, count })
    }
    for (; cursor < text.length; cursor++) {
      const c = text[cursor]
      if (escape) {
        escape = false
        continue
      }
      if (quoted && c === '\\') {
        escape = true
        continue
      }
      if (c === '"') {
        quoted = !quoted
        continue
      }
      if (quoted) continue
      if (c === ']' && !depth) {
        if (pending) output(pending, total)
        finished = true
        break
      }
      if ((c === '{' || c === '[') && depth++ === 0) {
        if (pending) {
          output(pending)
          pending = null
        }
        start = cursor
      }
      if ((c === '}' || c === ']') && --depth === 0 && count < 300) {
        let row
        try {
          row = modelJson(text.slice(start, cursor + 1))
        } catch {
          continue
        }
        if (row?.[0] === 'repeat') pending = row
        else output(row)
      }
    }
    return text
  }
}

export async function readProvider(res, emit, parse = parseModelReply, { reasoningCapChars = 0 } = {}) {
  let text = '',
    finish,
    usage
  const observe = (data) => {
    finish = data.choices?.[0]?.finish_reason || finish
    const u = data.usage
    if (Number.isSafeInteger(u?.completion_tokens))
      usage = {
        input: u.prompt_tokens,
        output: u.completion_tokens,
        reasoning: u.completion_tokens_details?.reasoning_tokens,
      }
  }
  if (res.headers?.get('content-type')?.includes('text/event-stream')) {
    const append = tracker(emit)
    let last = -Infinity,
      outputChars = 0,
      reasoningChars = 0,
      previousStage
    for await (const line of lines(res.body)) {
      if (!line.startsWith('data:')) continue
      const payload = line.slice(5).trim()
      if (payload === '[DONE]') break
      if (!payload) continue
      const data = JSON.parse(payload)
      if (data.error) throw Error('Aliran AI terputus.')
      observe(data)
      const delta = data.choices?.[0]?.delta
      if (!delta) continue
      // Only signal activity. Never forward provider reasoning or raw chunks.
      if (typeof delta.content === 'string') outputChars += delta.content.length
      const reasoning = delta.reasoning_content || delta.reasoning
      if (typeof reasoning === 'string') reasoningChars += reasoning.length
      // Reasoning ceiling: stop the stream before thinking eats the
      // whole output budget. The caller retries without reasoning.
      if (reasoningCapChars && !outputChars && reasoningChars > reasoningCapChars)
        throw Object.assign(Error('Batas reasoning tercapai.'), { code: 'reasoning_cap' })
      const stage = outputChars ? 'output' : 'thinking'
      if (
        (stage !== previousStage || Date.now() - last >= 2000) &&
        (delta.content || delta.reasoning_content || delta.reasoning)
      ) {
        emit({ type: 'activity', providerStage: stage, outputChars })
        previousStage = stage
        last = Date.now()
      }
      if (typeof delta.content === 'string') text = append(delta.content)
    }
  } else {
    const data = await res.json()
    observe(data)
    text = data.choices?.[0]?.message?.content || ''
  }
  emit({ type: 'validate' })
  try {
    if (finish === 'length')
      throw Object.assign(Error('Batas keluaran AI tercapai.'), { code: 'output_limit' })
    if (!text.trim()) throw Object.assign(Error('Balasan kosong.'), { code: 'empty_output' })
    const result = parse(text)
    return usage ? { ...result, usage } : result
  } catch (error) {
    if (usage) error.usage = usage
    throw error
  }
}
