import { RUN_TIMEOUT_MS } from '../config'
import type { PyTest, Row, SqlCase } from '../content/types'
import { finish, sameRows, type RunResult } from './harness'

declare const __PYODIDE_VERSION__: string

export class RunTimeout extends Error {}
export class RuntimeUnavailable extends Error {}

/** The code broke the interpreter itself. */
export class RunCrash extends Error {}
export class RunCancelled extends Error {}

interface Slot { worker: Worker; ready: Promise<void>; abort: (e: Error) => void }

/** One worker per language, one call at a time. A run past the limit, or cancelled, kills the worker; the next call starts a new one. */
class Runtime {
  private slot: Slot | null = null
  private queue: Promise<unknown> = Promise.resolve()
  private nextId = 0
  private create: () => Worker
  constructor(create: () => Worker) { this.create = create }

  warm(): Promise<void> {
    if (!this.slot) {
      const worker = this.create()
      let abort!: Slot['abort']
      const ready = new Promise<void>((resolve, reject) => {
        abort = reject
        const fail = (msg: string) => this.kill(new RuntimeUnavailable(msg))
        worker.addEventListener('message', (e) => {
          if (e.data.type === 'ready') resolve()
          if (e.data.type === 'failed') fail(e.data.message)
        })
        worker.addEventListener('error', (e) => fail(e.message))
      })
      ready.catch(() => {})
      this.slot = { worker, ready, abort }
      worker.postMessage({ type: 'init', base: new URL(`pyodide/${__PYODIDE_VERSION__}/`, document.baseURI).href })
    }
    return this.slot.ready
  }

  /** Stops the worker and rejects whatever was waiting for it. */
  kill(reason: Error) {
    const slot = this.slot
    this.slot = null
    slot?.worker.terminate()
    slot?.abort(reason)
  }

  call<T>(message: object): Promise<T> {
    const run = this.queue.then(() => this.send<T>(message))
    this.queue = run.catch(() => {})
    return run
  }

  private async send<T>(message: object): Promise<T> {
    await this.warm()
    const slot = this.slot
    if (!slot) throw new RunCancelled()
    const id = ++this.nextId
    return new Promise<T>((resolve, reject) => {
      const stop = () => { clearTimeout(timer); slot.worker.removeEventListener('message', onMessage) }
      slot.abort = (e) => { stop(); reject(e) }
      const timer = setTimeout(() => {
        this.kill(new RunTimeout())
        void this.warm().catch(() => {}) // reload while the learner reads the message
      }, RUN_TIMEOUT_MS)
      const onMessage = (e: MessageEvent) => {
        if (e.data.id !== id) return
        stop()
        if (e.data.type === 'result') resolve(e.data.value as T)
        else this.kill(new RunCrash(e.data.message)) // rejects this run through slot.abort
      }
      slot.worker.addEventListener('message', onMessage)
      slot.worker.postMessage({ type: 'run', id, ...message })
    })
  }
}

const python = new Runtime(() => new Worker(new URL('./python.worker.ts', import.meta.url), { type: 'module' }))
const sql = new Runtime(() => new Worker(new URL('./sql.worker.ts', import.meta.url), { type: 'module' }))

export const warm = (lang: 'python' | 'sql') => (lang === 'python' ? python : sql).warm()
export const cancel = (lang: 'python' | 'sql') => (lang === 'python' ? python : sql).kill(new RunCancelled())

export async function runPython(code: string, tests: PyTest[]): Promise<RunResult> {
  return finish(await python.call<Omit<RunResult, 'ok'>>({ code, tests }))
}

export interface SqlRun { ok: boolean; error: string | null; columns: string[]; rows: Row[]; cases: boolean[]; statements: number }

/** The first case is shown to the learner, the others are hidden. */
export async function runSql(query: string, cases: SqlCase[], ordered: boolean): Promise<SqlRun> {
  const out = await sql.call<{ columns: string[]; rows: Row[]; error: string | null; statements: number }[]>({
    query, setups: cases.map((c) => c.setup),
  })
  const passed = out.map((r, i) => !r.error && sameRows(r.rows, cases[i]!.expected, ordered))
  const first = out[0]!
  return { ok: passed.every(Boolean), error: first.error, columns: first.columns, rows: first.rows, cases: passed, statements: first.statements }
}

/** Rows of every table created by a setup script, for display. */
export async function readTables(setup: string): Promise<{ name: string; columns: string[]; rows: Row[] }[]> {
  const names = [...setup.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?["`]?(\w+)/gi)].map((m) => m[1]!)
  return Promise.all(names.map(async (name) => {
    const [r] = await sql.call<{ columns: string[]; rows: Row[] }[]>({ query: `SELECT * FROM "${name}"`, setups: [setup] })
    return { name, columns: r!.columns, rows: r!.rows }
  }))
}
