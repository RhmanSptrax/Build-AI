// Kelontong's Chat Completions model identifier.
export const DEEPSEEK_MODEL = 'deepseek-v4.1-flash'
export const DEFAULT_MODEL = DEEPSEEK_MODEL
export const modelNames = { [DEFAULT_MODEL]: 'DeepSeek V4.1 Flash' }
// Generate tanpa reasoning: terbukti live 21 Des 2026 reasoning
// low membakar tepat 4.096 token lalu terpotong sebelum satu
// bagian keluar, dan tanpa reasoning provider memotong di 8.192
// token walau diminta 32.768. Reasoning tetap bisa dipilih user.
export const outputLimits = { [DEFAULT_MODEL]: 32768 }

export function generationOptions(model) {
  return model === DEFAULT_MODEL ? { reasoning_effort: 'none' } : { temperature: 0.4 }
}

export const defaults = { Cepat: 'none', Detail: 'none', Ultra: 'none' }
export const effortNames = ['none', 'low', 'high', 'max']
export function effortFor(quality, effort) {
  return effortNames.includes(effort) ? effort : defaults[quality] || 'none'
}
