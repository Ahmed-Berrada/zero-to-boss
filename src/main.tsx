import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { APP_NAME } from './config'
import { loadStore } from './state/store'
import { App } from './ui/App'
import './ui/style.css'

document.title = APP_NAME
await loadStore()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)

if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js').catch(() => {})
