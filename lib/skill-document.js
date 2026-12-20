import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// Vercel includes this document in the function bundle. Vite substitutes
// the raw Markdown import for direct browser requests with a personal key.
export default readFileSync(join(process.cwd(), 'SKILL.md'), 'utf8')
