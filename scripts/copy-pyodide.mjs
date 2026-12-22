// Self-host the Python runtime: no CDN, no third-party request.
import { cpSync, mkdirSync } from 'node:fs'
mkdirSync('public/pyodide', { recursive: true })
for (const f of ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json'])
  cpSync(`node_modules/pyodide/${f}`, `public/pyodide/${f}`)
