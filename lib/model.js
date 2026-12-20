// Kelontong's Chat Completions model identifier.
export const DEFAULT_MODEL = 'deepseek-v4.1-flash'

export const LUNA_MODEL = 'gpt-6-luna'
export const modelNames = {
  [DEFAULT_MODEL]: 'DeepSeek V4.1 Flash',
  [LUNA_MODEL]: 'GPT-6 Luna',
}
// Kelontong silently clamps DeepSeek output (reasoning included) to 32768
// tokens per response despite advertising 384000 (probed 2026-12-21).
// Request the real ceiling so reasoning cannot eat an imaginary budget.
export const outputLimits = { [DEFAULT_MODEL]: 32768, [LUNA_MODEL]: 128000 }

export function generationOptions(model) {
  return Object.hasOwn(modelNames,model) ? { reasoning_effort: 'low' } : { temperature: 0.4 }
}

// Auto DeepSeek runs without reasoning: even 'low' was probed consuming the
// whole 32768 ceiling before any part streamed (2026-12-21). The design
// brief, subject guidance, local fitting and render review carry quality;
// manual reasoning stays available with automatic no-reasoning fallback.
export const defaults = { Cepat: 'none', Detail: 'none', Ultra: 'none' }
export const effortNames = ['none', 'low', 'high', 'max']
export function effortsFor(model) {
  return model === LUNA_MODEL ? ['low','medium','high','xhigh','max'] : effortNames
}
export function effortFor(quality, effort, model) {
  if (model === LUNA_MODEL) return effortsFor(model).includes(effort) ? effort : 'low'
  return effortNames.includes(effort) ? effort : defaults[quality] || 'low'
}
