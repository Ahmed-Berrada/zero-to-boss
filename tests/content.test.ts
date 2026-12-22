import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { loadPyodide } from 'pyodide'
import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import type { BossProblem, PyTest, Row, Skill } from '../src/content/types'
import { fillCode, fixBug, sameOutput, validateSkill } from '../src/content/validate'
import { finish, PY_HARNESS, sameRows, type RunResult } from '../src/run/harness'

const only = process.env.SKILL
const read = (p: string) => JSON.parse(readFileSync(p, 'utf8'))
const ids = readdirSync('content/skills').filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5))
const skills: Skill[] = ids.map((id) => read(`content/skills/${id}.json`))

let py: (code: string, tests: PyTest[], steps?: number) => RunResult
let sql: (setup: string, query: string) => Row[]

beforeAll(async () => {
  const p = await loadPyodide()
  p.runPython(PY_HARNESS)
  const run = p.globals.get('_ztb_run')
  py = (code, tests, steps = 2_000_000) => finish(JSON.parse(run(code, JSON.stringify(tests), steps)))
  const lite = await sqlite3InitModule()
  sql = (setup, query) => {
    const db = new lite.oo1.DB(':memory:')
    try {
      db.exec(setup)
      return db.exec({ sql: query, rowMode: 'array', returnValue: 'resultRows' }) as Row[]
    } finally { db.close() }
  }
})

const sqlPasses = (setup: string, query: string, expected: Row[], ordered = false) => {
  try { return sameRows(sql(setup, query), expected, ordered) } catch { return false }
}

function* permutations<T>(xs: T[]): Generator<T[]> {
  if (xs.length < 2) { yield xs; return }
  for (let i = 0; i < xs.length; i++)
    for (const rest of permutations([...xs.slice(0, i), ...xs.slice(i + 1)])) yield [xs[i]!, ...rest]
}

describe('content', () => {
  it('has unique ids and known prerequisites', () => {
    expect(new Set(skills.map((s) => s.id)).size).toBe(skills.length)
    for (const [i, s] of skills.entries()) {
      expect(s.id).toBe(ids[i])
      if (!only) for (const r of s.requires) expect(ids, `${s.id} requires ${r}`).toContain(r)
    }
  })

  for (const s of skills.filter((x) => !only || only.split(',').includes(x.id))) {
    describe(s.id, () => {
      it('is well formed', () => expect(validateSkill(s)).toEqual([]))
      const file = `content/solutions/${s.id}.json`
      const solutions: Record<string, string> = existsSync(file) ? read(file) : {}

      for (const e of s.exercises) {
        it(e.id, () => {
          switch (e.type) {
            case 'predict': {
              const r = py(e.code, [])
              expect(sameOutput(r.error ?? r.stdout, e.answer), `sortie réelle: ${r.error ?? r.stdout}`).toBe(true)
              break
            }
            case 'bug': {
              const fixed = fixBug(e.code, e.answer, e.fix)
              if (e.lang === 'python') {
                expect(e.check?.length, 'check manquant').toBeGreaterThan(0)
                expect(py(fixed, e.check!), 'corrigé').toMatchObject({ ok: true })
                expect(py(e.code, e.check!).ok, 'la version fautive doit échouer').toBe(false)
              } else if (e.lang === 'sql') {
                expect(sql(e.setup!, fixed)).toBeDefined()
                expect(sqlPasses(e.setup!, fixed, e.expected!), 'corrigé').toBe(true)
                expect(sqlPasses(e.setup!, e.code, e.expected!), 'la version fautive doit échouer').toBe(false)
              }
              break
            }
            case 'parsons': {
              expect(py(e.lines.join('\n'), e.check)).toMatchObject({ ok: true })
              const good = e.lines.join('\n')
              for (const p of permutations(e.lines)) {
                const code = p.join('\n')
                if (code !== good) expect(py(code, e.check, 20_000).ok, `autre ordre valable:\n${code}`).toBe(false)
              }
              for (const d of e.distractors)
                for (let i = 0; i < e.lines.length; i++) {
                  const code = e.lines.with(i, d).join('\n')
                  expect(py(code, e.check, 20_000).ok, `distracteur valable:\n${code}`).toBe(false)
                }
              break
            }
            case 'fill': {
              const passes = (answers: string[]) => {
                const code = fillCode(e.code, answers)
                if (e.lang === 'python') return py(code, e.check!, 200_000).ok
                if (e.lang === 'sql') return sqlPasses(e.setup!, code, e.expected!)
                return answers.every((a, i) => e.blanks[i]!.includes(a))
              }
              if (e.lang === 'python') expect(e.check?.length, 'check manquant').toBeGreaterThan(0)
              const first = e.blanks.map((b) => b[0]!)
              expect(passes(first), 'réponse principale').toBe(true)
              e.blanks.forEach((b, i) => {
                for (const a of b) expect(passes(first.with(i, a)), `alternative ${a}`).toBe(true)
                for (const o of e.options.filter((x) => !b.includes(x)))
                  expect(passes(first.with(i, o)), `option ${o} valable au trou ${i + 1}`).toBe(false)
              })
              break
            }
            case 'code': {
              expect(solutions[e.id], 'solution manquante').toBeTruthy()
              expect(py(solutions[e.id]!, e.tests)).toMatchObject({ ok: true })
              expect(py(e.starter, e.tests).ok, 'le starter ne doit pas passer').toBe(false)
              break
            }
            case 'sql': {
              expect(solutions[e.id], 'solution manquante').toBeTruthy()
              for (const c of [{ setup: e.setup, expected: e.expected }, ...e.extra]) {
                const rows = sql(c.setup, solutions[e.id]!)
                expect(sameRows(rows, c.expected, e.ordered), `lignes réelles: ${JSON.stringify(rows)}`).toBe(true)
              }
              break
            }
          }
        })
      }
    })
  }
})

describe.skipIf(!!only || !existsSync('content/boss.json'))('external bosses', () => {
  it('only holds titles and links, tied to a known skill', () => {
    const list: BossProblem[] = read('content/boss.json')
    expect(new Set(list.map((b) => b.id)).size).toBe(list.length)
    for (const b of list) {
      expect(Object.keys(b).sort()).toEqual(['id', 'level', 'minutes', 'site', 'skill', 'title', 'url'])
      expect(b.url).toMatch(/^https:\/\//)
      expect(ids, b.id).toContain(b.skill)
    }
  })
})
