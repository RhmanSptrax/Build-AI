// Kelontong's Chat Completions model identifier.
export const DEFAULT_MODEL = 'deepseek-v4.1-flash'

export const LUNA_MODEL = 'gpt-6-luna'
export const modelNames = {
  [DEFAULT_MODEL]: 'DeepSeek V4.1 Flash',
  [LUNA_MODEL]: 'GPT-6 Luna',
}
export const outputLimits = { [DEFAULT_MODEL]: 384000, [LUNA_MODEL]: 128000 }

export function generationOptions(model) {
  return Object.hasOwn(modelNames,model) ? { reasoning_effort: 'low' } : { temperature: 0.4 }
}

export const defaults = { Cepat: 'none', Detail: 'low', Ultra: 'low' }
export const effortNames = ['none', 'low', 'high', 'max']
export function effortsFor(model) {
  return model === LUNA_MODEL ? ['low','medium','high','xhigh','max'] : effortNames
}
export function effortFor(quality, effort, model) {
  if (model === LUNA_MODEL) return effortsFor(model).includes(effort) ? effort : 'low'
  return effortNames.includes(effort) ? effort : defaults[quality] || 'low'
}
