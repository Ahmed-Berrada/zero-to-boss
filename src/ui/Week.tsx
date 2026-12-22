import { WEEKLY_GOAL } from '../config'
import { toDay } from '../state/day'
import { weekProgress } from '../state/model'
import { useAppState } from '../state/store'

const NAMES = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']

/** The week is a ticket: each day with a production punches a hole. It never resets to zero mid-week. */
export function WeekTicket({ punch }: { punch?: boolean }) {
  const week = weekProgress(useAppState(), toDay(new Date()))
  const done = week.filter((d) => d.done).length
  const left = WEEKLY_GOAL - done
  return (
    <section className="ticket" aria-label="Ta semaine">
      <p className="ticket-text"><strong>{done} jour{done > 1 ? 's' : ''} sur {WEEKLY_GOAL}</strong>
        <span>{left <= 0 ? 'Objectif de la semaine atteint.' : week.some((d) => d.today && d.done) ? 'Journée compostée.' : 'Écris du code pour composter la journée.'}</span></p>
      <ol>
        {week.map((d, i) => (
          <li key={d.day} data-done={d.done || undefined} data-today={d.today || undefined} data-punch={(punch && d.today && d.done) || undefined}>
            <span className="hole" aria-hidden="true" /><span aria-hidden="true">{NAMES[i]!.slice(0, 2)}</span>
            <span className="sr">{NAMES[i]} : {d.done ? 'fait' : d.today ? 'à faire' : 'non fait'}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
