import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { skills } from '../content/load'
import type { LineId, Skill } from '../content/types'
import { buildSession, type Device, type Step } from '../session/build'
import { toDay } from '../state/day'
import { addNote, answer, answerNote, CAUSES, finishSession, readLesson, recordCause, progressOf, solvedAlone, type Cause } from '../state/model'
import { getState, update } from '../state/store'
import { External, FocusHeading, host, LessonBlocks, LineBadge, Rich } from './bits'
import { ExerciseView, FreeRecall } from './exercises'
import { Burst, Mascot, Says } from './Mascot'
import { Week } from './Week'

export const device = (): Device => (matchMedia('(pointer: coarse)').matches && innerWidth < 800 ? 'phone' : 'desktop')
const today = () => toDay(new Date())

type Item = Step & { retry?: boolean }

export function Session({ skillId, onExit }: { skillId?: string; onExit: () => void }) {
  const [items, setItems] = useState<Item[]>(() => buildSession(getState(), skills, today(), device(), skillId))
  const [at, setAt] = useState(0)
  const [result, setResult] = useState<boolean | null>(null)
  const [tally, setTally] = useState({ right: 0, total: 0 })
  const [failed, setFailed] = useState<string[]>([])
  const top = useRef<HTMLDivElement>(null)
  const main = [...items].reverse().find((x) => x.kind === 'say') as { skill: Skill } | undefined
  const item = items[at]

  useEffect(() => { top.current?.scrollIntoView(); top.current?.focus({ preventScroll: true }) }, [at])

  const next = () => {
    if (at + 1 === items.length) update((s) => finishSession(s, today(), main!.skill.id))
    setResult(null)
    setAt(at + 1)
  }

  const settle = (ok: boolean, clean = ok) => {
    if (result !== null || !item) return
    setResult(ok)
    if (item.kind === 'note') update((s) => answerNote(s, item.note.id, ok, today()))
    if (item.kind !== 'exercise' && item.kind !== 'review') return
    if (item.retry) return // a second try in the same session proves little: it is not recorded
    update((s) => answer(s, item.ex, item.skill.id, ok, today(), clean))
    setTally((t) => ({ right: t.right + (ok && clean ? 1 : 0), total: t.total + 1 }))
    if (!ok) {
      setFailed((f) => [...f, item.skill.id])
      // Missed exercises come back just before the spoken part.
      setItems((xs) => { const say = xs.findLastIndex((x) => x.kind === 'say'); return xs.toSpliced(say < 0 ? xs.length : say, 0, { ...item, retry: true }) })
    }
  }

  if (!item) return <Finished skill={main!.skill} tally={tally} onExit={onExit} />

  const line: LineId = item.kind === 'note' ? main!.skill.line : item.skill.line
  return (
    <div className="session">
      <header className="session-head">
        <button className="close" onClick={onExit} aria-label="Quitter la séance (tes réponses validées sont enregistrées)">✕</button>
        <div className="track" role="progressbar" aria-label="Avancée de la séance" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={at}>
          <span style={{ width: `${(100 * at) / items.length}%` }} />
        </div>
      </header>
      <main className="session-body" ref={top} tabIndex={-1}>
        {item.kind !== 'lesson' && <p className="context">
          <LineBadge line={line} small />
          {item.kind === 'note' ? 'Ta note, à retrouver de mémoire'
            : item.kind === 'review' ? `À revoir : ${item.skill.title}`
            : 'retry' in item && item.retry ? `Deuxième essai : ${item.skill.title}`
            : item.skill.title}
        </p>}
        {item.kind === 'lesson' && <Lesson skill={item.skill} onNext={() => { update((s) => readLesson(s, item.skill.id, today())); next() }} />}
        {item.kind === 'say' && <Say key={at} skill={item.skill} askCause={failed.length > 0}
          onNext={(cause) => { if (cause) update((s) => recordCause(s, failed.at(-1)!, cause, today())); next() }} />}
        {item.kind === 'note' && <FreeRecall key={at} prompt={item.note.front} answer={item.note.back} onDone={settle} locked={result !== null} />}
        {(item.kind === 'exercise' || item.kind === 'review') &&
          <ExerciseView key={at} ex={item.ex} skillId={item.skill.id} seed={at + getState().sessions.length * 31 + 7} onDone={settle} locked={result !== null} />}
      </main>
      {result !== null && (
        <Feedback ok={result} onNext={next} id={'ex' in item ? item.ex.id : ''}
          explain={'ex' in item ? item.ex.explain : ''} source={'ex' in item ? item.ex.source : ''}
          comesBack={!result && !item.retry && 'ex' in item} />
      )}
    </div>
  )
}

function Feedback({ ok, id, explain, source, comesBack, onNext }: { ok: boolean; id: string; explain: string; source: string; comesBack: boolean; onNext: () => void }) {
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => button.current?.focus({ preventScroll: true }), [])
  return (
    <aside className="feedback" data-state={ok ? 'right' : 'wrong'}>
      <span className="reaction">{ok && <Burst />}<Mascot mood={ok ? 'happy' : 'think'} /></span>
      <div role="status">
        <h2>{ok ? 'C’est juste' : 'À revoir'}</h2>
        {explain && <p><Rich text={explain} /></p>}
        <p className="quiet">{source && <External href={source}>Source : {host(source)}</External>}{comesBack && ' Tu le retrouveras avant la fin de la séance, puis demain.'}</p>
        {id && <p className="quiet">Une erreur dans l’exercice ? Note son numéro : <code>{id}</code></p>}
      </div>
      <button ref={button} className="primary" onClick={onNext}>Continuer</button>
    </aside>
  )
}

function Lesson({ skill, onNext }: { skill: Skill; onNext: () => void }) {
  return (
    <article className="lesson">
      <header className="plate"><LineBadge line={skill.line} /><h1>{skill.title}</h1></header>
      <p className="lead"><Rich text={skill.summary} /></p>
      <LessonBlocks blocks={skill.lesson.blocks} />
      <div className="actions"><button className="primary" onClick={onNext}>M’exercer</button></div>
    </article>
  )
}

function Say({ skill, askCause, onNext }: { skill: Skill; askCause: boolean; onNext: (c: Cause | null) => void }) {
  const [left, setLeft] = useState<number | null>(null)
  const [done, setDone] = useState(false)
  const [cause, setCause] = useState<Cause | null>(null)
  const running = left !== null && !done
  useEffect(() => {
    if (!running) return
    const end = Date.now() + 60_000
    const t = setInterval(() => {
      const s = Math.max(0, Math.ceil((end - Date.now()) / 1000))
      setLeft(s)
      if (s === 0) setDone(true)
    }, 250)
    return () => clearInterval(t)
  }, [running])

  return (
    <div>
      <h2 className="prompt"><Rich text={skill.say} /></h2>
      <Says mood="listen">Explique à voix haute, comme devant quelqu’un. Rien n’est enregistré.</Says>
      {!done && (left === null
        ? <div className="actions"><button className="primary" onClick={() => setLeft(60)}>Parler une minute</button></div>
        : <><p className="clock" role="timer" aria-live="off">{left} s</p><div className="actions"><button autoFocus className="primary" onClick={() => setDone(true)}>J’ai fini</button></div></>)}
      {done && <>
        <FocusHeading>As-tu parlé de tout ça ?</FocusHeading>
        <ul className="checks">{skill.sayPoints.map((p) => <li key={p}><label><input type="checkbox" /> <span><Rich text={p} /></span></label></li>)}</ul>
        {askCause && <fieldset className="choices"><legend>Tu as raté au moins un exercice. Pourquoi, surtout ?</legend>
          {(Object.keys(CAUSES) as Cause[]).map((c) => <label key={c} className="choice"><input type="radio" name="cause" checked={cause === c} onChange={() => setCause(c)} /><span>{CAUSES[c]}</span></label>)}
        </fieldset>}
        <div className="actions"><button className="primary" disabled={askCause && !cause} onClick={() => onNext(cause)}>Terminer la séance</button></div>
      </>}
    </div>
  )
}

function Finished({ skill, tally, onExit }: { skill: Skill; tally: { right: number; total: number }; onExit: () => void }) {
  const st = progressOf(getState(), skill)
  useLayoutEffect(() => scrollTo(0, 0), [])
  return (
    <main className="finished">
      <span className="reaction"><Burst count={36} /><Mascot kind="un" mood="happy" /><Mascot mood="cheer" crown={solvedAlone(getState()) > 0} hole /></span>
      <h1>Séance terminée</h1>
      <Week fresh />
      <p className="lead">{tally.right} exercice{tally.right > 1 ? 's' : ''} sur {tally.total} réussi{tally.right > 1 ? 's' : ''} du premier essai. Étape {skill.title} : {st.done} sur {st.total}.</p>
      <NoteForm />
      <div className="actions"><button className="primary" onClick={onExit}>Revenir au parcours</button></div>
    </main>
  )
}

export function NoteForm() {
  const [front, setFront] = useState('')
  const [back, setBack] = useState('')
  const [saved, setSaved] = useState(false)
  return (
    <form className="note-form" onSubmit={(e) => { e.preventDefault(); update((s) => addNote(s, front.trim(), back.trim(), today())); setFront(''); setBack(''); setSaved(true) }}>
      <h2>Garder une chose en tête</h2>
      <label className="field">Question<input value={front} onChange={(e) => { setFront(e.target.value); setSaved(false) }} /></label>
      <label className="field">Réponse, avec tes mots<textarea rows={2} value={back} onChange={(e) => setBack(e.target.value)} /></label>
      <button className="secondary" disabled={!front.trim() || !back.trim()}>Ajouter à mes révisions</button>
      <p role="status" className="quiet">{saved ? 'Ajouté. Tu la reverras demain.' : ''}</p>
    </form>
  )
}
