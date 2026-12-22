import { Fragment, useEffect, useRef, type ReactNode } from 'react'
import { LINES, type Block, type LineId, type Row } from '../content/types'

const icon = (d: string) => () => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>
export const CheckIcon = icon('M5 12.5l4.5 4.5L19 7.5')
export const CrownIcon = icon('M4 18V7l4.5 4L12 5l3.5 6L20 7v11z')
export const PathIcon = icon('M6 20h8a4 4 0 0 0 0-8h-4a4 4 0 0 1 0-8h8')
export const BookIcon = icon('M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zm0 0V19')
export const ChartIcon = icon('M5 20v-7M12 20V4M19 20v-11')

export function LineBadge({ line, small }: { line: LineId; small?: boolean }) {
  return (
    <span className={small ? 'badge badge-small' : 'badge'} aria-hidden="true">
      {LINES[line].code}
    </span>
  )
}

/** Only **bold** and `code`: content never injects HTML. */
export function Rich({ text }: { text: string }): ReactNode {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((p, i) =>
    p.startsWith('**') && p.length > 4 ? <strong key={i}>{p.slice(2, -2)}</strong>
    : p.startsWith('`') && p.length > 2 ? <code key={i}>{p.slice(1, -1)}</code>
    : <Fragment key={i}>{p}</Fragment>)
}

/** Replaces a button that has just gone: takes the focus so keyboard and screen reader users keep their place. */
export function FocusHeading({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => ref.current?.focus({ preventScroll: true }), [])
  return <h3 ref={ref} tabIndex={-1}>{children}</h3>
}

export const Paragraphs = ({ text }: { text: string }) =>
  text.split(/\n{2,}/).map((p, i) => <p key={i} className="pre-line"><Rich text={p} /></p>)

/** First paragraph as the title, the rest as plain text. */
export function Prompt({ text }: { text: string }) {
  const [first = '', ...rest] = text.split(/\n{2,}/)
  return <><h2 className="prompt"><Rich text={first} /></h2>{rest.length > 0 && <div className="prompt-more"><Paragraphs text={rest.join('\n\n')} /></div>}</>
}

export const Code = ({ children, label }: { children: string; label?: string }) => (
  <pre className="code" tabIndex={0} aria-label={label ?? 'Code'}><code>{children}</code></pre>
)

const show = (v: unknown) => (v === null ? <span className="null">NULL</span> : String(v))

export function Rows({ columns, rows, caption }: { columns: string[]; rows: Row[]; caption?: string }) {
  return (
    <div className="table-scroll" tabIndex={0} role="group" aria-label={caption ?? 'Résultat'}>
      <table>
        {caption && <caption>{caption}</caption>}
        {columns.length > 0 && <thead><tr>{columns.map((c, i) => <th key={i} scope="col">{c}</th>)}</tr></thead>}
        <tbody>{rows.slice(0, 20).map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j}>{show(v)}</td>)}</tr>)}</tbody>
      </table>
      {rows.length === 0 && <p className="quiet">Aucune ligne.</p>}
      {rows.length > 20 && <p className="quiet">{rows.length - 20} lignes de plus.</p>}
    </div>
  )
}

export function LessonBlocks({ blocks }: { blocks: Block[] }) {
  return blocks.map((b, i) => {
    switch (b.kind) {
      case 'text': return <Paragraphs key={i} text={b.text} />
      case 'code': return (
        <figure key={i}>
          <Code>{b.code}</Code>
          {b.caption && <figcaption><Rich text={b.caption} /></figcaption>}
        </figure>
      )
      case 'table': return (
        <div key={i} className="table-scroll" tabIndex={0} role="group" aria-label="Tableau">
          <table>
            <thead><tr>{b.head.map((h, j) => <th key={j} scope="col"><Rich text={h} /></th>)}</tr></thead>
            <tbody>{b.rows.map((r, j) => <tr key={j}>{r.map((c, l) => <td key={l}><Rich text={c} /></td>)}</tr>)}</tbody>
          </table>
        </div>
      )
      case 'key': return <p key={i} className="key"><Rich text={b.text} /></p>
    }
  })
}

export const External = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer">{children}<span className="sr"> (nouvel onglet)</span></a>
)

export const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, '') } catch { return url } }
