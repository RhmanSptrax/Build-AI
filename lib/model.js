// Kelontong's Chat Completions model identifier.
export const DEFAULT_MODEL = 'deepseek-v4.1-flash'

export const modelNames = {
  [DEFAULT_MODEL]: 'DeepSeek V4.1 Flash',
}
// Provider metadata advertises 384000 max output, but Kelontong
// silently clamps every response to 32768 tokens (probed 2026-12-21:
// finish_reason length at exactly 32768, reasoning on or off).
// Request the honest ceiling; the parametric program format keeps
// output far below it, and the pipeline retries without reasoning
// if a length cutoff ever hits before parts stream.
export const outputLimits = { [DEFAULT_MODEL]: 32768 }

export function generationOptions(model) {
  return Object.hasOwn(modelNames, model) ? { reasoning_effort: 'none' } : { temperature: 0.4 }
}

// Auto runs without reasoning: reasoning alone can eat the whole
// 32768-token effective budget before the first part streams.
// Manual reasoning stays available in the UI.
export const defaults = { Cepat: 'none', Detail: 'none', Ultra: 'none' }
export const effortNames = ['none', 'low', 'high', 'max']
export function effortFor(quality, effort) {
  return effortNames.includes(effort) ? effort : defaults[quality] || 'low'
}
