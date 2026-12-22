import { useState } from 'react'
import { skillById, skills } from '../content/load'
import { LINE_IDS, LINES, type LineId } from '../content/types'
import { buildSession, suggestSkill } from '../session/build'
import { toDay } from '../state/day'
import { activeDays, station } from '../state/model'
import { useAppState } from '../state/store'
import { lineStyle, LineBadge } from './bits'
import { device } from './Session'
import { WeekTicket } from './WeekTicket'

export const STATUS = { nouvelle: 'pas encore visitée', 'en-cours': 'en cours', acquise: 'tout réussi', tenue: 'tenue après 21 jours' } as const

export function Plan() {
  const s = useAppState()
  const today = toDay(new Date())
  const next = suggestSkill(s, skills, today, device())
  const due = buildSession(s, skills, today, device(), next.id).filter((x) => x.kind === 'review' || x.kind === 'note').length
  const [line, setLine] = useState<LineId>(next.line)
  const lines = LINE_IDS.filter((l) => skills.some((k) => k.line === l))
  const already = activeDays(s).has(today)

  return (
    <main className="plan">
      <div className="top">
        <section className="departure" style={lineStyle(next.line)}>
          <p className="departure-line"><LineBadge line={next.line} /> Prochaine station</p>
          <h1>{next.title}</h1>
          <p><span>{next.summary}</span>{due > 0 && <span> D’abord, {due} révision{due > 1 ? 's' : ''}.</span>}</p>
          <a className="primary go" href={`#/seance/${next.id}`}>{already ? 'Faire une autre séance' : 'Commencer la séance'}</a>
        </section>
        <WeekTicket />
      </div>

      <section aria-labelledby="map-title">
        <h2 id="map-title">Le plan</h2>
        <div className="line-tabs" role="group" aria-label="Choisir une ligne">
          {lines.map((l) => <button key={l} aria-pressed={l === line} onClick={() => setLine(l)} style={lineStyle(l)}><LineBadge line={l} /><span>{LINES[l].name}</span></button>)}
        </div>
        <div className="network">
          {lines.map((l) => (
            <section key={l} className="line" data-selected={l === line || undefined} style={lineStyle(l)} aria-label={`Ligne ${LINES[l].name}`}>
              <h3><LineBadge line={l} /> {LINES[l].name}</h3>
              <ol>
                {skills.filter((k) => k.line === l).map((k) => {
                  const st = station(s, k)
                  const links = [...new Set(k.requires.map((r) => skillById.get(r)?.line).filter((x): x is LineId => !!x && x !== l))]
                  return (
                    <li key={k.id} data-status={st.status} data-next={k.id === next.id || undefined}>
                      <a href={`#/station/${k.id}`}>
                        <span className="dot" style={{ '--part': `${(100 * st.done) / st.total}%` } as React.CSSProperties} aria-hidden="true" />
                        <span className="name">{k.title}</span>
                        <span className="sr">, {STATUS[st.status]}, {st.done} exercices réussis sur {st.total}</span>
                      </a>
                      {links.length > 0 && <span className="links">{links.map((x) => <LineBadge key={x} line={x} small />)}</span>}
                    </li>
                  )
                })}
              </ol>
            </section>
          ))}
        </div>
      </section>
    </main>
  )
}
