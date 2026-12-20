import { createGenerateHandler } from '../lib/server-generate.js'

// Vercel serverless function: POST /api/generate { prompt }
// Key dibaca dari env KELONTONG_API_KEY di Vercel, tidak ada di kode.
export const config = { maxDuration: 300 }

export default createGenerateHandler()
