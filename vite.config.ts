import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// Relative base: works on GitHub Pages under any repository name.
export default defineConfig({
  base: './',
  plugins: [react()],
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'] },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 120_000 },
})
