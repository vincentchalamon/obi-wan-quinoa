import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { button, call, dialog, html, importRecipe, install, LINK, RECIPE, title } from './importing'
import { settle } from './navigation'

/** Les pages web sont une vue Android, posée sur l'application : le faux pont dit ce qu'elle afficherait. */

const RESULTS = 'https://www.google.com/search?q=recette+v%C3%A9g%C3%A9tarienne+introuvable&hl=fr'
const browse = (page: Page, event: 'start' | 'read' | 'fail', data: object = {}) =>
  page.evaluate(([event, data]) => Reflect.get(window, 'browse')(event, data), [event, data] as const)
const calls = (page: Page, method: string) =>
  page.evaluate(
    (method) =>
      (Reflect.get(window, 'webCalls') as { method: string; options: Record<string, number | string> }[])
        .filter((call) => call.method === method)
        .map(({ options }) => options),
    method,
  )
const take = (page: Page) => button(page, 'Importer la recette')
// La liste, dessous, a le même.
const undo = (page: Page) => dialog(page).getByRole('button', { name: "Annuler l'abandon" })
const status = (page: Page) => dialog(page).getByRole('status')

async function open(page: Page) {
  await page.goto('/?q=introuvable')
  await button(page, 'Chercher sur Internet').click()
  await expect(dialog(page)).toBeVisible()
  await settle(page)
}

async function visit(page: Page, url = LINK, recipe: object | null = RECIPE) {
  await browse(page, 'start', { url })
  await browse(page, 'read', { url, html: recipe ? html(recipe) : '', isLast: true })
}

test.beforeEach(async ({ page }) => {
  await install(page)
})

test('une recette trouvée sur Internet : importée, abandonnée, reprise, enregistrée', async ({ page }) => {
  await open(page)
  const [first] = await calls(page, 'show')
  expect(first?.url).toBe(RESULTS)
  await expect(take(page)).toBeDisabled()
  await expect(status(page)).toHaveText('Lecture de la page')

  await visit(page, RESULTS, null)
  await expect(take(page)).toBeDisabled()
  await expect(status(page)).toHaveText('Aucune recette à importer dans cette page.')

  await visit(page)
  await expect(dialog(page).getByText('exemple.fr/aubergines')).toBeVisible()
  await take(page).click()
  await expect(title(page)).toHaveText('Aubergines laquées')
  await expect(page.locator('img[src^="blob:"]')).toBeVisible()
  expect(await calls(page, 'hide')).toHaveLength(1)
  expect(await calls(page, 'close')).toHaveLength(0)

  // Le retour ramène à la page qu'on lisait, où l'abandon s'annule.
  await call(page, 'back')
  await expect(undo(page)).toBeVisible()
  await expect(status(page)).toHaveText('Import abandonné.')
  await undo(page).click()
  await expect(title(page)).toHaveText('Aubergines laquées')
  await button(page, "Abandonner l'import").click()
  await expect(undo(page)).toBeVisible()
  await expect(take(page)).toBeEnabled({ timeout: 6000 })

  await take(page).click()
  await button(page, 'Enregistrer').click()
  await expect(page.getByText('Ma recette')).toBeVisible()
  expect(await calls(page, 'close')).toHaveLength(1)
  await page.goBack()
  await expect(page).toHaveURL('/?q=introuvable')
  await expect(dialog(page)).toBeHidden()
})

test("un abandon ne s'annule plus une fois sur une autre page", async ({ page }) => {
  await open(page)
  await visit(page)
  await take(page).click()
  await expect(title(page)).toHaveText('Aubergines laquées')
  await call(page, 'back')
  await expect(undo(page)).toBeVisible()
  await browse(page, 'start', { url: 'https://exemple.fr/tarte' })
  await expect(undo(page)).toBeHidden()
  await expect(take(page)).toBeDisabled()
  await button(page, 'Fermer et revenir aux recettes').click()
  await expect(title(page)).toBeFocused()
})

test("la croix ferme tout, le retour d'Android recule d'une page", async ({ page }) => {
  await open(page)
  await visit(page)
  await page.evaluate(() => Reflect.set(window, 'webHistory', 1))
  await call(page, 'back')
  expect(await calls(page, 'back')).toHaveLength(1)
  await expect(dialog(page)).toBeVisible()
  await call(page, 'back')
  await expect(dialog(page)).toBeHidden()
  await expect(button(page, 'Chercher sur Internet')).toBeFocused()

  await button(page, 'Chercher sur Internet').click()
  await visit(page)
  await button(page, 'Fermer et revenir aux recettes').click()
  await expect(dialog(page)).toBeHidden()
  await expect(page).toHaveURL('/?q=introuvable')
  expect(await calls(page, 'close')).toHaveLength(2)
})

test('une page qui ne répond pas se réessaie', async ({ page }) => {
  await open(page)
  await browse(page, 'fail')
  await expect(dialog(page).getByRole('alert')).toContainText('La page ne répond pas.')
  await expect(take(page)).toBeDisabled()
  await button(page, 'Réessayer').click()
  expect(await calls(page, 'reload')).toHaveLength(1)
  await visit(page)
  await expect(dialog(page).getByRole('alert')).toBeHidden()
  await expect(take(page)).toBeEnabled()
})

test("pendant un autre import, demande l'accord", async ({ page }) => {
  await page.goto('/')
  await importRecipe(page)
  // Écrit peu après.
  await page.waitForTimeout(500)
  await open(page)
  await visit(page, 'https://exemple.fr/tarte', { ...RECIPE, name: 'Tarte' })
  await take(page).click()
  await expect(dialog(page)).toContainText('"Aubergines laquées" n\'est pas enregistrée.')
})

test('la page web laisse la place à la barre et aux minuteurs', async ({ page }) => {
  await page.goto('/recipes/pancakes-aux-noix')
  await button(page, /^Lancer un minuteur/)
    .first()
    .click()
  await open(page)
  await expect(button(page, 'Fermer et revenir aux recettes')).toBeFocused()
  const place = (await calls(page, 'show')).at(-1)
  const bar = await dialog(page)
    .getByRole('button', { name: /minuteur|recette/i })
    .first()
    .boundingBox()
  expect(place?.x).toBe(0)
  expect(place?.width).toBe(page.viewportSize()?.width)
  expect(Number(place?.y) + Number(place?.height)).toBeLessThanOrEqual(Math.ceil(bar?.y ?? 0))
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`accessibilité, thème ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await open(page)
    const check = async (screen: string) => {
      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(violations, screen).toEqual([])
    }
    await check('lecture')
    await visit(page)
    await check('recette')
    await browse(page, 'fail')
    await check('échec')
  })
}

test('police à 200 % : rien ne dépasse, le bouton garde sa place', async ({ page }) => {
  await open(page)
  await visit(page)
  await take(page).click()
  await expect(title(page)).toHaveText('Aubergines laquées')
  await call(page, 'back')
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%'
  })
  for (const control of [undo(page), button(page, 'Fermer et revenir aux recettes')]) {
    await expect(control).toBeInViewport({ ratio: 1 })
  }
  await expect(take(page)).toBeInViewport({ ratio: 1, timeout: 6000 })
})
