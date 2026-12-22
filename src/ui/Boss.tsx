import { useEffect, useState } from 'react'
import { bosses, skillById } from '../content/load'
import type { BossProblem } from '../content/types'
import { toDay } from '../state/day'
import { CAUSES, recordBoss, solvedAlone, type Cause } from '../state/model'
import { update, useAppState } from '../state/store'
import { External, FocusHeading } from './bits'
import { Mascot, Says } from './Mascot'
import { NoteForm } from './Session'

interface Run { id: string; startedAt: number; plan: string }
const KEY = 'boss-run'
const readRun = (): Run | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { return null } }
const LEVELS = { 1: 'Facile', 2: 'Moyen', 3: 'Difficile' } as const

/** Share of the time given to each phase. */
const PHASES = [
  { until: 0.08, name: 'Lire et reformuler' },
  { until: 0.2, name: 'Annoncer un plan et une complexité' },
  { until: 0.75, name: 'Coder' },
  { until: 0.9, name: 'Tester et corriger' },
  { until: 1, name: 'Expliquer à voix haute' },
]
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export function BossPage() {
  const s = useAppState()
  const [run, setRun] = useState<Run | null>(readRun)
  const [kind, setKind] = useState<'algo' | 'sql'>('algo')
  const [level, setLevel] = useState<1 | 2 | 3>(1)
  const [drawn, setDrawn] = useState<BossProblem | null>(null)
  const [finished, setFinished] = useState<BossProblem | null>(null)

  const save = (r: Run | null) => { setRun(r); try { if (r) localStorage.setItem(KEY, JSON.stringify(r)); else localStorage.removeItem(KEY) } catch { /* private mode: the timer still runs */ } }
  const current = run && bosses.find((b) => b.id === run.id)
  const pool = bosses.filter((b) => b.level === level && (kind === 'sql') === b.skill.startsWith('sql'))
  const unseen = pool.filter((b) => !s.bosses.some((t) => t.id === b.id))
  const draw = () => { const from = unseen.length ? unseen : pool; setDrawn(from[Math.floor(Math.random() * from.length)] ?? null) }

  if (finished) {
    const k = skillById.get(finished.skill)
    return <main className="page"><h1>Boss enregistré</h1>
      <Says mood={s.bosses.at(-1)?.solved ? 'cheer' : 'think'} crown={solvedAlone(s) > 0}>{s.bosses.at(-1)?.solved ? 'Bien joué. Garde l’idée clé en note.' : 'Note ce qui t’a manqué, tu le reverras.'}</Says>
      {k && <p>Ce problème travaillait l’étape <a href={`#/etape/${k.id}`}>{k.title}</a>.</p>}
      <NoteForm />
      <div className="actions"><button className="secondary" onClick={() => { setFinished(null); setDrawn(null) }}>Choisir un autre boss</button></div></main>
  }
  if (run && current) return <Running key={run.id} run={run} problem={current} onPlan={(plan) => save({ ...run, plan })} onCancel={() => {
      if (!confirm('Abandonner ce boss ? Le chrono et ton plan seront perdus, et le problème ne comptera plus comme inédit.')) return
      update((x) => recordBoss(x, { id: run.id, day: toDay(new Date()), solved: false, alone: false, minutes: 0, plan: '', cause: null, cancelled: true }))
      save(null); setDrawn(null)
    }}
    onEnd={(solved, alone, cause) => {
      const minutes = Math.round((Date.now() - run.startedAt) / 60_000)
      update((x) => recordBoss(x, { id: run.id, day: toDay(new Date()), solved, alone, minutes, plan: run.plan, cause }))
      save(null); setFinished(current)
    }} />

  return (
    <main className="page">
      <div className="hero"><h1>Boss de la semaine</h1><Mascot crown={solvedAlone(s) > 0} /></div>
      <p className="lead">Un problème jamais vu, sur un site externe, en conditions d’examen : sans IA, sans indice, avec un chrono.</p>
      <p><strong>{solvedAlone(s)} problème{solvedAlone(s) > 1 ? 's' : ''} inédit{solvedAlone(s) > 1 ? 's' : ''} résolu{solvedAlone(s) > 1 ? 's' : ''} sans IA.</strong> Il compte si tous les tests du site passent.</p>
      <div className="pickers">
        <fieldset className="segmented"><legend>Matière</legend>{(['algo', 'sql'] as const).map((k) => <label key={k}><input type="radio" name="kind" checked={kind === k} onChange={() => { setKind(k); setDrawn(null) }} /><span>{k === 'algo' ? 'Algorithmes' : 'SQL'}</span></label>)}</fieldset>
        <fieldset className="segmented"><legend>Niveau</legend>{([1, 2, 3] as const).map((n) => <label key={n}><input type="radio" name="level" checked={level === n} onChange={() => { setLevel(n); setDrawn(null) }} /><span>{LEVELS[n]}</span></label>)}</fieldset>
      </div>
      {!drawn && <div className="actions"><button className="primary" disabled={!pool.length} onClick={draw}>Tirer un problème</button></div>}
      {!drawn && <p className="quiet">{pool.length === 0 ? 'Aucun problème à ce niveau. Choisis-en un autre.' : unseen.length ? `${unseen.length} problème${unseen.length > 1 ? 's' : ''} jamais vu${unseen.length > 1 ? 's' : ''} à ce niveau.` : 'Tu les as tous vus à ce niveau : le prochain ne comptera pas comme inédit.'}</p>}
      {drawn && <section className="card drawn" key={drawn.id}>
        <FocusHeading>{drawn.title}</FocusHeading><p>{drawn.site}, {drawn.minutes} minutes. Le chrono démarre à l’ouverture.</p>
        <div className="actions"><a className="primary" href={drawn.url} target="_blank" rel="noreferrer" onClick={() => save({ id: drawn.id, startedAt: Date.now(), plan: '' })}>Ouvrir et lancer le chrono</a>
          <button className="secondary" onClick={draw}>En tirer un autre</button></div>
      </section>}
    </main>
  )
}

function Running({ run, problem, onPlan, onEnd, onCancel }: { run: Run; problem: BossProblem; onPlan: (p: string) => void; onEnd: (solved: boolean, alone: boolean, cause: Cause | null) => void; onCancel: () => void }) {
  const [now, setNow] = useState(Date.now())
  const [ending, setEnding] = useState(false)
  const [solved, setSolved] = useState<boolean | null>(null)
  const [alone, setAlone] = useState<boolean | null>(null)
  const [cause, setCause] = useState<Cause | null>(null)
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  const total = problem.minutes * 60
  const spent = Math.max(0, Math.floor((now - run.startedAt) / 1000))
  const phase = PHASES.findIndex((p) => spent / total < p.until)
  const yesNo = (name: string, legend: string, v: boolean | null, set: (b: boolean) => void) => (
    <fieldset className="segmented"><legend>{legend}</legend>{[true, false].map((b) => <label key={String(b)}><input type="radio" name={name} checked={v === b} onChange={() => set(b)} /><span>{b ? 'Oui' : 'Non'}</span></label>)}</fieldset>)

  return (
    <main className="page">
      <h1>{problem.title}</h1>
      <p><External href={problem.url}>Rouvrir le problème sur {problem.site}</External></p>
      <p className="clock" role="timer" aria-live="off">{spent < total ? clock(total - spent) : `+${clock(spent - total)}`}</p>
      <p className="sr" role="status">{phase < 0 ? 'Temps écoulé.' : `Phase : ${PHASES[phase]!.name}`}</p>
      <ol className="phases">{PHASES.map((p, i) => <li key={p.name} data-state={phase < 0 || i < phase ? 'past' : i === phase ? 'here' : undefined}>{p.name}</li>)}</ol>
      <label className="field">Ton plan et la complexité visée, avant de coder<textarea rows={4} defaultValue={run.plan} onChange={(e) => onPlan(e.target.value)} /></label>
      {!ending ? <div className="actions"><button className="primary" onClick={() => setEnding(true)}>J’ai terminé</button><button className="secondary" onClick={onCancel}>Abandonner</button></div>
        : <section>
          <FocusHeading>Ton résultat</FocusHeading>
          {yesNo('solved', 'Tous les tests du site passent ?', solved, setSolved)}
          {yesNo('alone', 'Sans IA, sans indice et sans solution ?', alone, setAlone)}
          {solved === false && <fieldset className="choices"><legend>Qu’est-ce qui a bloqué, surtout ?</legend>{(Object.keys(CAUSES) as Cause[]).map((c) => <label key={c} className="choice"><input type="radio" name="cause" checked={cause === c} onChange={() => setCause(c)} /><span>{CAUSES[c]}</span></label>)}</fieldset>}
          <div className="actions"><button className="primary" disabled={solved === null || alone === null || (!solved && !cause)} onClick={() => onEnd(solved!, alone!, solved ? null : cause)}>Enregistrer le boss</button></div>
        </section>}
    </main>
  )
}
