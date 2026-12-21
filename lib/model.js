// Kelontong's Chat Completions model identifier.
export const DEEPSEEK_MODEL = 'deepseek-v4.1-flash'
export const DEFAULT_MODEL = DEEPSEEK_MODEL
export const modelNames = { [DEFAULT_MODEL]: 'DeepSeek V4.1 Flash' }
// Early neat system budgets: Cepat 18-35, Detail 45-85, Ultra 75-125.
// Provider metadata advertises 384000 max output, but Kelontong
// silently clamps every response to 16384 tokens (probed 2026-12-22:
// reasoning alone burned all 16384 before one part came out).
export const outputLimits = { [DEFAULT_MODEL]: 16384 }
// Hard ceiling for reasoning tokens per effort level, enforced on the
// stream in lib/live.js. Whatever is left of the 16384 output budget
// stays available for the actual model JSON.
export const reasoningCaps = { low: 2048, high: 4096, max: 6144 }

export function generationOptions(model) {
  return model === DEFAULT_MODEL ? { reasoning_effort: 'low' } : { temperature: 0.4 }
}

export const defaults = { Cepat: 'low', Detail: 'low', Ultra: 'high' }
export const effortNames = ['low', 'high', 'max']
export function effortFor(quality, effort) {
  // 'none' is the internal no-reasoning retry effort. It must survive
  // every hop (pipeline -> generator -> cleanJob -> taskOptions);
  // mapping it back to a default was why the retry never happened.
  if (effort === 'none') return 'none'
  return effortNames.includes(effort) ? effort : defaults[quality] || 'low'
}
