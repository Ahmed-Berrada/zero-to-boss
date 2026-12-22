import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import type { LineId } from '../src/content/types'
import { buildSession, suggestSkill, type Device } from '../src/session/build'
import { addDays } from '../src/state/day'
import { addNote, answer, answerNote, emptyState, finishSession, readLesson, progressOf, weekProgress, type State } from '../src/state/model'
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
    expect(suggestSkill(s, all, T, 'desktop').id).toBe('sql-a')
  })
  it('works with a single line', () => {
    const s = answer(emptyState(), a.exercises[0]!, a.id, true, T)
    expect(suggestSkill(s, [a, b], T, 'desktop').id).toBe('py-a')
  })
})

describe('reviews on a phone', () => {
  it('leaves typed code for the computer and gives its place to another review', () => {
    let s = readLesson(emptyState(), a.id, T)
    s = answer(answer(s, a.exercises[5]!, a.id, false, T), a.exercises[0]!, a.id, false, T)
    const reviews = (d: Device) => buildSession(s, all, addDays(T, 1), d, a.id).flatMap((x) => (x.kind === 'review' ? [x.ex.type] : []))
    expect(reviews('phone')).toEqual(['recall'])
    expect(reviews('desktop')).toEqual(['recall', 'code'])
  })
})

describe('months of use, on the real curriculum', () => {
  type Row = [string, LineId, number, string, string[]]
  const rows: Row[] = JSON.parse(readFileSync('docs/research/curriculum.json', 'utf8'))
  const real = rows.map(([id, line, order, , requires]) => {
    const k = skill(id, line, order, requires)
    return line === 'entretien' ? { ...k, exercises: k.exercises.slice(0, 2) } : k
  })

  function simulate(days: number, device: Device, successRate: number) {
    let s: State = emptyState()
    let n = 0
    const chosen: string[] = []
    let day = T
    for (let i = 0; i < days; i++, day = addDays(day, 1)) {
      const steps = buildSession(s, real, day, device)
      const say = steps.at(-1)!
      chosen.push(say.kind === 'say' ? say.skill.id : '?')
      for (const x of steps) {
        const ok = (n++ * 37) % 100 < successRate
        if (x.kind === 'lesson') s = readLesson(s, x.skill.id, day)
        else if (x.kind === 'note') s = answerNote(s, x.note.id, ok, day)
        else if (x.kind !== 'say') s = answer(s, x.ex, x.skill.id, ok, day)
      }
      s = finishSession(s, day, chosen.at(-1)!)
      expect(weekProgress(s, day).find((d) => d.today)!.done, `jour ${i} validé`).toBe(true)
    }
    return { s, chosen }
  }

  it.each([['desktop', 100], ['desktop', 80], ['phone', 100], ['phone', 80]] as const)('%s at %i%% never gets stuck', (device, rate) => {
    const { s, chosen } = simulate(300, device, rate)
    const lineOf = (id: string) => real.find((k) => k.id === id)!.line
    chosen.slice(1).forEach((id, i) => expect(lineOf(id) === 'entretien' && lineOf(chosen[i]!) === 'entretien', `jour ${i}`).toBe(false))
    const algo = chosen.slice(0, 26).filter((id) => lineOf(id) === 'algo').length
    expect(algo, 'algo une séance sur deux').toBeGreaterThanOrEqual(11)
    expect(new Set(chosen).size, 'étapes vues').toBe(real.length)
    expect(new Set(chosen.slice(0, 60)).size, 'étapes vues en 60 jours').toBeGreaterThanOrEqual(12)
    expect(real.filter((k) => progressOf(s, k).status === 'tenue').length, 'étapes tenues').toBeGreaterThanOrEqual(rate === 100 ? 25 : 10)
  })
})
