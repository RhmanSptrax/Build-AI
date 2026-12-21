// Kelontong's Chat Completions model identifier.
export const DEEPSEEK_MODEL = 'deepseek-v4.1-flash'
export const DEFAULT_MODEL = DEEPSEEK_MODEL
export const modelNames = { [DEFAULT_MODEL]: 'DeepSeek V4.1 Flash' }
// Sistem awal yang rapi: Cepat tanpa reasoning, Detail dan Ultra
// reasoning rendah. Provider metadata advertises 384000 max output,
// but Kelontong silently clamps every response to 32768 tokens
// (probed 2026-12-21), jadi batas yang diminta jujur 32768.
export const outputLimits = { [DEFAULT_MODEL]: 32768 }

export function generationOptions(model) {
  return model === DEFAULT_MODEL ? { reasoning_effort: 'low' } : { temperature: 0.4 }
}

export const defaults = { Cepat: 'none', Detail: 'low', Ultra: 'low' }
export const effortNames = ['none', 'low', 'high', 'max']
export function effortFor(quality, effort) {
  return effortNames.includes(effort) ? effort : defaults[quality] || 'low'
}
