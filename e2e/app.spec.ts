import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { playSession, setCode, skillOf, skills } from './driver'

const errors: string[] = []
test.beforeEach(({ page }) => { errors.length = 0; page.on('pageerror', (e) => errors.push(String(e))); page.on('dialog', (d) => d.accept()) })
test.afterEach(() => { expect(errors).toEqual([]) })

/** A phone never asks for typed code. */
const computerOnly = () => test.skip(test.info().project.name === 'telephone', 'code à taper : ordinateur seulement')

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
  await expect(page.getByText('Progression importée.')).toBeVisible() // a session is built once, when it opens
  await page.goto(`/#/seance/${skillId}`)
}

async function importState(page: Page, text: string) {
  await page.goto('/#/progres')
  await page.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(text) })
}

// ALL=1 plays every step.
for (const id of process.env.ALL ? skills.map((s) => s.id) : ['algo-complexite', 'py-mutabilite', 'sql-select', 'socle-git', 'itw-star'])
  test(`séance complète : ${id}`, async ({ page }) => {
    test.slow()
    const seen = await playSession(page, id)
    expect(seen[0]).toBe('lesson')
    await expect(page.getByRole('heading', { name: 'Séance terminée' })).toBeVisible()
    expect(await page.evaluate(() => scrollY)).toBe(0)
    if (seen.some((t) => ['parsons', 'fill', 'code', 'sql'].includes(t))) await expect(page.getByText('1 jour sur 5')).toBeVisible()
    await page.getByRole('button', { name: 'Revenir au parcours' }).click()
    await page.reload()
    await expect(page.locator('.path li')).not.toHaveCount(0)
    await page.goto(`/#/etape/${id}`)
    await expect(page.getByText('étape en cours')).toBeVisible()
  })

const firstOf = (type: string) => skills.flatMap((s) => s.exercises.map((e) => ({ s, e }))).find((x) => x.e.type === type)!

test('une boucle infinie est arrêtée, puis le code repart', async ({ page }) => {
  computerOnly()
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
  computerOnly()
  const { s, e } = firstOf('code')
  await open(page, s.id, e.id)
  await setCode(page, 'x = 1\nx = = 2')
  await page.getByRole('button', { name: 'Lancer les tests' }).click({ timeout: 30_000 })
  await expect(page.getByText(/SyntaxError.*ligne 2/)).toBeVisible({ timeout: 15_000 })
})

test('une requête SQL invalide affiche l’erreur et ne casse rien', async ({ page }) => {
  computerOnly()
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
  await page.goto('/#/etape/algo-complexite')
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
  await page.goto('/#/etape/algo-complexite')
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
  // One visit is enough, once the page has handed its files to the service worker.
  await expect.poll(() => page.evaluate(async () => (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).length))).reduce((a, b) => a + b, 0))).toBeGreaterThanOrEqual(5)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Algorithmes' })).toBeVisible()
})

test('aucun débordement horizontal, aucune requête vers un tiers', async ({ page }) => {
  const outside: string[] = []
  page.on('request', (r) => { if (!r.url().startsWith('http://localhost:4173') && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) outside.push(r.url()) })
  for (const s of skills) {
    await page.goto(`/#/etape/${s.id}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(s.title)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), s.id).toBeLessThanOrEqual(0)
  }
  for (const p of ['', 'boss', 'savoir', 'progres']) {
    await page.goto(`/#/${p}`)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), p).toBeLessThanOrEqual(0)
  }
  expect(outside).toEqual([])
})

const solution = (skillId: string, exId: string): string => JSON.parse(readFileSync(`content/solutions/${skillId}.json`, 'utf8'))[exId]
const run = (page: Page) => page.getByRole('button', { name: 'Lancer les tests' }).click({ timeout: 30_000 })

test('abandonner pendant l’exécution ne compte qu’un échec, et le résultat tardif est ignoré', async ({ page }) => {
  computerOnly()
  const { s, e } = firstOf('code')
  await open(page, s.id, e.id)
  await setCode(page, `import time\ntime.sleep(2)\n${solution(s.id, e.id)}`)
  await run(page)
  await page.getByRole('button', { name: 'Voir une solution' }).click()
  await expect(page.locator('.feedback')).toHaveAttribute('data-state', 'wrong')
  await page.waitForTimeout(3000)
  await expect(page.locator('.feedback')).toHaveAttribute('data-state', 'wrong')
})

test('un code qui fait tomber Python donne la vraie cause, puis tout repart', async ({ page }) => {
  computerOnly()
  test.slow()
  const { s, e } = firstOf('code')
  await open(page, s.id, e.id)
  await setCode(page, 'import os\nos._exit(1)')
  await run(page)
  await expect(page.locator('.run-output .error')).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('.run-output')).toContainText('fait tomber Python')
  await setCode(page, 'import json\njson.dumps = None')
  await run(page)
  await expect(page.locator('.run-output .error')).toBeVisible({ timeout: 30_000 })
  await setCode(page, solution(s.id, e.id))
  await run(page)
  await expect(page.locator('.feedback')).toHaveAttribute('data-state', 'right', { timeout: 30_000 })
})

test('le code en cours survit à un rechargement', async ({ page }) => {
  computerOnly()
  const { s, e } = firstOf('code')
  await open(page, s.id, e.id)
  await setCode(page, 'brouillon = 1')
  await page.reload()
  await expect(page.locator('.cm-content')).toContainText('brouillon = 1')
})

test('deux onglets ne s’effacent pas', async ({ page, context }) => {
  await page.goto('/')
  const other = await context.newPage()
  for (const [p, id] of [[other, 'algo-complexite'], [page, 'py-mutabilite']] as const) {
    await p.goto(`/#/seance/${id}`)
    await p.getByRole('button', { name: 'M’exercer' }).click()
    await p.waitForTimeout(300)
  }
  await page.goto('/')
  await page.reload()
  for (const id of ['algo-complexite', 'py-mutabilite']) {
    await page.goto(`/#/etape/${id}`)
    await expect(page.getByText('étape en cours')).toBeVisible()
  }
})

test.describe('sans service worker', () => {
  // It would answer from its cache, or fetch past the simulated outage.
  test.use({ serviceWorkers: 'block' })
  test('les tables SQL reviennent après une coupure', async ({ page, context }) => {
    computerOnly()
    const { s, e } = firstOf('sql')
    await context.route(/sqlite3.*\.wasm/, (r) => r.abort())
    await open(page, s.id, e.id)
    await page.getByRole('button', { name: 'Recharger SQL' }).waitFor({ timeout: 20_000 })
    await context.unroute(/sqlite3.*\.wasm/)
    await page.getByRole('button', { name: 'Recharger SQL' }).click()
    await expect(page.locator('.tables table').first()).toBeVisible({ timeout: 20_000 })
  })
})

test('chaque matière montre son parcours', async ({ page }) => {
  await page.goto('/')
  for (const [name, line] of [['Python', 'python'], ['SQL', 'sql'], ['Socle tech', 'socle'], ['Entretien', 'entretien'], ['Algorithmes', 'algo']] as const) {
    await page.getByRole('button', { name }).click()
    await expect(page.getByRole('heading', { level: 2, name })).toBeVisible()
    await expect(page.locator('.path li')).toHaveCount(skills.filter((s) => s.line === line).length)
  }
})

test('sans animation si le système le demande', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const body = page.locator('.start [data-part=body]')
  const before = await body.getAttribute('transform')
  await page.mouse.move(10, 10)
  await page.waitForTimeout(700)
  expect(await body.getAttribute('transform')).toBe(before)
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
})

test('la mascotte réagit, puis se repose hors de vue', async ({ page }) => {
  await page.goto('/')
  const mascot = page.locator('.start .mascot')
  await page.waitForTimeout(1500)
  await mascot.click()
  await expect.poll(() => mascot.locator('[data-part=face]').getAttribute('opacity')).toBe('0')
  await expect.poll(() => mascot.locator('[data-part=face]').getAttribute('opacity')).toBe('1')
  await page.setViewportSize({ width: 400, height: 500 })
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
  await page.waitForTimeout(1500)
  const still = () => mascot.locator('[data-part=body]').getAttribute('transform')
  const a = await still()
  await page.waitForTimeout(500)
  expect(await still()).toBe(a)
})

test('tient sur un écran de 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  for (const p of ['', 'boss', 'savoir', 'progres', ...skills.map((s) => `etape/${s.id}`)]) {
    await page.goto(`/#/${p}`)
    await page.getByRole('heading', { level: 1 }).waitFor()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), p).toBeLessThanOrEqual(0)
  }
})
