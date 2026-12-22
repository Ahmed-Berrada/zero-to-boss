import { RUN_TIMEOUT_MS } from '../config'
import type { PyTest, Row, SqlCase } from '../content/types'
import { finish, sameRows, type RunResult } from './harness'

declare const __PYODIDE_VERSION__: string

export class RunTimeout extends Error {}
export class RuntimeUnavailable extends Error {}

interface Slot { worker: Worker; ready: Promise<void> }

/** One worker per language. A run past the time limit kills it; the next run starts a new one. */
class Runtime {
  private slot: Slot | null = null
  private nextId = 0
  private create: () => Worker
  constructor(create: () => Worker) { this.create = create }

  warm(): Promise<void> {
    if (!this.slot) {
      const worker = this.create()
      const ready = new Promise<void>((resolve, reject) => {
        const fail = (msg: string) => { this.kill(); reject(new RuntimeUnavailable(msg)) }
        worker.addEventListener('message', (e) => {
          if (e.data.type === 'ready') resolve()
          if (e.data.type === 'failed') fail(e.data.message)
        })
        worker.addEventListener('error', (e) => fail(e.message))
      })
      ready.catch(() => {})
      this.slot = { worker, ready }
      worker.postMessage({ type: 'init', base: new URL(`pyodide/${__PYODIDE_VERSION__}/`, document.baseURI).href })
    }
    return this.slot.ready
  }

  private kill() { this.slot?.worker.terminate(); this.slot = null }

  async call<T>(message: object): Promise<T> {
    await this.warm()
    const { worker } = this.slot!
    const id = ++this.nextId
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.kill()
        reject(new RunTimeout())
        void this.warm().catch(() => {}) // reload while the learner reads the message
      }, RUN_TIMEOUT_MS)
      const onMessage = (e: MessageEvent) => {
        if (e.data.type !== 'result' || e.data.id !== id) return
        clearTimeout(timer)
        worker.removeEventListener('message', onMessage)
        resolve(e.data.value as T)
      }
      worker.addEventListener('message', onMessage)
      worker.postMessage({ type: 'run', id, ...message })
    })
  }
}

const python = new Runtime(() => new Worker(new URL('./python.worker.ts', import.meta.url), { type: 'module' }))
const sql = new Runtime(() => new Worker(new URL('./sql.worker.ts', import.meta.url), { type: 'module' }))

export const warm = (lang: 'python' | 'sql') => (lang === 'python' ? python : sql).warm()

export async function runPython(code: string, tests: PyTest[]): Promise<RunResult> {
  return finish(await python.call<Omit<RunResult, 'ok'>>({ code, tests }))
}

export interface SqlRun { ok: boolean; error: string | null; columns: string[]; rows: Row[]; cases: boolean[] }

/** The first case is shown to the learner, the others are hidden. */
export async function runSql(query: string, cases: SqlCase[], ordered: boolean): Promise<SqlRun> {
  const out = await sql.call<{ columns: string[]; rows: Row[]; error: string | null }[]>({
    query, setups: cases.map((c) => c.setup),
  })
  const passed = out.map((r, i) => !r.error && sameRows(r.rows, cases[i]!.expected, ordered))
  const first = out[0]!
  return { ok: passed.every(Boolean), error: first.error, columns: first.columns, rows: first.rows, cases: passed }
}

/** Rows of every table created by a setup script, for display. */
export async function readTables(setup: string): Promise<{ name: string; columns: string[]; rows: Row[] }[]> {
  const names = [...setup.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?["`]?(\w+)/gi)].map((m) => m[1]!)
  return Promise.all(names.map(async (name) => {
    const [r] = await sql.call<{ columns: string[]; rows: Row[] }[]>({ query: `SELECT * FROM "${name}"`, setups: [setup] })
    return { name, columns: r!.columns, rows: r!.rows }
  }))
}
