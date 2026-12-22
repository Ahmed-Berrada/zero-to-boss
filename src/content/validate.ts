import { LINE_IDS, type Exercise, type Skill } from './types'

const isStr = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''
const isUrl = (v: unknown) => isStr(v) && /^https:\/\/\S+$/.test(v)

/** Structural checks. Running the code is the job of tests/content.test.ts. */
export function validateSkill(s: Skill): string[] {
  const errors: string[] = []
  const need = (ok: boolean, msg: string) => { if (!ok) errors.push(`${s.id ?? '?'}: ${msg}`) }

  need(/^[a-z0-9-]+$/.test(s.id ?? ''), 'id invalide')
  need(LINE_IDS.includes(s.line), 'line inconnue')
  need(Number.isInteger(s.order), 'order manquant')
  need(isStr(s.title) && s.title.length <= 32, 'title manquant ou plus de 32 caractères')
  need(s.status === 'brouillon' || s.status === 'relu', 'status invalide')
  need(isStr(s.summary), 'summary manquant')
  need(Array.isArray(s.requires), 'requires manquant')
  need(Array.isArray(s.lesson?.blocks) && s.lesson.blocks.length >= 3, 'leçon trop courte')
  for (const b of s.lesson?.blocks ?? []) {
    if (b.kind === 'code') need(isStr(b.code), 'bloc code vide')
    else if (b.kind === 'table') need(b.rows.every((r) => r.length === b.head.length), 'table irrégulière')
    else need((b.kind === 'text' || b.kind === 'key') && isStr(b.text), 'bloc de leçon invalide')
  }
  need((s.lesson?.sources ?? []).length > 0 && s.lesson.sources.every((x) => isStr(x.title) && isUrl(x.url)), 'sources de leçon invalides')
  need(isStr(s.say) && Array.isArray(s.sayPoints) && s.sayPoints.length >= 2, 'say ou sayPoints manquant')

  const ids = new Set<string>()
  for (const e of s.exercises ?? []) {
    need(isStr(e.id) && e.id.startsWith(`${s.id}-`) && !ids.has(e.id), `${e.id}: id invalide ou en double`)
    ids.add(e.id)
    need([0, 1, 2].includes(e.level), `${e.id}: level invalide`)
    need(isStr(e.prompt) && isStr(e.explain), `${e.id}: prompt ou explain manquant`)
    need(isUrl(e.source), `${e.id}: source invalide`)
    for (const m of exerciseErrors(e)) need(false, `${e.id}: ${m}`)
  }
  need(ids.size >= 6, 'moins de 6 exercices')
  return errors
}

function exerciseErrors(e: Exercise): string[] {
  const out: string[] = []
  const need = (ok: boolean, msg: string) => { if (!ok) out.push(msg) }
  switch (e.type) {
    case 'recall': need(isStr(e.answer), 'answer manquant'); break
    case 'mcq':
      need(e.choices.length >= 3 && e.choices.length <= 4, '3 ou 4 choix attendus')
      need(new Set(e.choices).size === e.choices.length, 'choix en double')
      need(e.answer >= 0 && e.answer < e.choices.length, 'answer hors bornes')
      break
    case 'predict':
      need(isStr(e.code) && isStr(e.answer), 'code ou answer manquant')
      need(e.answer.split('\n').length <= 3, 'plus de 3 lignes à prédire')
      break
    case 'bug': {
      const lines = e.code.split('\n')
      need(e.answer >= 1 && e.answer <= lines.length, 'answer hors bornes')
      need(typeof e.fix === 'string' && e.fix !== lines[e.answer - 1], 'fix identique à la ligne')
      break
    }
    case 'parsons':
      need(e.lines.length >= 4 && e.lines.length <= 7, '4 à 7 lignes attendues')
      need(e.distractors.length >= 1 && e.distractors.length <= 3, '1 à 3 distracteurs attendus')
      need(e.distractors.every((d) => !e.lines.includes(d)), 'distracteur identique à une ligne')
      need(e.check?.length > 0, 'check manquant')
      break
    case 'fill':
      need(e.code.split('___').length - 1 === e.blanks.length, 'nombre de trous différent de blanks')
      need(e.blanks.every((b) => b.some((a) => e.options.includes(a))), 'bonne réponse absente des options')
      need(e.options.length > e.blanks.length, 'il faut au moins un intrus dans options')
      need(new Set(e.options).size === e.options.length, 'options en double')
      break
    case 'code':
      need(isStr(e.starter), 'starter manquant')
      need(e.tests.length >= 5 && e.tests.length <= 12, '5 à 12 tests attendus')
      break
    case 'sql':
      need(isStr(e.setup) && typeof e.starter === 'string', 'setup ou starter manquant')
      need(typeof e.ordered === 'boolean', 'ordered manquant')
      need(e.expected.length > 0, 'expected vide')
      need(e.extra.length >= 1, 'extra manquant')
      break
    default: need(false, 'type inconnu')
  }
  return out
}

export function fillCode(code: string, answers: string[]): string {
  let i = 0
  return code.replace(/___/g, () => answers[i++] ?? '')
}

export function fixBug(code: string, line: number, fix: string): string {
  return code.split('\n').map((l, i) => (i === line - 1 ? fix : l)).join('\n')
}

/** Accepts trailing spaces and blank lines around an otherwise exact output. */
export function sameOutput(a: string, b: string): boolean {
  const norm = (s: string) => s.replace(/\r/g, '').split('\n').map((l) => l.trim().replace(/\s+/g, ' ')).join('\n').trim()
  return norm(a) === norm(b)
}
