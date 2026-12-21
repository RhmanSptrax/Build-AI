// Kelontong's Chat Completions model identifier.
export const DEFAULT_MODEL = 'glm-5.3-flash'

export const DEEPSEEK_MODEL = 'deepseek-v4.1-flash'
export const qualityFloors = { Cepat: 25, Detail: 70, Ultra: 120 }
export const modelNames = {
  [DEFAULT_MODEL]: 'GLM 5.3 Flash',
  [DEEPSEEK_MODEL]: 'DeepSeek V4.1 Flash',
}
export const outputLimits = { [DEFAULT_MODEL]: 131072, [DEEPSEEK_MODEL]: 32768 }

export function generationOptions(model) {
  return Object.hasOwn(modelNames,model) ? { reasoning_effort: 'low' } : { temperature: 0.4 }
}

// Legacy drafts and older clients may send "auto" or "none".
export const defaults = { Cepat: 'low', Detail: 'low', Ultra: 'low' }
export const effortNames = ['low', 'high', 'max']
export function effortFor(quality, effort) {
  return effortNames.includes(effort) ? effort : defaults[quality] || 'low'
}
