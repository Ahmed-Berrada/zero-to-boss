import { describe, expect, it } from 'vitest'
import { buildSession, suggestSkill } from '../src/session/build'
import { addDays } from '../src/state/day'
import { addNote, answer, emptyState, readLesson } from '../src/state/model'
import { skill } from './fixtures'

const T = '2027-01-06'
const a = skill('py-a')
const b = skill('py-b', 'python', 2, ['py-a'])
const q = skill('sql-a', 'sql')
const all = [a, b, q]
const kinds = (steps: ReturnType<typeof buildSession>) => steps.map((s) => ('ex' in s ? s.ex.type : s.kind))

describe('buildSession', () => {
  it('starts a new skill with its lesson, ends with speech', () => {
    expect(kinds(buildSession(emptyState(), all, T, 'desktop'))).toEqual(['lesson', 'recall', 'mcq', 'parsons', 'code', 'say'])
  })
  it('never asks for a blank page on a phone', () => {
    expect(kinds(buildSession(emptyState(), all, T, 'phone'))).toEqual(['lesson', 'recall', 'mcq', 'parsons', 'fill', 'say'])
  })
  it('puts at most three due reviews first and does not repeat them', () => {
    let s = readLesson(emptyState(), a.id, T)
    for (const e of a.exercises.slice(0, 4)) s = answer(s, e, a.id, false, T)
    s = addNote(s, 'q', 'r', T)
    const steps = buildSession(s, all, addDays(T, 1), 'desktop', a.id)
    expect(steps.filter((x) => x.kind === 'review' || x.kind === 'note')).toHaveLength(3)
    const ids = steps.flatMap((x) => ('ex' in x ? [x.ex.id] : []))
    expect(new Set(ids).size).toBe(ids.length)
  })
  it('ignores a review whose exercise was removed from the content', () => {
    const s = { ...emptyState(), reviews: { gone: { streak: 0, last: T, due: T } } }
    expect(buildSession(s, all, T, 'desktop').some((x) => x.kind === 'review')).toBe(false)
  })
  it('always has a production when one is possible', () => {
    const talk = { ...skill('itw-a', 'entretien'), exercises: a.exercises.slice(0, 2).map((e) => ({ ...e, id: e.id.replace('py-a', 'itw-a') })) }
    const s = readLesson(emptyState(), a.id, T)
    expect(kinds(buildSession(s, [...all, talk], T, 'phone', 'itw-a'))).toContain('parsons')
  })
})

describe('suggestSkill', () => {
  it('changes line from one session to the next', () => {
    const s = answer(emptyState(), a.exercises[0]!, a.id, true, T)
    expect(suggestSkill(s, all).id).toBe('sql-a')
  })
  it('works with a single line', () => {
    const s = answer(emptyState(), a.exercises[0]!, a.id, true, T)
    expect(suggestSkill(s, [a, b]).id).toBe('py-a')
  })
})
