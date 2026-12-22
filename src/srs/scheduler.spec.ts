import { describe, expect, it } from 'vitest'
import { daysBetween, addDays } from '../state/day'
import { schedule, type Review } from './scheduler'

const T = '2027-01-04'

describe('répétition espacée', () => {
  it('une erreur revient le lendemain', () => {
    expect(schedule(null, false, T)).toEqual({ streak: 0, last: T, due: '2027-01-05' })
  })

  it('les réussites espacent : 1, 3, 7 puis 21 jours, et restent à 21', () => {
    let r: Review | null = null
    let day = T
    const gaps: number[] = []
    for (let i = 0; i < 5; i++) {
      r = schedule(r, true, day)
      gaps.push(daysBetween(day, r.due))
      day = r.due
    }
    expect(gaps).toEqual([1, 3, 7, 21, 21])
  })

  it('une erreur remet la série à zéro', () => {
    const r = schedule({ streak: 3, last: T, due: addDays(T, 7) }, false, addDays(T, 7))
    expect(r.streak).toBe(0)
    expect(r.due).toBe(addDays(T, 8))
  })

  it('un retard ne pénalise pas : on repart du jour réel', () => {
    const late = addDays(T, 40)
    expect(schedule({ streak: 1, last: T, due: addDays(T, 1) }, true, late).due).toBe(addDays(late, 3))
  })

  it('passe les changements de mois et d’année', () => {
    expect(schedule({ streak: 1, last: '2027-12-29', due: '2027-12-30' }, true, '2027-12-30').due).toBe('2028-01-02')
  })
})
