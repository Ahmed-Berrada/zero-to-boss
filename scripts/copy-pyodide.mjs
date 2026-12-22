// Self-host the Python runtime: no CDN, no third-party request.
import { cpSync, mkdirSync, readFileSync, rmSync } from 'node:fs'
const { version } = JSON.parse(readFileSync('node_modules/pyodide/package.json', 'utf8'))
const dir = `public/pyodide/${version}`
rmSync('public/pyodide', { recursive: true, force: true })
mkdirSync(dir, { recursive: true })
for (const f of ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json'])
  cpSync(`node_modules/pyodide/${f}`, `${dir}/${f}`)
