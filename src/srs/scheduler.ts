import { addDays, type Day } from '../state/day'

export interface Review {
  /** Number of successful reviews in a row. */
  streak: number
  last: Day
  due: Day
}

/**
 * PROVISOIRE : revient toujours le lendemain.
 * La vraie version est écrite à la main par Ahmed. Attendu : `npm run test:srs`.
 */
export function schedule(prev: Review | null, success: boolean, today: Day): Review {
  return { streak: success ? (prev?.streak ?? 0) + 1 : 0, last: today, due: addDays(today, 1) }
}
