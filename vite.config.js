import { createGenerateHandler } from './lib/server-generate.js'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => ({
  build: { rollupOptions: { input: ['index.html','banding.html'] } },
  plugins: [react(), {
    name: 'local-generate',
    configureServer(server) {
      const env = loadEnv(mode, process.cwd(), ['KELONTONG_API_KEY', 'BASE_URL'])
      const handler = createGenerateHandler({ env })
      server.middlewares.use('/api/generate', (req, res, next) => {
        handler(req, res).catch(next)
      })
    },
  }],
}))
