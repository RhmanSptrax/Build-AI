import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// Vercel includes this document in the server function bundle.
export default readFileSync(join(process.cwd(), 'SKILL.md'), 'utf8')
