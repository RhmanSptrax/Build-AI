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
// GLM note (probed 2026-12-21 on the real ship prompt): reasoning_effort
// 'none' alone does NOT stop GLM thinking (no content for >180s, 11743
// reasoning tokens); thinking:{type:'disabled'} does (first content in
// ~3s, 1 reasoning token). Always send both for the no-reasoning path.
export const defaults = { Cepat: 'none', Detail: 'none', Ultra: 'none' }
export const effortNames = ['none', 'low', 'high', 'max']
export function effortFor(quality, effort) {
  return effortNames.includes(effort) ? effort : defaults[quality] || 'low'
}
