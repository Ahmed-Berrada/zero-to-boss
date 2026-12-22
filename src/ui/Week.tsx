import { WEEKLY_GOAL } from '../config'
import { toDay } from '../state/day'
import { weekProgress } from '../state/model'
import { useAppState } from '../state/store'
import { CheckIcon } from './bits'

const NAMES = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']

/** A weekly goal, never a streak: a missed day costs nothing. */
export function Week({ fresh }: { fresh?: boolean }) {
  const week = weekProgress(useAppState(), toDay(new Date()))
  const done = week.filter((d) => d.done).length
  return (
    <section className="week card" aria-label="Ta semaine">
      <p><strong>{done} jour{done > 1 ? 's' : ''} sur {WEEKLY_GOAL}</strong>
        <span>{done >= WEEKLY_GOAL ? 'Objectif de la semaine atteint.' : week.some((d) => d.today && d.done) ? 'Journée validée.' : 'Écris du code pour valider la journée.'}</span></p>
      <ol>
        {week.map((d, i) => (
          <li key={d.day} data-done={d.done || undefined} data-today={d.today || undefined} data-fresh={(fresh && d.today && d.done) || undefined}>
            <span aria-hidden="true">{NAMES[i]!.slice(0, 2)}</span><span className="day" aria-hidden="true">{d.done && <CheckIcon />}</span>
            <span className="sr">{NAMES[i]} : {d.done ? 'fait' : d.today ? 'à faire' : 'non fait'}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
