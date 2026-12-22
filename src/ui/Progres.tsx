import { useState } from 'react'
import { skills } from '../content/load'
import { LINE_IDS, LINES } from '../content/types'
import { toDay } from '../state/day'
import { CAUSES, emptyState, parseState, solvedAlone, station, type Cause } from '../state/model'
import { exportText, importText, update, useAppState } from '../state/store'
import { lineStyle, LineBadge } from './bits'
import { WeekTicket } from './WeekTicket'

export function Progres() {
  const s = useAppState()
  const [message, setMessage] = useState('')
  const stations = skills.map((k) => ({ k, st: station(s, k) }))
  const causes = [...s.causes.map((c) => c.cause), ...s.bosses.flatMap((b) => (b.cause ? [b.cause] : []))]
  const counts = (Object.keys(CAUSES) as Cause[]).map((c) => ({ c, n: causes.filter((x) => x === c).length })).filter((x) => x.n).sort((a, b) => b.n - a.n)

  const download = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([exportText()], { type: 'application/json' }))
    a.download = `zero-to-boss-${toDay(new Date())}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const load = async (f: File | undefined) => {
    if (!f) return
    const text = await f.text()
    if (!parseState(text)) return setMessage('Ce fichier n’est pas une sauvegarde valide. Ta progression n’a pas changé.')
    if ((s.attempts.length || s.bosses.length || s.notes.length || Object.keys(s.lessons).length) && !confirm('Remplacer ta progression actuelle par ce fichier ?')) return
    importText(text)
    setMessage('Progression importée.')
  }

  return (
    <main className="page">
      <h1>Progrès</h1>
      <p className="lead"><strong>{solvedAlone(s)}</strong> problème{solvedAlone(s) > 1 ? 's' : ''} inédit{solvedAlone(s) > 1 ? 's' : ''} résolu{solvedAlone(s) > 1 ? 's' : ''} sans IA, et <strong>{stations.filter((x) => x.st.status === 'tenue').length}</strong> station{stations.filter((x) => x.st.status === 'tenue').length > 1 ? 's' : ''} tenue{stations.filter((x) => x.st.status === 'tenue').length > 1 ? 's' : ''} après 21 jours.</p>
      <WeekTicket />
      <section><h2>Par ligne</h2><ul className="bars">{LINE_IDS.map((l) => {
        const mine = stations.filter((x) => x.k.line === l)
        if (!mine.length) return null
        const done = mine.reduce((n, x) => n + x.st.done, 0)
        const total = mine.reduce((n, x) => n + x.st.total, 0)
        return <li key={l} style={lineStyle(l)}><LineBadge line={l} small /><span>{LINES[l].name}</span><span className="bar" aria-hidden="true"><span style={{ width: `${(100 * done) / total}%` }} /></span><span>{done} sur {total}</span></li>
      })}</ul></section>
      <section><h2>Ce qui te bloque</h2>{counts.length === 0 ? <p>Rien pour l’instant. Après un exercice raté, tu choisiras la cause et elle apparaîtra ici.</p>
        : <ul className="bars causes">{counts.map(({ c, n }) => <li key={c}><span>{CAUSES[c]}</span><span className="bar" aria-hidden="true"><span style={{ width: `${(100 * n) / counts[0]!.n}%` }} /></span><span>{n}</span></li>)}</ul>}</section>
      <section><h2>Sauvegarde</h2>
        <p>Ta progression reste dans ce navigateur. Exporte-la de temps en temps, ou pour la passer sur un autre appareil.</p>
        <div className="actions"><button className="primary" onClick={download}>Exporter</button>
          <label className="secondary file">Importer<input type="file" accept="application/json,.json" onChange={(e) => { void load(e.target.files?.[0]); e.target.value = '' }} /></label>
          <button className="secondary" onClick={() => { if (confirm('Effacer toute ta progression ? Exporte-la d’abord si tu veux la garder.')) { update(emptyState); setMessage('Progression effacée.') } }}>Tout effacer</button></div>
        <p role="status">{message}</p></section>
    </main>
  )
}
