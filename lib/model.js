// Kelontong's Chat Completions model identifier.
export const DEFAULT_MODEL = 'glm-5.3-flash'

export const modelNames = {
  [DEFAULT_MODEL]: 'GLM 5.3 Flash',
  // Old drafts keep their original label.
  'deepseek-v4.1-flash': 'DeepSeek V4.1 Flash',
}
// Provider metadata advertises 131072 max output for glm-5.3-flash
// (checked 2026-12-21). Request that ceiling; the pipeline still retries
// without reasoning if a length cutoff ever hits before parts stream.
export const outputLimits = { [DEFAULT_MODEL]: 131072 }

export function generationOptions(model) {
  return Object.hasOwn(modelNames,model) ? { reasoning_effort: 'none' } : { temperature: 0.4 }
}

// Auto runs without reasoning for speed and to keep the whole output
// budget for parts; manual reasoning stays available in the UI.
// GLM note (probed 2026-12-21): reasoning_effort 'none' is accepted with
// near-zero reasoning tokens, while thinking:{type:'disabled'} made it
// reason MORE, so that parameter is never sent for this model.
export const defaults = { Cepat: 'none', Detail: 'none', Ultra: 'none' }
export const effortNames = ['none', 'low', 'high', 'max']
export function effortFor(quality, effort) {
  return effortNames.includes(effort) ? effort : defaults[quality] || 'low'
}
