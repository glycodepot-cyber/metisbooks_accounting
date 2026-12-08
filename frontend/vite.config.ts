import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 3002,
    proxy: {
      '/api': 'http://localhost:4000',
      '/ai': 'http://localhost:4000',
      '/integrations': 'http://localhost:4000',
      '/lyra': 'http://localhost:4000',
      '/health': 'http://localhost:4000',
    },
  },
})
