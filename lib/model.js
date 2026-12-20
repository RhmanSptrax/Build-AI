// Kelontong's Chat Completions model identifier.
export const DEFAULT_MODEL = 'deepseek-v4.1-flash'

export function generationOptions(model) {
  return model === DEFAULT_MODEL ? { reasoning_effort: 'low' } : { temperature: 0.4 }
}

export const defaults = { Cepat: 'none', Detail: 'low', Ultra: 'high' }
export const effortNames = ['none', 'low', 'high', 'max']
export function effortFor(quality, effort) {
  return effortNames.includes(effort) ? effort : defaults[quality] || 'low'
}
