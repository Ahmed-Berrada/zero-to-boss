import { MAX_REVIEWS } from '../config'
import { PRODUCTION, type Exercise, type Skill } from '../content/types'
import type { Day } from '../state/day'
import { dueReviews, station, type Note, type State } from '../state/model'

export type Step =
  | { kind: 'review'; ex: Exercise; skill: Skill }
  | { kind: 'note'; note: Note }
  | { kind: 'lesson'; skill: Skill }
  | { kind: 'exercise'; ex: Exercise; skill: Skill }
  | { kind: 'say'; skill: Skill }

export type Device = 'phone' | 'desktop'

const TYPING = new Set<Exercise['type']>(['code', 'sql'])

/** Least practised first: unseen, then failed last time, then oldest. Ties keep the author's order. */
function rank(s: State, ex: Exercise): [number, number] {
  let last = -1
  let ok = false
  s.attempts.forEach((a, i) => { if (a.ex === ex.id) { last = i; ok = a.ok } })
  return last < 0 ? [0, 0] : [ok ? 2 : 1, last]
}

function pick(s: State, pool: Exercise[], n: number): Exercise[] {
  return pool
    .map((ex, i) => ({ ex, i, r: rank(s, ex) }))
    .sort((a, b) => a.r[0] - b.r[0] || a.r[1] - b.r[1] || a.ex.level - b.ex.level || a.i - b.i)
    .slice(0, n)
    .map((x) => x.ex)
}

/** Finish what is started, but do not stay twice in a row on the same line. */
export function suggestSkill(s: State, skills: Skill[]): Skill {
  const lastSkill = s.attempts.at(-1)?.skill
  const lastLine = skills.find((k) => k.id === lastSkill)?.line
  const status = new Map(skills.map((k) => [k.id, station(s, k).status]))
  const lastSeen = (k: Skill) => s.attempts.findLastIndex((a) => a.skill === k.id)
  const score = (k: Skill): number => {
    const st = status.get(k.id)
    const ready = k.requires.every((r) => (status.get(r) ?? 'acquise') !== 'nouvelle')
    if (st === 'en-cours') return 0
    if (st === 'nouvelle' && ready) return 1
    return st === 'nouvelle' ? 2 : 3
  }
  const lines = [...new Set(skills.map((k) => k.line))]
  const started = (k: Skill) => s.attempts.filter((a) => skills.find((x) => x.id === a.skill)?.line === k.line).length
  const order = (a: Skill, b: Skill) =>
    score(a) - score(b) || started(a) - started(b) || lastSeen(a) - lastSeen(b) || lines.indexOf(a.line) - lines.indexOf(b.line) || a.order - b.order
  const others = skills.filter((k) => k.line !== lastLine)
  return (others.length ? others : skills).toSorted(order)[0]!
}

export function buildSession(s: State, skills: Skill[], today: Day, device: Device, skillId?: string): Step[] {
  const chosen = skills.find((k) => k.id === skillId) ?? suggestSkill(s, skills)
  const byEx = new Map(skills.flatMap((k) => k.exercises.map((ex) => [ex.id, { ex, skill: k }] as const)))
  const steps: Step[] = []

  for (const id of dueReviews(s, today)) {
    if (steps.length === MAX_REVIEWS) break
    const note = s.notes.find((n) => n.id === id)
    const found = byEx.get(id)
    if (note) steps.push({ kind: 'note', note })
    else if (found) steps.push({ kind: 'review', ...found })
  }

  if (!s.lessons[chosen.id]) steps.push({ kind: 'lesson', skill: chosen })

  const used = new Set(steps.flatMap((x) => (x.kind === 'review' ? [x.ex.id] : [])))
  const pool = chosen.exercises.filter((e) => !used.has(e.id))
  const reading = pick(s, pool.filter((e) => !PRODUCTION.has(e.type)), 2)
  const all = pool.filter((e) => PRODUCTION.has(e.type))
  const guided = pick(s, all.filter((e) => !TYPING.has(e.type)), device === 'phone' ? 2 : 1)
  const typed = device === 'phone' && guided.length ? [] : pick(s, all.filter((e) => TYPING.has(e.type)), 2 - guided.length)
  let production = [...guided, ...typed]
  if (!production.length) production = pick(s, skills.filter((k) => k.line !== 'entretien' && k.id !== chosen.id && s.lessons[k.id]).flatMap((k) => k.exercises).filter((e) => PRODUCTION.has(e.type) && !used.has(e.id) && (device === 'desktop' || !TYPING.has(e.type))), 1)

  for (const ex of [...reading, ...production]) steps.push({ kind: 'exercise', ex, skill: byEx.get(ex.id)!.skill })
  steps.push({ kind: 'say', skill: chosen })
  return steps
}
