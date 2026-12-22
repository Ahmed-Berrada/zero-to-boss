import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { APP_NAME } from './config'
import { loadStore } from './state/store'
import { App } from './ui/App'
import './ui/style.css'

document.title = APP_NAME
await loadStore()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)

declare const __BUILD__: string
declare const __PYODIDE_VERSION__: string
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(`./sw.js?build=${__BUILD__}&pyodide=${__PYODIDE_VERSION__}`)
    .then(() => navigator.serviceWorker.ready)
    .then(async (r) => {
      await import('./ui/Editor') // so that the editor also works offline
      // What this first visit loaded did not go through the service worker: hand it the list.
      const urls = performance.getEntriesByType('resource').map((e) => e.name).filter((u) => u.startsWith(location.origin))
      r.active?.postMessage([location.href.split('#')[0], ...urls])
    }).catch(() => {})
}
