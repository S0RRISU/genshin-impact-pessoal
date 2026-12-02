import react from '@vitejs/plugin-react'
import netlify from '@netlify/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    netlify({ edgeFunctions: { enabled: false }, functions: { enabled: true } }),
  ],
})
