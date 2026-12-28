import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { settle } from './navigation'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const article = (page: Page, name: string | RegExp) => page.getByRole('checkbox', { name })
const row = (page: Page, name: string) => page.getByRole('listitem').filter({ has: article(page, name) })
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true })
const navLink = (page: Page) => page.getByRole('link', { name: /^Courses/ })
const checkedBefore = (page: Page) => page.locator('summary')

async function add(page: Page, id: string, servings: number) {
  await page.goto(`/recipes/${id}?servings=${servings}`)
  await button(page, 'Ajouter aux courses').click()
  await expect(page.getByText('✓ Dans les courses')).toBeVisible()
}

/** Pancakes pour 4, cake pour 8 : farine, œufs, beurre, levure et sel en commun. */
async function addBoth(page: Page) {
  await add(page, 'pancakes-aux-noix', 4)
  await add(page, 'cake-a-la-banane', 8)
  await page.getByRole('link', { name: 'Voir la liste de courses' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Courses')
  await settle(page)
}

test('les ingrédients partent aux quantités affichées, additionnés et rangés par rayon', async ({ page }) => {
  await add(page, 'pancakes-aux-noix', 8)
  await add(page, 'cake-a-la-banane', 8)
  await page.goto('/')
  await expect(navLink(page)).toHaveAccessibleName('Courses 11 articles à prendre')
  await navLink(page).click()
  await expect(row(page, 'farine de blé')).toContainText('700 g')
  await expect(row(page, 'œufs')).toContainText('6')
  await expect(row(page, 'beurre')).toHaveText(/^beurre160/)
  await expect(page.getByRole('main').getByRole('heading')).toHaveText([
    'Fruits et légumes',
    'Frais',
    'Épicerie salée',
    'Épicerie sucrée',
    'Pour ces recettes',
  ])
  await page.reload()
  await expect(row(page, 'farine de blé')).toContainText('700 g')
})

test('changer les portions propose de mettre la liste à jour, retirer la recette aussi', async ({ page }) => {
  await add(page, 'pancakes-aux-noix', 4)
  const announced = page.getByRole('group', { name: 'Liste de courses' }).locator('[aria-live]')
  await expect(announced).toHaveText('Recette dans la liste : 4 portions')
  await button(page, 'Une portion de plus').click()
  await expect(page.getByText('4 portions dans les courses')).toBeVisible()
  await button(page, 'Passer à 5 portions').click()
  await expect(page.getByText('✓ Dans les courses')).toBeVisible()
  await button(page, 'Retirer des courses').click()
  await expect(announced).toHaveText('Recette absente de la liste')
  await expect(button(page, 'Ajouter aux courses')).toBeVisible()
  await page.goto('/')
  await expect(navLink(page)).toHaveAccessibleName('Courses')
})

test('cocher ne déplace rien, puis la prochaine visite ne montre que le reste', async ({ page }) => {
  await addBoth(page)
  const before = await article(page, 'œufs').boundingBox()
  await article(page, 'lait').check()
  expect(await article(page, 'œufs').boundingBox()).toEqual(before)
  await expect(checkedBefore(page)).toBeHidden()

  await page.goto('/')
  await expect(navLink(page)).toHaveAccessibleName('Courses 10 articles à prendre')
  await navLink(page).click()
  await expect(checkedBefore(page)).toHaveText('1 article coché')
  await expect(article(page, 'lait')).toBeHidden()
  await checkedBefore(page).click()
  await article(page, 'lait').uncheck()
  await expect(checkedBefore(page)).toBeHidden()
  await article(page, 'lait').check()
  await expect(checkedBefore(page)).toBeHidden()
  await expect(article(page, 'lait')).toBeChecked()
})

test('une longue liste a un retour en haut, à côté du "+"', async ({ page }) => {
  await page.setViewportSize({ width: page.viewportSize()?.width ?? 0, height: 400 })
  await addBoth(page)
  const up = button(page, 'Revenir en haut')
  await expect(up).toBeHidden()
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await expect(up).toBeVisible()
  const [left, right] = [await up.boundingBox(), await button(page, 'Ajouter des articles').boundingBox()]
  expect(left?.y).toBe(right?.y)
  expect((left?.x ?? 0) + (left?.width ?? 0)).toBeLessThan(right?.x ?? 0)
  await up.click()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
})

test('ajouter des articles : un par ligne, quantités lues', async ({ page }) => {
  await addBoth(page)
  const plus = button(page, 'Ajouter des articles')
  const before = await plus.boundingBox()
  await plus.click()
  const sheet = page.getByRole('dialog', { name: 'Ajouter aux courses' })
  const field = sheet.getByRole('textbox')
  await expect(field).toBeFocused()
  await expect(sheet.getByRole('button', { name: 'Ajouter' })).toHaveAttribute('aria-disabled', 'true')
  await field.fill('100 g de farine de blé\n\npapier cuisson')
  await sheet.getByRole('button', { name: 'Ajouter 2 articles' }).click()

  await expect(sheet).toBeHidden()
  await expect(plus).toBeFocused()
  expect(await plus.boundingBox()).toEqual(before)
  await expect(page.getByRole('status').filter({ hasText: 'papier cuisson' })).toBeAttached()
  await expect(page.locator('[data-added]')).toHaveCount(2)
  await expect(page.locator('[data-added]').first()).toBeInViewport()
  await expect(page.locator('[data-added]')).toHaveCount(0)
  await expect(row(page, 'farine de blé')).toContainText('550 g')
  await expect(heading(page, 'Autres')).toBeVisible()
})

test('retirer une recette, puis se raviser', async ({ page }) => {
  await page.clock.install()
  await addBoth(page)
  await button(page, 'Retirer : Cake à la banane').click()
  await expect(row(page, 'farine de blé')).toContainText('250 g')
  await expect(article(page, 'bananes')).toBeDisabled()
  const undo = button(page, 'Annuler : Cake à la banane')
  await expect(undo).toBeFocused()
  await undo.click()
  await expect(row(page, 'farine de blé')).toContainText('450 g')

  await button(page, 'Retirer : Cake à la banane').click()
  await page.clock.runFor(5000)
  await expect(heading(page, 'Pour cette recette')).toBeVisible()
  await expect(article(page, 'bananes')).toBeHidden()
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
})

test('retirer plusieurs articles : rien ne bouge avant la fin du dernier', async ({ page }) => {
  await page.clock.install()
  await addBoth(page)
  const left = page.getByRole('main').locator('input:enabled')
  await expect(left).toHaveCount(11)
  const before = await article(page, 'œufs').boundingBox()
  await button(page, 'Retirer : lait').click()
  await page.clock.runFor(4000)
  await button(page, 'Retirer : beurre').click()
  await expect(page.getByRole('status')).toContainText('Retiré : beurre.')
  await expect(left).toHaveCount(9)
  await page.clock.runFor(4000)
  await expect(article(page, 'lait')).toBeDisabled()
  expect(await article(page, 'œufs').boundingBox()).toEqual(before)
  await page.clock.runFor(1000)
  await expect(article(page, 'lait')).toBeHidden()
  await expect(article(page, 'beurre')).toBeHidden()

  // Application fermée avant la fin : c'est retiré.
  await button(page, 'Retirer : œufs').click()
  await page.reload()
  await expect(article(page, 'bananes')).toBeVisible()
  await expect(article(page, 'œufs')).toBeHidden()
})

test('les courses finies, la liste se vide en un geste', async ({ page }) => {
  await page.clock.install()
  await addBoth(page)
  const dropChecked = button(page, 'Retirer les articles cochés')
  await expect(dropChecked).toBeHidden()
  await article(page, 'bananes').check()
  await article(page, 'lait').check()
  await dropChecked.click()
  await button(page, 'Annuler').click()
  await expect(article(page, 'lait')).toBeEnabled()
  await dropChecked.click()
  await page.clock.runFor(5000)
  await expect(article(page, 'lait')).toBeHidden()
  await expect(article(page, 'œufs')).toBeVisible()

  for (const checkbox of await page.getByRole('checkbox').all()) await checkbox.check()
  await expect(dropChecked).toBeHidden()
  await button(page, 'Vider la liste').click()
  await button(page, 'Annuler').click()
  await expect(article(page, 'œufs')).toBeChecked()
  await button(page, 'Vider la liste').click()
  await page.clock.runFor(5000)
  await expect(page.getByText('Votre liste est vide.')).toBeVisible()
})

test("une recette de la liste s'ouvre avec ses portions, et le retour y ramène", async ({ page }) => {
  await add(page, 'pancakes-aux-noix', 6)
  await page.goto('/shopping')
  await page.getByRole('link', { name: 'Pancakes aux noix' }).click()
  await expect(page.getByRole('status')).toHaveText('6 portions')
  await page.getByRole('main').getByRole('link', { name: 'Courses', exact: true }).click()
  await expect(page).toHaveURL('/shopping')
})

test('la fonctionnalité se désactive dans les réglages, sans perdre la liste', async ({ page }) => {
  await add(page, 'pancakes-aux-noix', 4)
  await page.goto('/settings')
  const feature = page.getByRole('switch', { name: 'Liste de courses' })
  await expect(feature).toBeChecked()
  await feature.uncheck()
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(navLink(page)).toBeHidden()
  await page.goto('/recipes/houmous')
  await expect(heading(page, 'Ingrédients')).toBeVisible()
  await expect(button(page, 'Ajouter aux courses')).toBeHidden()
  await page.goto('/shopping')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page introuvable')

  await page.goto('/settings')
  await feature.check()
  await page.goto('/')
  await navLink(page).click()
  await expect(article(page, 'lait')).toBeVisible()
})

test('les quantités suivent les unités choisies', async ({ page }) => {
  await add(page, 'cake-a-la-banane', 8)
  await page.goto('/settings')
  await page.getByRole('radio', { name: 'US' }).check()
  await page.goto('/shopping')
  await expect(row(page, 'farine de blé')).toContainText('7 oz')
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`liste de courses accessible, thème ${colorScheme}`, async ({ page }) => {
    // L'heure est arrêtée : les annulations restent affichées pendant l'analyse.
    await page.clock.setFixedTime(new Date('2026-12-24T18:00:00'))
    await page.emulateMedia({ colorScheme })
    const violations = async () => (await new AxeBuilder({ page }).analyze()).violations
    await add(page, 'pancakes-aux-noix', 4)
    expect(await violations(), 'fiche, ajoutée').toEqual([])
    await button(page, 'Une portion de plus').click()
    await expect(button(page, 'Passer à 5 portions')).toBeVisible()
    expect(await violations(), 'fiche, autres portions').toEqual([])

    await page.goto('/shopping')
    await article(page, 'lait').check()
    await page.reload()
    await checkedBefore(page).click()
    await article(page, 'œufs').check()
    expect(await violations(), 'liste').toEqual([])
    await button(page, 'Ajouter des articles').click()
    expect(await violations(), 'ajout').toEqual([])
    await button(page, 'Fermer').click()
    await button(page, 'Retirer : beurre').click()
    await button(page, 'Retirer les articles cochés').click()
    await button(page, 'Retirer : Pancakes aux noix').click()
    await expect(button(page, 'Annuler : Pancakes aux noix')).toBeVisible()
    expect(await violations(), 'liste, à annuler').toEqual([])
  })
}
