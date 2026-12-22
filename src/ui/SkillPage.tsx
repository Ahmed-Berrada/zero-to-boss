import { skillById } from '../content/load'
import { station } from '../state/model'
import { useAppState } from '../state/store'
import { External, LessonBlocks, lineStyle, LineBadge, Rich } from './bits'
import { STATUS } from './Plan'

const TYPES = { recall: 'Rappel libre', mcq: 'Choix', predict: 'Prédire la sortie', bug: 'Trouver le bug', parsons: 'Remettre en ordre', fill: 'Compléter', code: 'Écrire du Python', sql: 'Écrire une requête' } as const

export function StationPage({ id }: { id: string }) {
  const s = useAppState()
  const k = skillById.get(id)
  if (!k) return <main className="page"><h1>Station introuvable</h1><p><a href="#/">Revenir au plan</a></p></main>
  const st = station(s, k)
  const requires = k.requires.map((r) => skillById.get(r)).filter((x) => !!x)
  return (
    <main className="page station" style={lineStyle(k.line)}>
      <header className="plate"><LineBadge line={k.line} /><h1>{k.title}</h1></header>
      <p className="lead"><Rich text={k.summary} /></p>
      <p><strong>{st.done} exercices réussis sur {st.total}</strong>, station {STATUS[st.status]}.
        {k.status === 'brouillon' && ' Ce contenu n’a pas encore été relu par une personne.'}</p>
      {requires.length > 0 && <p>Plus facile après {requires.map((r, i) => <span key={r.id}>{i > 0 && ', '}<a href={`#/station/${r.id}`}>{r.title}</a></span>)}.</p>}
      <div className="actions"><a className="primary" href={`#/seance/${k.id}`}>S’exercer ici</a></div>
      <article className="lesson"><h2>La leçon</h2><LessonBlocks blocks={k.lesson.blocks} /></article>
      <section><h2>Les exercices</h2>
        <ul className="exercise-list">{k.exercises.map((e) => {
          const mine = s.attempts.filter((a) => a.ex === e.id)
          return <li key={e.id} data-state={mine.some((a) => a.ok) ? 'right' : mine.length ? 'wrong' : undefined}><span>{TYPES[e.type]}</span><span className="quiet">{mine.some((a) => a.ok) ? 'réussi' : mine.length ? 'à revoir' : 'à faire'}</span></li>
        })}</ul></section>
      <section><h2>Pour aller plus loin</h2><ul>{k.lesson.sources.map((x) => <li key={x.url}><External href={x.url}>{x.title}</External></li>)}</ul></section>
    </main>
  )
}
