import { HELD_AFTER_DAYS } from '../config'
import { PRODUCTION, type Exercise, type Skill } from '../content/types'
import { schedule, type Review } from '../srs/scheduler'
import { daysBetween, weekOf, type Day } from './day'

export const CAUSES = {
  notion: 'Je ne connaissais pas la notion',
  modele: "Je n'ai pas reconnu la situation",
  code: 'Je savais, mais pas l’écrire',
  limites: 'J’ai oublié un cas limite',
  attention: 'Inattention',
} as const
export type Cause = keyof typeof CAUSES

export interface Attempt {
  ex: string; skill: string; day: Day; ok: boolean; production: boolean
  /** Right on the first run, without trial and error. */
  clean: boolean
}
export interface BossTry { id: string; day: Day; solved: boolean; alone: boolean; minutes: number; plan: string; cause: Cause | null; /** Opened, then dropped: seen, but no practice. */ cancelled?: boolean }
export interface Note { id: string; front: string; back: string; day: Day }

export interface State {
  version: 1
  attempts: Attempt[]
  /** Keyed by exercise id or note id. */
  reviews: Record<string, Review>
  lessons: Record<string, Day>
  /** Days on which a whole session was finished. */
  sessions: Day[]
  /** Subject of the last finished session. */
  lastSkill?: string
  bosses: BossTry[]
  notes: Note[]
  causes: { skill: string; cause: Cause; day: Day }[]
}

export const emptyState = (): State => ({
  version: 1, attempts: [], reviews: {}, lessons: {}, sessions: [], bosses: [], notes: [], causes: [],
})

/** A failure creates a review; a success only moves an existing one. */
function review(s: State, id: string, ok: boolean, today: Day): State['reviews'] {
  const prev = s.reviews[id] ?? null
  if (ok && !prev) return s.reviews
  return { ...s.reviews, [id]: schedule(prev, ok, today) }
}

export function answer(s: State, ex: Exercise, skill: string, ok: boolean, today: Day, clean = ok): State {
  const attempt: Attempt = { ex: ex.id, skill, day: today, ok, production: PRODUCTION.has(ex.type), clean }
  return { ...s, attempts: [...s.attempts, attempt], reviews: review(s, ex.id, ok, today) }
}

export const answerNote = (s: State, id: string, ok: boolean, today: Day): State =>
  ({ ...s, reviews: review(s, id, ok, today) })

export const readLesson = (s: State, skill: string, today: Day): State =>
  s.lessons[skill] ? s : { ...s, lessons: { ...s.lessons, [skill]: today } }

export const finishSession = (s: State, today: Day, skill: string): State =>
  ({ ...s, lastSkill: skill, sessions: s.sessions.includes(today) ? s.sessions : [...s.sessions, today] })

export const recordCause = (s: State, skill: string, cause: Cause, today: Day): State =>
  ({ ...s, causes: [...s.causes, { skill, cause, day: today }] })

/** A note is due straight away: writing it is not the same as recalling it. */
export function addNote(s: State, front: string, back: string, today: Day): State {
  const n = Math.max(0, ...s.notes.map((x) => Number(x.id.slice(5)))) + 1
  const id = `note-${n}`
  return { ...s, notes: [...s.notes, { id, front, back, day: today }], reviews: { ...s.reviews, [id]: schedule(null, false, today) } }
}

export function removeNote(s: State, id: string): State {
  const { [id]: _, ...reviews } = s.reviews
  return { ...s, notes: s.notes.filter((n) => n.id !== id), reviews }
}

export const recordBoss = (s: State, b: BossTry): State => ({ ...s, bosses: [...s.bosses, b] })

// --- Reading the state

/** A day counts only when something was produced: a lone flashcard does not. */
export const activeDays = (s: State): Set<Day> =>
  new Set([...s.attempts.filter((a) => a.production).map((a) => a.day), ...s.bosses.filter((b) => !b.cancelled).map((b) => b.day)])

export const weekProgress = (s: State, today: Day) => {
  const active = activeDays(s)
  return weekOf(today).map((day) => ({ day, done: active.has(day), today: day === today }))
}

/** Main counter: unseen external problems, fully solved, without AI. */
export const solvedAlone = (s: State): number => {
  const seen = new Set<string>()
  let n = 0
  for (const b of s.bosses) {
    if (!seen.has(b.id) && b.solved && b.alone) n++
    seen.add(b.id)
  }
  return n
}

export type SkillStatus = 'nouvelle' | 'en-cours' | 'acquise' | 'tenue'
export interface SkillProgress { status: SkillStatus; done: number; total: number }

export function progressOf(s: State, skill: Skill): SkillProgress {
  const mine = s.attempts.filter((a) => a.skill === skill.id)
  const passed = new Set(mine.filter((a) => a.ok).map((a) => a.ex))
  const done = skill.exercises.filter((e) => passed.has(e.id)).length
  const total = skill.exercises.length
  if (!mine.length && !s.lessons[skill.id]) return { status: 'nouvelle', done, total }

  // Held: a production right at once, 21 days or more after the last practice of any kind.
  let held = false
  for (const [i, a] of mine.entries()) {
    if (!a.production) continue
    const before = mine.slice(0, i).findLast((x) => x.day < a.day)
    if (!a.clean) held = false
    else if (before && daysBetween(before.day, a.day) >= HELD_AFTER_DAYS) held = true
  }
  return { status: held ? 'tenue' : done === total ? 'acquise' : 'en-cours', done, total }
}

export const dueReviews = (s: State, today: Day): string[] =>
  Object.entries(s.reviews)
    .filter(([, r]) => r.due <= today)
    .sort(([a, x], [b, y]) => x.due.localeCompare(y.due) || a.localeCompare(b))
    .map(([id]) => id)

// --- Import

const isDay = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const listOf = (v: unknown, ok: (x: Record<string, unknown>) => boolean) => Array.isArray(v) && v.every((x) => isObj(x) && ok(x))

/** Returns null when the file is not a valid export; the caller keeps the current state. */
export function parseState(text: string): State | null {
  let v: unknown
  try { v = JSON.parse(text) } catch { return null }
  if (!isObj(v) || v.version !== 1) return null
  const ok =
    listOf(v.attempts, (a) => typeof a.ex === 'string' && typeof a.skill === 'string' && isDay(a.day) && typeof a.ok === 'boolean' && typeof a.production === 'boolean' && typeof a.clean === 'boolean') &&
    isObj(v.reviews) && Object.values(v.reviews).every((r) => isObj(r) && typeof r.streak === 'number' && isDay(r.last) && isDay(r.due)) &&
    isObj(v.lessons) && Object.values(v.lessons).every(isDay) &&
    Array.isArray(v.sessions) && v.sessions.every(isDay) &&
    (v.lastSkill === undefined || typeof v.lastSkill === 'string') &&
    listOf(v.bosses, (b) => typeof b.id === 'string' && isDay(b.day) && typeof b.solved === 'boolean' && typeof b.alone === 'boolean' && typeof b.minutes === 'number' && typeof b.plan === 'string') &&
    listOf(v.notes, (n) => typeof n.id === 'string' && /^note-\d+$/.test(n.id) && typeof n.front === 'string' && typeof n.back === 'string' && isDay(n.day)) &&
    listOf(v.causes, (c) => typeof c.skill === 'string' && typeof c.cause === 'string' && c.cause in CAUSES && isDay(c.day))
  return ok ? (v as unknown as State) : null
}
