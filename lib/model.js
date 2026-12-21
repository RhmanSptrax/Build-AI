// Kelontong's Chat Completions model identifier.
export const DEEPSEEK_MODEL = 'deepseek-v4.1-flash'
export const DEFAULT_MODEL = DEEPSEEK_MODEL
export const qualityFloors = { Cepat: 25, Detail: 70, Ultra: 120 }
export const modelNames = { [DEFAULT_MODEL]: 'DeepSeek V4.1 Flash' }
export const outputLimits = { [DEFAULT_MODEL]: 384000 }

export function generationOptions(model) {
  return Object.hasOwn(modelNames,model) ? { reasoning_effort: 'low' } : { temperature: 0.4 }
}

// Legacy drafts and older clients may send "auto" or "none".
export const defaults = { Cepat: 'low', Detail: 'low', Ultra: 'low' }
export const effortNames = ['low', 'high', 'max']
export function effortFor(quality, effort) {
  return effortNames.includes(effort) ? effort : defaults[quality] || 'low'
}
