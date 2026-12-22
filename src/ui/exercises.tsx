import { Component, lazy, Suspense, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { Bug, CodeEx, Exercise, Fill, Mcq, Parsons, Predict, Recall, SqlEx } from '../content/types'
import { loadSolution } from '../content/load'
import { fillCode, sameOutput } from '../content/validate'
import { cancel, readTables, RunCancelled, RunCrash, runPython, runSql, RunTimeout, warm, type SqlRun } from '../run/runner'
import type { RunResult } from '../run/harness'
import { Code, FocusHeading, Paragraphs, Prompt, Rich, Rows } from './bits'

const Editor = lazy(() => import('./Editor'))

/** `clean` is false when the code needed several runs. */
export type Done = (ok: boolean, clean?: boolean) => void
interface Props<T> { ex: T; skillId: string; seed: number; onDone: Done; locked: boolean }

/** Stable shuffle, never the original order when it would give the answer away. */
export function shuffle<T>(xs: T[], seed: number): T[] {
  const out = [...xs]
  let n = (seed * 2654435761 + 1) >>> 0
  for (let i = out.length - 1; i > 0; i--) {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0
    const j = Math.floor((n / 2 ** 32) * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out.length > 1 && out.every((x, i) => x === xs[i]) ? [...out.slice(1), out[0]!] : out
}

export function ExerciseView(p: Props<Exercise>) {
  const { ex } = p
  switch (ex.type) {
    case 'recall': return <RecallView {...p} ex={ex} />
    case 'mcq': return <McqView {...p} ex={ex} />
    case 'predict': return <PredictView {...p} ex={ex} />
    case 'bug': return <BugView {...p} ex={ex} />
    case 'parsons': return <ParsonsView {...p} ex={ex} />
    case 'fill': return <FillView {...p} ex={ex} />
    case 'code': return <CodeView {...p} ex={ex} />
    case 'sql': return <SqlView {...p} ex={ex} />
  }
}

export function FreeRecall({ prompt, answer, onDone, locked }: { prompt: string; answer: string; onDone: Done; locked: boolean }) {
  const [text, setText] = useState('')
  const [shown, setShown] = useState(false)
  const reveal = (e: FormEvent) => { e.preventDefault(); setShown(true) }
  return (
    <form onSubmit={reveal}>
      <Prompt text={prompt} />
      <label className="field">Ta réponse, de mémoire
        <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} readOnly={shown} autoFocus />
      </label>
      {!shown && <div className="actions"><button className="primary" disabled={!text.trim()}>Comparer</button>
        <button type="button" className="secondary" onClick={() => { setShown(true); onDone(false) }}>Je ne sais pas</button></div>}
      {shown && <div className="model-answer"><FocusHeading>Réponse modèle</FocusHeading><Paragraphs text={answer} /></div>}
      {shown && !locked && <div className="actions">
        <button type="button" className="primary" onClick={() => onDone(true)}>J’avais l’essentiel</button>
        <button type="button" className="secondary" onClick={() => onDone(false)}>À revoir</button>
      </div>}
    </form>
  )
}

const RecallView = ({ ex, onDone, locked }: Props<Recall>) =>
  <FreeRecall prompt={ex.prompt} answer={ex.answer} onDone={onDone} locked={locked} />

function McqView({ ex, onDone, locked, seed }: Props<Mcq>) {
  const order = useMemo(() => shuffle(ex.choices.map((_, i) => i), seed), [ex, seed])
  const [picked, setPicked] = useState<number | null>(null)
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (picked !== null) onDone(picked === ex.answer) }}>
      <Prompt text={ex.prompt} />
      {ex.code && <Code>{ex.code}</Code>}
      <fieldset className="choices" disabled={locked}>
        <legend className="sr">Choix</legend>
        {order.map((i) => (
          <label key={i} className="choice" data-state={locked && i === ex.answer ? 'right' : locked && i === picked ? 'wrong' : undefined}>
            <input type="radio" name={ex.id} checked={picked === i} onChange={() => setPicked(i)} />
            <span><Rich text={ex.choices[i]!} />{locked && (i === ex.answer || i === picked) && <strong className="verdict">{i === ex.answer ? 'Bonne réponse' : 'Ton choix'}</strong>}</span>
          </label>
        ))}
      </fieldset>
      {!locked && <div className="actions"><button className="primary" disabled={picked === null}>Vérifier</button>
        <button type="button" className="secondary" onClick={() => onDone(false)}>Je ne sais pas</button></div>}
    </form>
  )
}

function PredictView({ ex, onDone, locked }: Props<Predict>) {
  const [text, setText] = useState('')
  return (
    <form onSubmit={(e) => { e.preventDefault(); onDone(sameOutput(text, ex.answer)) }}>
      <Prompt text={ex.prompt} />
      <Code>{ex.code}</Code>
      <label className="field">Ce qui s’affiche
        <textarea className="mono" rows={Math.max(2, ex.answer.split('\n').length)} value={text} readOnly={locked} autoFocus
          autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(e) => setText(e.target.value)} />
      </label>
      {!locked && <div className="actions"><button className="primary" disabled={!text.trim()}>Vérifier</button>
        <button type="button" className="secondary" onClick={() => onDone(false)}>Je ne sais pas</button></div>}
      {locked && <div className="model-answer"><h3>Sortie réelle</h3><Code>{ex.answer}</Code></div>}
    </form>
  )
}

/** Indentation as padding, so a line that wraps on a phone keeps it. */
function StripCode({ line }: { line: string }) {
  const text = line.trimStart()
  return <code data-line={line} style={{ paddingLeft: `${line.length - text.length + 2}ch` }}>{text}</code>
}

function BugView({ ex, onDone, locked }: Props<Bug>) {
  const [picked, setPicked] = useState<number | null>(null)
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (picked) onDone(picked === ex.answer) }}>
      <Prompt text={ex.prompt} />
      <fieldset className="code-lines" disabled={locked}>
        <legend className="hint">Choisis la ligne fautive.</legend>
        {ex.code.split('\n').map((l, i) => (
          <label key={i} className="code-line" data-state={locked && i + 1 === ex.answer ? 'right' : locked && i + 1 === picked ? 'wrong' : undefined}>
            <input type="radio" name={ex.id} checked={picked === i + 1} onChange={() => setPicked(i + 1)} disabled={!l.trim()} />
            <span className="num" aria-hidden="true">{i + 1}</span><code>{l || ' '}</code>
          </label>
        ))}
      </fieldset>
      {!locked && <div className="actions"><button className="primary" disabled={!picked}>Vérifier</button>
        <button type="button" className="secondary" onClick={() => onDone(false)}>Je ne sais pas</button></div>}
      {locked && <div className="model-answer"><h3>Ligne {ex.answer} corrigée</h3><Code>{ex.fix || '(ligne supprimée)'}</Code></div>}
    </form>
  )
}

function ParsonsView({ ex, onDone, locked, seed }: Props<Parsons>) {
  const bank = useMemo(() => shuffle([...ex.lines, ...ex.distractors], seed), [ex, seed])
  const [chosen, setChosen] = useState<number[]>([])
  const code = chosen.map((i) => bank[i]!)
  const root = useRef<HTMLDivElement>(null)
  const focusNext = useRef<{ list: string; at: number } | null>(null)
  // The pressed button disappears: move focus to its neighbour, or to the check button.
  useEffect(() => {
    const f = focusNext.current
    if (!f) return
    focusNext.current = null
    const items = root.current!.querySelectorAll<HTMLElement>(`${f.list} .strip`)
    ;(items[Math.min(f.at, items.length - 1)] ?? root.current!.querySelector<HTMLElement>('.bank .strip, .primary:enabled'))?.focus()
  }, [chosen])
  const add = (i: number, at: number) => { focusNext.current = { list: '.bank', at }; setChosen((c) => [...c, i]) }
  const remove = (at: number) => { focusNext.current = { list: '.assembly', at }; setChosen((c) => c.filter((_, i) => i !== at)) }
  const move = (at: number, by: number) => setChosen((c) => {
    const to = at + by
    if (to < 0 || to >= c.length) return c
    const next = [...c];[next[at], next[to]] = [next[to]!, next[at]!]
    return next
  })
  return (
    <div ref={root}>
      <Prompt text={ex.prompt} />
      <p className="hint">Touche les lignes dans l’ordre. {ex.distractors.length > 1 ? 'Certaines sont en trop.' : 'Une ligne est en trop.'}</p>
      <ol className="assembly" aria-label="Ton programme">
        {code.length === 0 && <li className="empty">Ton programme se construit ici.</li>}
        {code.map((l, at) => (
          <li key={chosen[at]}>
            <button type="button" className="strip" disabled={locked} onClick={() => remove(at)} aria-label={`Retirer : ${l.trim()}`}><StripCode line={l} /></button>
            {!locked && <span className="nudge">
              <button type="button" disabled={at === 0} onClick={() => move(at, -1)} aria-label={`Monter : ${l.trim()}`}>▲</button>
              <button type="button" disabled={at === code.length - 1} onClick={() => move(at, 1)} aria-label={`Descendre : ${l.trim()}`}>▼</button>
            </span>}
          </li>
        ))}
      </ol>
      {!locked && <div className="bank" role="group" aria-label="Lignes disponibles">
        {bank.map((_, i) => i).filter((i) => !chosen.includes(i)).map((i, at) => <button key={i} type="button" className="strip" onClick={() => add(i, at)}><StripCode line={bank[i]!} /></button>)}
      </div>}
      {locked && code.join('\n') !== ex.lines.join('\n') && <div className="model-answer"><h3>Programme attendu</h3><Code>{ex.lines.join('\n')}</Code></div>}
      {!locked && <div className="actions"><button className="primary" disabled={!code.length} onClick={() => onDone(code.join('\n') === ex.lines.join('\n'))}>Vérifier</button>
        <button type="button" className="secondary" onClick={() => onDone(false)}>Je ne sais pas</button></div>}
    </div>
  )
}

function FillView({ ex, onDone, locked, seed }: Props<Fill>) {
  const options = useMemo(() => shuffle(ex.options, seed), [ex, seed])
  const [answers, setAnswers] = useState<string[]>(ex.blanks.map(() => ''))
  const next = answers.indexOf('')
  const parts = ex.code.split('___')
  const set = (i: number, v: string) => setAnswers((a) => a.with(i, v))
  return (
    <div>
      <Prompt text={ex.prompt} />
      <pre className="code"><code>{parts.map((p, i) => (
        <span key={i}>{p}{i < ex.blanks.length && (
          <button type="button" className={i === next ? 'blank blank-next' : 'blank'} disabled={locked || !answers[i]} onClick={() => set(i, '')}
            data-state={locked ? (ex.blanks[i]!.includes(answers[i]!) ? 'right' : 'wrong') : undefined}
            aria-label={answers[i] ? `Trou ${i + 1} : ${answers[i]}, retirer` : `Trou ${i + 1}, vide`}>{answers[i] || ' '}</button>
        )}</span>
      ))}</code></pre>
      {!locked && <div className="chips" role="group" aria-label="Propositions">
        {options.map((o) => <button key={o} type="button" className="chip" disabled={next < 0} onClick={() => set(next, o)}><code>{o}</code></button>)}
      </div>}
      {locked && !answers.every((a, i) => ex.blanks[i]!.includes(a)) && <div className="model-answer"><h3>Version complète</h3><Code>{fillCode(ex.code, ex.blanks.map((b) => b[0]!))}</Code></div>}
      {!locked && <div className="actions"><button className="primary" disabled={next >= 0} onClick={() => onDone(answers.every((a, i) => ex.blanks[i]!.includes(a)))}>Vérifier</button>
        <button type="button" className="secondary" onClick={() => onDone(false)}>Je ne sais pas</button></div>}
    </div>
  )
}

type Busy = 'loading' | 'ready' | 'running' | 'unavailable'

/** Loads a language, runs one job at a time, and drops the result of a job the learner has left. */
function useRuntime(lang: 'python' | 'sql') {
  const [busy, setBusy] = useState<Busy>('loading')
  const [message, setMessage] = useState('')
  const alive = useRef(false)
  const job = useRef(0)
  const running = useRef(false)

  const load = () => {
    setBusy('loading')
    warm(lang).then(() => alive.current && setBusy('ready'), (e) => { if (alive.current && !(e instanceof RunCancelled)) setBusy('unavailable') })
  }
  const stop = () => { job.current++; if (running.current) { running.current = false; cancel(lang) } }
  useEffect(() => { alive.current = true; load(); return () => { alive.current = false; stop() } }, [lang])

  async function start<T>(work: () => Promise<T>, onResult: (r: T | null) => void) {
    const mine = ++job.current
    running.current = true
    setBusy('running'); setMessage('')
    try {
      const r = await work()
      if (job.current !== mine) return
      running.current = false
      setBusy('ready'); onResult(r)
    } catch (e) {
      if (job.current !== mine) return
      running.current = false
      setMessage(e instanceof RunTimeout ? 'Arrêté après 8 secondes. Cherche une boucle ou une récursion sans fin, ou un calcul trop lent pour de grandes données.'
        : e instanceof RunCrash ? `Ton code a fait tomber Python : ${e.message}. Il redémarre.` : 'L’exécution a échoué. Relance.')
      onResult(null); load()
    }
  }
  return { busy, message, load, start, stop }
}

const draftKey = (id: string) => `draft:${id}`
const readDraft = (id: string) => { try { return localStorage.getItem(draftKey(id)) } catch { return null } }

/** Code being written survives leaving the session. */
function useDraft(id: string, starter: string) {
  const [initial] = useState(() => readDraft(id) ?? starter)
  const [text, setText] = useState(initial)
  const write = (v: string) => { setText(v); try { localStorage.setItem(draftKey(id), v) } catch { /* private mode */ } }
  const clear = () => { try { localStorage.removeItem(draftKey(id)) } catch { /* private mode */ } }
  return { initial, text, write, clear }
}

class EditorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    return this.state.failed
      ? <div role="alert"><p className="error">L’éditeur n’a pas pu se charger. Vérifie ta connexion, puis recharge la page : tes réponses validées sont enregistrées.</p>
        <button type="button" className="secondary" onClick={() => location.reload()}>Recharger la page</button></div>
      : this.props.children
  }
}

const EditorBox = (p: { value: string; lang: 'python' | 'sql'; onChange: (v: string) => void; onRun: () => void }) => (
  <EditorBoundary><Suspense fallback={<p className="quiet">Chargement de l’éditeur…</p>}><Editor {...p} /></Suspense>
    <p className="hint" id="editor-help">Ctrl + Entrée lance le code. Échap puis Tab sort de l’éditeur.</p></EditorBoundary>
)

function RunBar({ busy, load, run, giveUp, label, lang }: { busy: Busy; load: () => void; run: () => void; giveUp: () => void; label: string; lang: string }) {
  return (
    <div className="actions">
      {busy === 'unavailable'
        ? <button className="primary" onClick={load}>Recharger {lang}</button>
        : <button className="primary" disabled={busy !== 'ready'} onClick={run}>{busy === 'loading' ? `Chargement de ${lang}…` : busy === 'running' ? 'Exécution…' : label}</button>}
      <button className="secondary" onClick={giveUp}>Voir une solution</button>
      {busy === 'unavailable' && <p className="error" role="alert">{lang} n’a pas pu se charger. Vérifie ta connexion, puis recharge.</p>}
    </div>
  )
}

function Solution({ skillId, exId }: { skillId: string; exId: string }) {
  const [code, setCode] = useState<string | null>(null)
  useEffect(() => { void loadSolution(skillId, exId).then(setCode, () => setCode('')) }, [skillId, exId])
  if (code === null) return null
  return <details className="model-answer"><summary>Une solution possible</summary>{code ? <Code>{code}</Code> : <p>Solution indisponible hors ligne.</p>}</details>
}

function CodeView({ ex, skillId, onDone, locked }: Props<CodeEx>) {
  const draft = useDraft(ex.id, ex.starter)
  const [result, setResult] = useState<RunResult | null>(null)
  const runs = useRef(0)
  const { busy, message, load, start, stop } = useRuntime('python')
  const visible = Math.ceil(ex.tests.length / 3)
  const end = (ok: boolean, clean?: boolean) => { stop(); draft.clear(); onDone(ok, clean) }
  const run = () => {
    if (busy !== 'ready' || locked) return
    runs.current++
    void start(() => runPython(draft.text, ex.tests), (r) => { setResult(r); if (r?.ok) end(true, runs.current === 1) })
  }
  const hiddenFailed = result?.tests.slice(visible).filter((t) => !t.ok).length ?? 0
  return (
    <div>
      <Prompt text={ex.prompt} />
      <div className="examples"><h3>Exemples</h3><ul>{ex.tests.slice(0, visible).map((t, i) => {
        const r = result?.tests[i]
        return <li key={i} data-state={r ? (r.ok ? 'right' : 'wrong') : undefined}><code>{t.call}</code> donne <code>{t.expected}</code>{r && (r.ok ? <span className="ok-text"> réussi</span> : <span className="bad-text"> obtenu : <code>{r.got}</code></span>)}</li>
      })}</ul></div>
      <EditorBox value={draft.initial} lang="python" onChange={draft.write} onRun={run} />
      <div role="status" className="run-output">
        {message && <p className="error">{message}</p>}
        {result?.error && <p className="error"><code>{result.error}</code></p>}
        {result && !result.error && !result.ok && <p className="error">{hiddenFailed > 0 ? `${hiddenFailed} test${hiddenFailed > 1 ? 's cachés échouent' : ' caché échoue'}. Pense aux cas limites de l’énoncé.` : 'Un exemple ne donne pas le bon résultat.'}</p>}
        {result?.stdout && <><h3>Affiché par ton code</h3><Code>{result.stdout}</Code></>}
      </div>
      {locked ? <Solution skillId={skillId} exId={ex.id} /> : <RunBar busy={busy} load={load} run={run} giveUp={() => end(false)} label="Lancer les tests" lang="Python" />}
    </div>
  )
}

function SqlView({ ex, skillId, onDone, locked }: Props<SqlEx>) {
  const draft = useDraft(ex.id, ex.starter)
  const [result, setResult] = useState<SqlRun | null>(null)
  const [tables, setTables] = useState<Awaited<ReturnType<typeof readTables>>>([])
  const runs = useRef(0)
  const { busy, message, load, start, stop } = useRuntime('sql')
  const canRead = busy === 'ready' && !tables.length
  useEffect(() => {
    if (!canRead) return
    let on = true
    readTables(ex.setup).then((x) => on && setTables(x), () => {})
    return () => { on = false }
  }, [ex, canRead])
  const end = (ok: boolean, clean?: boolean) => { stop(); draft.clear(); onDone(ok, clean) }
  const run = () => {
    if (busy !== 'ready' || locked) return
    runs.current++
    void start(() => runSql(draft.text, [{ setup: ex.setup, expected: ex.expected }, ...ex.extra], ex.ordered),
      (r) => { setResult(r); if (r?.ok) end(true, runs.current === 1) })
  }
  return (
    <div>
      <Prompt text={ex.prompt} />
      <div className="tables">{tables.map((t) => <Rows key={t.name} caption={t.name} columns={t.columns} rows={t.rows} />)}</div>
      <EditorBox value={draft.initial} lang="sql" onChange={draft.write} onRun={run} />
      <div role="status" className="run-output">
        {message && <p className="error">{message}</p>}
        {result?.error && <p className="error"><code>{result.error}</code></p>}
        {result && result.statements > 1 && <p className="error">Seule ta première requête est évaluée. Garde uniquement ta réponse.</p>}
        {result && !result.error && <>
          {!result.ok && <p className="error">{result.cases[0] ? 'Juste sur ces tables, faux sur d’autres données. Pense aux NULL et aux doublons.' : 'Ce n’est pas encore le résultat attendu.'}</p>}
          <Rows caption="Ton résultat" columns={result.columns} rows={result.rows} />
          {!result.cases[0] && <Rows caption="Résultat attendu" columns={[]} rows={ex.expected} />}
        </>}
      </div>
      {locked ? <Solution skillId={skillId} exId={ex.id} /> : <RunBar busy={busy} load={load} run={run} giveUp={() => end(false)} label="Exécuter la requête" lang="SQL" />}
    </div>
  )
}
