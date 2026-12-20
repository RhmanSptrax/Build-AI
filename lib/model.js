// Kelontong's Chat Completions model identifier.
export const DEFAULT_MODEL = 'deepseek-v4.1-flash'

export function generationOptions(model) {
  return model === DEFAULT_MODEL
    ? { reasoning_effort: 'none', thinking: { type: 'disabled' } }
    : { temperature: 0.4 }
}

export const defaults = { Cepat: 'none', Detail: 'high', Ultra: 'max' }
export const effortNames = ['none', 'low', 'high', 'max']
export function effortFor(quality, effort) {
  return effortNames.includes(effort) ? effort : defaults[quality] || 'none'
}
