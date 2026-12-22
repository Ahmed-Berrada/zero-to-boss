import { LINE_IDS, type BossProblem, type Skill } from './types'

const files = import.meta.glob<Skill>('../../content/skills/*.json', { eager: true, import: 'default' })
const solutionFiles = import.meta.glob<Record<string, string>>('../../content/solutions/*.json', { import: 'default' })
const extra = import.meta.glob<unknown>('../../content/{boss,watch}.json', { eager: true, import: 'default' })

export const skills: Skill[] = Object.values(files).sort(
  (a, b) => LINE_IDS.indexOf(a.line) - LINE_IDS.indexOf(b.line) || a.order - b.order,
)
export const skillById = new Map(skills.map((s) => [s.id, s]))
export const bosses = (extra['../../content/boss.json'] ?? []) as BossProblem[]
export const watch = (extra['../../content/watch.json'] ?? []) as { title: string; url: string; note: string }[]

/** Loaded only once the learner has passed or given up. */
export async function loadSolution(skillId: string, exId: string): Promise<string> {
  const all = await solutionFiles[`../../content/solutions/${skillId}.json`]?.()
  return all?.[exId] ?? ''
}
