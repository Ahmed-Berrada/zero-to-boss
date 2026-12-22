/** A day is a local calendar date, 'YYYY-MM-DD'. Never derive it from UTC. */
export type Day = string

export const toDay = (d: Date): Day =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const utc = (day: Day) => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y!, m! - 1, d!) }

export const addDays = (day: Day, n: number): Day => new Date(utc(day) + n * 86_400_000).toISOString().slice(0, 10)
export const daysBetween = (a: Day, b: Day): number => Math.round((utc(b) - utc(a)) / 86_400_000)

/** Monday to Sunday of the week holding `day`. */
export function weekOf(day: Day): Day[] {
  const monday = addDays(day, -((new Date(utc(day)).getUTCDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}
