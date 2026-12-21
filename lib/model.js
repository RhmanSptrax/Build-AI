// Kelontong's Chat Completions model identifier.
export const DEFAULT_MODEL = 'deepseek-v4.1-flash'

export const modelNames = {
  [DEFAULT_MODEL]: 'DeepSeek V4.1 Flash',
}
// Kelontong silently clamps DeepSeek output (reasoning included) to 32768
// tokens per response despite advertising 384000 (probed 2026-12-21).
// Request the real ceiling so reasoning cannot eat an imaginary budget.
export const outputLimits = { [DEFAULT_MODEL]: 32768 }

export function generationOptions(model) {
  return Object.hasOwn(modelNames,model) ? { reasoning_effort: 'low' } : { temperature: 0.4 }
}

// Auto DeepSeek runs without reasoning: even 'low' was probed consuming the
// whole 32768 ceiling before any part streamed (2026-12-21). The design
// brief, subject guidance, local fitting and render review carry quality;
// manual reasoning stays available with automatic no-reasoning fallback.
export const defaults = { Cepat: 'none', Detail: 'none', Ultra: 'none' }
export const effortNames = ['none', 'low', 'high', 'max']
export function effortFor(quality, effort) {
  return effortNames.includes(effort) ? effort : defaults[quality] || 'low'
}
