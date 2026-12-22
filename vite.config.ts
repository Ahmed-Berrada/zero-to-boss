import { defineConfig } from 'vitest/config'
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'

// Relative base: works on GitHub Pages under any repository name.
export default defineConfig({
  base: './',
  plugins: [react()],
  define: { __PYODIDE_VERSION__: JSON.stringify(JSON.parse(readFileSync('node_modules/pyodide/package.json', 'utf8')).version) },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'] },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 120_000 },
})
