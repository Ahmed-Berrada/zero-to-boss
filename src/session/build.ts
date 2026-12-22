import { HELD_AFTER_DAYS, MAX_REVIEWS } from '../config'
import { PRODUCTION, type Exercise, type Skill } from '../content/types'
import { daysBetween, type Day } from '../state/day'
import { dueReviews, type Note, type State } from '../state/model'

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

const feasible = (ex: Exercise, device: Device) => device === 'desktop' || !TYPING.has(ex.type)

/**
 * Finish what is started, without staying on the same subject. One session in three goes back to a
 * finished skill that has not been practised for a while: keeping the basics is half the point.
 */
export function suggestSkill(s: State, skills: Skill[], today: Day, device: Device): Skill {
  const lineOf = new Map(skills.map((k) => [k.id, k.line]))
  const passed = new Set(s.attempts.filter((a) => a.ok).map((a) => a.ex))
  const last = new Map<string, number>()
  const perLine = new Map<string, number>()
  s.attempts.forEach((a, i) => {
    last.set(a.skill, i)
    const l = lineOf.get(a.skill)
    if (l) perLine.set(l, (perLine.get(l) ?? 0) + 1)
  })
  const isNew = (id: string) => !last.has(id) && !s.lessons[id]
  const upkeep = s.sessions.length % 3 === 2

  const score = (k: Skill): number => {
    if (isNew(k.id)) return k.requires.every((r) => !lineOf.has(r) || !isNew(r)) ? 1 : 2
    if (k.exercises.some((e) => !passed.has(e.id) && feasible(e, device))) return 0
    const at = last.get(k.id)
    return upkeep && at !== undefined && daysBetween(s.attempts[at]!.day, today) >= HELD_AFTER_DAYS ? -1 : 3
  }
  const scores = new Map(skills.map((k) => [k.id, score(k)]))
  const lines = [...new Set(skills.map((k) => k.line))]
  const compare = (a: Skill, b: Skill) => {
    const sa = scores.get(a.id)!
    const known = sa === 1 || sa === 2 ? 0 : (last.get(a.id) ?? -1) - (last.get(b.id) ?? -1)
    return sa - scores.get(b.id)! || known || (perLine.get(a.line) ?? 0) - (perLine.get(b.line) ?? 0)
      || lines.indexOf(a.line) - lines.indexOf(b.line) || a.order - b.order
  }
  const recent = [s.lastSkill, s.attempts.at(-1)?.skill].map((id) => lineOf.get(id ?? ''))
  // Algorithms serve every kind of interview: they get every other session.
  const algo = skills.filter((k) => k.line === 'algo' && scores.get(k.id)! < 3)
  if (algo.length && !recent.includes('algo')) return algo.toSorted(compare)[0]!
  const others = skills.filter((k) => !recent.includes(k.line))
  return (others.length ? others : skills).toSorted(compare)[0]!
}

export function buildSession(s: State, skills: Skill[], today: Day, device: Device, skillId?: string): Step[] {
  const chosen = skills.find((k) => k.id === skillId) ?? suggestSkill(s, skills, today, device)
  const byEx = new Map(skills.flatMap((k) => k.exercises.map((ex) => [ex.id, { ex, skill: k }] as const)))
  const steps: Step[] = []

  for (const id of dueReviews(s, today)) {
    if (steps.length === MAX_REVIEWS) break
    const note = s.notes.find((n) => n.id === id)
    const found = byEx.get(id)
    if (note) steps.push({ kind: 'note', note })
    // On a phone, code to type stays due until the next session at a computer.
    else if (found && feasible(found.ex, device)) steps.push({ kind: 'review', ...found })
  }

  const used = new Set(steps.flatMap((x) => (x.kind === 'review' ? [x.ex.id] : [])))
  const free = (k: Skill) => k.exercises.filter((e) => !used.has(e.id) && feasible(e, device))
  const produced = (e: Exercise) => PRODUCTION.has(e.type)
  const pool = free(chosen)
  const reading = pick(s, pool.filter((e) => !produced(e)), 2)
  const guided = pick(s, pool.filter((e) => produced(e) && !TYPING.has(e.type)), device === 'phone' ? 2 : 1)
  const typed = pick(s, pool.filter((e) => TYPING.has(e.type)), 2 - guided.length)
  const own = [...guided, ...typed]

  // A skill without code borrows one production: every session has some.
  let borrowed: Exercise[] = []
  if (!own.length) {
    const others = skills.filter((k) => k.id !== chosen.id)
    borrowed = pick(s, others.filter((k) => s.lessons[k.id]).flatMap(free).filter(produced), 1)
    if (!borrowed.length) borrowed = pick(s, others.filter((k) => !k.requires.length).flatMap(free).filter((e) => produced(e) && !TYPING.has(e.type)), 1)
  }

  const exercise = (ex: Exercise): Step => ({ kind: 'exercise', ...byEx.get(ex.id)! })
  if (!s.lessons[chosen.id]) steps.push({ kind: 'lesson', skill: chosen })
  steps.push(...reading.map(exercise), ...own.map(exercise), ...borrowed.map(exercise), { kind: 'say', skill: chosen })
  return steps
}
