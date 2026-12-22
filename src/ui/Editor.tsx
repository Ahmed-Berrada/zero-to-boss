import { useEffect, useRef } from 'react'
import { EditorView, minimalSetup } from 'codemirror'
import { keymap, lineNumbers } from '@codemirror/view'
import { indentWithTab } from '@codemirror/commands'
import { indentUnit } from '@codemirror/language'
import { python } from '@codemirror/lang-python'
import { sql, SQLite } from '@codemirror/lang-sql'

/** No completion on purpose: the learner writes everything. Escape then Tab leaves the editor. */
export default function Editor({ value, lang, onChange, onRun }: {
  value: string; lang: 'python' | 'sql'; onChange: (v: string) => void; onRun: () => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const handlers = useRef({ onChange, onRun })
  handlers.current = { onChange, onRun }

  useEffect(() => {
    const view = new EditorView({
      parent: host.current!,
      doc: value,
      extensions: [
        keymap.of([{ key: 'Mod-Enter', run: () => { handlers.current.onRun(); return true } }, indentWithTab]),
        minimalSetup,
        lineNumbers(),
        indentUnit.of('    '),
        lang === 'python' ? python() : sql({ dialect: SQLite }),
        EditorView.lineWrapping,
        EditorView.contentAttributes.of({ 'aria-label': 'Ton code', 'aria-describedby': 'editor-help', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' }),
        EditorView.updateListener.of((u) => { if (u.docChanged) handlers.current.onChange(u.state.doc.toString()) }),
      ],
    })
    return () => view.destroy()
    // The editor owns its text after mounting.
  }, [])

  return <div className="editor" ref={host} />
}
