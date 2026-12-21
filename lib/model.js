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
  return Object.hasOwn(modelNames,model) ? { reasoning_effort: 'none', thinking: { type: 'disabled' } } : { temperature: 0.4 }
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
