import { useSyncExternalStore } from 'react'
import { emptyState, parseState, type State } from './model'

const DB = 'zero-to-boss'
let state: State = emptyState()
let db: IDBDatabase | null = null
let saveError = false
const tabs = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(DB)
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

const req = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error) })

export async function loadStore(): Promise<void> {
  try {
    const open = indexedDB.open(DB, 1)
    open.onupgradeneeded = () => open.result.createObjectStore('kv')
    db = await req(open)
    const saved = await req(db.transaction('kv').objectStore('kv').get('state'))
    if (saved) {
      const parsed = parseState(JSON.stringify(saved))
      if (parsed) state = parsed
      else await req(db.transaction('kv', 'readwrite').objectStore('kv').put(saved, 'unreadable-backup'))
    }
    // Another tab saved: read again, or the next answer here would erase its work.
    if (tabs) tabs.onmessage = async () => {
      const fresh = parseState(JSON.stringify(await req(db!.transaction('kv').objectStore('kv').get('state'))))
      if (fresh) { state = fresh; notify() }
    }
    void navigator.storage?.persist?.()
  } catch { saveError = true }
}

function save() {
  if (!db) { saveError = true; return }
  const tx = db.transaction('kv', 'readwrite')
  tx.objectStore('kv').put(state, 'state')
  tx.oncomplete = () => { tabs?.postMessage('saved'); if (saveError) { saveError = false; notify() } }
  tx.onerror = tx.onabort = () => { saveError = true; notify() }
}

/** Every answer is saved at once, so closing the tab mid-session loses nothing. */
export function update(f: (s: State) => State) {
  state = f(state)
  save()
  notify()
}

export const getState = () => state
export const useAppState = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, getState)
export const useSaveError = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => saveError)
export const exportText = () => JSON.stringify(state, null, 2)

export function importText(text: string): boolean {
  const parsed = parseState(text)
  if (!parsed) return false
  update(() => parsed)
  return true
}
