import { PY_HARNESS } from './harness'

type Pyodide = {
  runPython(code: string): unknown
  globals: { get(name: string): (code: string, tests: string) => string }
}

let run: (code: string, tests: string) => string

self.onmessage = async (ev: MessageEvent) => {
  const m = ev.data
  if (m.type === 'init') {
    try {
      const mod = await import(/* @vite-ignore */ `${m.base}pyodide.mjs`)
      const py: Pyodide = await mod.loadPyodide({ indexURL: m.base })
      py.runPython(PY_HARNESS)
      run = py.globals.get('_ztb_run')
      self.postMessage({ type: 'ready' })
    } catch (e) {
      self.postMessage({ type: 'failed', message: String(e) })
    }
  } else {
    self.postMessage({ type: 'result', id: m.id, value: JSON.parse(run(m.code, JSON.stringify(m.tests))) })
  }
}
