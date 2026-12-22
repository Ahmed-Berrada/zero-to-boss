import { readdirSync, readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'
import type { Exercise, Skill } from '../src/content/types'

const read = (p: string) => JSON.parse(readFileSync(p, 'utf8'))
export const skills: Skill[] = readdirSync('content/skills').map((f) => read(`content/skills/${f}`))
export const skillOf = (id: string) => skills.find((s) => s.id === id)!
const plain = (s: string) => s.replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim()

export async function setCode(page: Page, code: string) {
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.evaluate((text) => {
    const data = new DataTransfer()
    data.setData('text/plain', text)
    document.querySelector('.cm-content')!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
  }, code)
}

/** Finds the exercise on screen, by its prompt and the skill shown above it. */
export async function current(page: Page): Promise<{ ex: Exercise; skill: Skill } | null> {
  const prompt = plain((await page.locator('.prompt, .prompt-more').allInnerTexts()).join(' '))
  const context = await page.locator('.context').innerText()
  for (const skill of skills) if (context.endsWith(skill.title)) for (const ex of skill.exercises) if (plain(ex.prompt) === prompt) return { ex, skill }
  return null
}

export async function solve(page: Page, ex: Exercise, skill: Skill) {
  const verify = page.getByRole('button', { name: 'Vérifier' })
  switch (ex.type) {
    case 'recall':
      await page.getByLabel('Ta réponse, de mémoire').fill('ma réponse')
      await page.getByRole('button', { name: 'Comparer' }).click()
      await page.getByRole('button', { name: 'J’avais l’essentiel' }).click()
      return
    case 'mcq': {
      const texts = (await page.locator('.choice').allInnerTexts()).map(plain)
      await page.locator('.choice').nth(texts.indexOf(plain(ex.choices[ex.answer]!))).click()
      break
    }
    case 'predict': await page.getByLabel('Ce qui s’affiche').fill(ex.answer); break
    case 'bug': await page.locator('.code-line').nth(ex.answer - 1).click(); break
    case 'parsons':
      for (const l of ex.lines) {
        const bank = page.locator('.bank .strip')
        const texts = await bank.evaluateAll((els) => els.map((e) => e.querySelector('code')!.dataset.line))
        await bank.nth(texts.indexOf(l)).click()
      }
      break
    case 'fill':
      for (const b of ex.blanks) {
        const chips = page.locator('.chip')
        const texts = await chips.evaluateAll((els) => els.map((e) => e.textContent))
        await chips.nth(texts.indexOf(b.find((a) => ex.options.includes(a))!)).click()
      }
      break
    case 'code':
    case 'sql':
      await setCode(page, read(`content/solutions/${skill.id}.json`)[ex.id])
      await page.getByRole('button', { name: ex.type === 'code' ? 'Lancer les tests' : 'Exécuter la requête' }).click({ timeout: 30_000 })
      return
  }
  await verify.click()
}

/** Plays a whole session with right answers and returns the types met. */
export async function playSession(page: Page, skillId: string): Promise<string[]> {
  await page.goto(`/#/seance/${skillId}`)
  const seen: string[] = []
  for (let i = 0; i < 15; i++) {
    const lesson = page.getByRole('button', { name: 'M’exercer' })
    const speak = page.getByRole('button', { name: 'Parler une minute' })
    await expect(lesson.or(speak).or(page.locator('.context')).first()).toBeVisible()
    if (await lesson.isVisible()) { seen.push('lesson'); await lesson.click(); continue }
    if (await speak.isVisible()) {
      seen.push('say')
      await speak.click()
      await page.getByRole('button', { name: 'J’ai fini' }).click()
      await page.getByRole('button', { name: 'Terminer la séance' }).click()
      return seen
    }
    const found = await current(page)
    expect(found, 'exercice inconnu à l’écran').not.toBeNull()
    seen.push(found!.ex.type)
    await solve(page, found!.ex, found!.skill)
    await expect(page.locator('.feedback'), found!.ex.id).toHaveAttribute('data-state', 'right', { timeout: 30_000 })
    await page.getByRole('button', { name: 'Continuer' }).click()
  }
  throw new Error('séance sans fin')
}
