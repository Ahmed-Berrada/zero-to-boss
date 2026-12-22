import { describe, expect, it } from 'vitest'
import { addDays, daysBetween, toDay, weekOf } from '../src/state/day'
import { activeDays, addNote, answer, dueReviews, emptyState, finishSession, parseState, recordBoss, removeNote, solvedAlone, progressOf, weekProgress } from '../src/state/model'
import { sameOutput } from '../src/content/validate'
import { sameRows } from '../src/run/harness'
import { skill } from './fixtures'

const T = '2027-01-06' // Wednesday
const k = skill('py-a')
const [recall, , , parsons] = k.exercises

describe('days', () => {
  it('uses the local date just before and after midnight', () => {
    expect(toDay(new Date(2027, 0, 6, 23, 59))).toBe('2027-01-06')
    expect(toDay(new Date(2027, 0, 7, 0, 1))).toBe('2027-01-07')
  })
  it('crosses daylight saving changes', () => {
    expect(addDays('2027-03-27', 2)).toBe('2027-03-29')
    expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2)
  })
  it('starts the week on Monday', () => {
    expect(weekOf(T)[0]).toBe('2027-01-04')
    expect(weekOf('2027-01-10')[6]).toBe('2027-01-10')
  })
})

describe('progress', () => {
  it('counts a day only when something was produced', () => {
    let s = answer(emptyState(), recall!, k.id, true, T)
    expect(activeDays(s).size).toBe(0)
    s = answer(s, parsons!, k.id, false, T)
    expect(weekProgress(s, T).filter((d) => d.done)).toHaveLength(1)
  })
  it('schedules failures only', () => {
    let s = answer(emptyState(), recall!, k.id, true, T)
    expect(s.reviews).toEqual({})
    s = answer(s, recall!, k.id, false, T)
    expect(dueReviews(s, T)).toEqual([])
    expect(dueReviews(s, addDays(T, 1))).toEqual([recall!.id])
  })
  it('marks a skill held after 21 days, and drops it on failure', () => {
    let s = answer(emptyState(), parsons!, k.id, true, T)
    s = answer(s, parsons!, k.id, true, addDays(T, 20))
    expect(progressOf(s, k).status).toBe('en-cours')
    s = answer(s, parsons!, k.id, true, addDays(T, 41))
    expect(progressOf(s, k).status).toBe('tenue')
    expect(progressOf(answer(s, parsons!, k.id, false, addDays(T, 42)), k).status).toBe('en-cours')
  })
  it('does not mark a skill held when it was practised the day before, or after several runs', () => {
    let s = answer(emptyState(), parsons!, k.id, true, T)
    s = answer(s, recall!, k.id, true, addDays(T, 20))
    expect(progressOf(answer(s, parsons!, k.id, true, addDays(T, 21)), k).status).toBe('en-cours')
    expect(progressOf(answer(s, parsons!, k.id, true, addDays(T, 60), false), k).status).toBe('en-cours')
    expect(progressOf(answer(s, parsons!, k.id, true, addDays(T, 60)), k).status).toBe('tenue')
  })
  it('remembers a dropped boss as seen, without counting the day', () => {
    const b = { id: 'b1', day: T, solved: false, alone: false, minutes: 0, plan: '', cause: null, cancelled: true }
    const s = recordBoss(emptyState(), b)
    expect(activeDays(s).size).toBe(0)
    expect(solvedAlone(recordBoss(s, { ...b, solved: true, alone: true, cancelled: false }))).toBe(0)
    expect(parseState(JSON.stringify(s))).toEqual(s)
  })
  it('counts a boss once, unseen, solved and without AI', () => {
    const b = { id: 'b1', day: T, solved: true, alone: true, minutes: 30, plan: '', cause: null }
    let s = recordBoss(emptyState(), { ...b, solved: false })
    s = recordBoss(s, b)
    s = recordBoss(s, { ...b, id: 'b2', alone: false })
    expect(solvedAlone(s)).toBe(0)
    expect(solvedAlone(recordBoss(s, { ...b, id: 'b3' }))).toBe(1)
  })
  it('gives notes fresh ids after a removal', () => {
    let s = addNote(addNote(emptyState(), 'a', 'b', T), 'c', 'd', T)
    s = addNote(removeNote(s, 'note-1'), 'e', 'f', T)
    expect(s.notes.map((n) => n.id)).toEqual(['note-2', 'note-3'])
    expect(Object.keys(s.reviews)).toEqual(['note-2', 'note-3'])
  })
})

describe('import', () => {
  it('round-trips a real state', () => {
    const s = finishSession(addNote(answer(emptyState(), recall!, k.id, false, T), 'q', 'r', T), T, k.id)
    expect(parseState(JSON.stringify(s))).toEqual(s)
  })
  it.each(['', 'null', '[]', '{}', '{"version":2}', '{"version":1,"attempts":[{}]}', JSON.stringify({ ...emptyState(), reviews: { a: { due: 'demain' } } })])('refuses %s', (t) => {
    expect(parseState(t)).toBeNull()
  })
})

describe('comparisons', () => {
  it('forgives spacing but not content', () => {
    expect(sameOutput(' [1,  2] \n', '[1, 2]')).toBe(true)
    expect(sameOutput('[1, 2]', '[2, 1]')).toBe(false)
  })
  it('compares rows as a set of lines unless ordered, keeping NULL and duplicates', () => {
    expect(sameRows([[2], [1]], [[1], [2]], false)).toBe(true)
    expect(sameRows([[2], [1]], [[1], [2]], true)).toBe(false)
    expect(sameRows([[1]], [[1], [1]], false)).toBe(false)
    expect(sameRows([[null]], [[0]], false)).toBe(false)
    expect(sameRows([[0.1 + 0.2]], [[0.3]], false)).toBe(true)
  })
})
