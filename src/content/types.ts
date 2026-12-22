export type LineId = 'algo' | 'python' | 'sql' | 'socle' | 'entretien'
export type Lang = 'python' | 'sql' | 'text'
export type Status = 'brouillon' | 'relu'
export type Cell = string | number | null
export type Row = Cell[]

export interface PyTest { call: string; expected: string }
export interface SqlCase { setup: string; expected: Row[] }

interface Base {
  id: string
  level: 0 | 1 | 2
  prompt: string
  explain: string
  source: string
}

export interface Recall extends Base { type: 'recall'; answer: string }
export interface Mcq extends Base { type: 'mcq'; choices: string[]; answer: number; code?: string; lang?: Lang }
export interface Predict extends Base { type: 'predict'; lang: 'python'; code: string; answer: string }
export interface Bug extends Base {
  type: 'bug'; lang: Lang; code: string; answer: number; fix: string
  check?: PyTest[]; setup?: string; expected?: Row[]
}
export interface Parsons extends Base {
  type: 'parsons'; lang: 'python'; lines: string[]; distractors: string[]; check: PyTest[]
}
export interface Fill extends Base {
  type: 'fill'; lang: Lang; code: string; blanks: string[][]; options: string[]
  check?: PyTest[]; setup?: string; expected?: Row[]
}
export interface CodeEx extends Base { type: 'code'; starter: string; tests: PyTest[] }
export interface SqlEx extends Base {
  type: 'sql'; setup: string; starter: string; expected: Row[]; ordered: boolean; extra: SqlCase[]
}

export type Exercise = Recall | Mcq | Predict | Bug | Parsons | Fill | CodeEx | SqlEx

export type Block =
  | { kind: 'text'; text: string }
  | { kind: 'code'; lang: Lang; code: string; caption?: string }
  | { kind: 'table'; head: string[]; rows: string[][] }
  | { kind: 'key'; text: string }

export interface Skill {
  id: string
  line: LineId
  order: number
  title: string
  status: Status
  summary: string
  requires: string[]
  lesson: { blocks: Block[]; sources: { title: string; url: string }[] }
  say: string
  sayPoints: string[]
  exercises: Exercise[]
}

/** External problem used as a weekly boss: title and link only. */
export interface BossProblem {
  id: string
  title: string
  url: string
  site: string
  level: 1 | 2 | 3
  minutes: number
  skill: string
}

export const LINES: Record<LineId, { name: string; code: string }> = {
  algo: { name: 'Algorithmes', code: '{ }' },
  python: { name: 'Python', code: 'py' },
  sql: { name: 'SQL', code: 'sql' },
  socle: { name: 'Socle tech', code: '>_' },
  entretien: { name: 'Entretien', code: '“ ”' },
}
export const LINE_IDS = Object.keys(LINES) as LineId[]

/** Exercises where the learner produces code, as opposed to recognising it. */
export const PRODUCTION: ReadonlySet<Exercise['type']> = new Set(['parsons', 'fill', 'code', 'sql'])
