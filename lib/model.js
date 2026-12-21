// Kelontong's Chat Completions model identifier.
export const DEEPSEEK_MODEL = 'deepseek-v4.1-flash'
export const DEFAULT_MODEL = DEEPSEEK_MODEL
export const qualityFloors = { Cepat: 25, Detail: 70, Ultra: 120 }
export const modelNames = { [DEFAULT_MODEL]: 'DeepSeek V4.1 Flash' }
// Provider metadata advertises 384000 max output, but Kelontong
// silently clamps every response to 32768 tokens (probed 2026-12-21:
// finish_reason length at exactly 32768, reasoning on or off).
// Request the honest ceiling; the parametric program format keeps
// output far below it.
export const outputLimits = { [DEFAULT_MODEL]: 32768 }

export function generationOptions(model) {
  return Object.hasOwn(modelNames, model) ? { reasoning_effort: 'low' } : { temperature: 0.4 }
}

// Reasoning is spent in the small planning call; the assembly call
// itself runs without reasoning so the 32768-token effective budget
// goes to the program. Legacy "none"/"auto" map to low.
export const defaults = { Cepat: 'low', Detail: 'low', Ultra: 'low' }
export const effortNames = ['low', 'high', 'max']
export function effortFor(quality, effort) {
  return effortNames.includes(effort) ? effort : defaults[quality] || 'low'
}
