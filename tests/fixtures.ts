import type { Exercise, LineId, Skill } from '../src/content/types'

const base = { level: 0 as const, prompt: 'p', explain: 'e', source: 'https://example.org/x' }

export function skill(id: string, line: LineId = 'python', order = 1, requires: string[] = []): Skill {
  const exercises: Exercise[] = [
    { ...base, id: `${id}-01`, type: 'recall', answer: 'a' },
    { ...base, id: `${id}-02`, type: 'mcq', choices: ['a', 'b', 'c'], answer: 0 },
    { ...base, id: `${id}-03`, type: 'predict', lang: 'python', code: 'print(1)', answer: '1' },
    { ...base, id: `${id}-04`, type: 'parsons', lang: 'python', lines: ['a', 'b', 'c', 'd'], distractors: ['x'], check: [] },
    { ...base, id: `${id}-05`, type: 'fill', lang: 'text', code: '___', blanks: [['a']], options: ['a', 'b'] },
    { ...base, id: `${id}-06`, type: 'code', starter: 'def f(): pass', tests: [] },
  ]
  return {
    id, line, order, title: id, status: 'brouillon', summary: 's', requires,
    lesson: { blocks: [], sources: [] }, say: 's', sayPoints: ['a', 'b'], exercises,
  }
}
