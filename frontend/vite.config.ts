import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  server: {
    watch: {
      // Prevents Vite from refreshing the browser when files change in backend or Docker volumes
      ignored: [
        '**/uploads/**', 
        '**/backend/**', 
        '**/qdrant_data/**', 
        '**/postgres_data/**', 
        '**/redis_data/**'
      ]
    }
  }
})