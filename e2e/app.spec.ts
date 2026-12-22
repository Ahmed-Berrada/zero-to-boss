import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { playSession, setCode, skillOf, skills } from './driver'

const errors: string[] = []
test.beforeEach(({ page }) => { errors.length = 0; page.on('pageerror', (e) => errors.push(String(e))); page.on('dialog', (d) => d.accept()) })
test.afterEach(() => { expect(errors).toEqual([]) })

/** Skips straight to a given exercise by marking everything else as done. */
async function open(page: Page, skillId: string, exId: string) {
  const skill = skillOf(skillId)
  await page.goto('/')
  const day = await page.evaluate(() => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-') })
  const state = {
    version: 1, reviews: { [exId]: { streak: 0, last: day, due: day } }, lessons: { [skillId]: day }, sessions: [], bosses: [], notes: [], causes: [],
    attempts: skill.exercises.map((e) => ({ ex: e.id, skill: skillId, day, ok: e.id !== exId, production: false, clean: true })),
  }
  await importState(page, JSON.stringify(state))
  await page.goto(`/#/seance/${skillId}`)
}

async function importState(page: Page, text: string) {
  await page.goto('/#/progres')
  await page.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(text) })
}

for (const id of ['algo-complexite', 'py-mutabilite', 'sql-select', 'socle-git', 'itw-star'])
  test(`séance complète : ${id}`, async ({ page }) => {
    test.slow()
    const seen = await playSession(page, id)
    expect(seen[0]).toBe('lesson')
    await expect(page.getByRole('heading', { name: 'Séance terminée' })).toBeVisible()
    if (seen.some((t) => ['parsons', 'fill', 'code', 'sql'].includes(t))) await expect(page.getByText('1 jour sur 5')).toBeVisible()
    await page.getByRole('button', { name: 'Revenir au plan' }).click()
    await page.reload()
    await expect(page.locator(`a[href="#/station/${id}"] .sr`)).toContainText('en cours')
  })

const firstOf = (type: string) => skills.flatMap((s) => s.exercises.map((e) => ({ s, e }))).find((x) => x.e.type === type)!

test('une boucle infinie est arrêtée, puis le code repart', async ({ page }) => {
  test.slow()
  const { s, e } = firstOf('code')
  await open(page, s.id, e.id)
  await setCode(page, 'while True:\n    pass')
  await page.getByRole('button', { name: 'Lancer les tests' }).click({ timeout: 30_000 })
  await expect(page.getByText('Arrêté après 8 secondes')).toBeVisible({ timeout: 12_000 })
  await setCode(page, JSON.parse(readFileSync(`content/solutions/${s.id}.json`, 'utf8'))[e.id])
  await page.getByRole('button', { name: 'Lancer les tests' }).click({ timeout: 30_000 })
  await expect(page.locator('.feedback')).toHaveAttribute('data-state', 'right', { timeout: 15_000 })
})

test('une erreur Python indique sa ligne', async ({ page }) => {
  const { s, e } = firstOf('code')
  await open(page, s.id, e.id)
  await setCode(page, 'x = 1\nx = = 2')
  await page.getByRole('button', { name: 'Lancer les tests' }).click({ timeout: 30_000 })
  await expect(page.getByText(/SyntaxError.*ligne 2/)).toBeVisible({ timeout: 15_000 })
})

test('une requête SQL invalide affiche l’erreur et ne casse rien', async ({ page }) => {
  const { s, e } = firstOf('sql')
  await open(page, s.id, e.id)
  await setCode(page, 'SELEC 1')
  await page.getByRole('button', { name: 'Exécuter la requête' }).click({ timeout: 30_000 })
  await expect(page.getByText(/syntax error/)).toBeVisible()
})

test('fermer en pleine séance conserve les réponses et la révision', async ({ page }) => {
  await page.goto('/#/seance/algo-complexite')
  await page.getByRole('button', { name: 'M’exercer' }).click()
  await page.getByRole('button', { name: 'Je ne sais pas' }).click()
  await expect(page.locator('.feedback')).toHaveAttribute('data-state', 'wrong')
  await page.goto('/#/station/algo-complexite')
  await page.reload()
  await expect(page.getByText('à revoir')).toHaveCount(1)
})

test('export puis import, et refus d’un fichier invalide', async ({ page }) => {
  await open(page, 'algo-complexite', 'algo-complexite-01')
  await page.goto('/#/progres')
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exporter' }).click()])
  const saved = readFileSync((await file.path())!, 'utf8')
  await importState(page, '{"version":1}')
  await expect(page.getByText('n’est pas une sauvegarde valide')).toBeVisible()
  await page.getByRole('button', { name: 'Tout effacer' }).click()
  await importState(page, saved)
  await expect(page.getByText('Progression importée.')).toBeVisible()
  await page.goto('/#/station/algo-complexite')
  await expect(page.getByText('à revoir')).toHaveCount(1)
})

test('un boss survit au rechargement et compte s’il est inédit et sans IA', async ({ page, context }) => {
  await context.route(/^https:\/\/(?!localhost)/, (r) => r.fulfill({ body: 'externe' }))
  await page.goto('/#/boss')
  await page.getByRole('button', { name: 'Tirer un problème' }).click()
  await page.getByRole('link', { name: 'Ouvrir et lancer le chrono' }).click()
  await page.getByLabel(/Ton plan/).fill('mon plan')
  await page.reload()
  await expect(page.getByLabel(/Ton plan/)).toHaveValue('mon plan')
  await page.getByRole('button', { name: 'J’ai terminé' }).click()
  for (const g of [/tests du site/, /Sans IA/]) await page.getByRole('group', { name: g }).getByText('Oui').click()
  await page.getByRole('button', { name: 'Enregistrer le boss' }).click()
  await page.goto('/#/progres')
  await expect(page.locator('.lead')).toContainText('1 problème inédit')
})

test('fonctionne hors ligne après une première visite', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Le plan' })).toBeVisible()
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Le plan' })).toBeVisible()
})

test('aucun débordement horizontal, aucune requête vers un tiers', async ({ page }) => {
  const outside: string[] = []
  page.on('request', (r) => { if (!r.url().startsWith('http://localhost:4173') && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) outside.push(r.url()) })
  for (const s of skills) {
    await page.goto(`/#/station/${s.id}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(s.title)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), s.id).toBeLessThanOrEqual(0)
  }
  for (const p of ['', 'boss', 'savoir', 'progres']) {
    await page.goto(`/#/${p}`)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), p).toBeLessThanOrEqual(0)
  }
  expect(outside).toEqual([])
})
