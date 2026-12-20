// Kelontong's Chat Completions model identifier.
export const DEFAULT_MODEL = 'deepseek-v4.1-flash'

export function generationOptions(model) {
  return model === DEFAULT_MODEL ? { reasoning_effort: 'max' } : { temperature: 0.4 }
}
