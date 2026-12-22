import { useState } from 'react'
import { WEEKLY_GOAL } from '../config'
import { skills } from '../content/load'
import { LINE_IDS, LINES, type LineId } from '../content/types'
import { buildSession, suggestSkill } from '../session/build'
import { toDay } from '../state/day'
import { activeDays, progressOf, solvedAlone, weekProgress } from '../state/model'
import { useAppState } from '../state/store'
import { CheckIcon, CrownIcon, LineBadge } from './bits'
import { Mascot, Says, type Mood } from './Mascot'
import { device } from './Session'
import { Week } from './Week'

export const STATUS = { nouvelle: 'pas encore commencée', 'en-cours': 'en cours', acquise: 'tout réussi', tenue: 'tenue après 21 jours' } as const

/** The path winds: horizontal offset of each step, repeated. */
const WIND = [0, 1, 1.6, 1, 0, -1, -1.6, -1]

export function Home() {
  const s = useAppState()
  const today = toDay(new Date())
  const next = suggestSkill(s, skills, today, device())
  const due = buildSession(s, skills, today, device(), next.id).filter((x) => x.kind === 'review' || x.kind === 'note').length
  const [line, setLine] = useState<LineId>(next.line)
  const already = activeDays(s).has(today)
  const goal = weekProgress(s, today).filter((d) => d.done).length >= WEEKLY_GOAL
  const crown = solvedAlone(s) > 0
  const path = skills.filter((k) => k.line === line)
  const passed = path.filter((k) => ['acquise', 'tenue'].includes(progressOf(s, k).status)).length

  const [mood, words]: [Mood, string] =
    goal ? ['cheer', 'Semaine réussie ! Le reste, c’est du bonus.']
    : already ? ['happy', 'Journée validée. On en refait une ?']
    : !s.attempts.length ? ['happy', 'Moi, c’est Zéro. On commence par ça ?']
    : due ? ['idle', `D’abord ${due} révision${due > 1 ? 's' : ''}, puis on avance.`]
    : ['idle', 'On s’y remet ?']

  return (
    <main className="home">
      <aside className="today">
        <section className="card start">
          <Says mood={mood} crown={crown}>{words}</Says>
          <p className="with-badge"><LineBadge line={next.line} small /> {LINES[next.line].name}</p>
          <h1>{next.title}</h1>
          <p>{next.summary}</p>
          <a className="primary" href={`#/seance/${next.id}`}>{already ? 'Faire une autre séance' : 'Commencer la séance'}</a>
        </section>
        <Week />
      </aside>

      <section className="path-column" aria-labelledby="path-title">
        <div className="tabs" role="group" aria-label="Choisir une matière">
          {LINE_IDS.map((l) => <button key={l} aria-pressed={l === line} onClick={() => setLine(l)}><LineBadge line={l} /><span>{LINES[l].name}</span></button>)}
        </div>
        <header className="banner-path"><h2 id="path-title">{LINES[line].name}</h2>
          <p>{passed} étape{passed > 1 ? 's' : ''} réussie{passed > 1 ? 's' : ''} sur {path.length}</p></header>
        <ol className="path" key={line}>
          {path.map((k, i) => {
            const p = progressOf(s, k)
            const x = WIND[i % WIND.length]!
            return (
              <li key={k.id} data-status={p.status} data-next={k.id === next.id || undefined} style={{ '--i': Math.min(i, 7), '--x': x, '--part': `${(100 * p.done) / p.total}%` } as React.CSSProperties}>
                {k.id === next.id && <span className="here" aria-hidden="true">C’est ici</span>}
                <a href={`#/etape/${k.id}`} onClick={(e) => { (e.currentTarget.querySelector('.node') as HTMLElement).style.viewTransitionName = 'step' }}>
                  <span className="ring" aria-hidden="true"><span className="node">{p.status === 'tenue' ? <CrownIcon /> : p.status === 'acquise' ? <CheckIcon /> : i + 1}</span></span>
                  <span className="name">{k.title}</span>
                  <span className="sr">, {STATUS[p.status]}, {p.done} exercices réussis sur {p.total}{k.id === next.id && ', prochaine séance'}</span>
                </a>
                {Math.abs(x) === 1.6 && <Mascot kind={x > 0 ? 'un' : 'zero'} className={x > 0 ? 'beside left' : 'beside right'} mood={x > 0 ? 'idle' : 'happy'} crown={crown} />}
              </li>
            )
          })}
        </ol>
      </section>
    </main>
  )
}
