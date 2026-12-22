import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import type { Row } from '../content/types'

const ready = sqlite3InitModule()
ready.then(
  () => self.postMessage({ type: 'ready' }),
  (e: unknown) => self.postMessage({ type: 'failed', message: String(e) }),
)

const MAX_ROWS = 1000

self.onmessage = async (ev: MessageEvent) => {
  const m = ev.data
  if (m.type === 'init') return
  const lite = await ready
  const value = (m.setups as string[]).map((setup) => {
    const db = new lite.oo1.DB(':memory:')
    try {
      db.exec(setup)
      const columns: string[] = []
      const rows: Row[] = []
      const statements: string[] = []
      db.exec({
        sql: m.query,
        rowMode: 'array',
        columnNames: columns,
        saveSql: statements,
        callback: (r: unknown) => (rows.push(r as Row) >= MAX_ROWS ? false : undefined),
      })
      return { columns, rows, error: null, statements: statements.filter((x) => x.trim()).length }
    } catch (e) {
      return { columns: [], rows: [], statements: 0, error: e instanceof Error ? e.message : String(e) }
    } finally {
      db.close()
    }
  })
  self.postMessage({ type: 'result', id: m.id, value })
}
