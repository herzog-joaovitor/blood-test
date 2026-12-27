import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  worker: { format: 'es' },
  build: {
    target: 'es2023',
    assetsInlineLimit: 0,
    rollupOptions: {
      input: ['index.html', 'speed/index.html', 'standard/index.html', 'blood/index.html'],
    },
  },
})
