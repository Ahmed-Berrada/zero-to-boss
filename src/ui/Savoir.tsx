import { useMemo, useState } from 'react'
import { skills, watch } from '../content/load'
import type { Skill } from '../content/types'
import { removeNote } from '../state/model'
import { update, useAppState } from '../state/store'
import { External, lineStyle, LineBadge } from './bits'

const plain = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const textOf = (k: Skill) => plain([k.title, k.summary, ...k.lesson.blocks.map((b) => (b.kind === 'table' ? [b.head, ...b.rows].flat().join(' ') : b.kind === 'code' ? `${b.code} ${b.caption ?? ''}` : b.text))].join(' '))

export function Savoir() {
  const s = useAppState()
  const [q, setQ] = useState('')
  const index = useMemo(() => skills.map((k) => ({ k, title: plain(k.title), text: textOf(k) })), [])
  const words = plain(q).split(/\s+/).filter(Boolean)
  const found = index.filter((x) => words.every((w) => x.text.includes(w)))
    .sort((a, b) => Number(words.every((w) => b.title.includes(w))) - Number(words.every((w) => a.title.includes(w))))
  return (
    <main className="page">
      <h1>Savoir</h1>
      <label className="field search">Chercher dans les leçons<input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="NULL, pile, Docker" /></label>
      <p role="status" className="quiet">{q && (found.length ? `${found.length} leçon${found.length > 1 ? 's' : ''}` : 'Aucune leçon. Essaie un mot plus court.')}</p>
      <ul className="skill-list">{found.map(({ k }) => (
        <li key={k.id} style={lineStyle(k.line)}><a href={`#/station/${k.id}`}><LineBadge line={k.line} small /><span><strong>{k.title}</strong><span>{k.summary}</span></span></a></li>))}</ul>
      <section><h2>Tes notes</h2>
        {s.notes.length === 0 ? <p>Aucune note. Tu peux en écrire une à la fin d’une séance ou d’un boss.</p>
          : <ul className="notes">{s.notes.map((n) => <li key={n.id}><details><summary>{n.front}</summary><p className="pre-line">{n.back}</p><button className="secondary" onClick={() => update((x) => removeNote(x, n.id))}>Supprimer la note</button></details></li>)}</ul>}</section>
      {watch.length > 0 && <section><h2>Se tenir à jour</h2><p>Une lecture par semaine suffit : ce qui change, pour qui, à quel prix. Puis une note avec tes mots.</p>
        <ul>{watch.map((w) => <li key={w.url}><External href={w.url}>{w.title}</External> <span className="quiet">{w.note}</span></li>)}</ul></section>}
    </main>
  )
}
