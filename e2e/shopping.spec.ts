import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const article = (page: Page, name: string | RegExp) => page.getByRole('checkbox', { name })
const row = (page: Page, name: string) => page.getByRole('listitem').filter({ has: article(page, name) })
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true })
const navLink = (page: Page) => page.getByRole('navigation').getByRole('link', { name: 'Courses' })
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
    'Épicerie',
    'Déjà chez vous ?',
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
  await expect(navLink(page)).toHaveAccessibleName('Courses 10 articles à prendre')
  await expect(checkedBefore(page)).toBeHidden()

  await page.reload()
  await expect(checkedBefore(page)).toHaveText('1 article coché')
  await expect(article(page, 'lait')).toBeHidden()
  await checkedBefore(page).click()
  await article(page, 'lait').uncheck()
  await expect(checkedBefore(page)).toBeHidden()
  await article(page, 'lait').check()
  await expect(checkedBefore(page)).toBeHidden()
  await expect(article(page, 'lait')).toBeChecked()
})

test("ce qui est déjà dans le placard se coche d'un geste, et s'annule", async ({ page }) => {
  await addBoth(page)
  await button(page, "J'ai tout").click()
  for (const name of ['farine de blé', 'levure chimique', 'sel'])
    await expect(article(page, name)).toBeChecked()
  await expect(button(page, "J'ai tout")).toHaveAttribute('aria-disabled', 'true')
  await button(page, 'Annuler').click()
  await expect(article(page, 'sel')).not.toBeChecked()
  await expect(button(page, 'Annuler')).toBeHidden()
})

test('ajouter plusieurs articles à la suite, chacun dans son rayon', async ({ page }) => {
  await page.goto('/shopping')
  await expect(page.getByText('Votre liste est vide.')).toBeVisible()
  const field = page.getByRole('textbox', { name: 'Ajouter un article' })
  await field.fill('courgettes')
  await field.press('Enter')
  await expect(page.getByRole('status').filter({ hasText: 'Fruits et légumes' })).toBeVisible()
  await expect(field).toBeFocused()
  await expect(field).toHaveValue('')
  await field.fill('papier cuisson')
  await button(page, 'Ajouter').click()
  await expect(field).toBeFocused()
  await field.press('Enter')
  await expect(heading(page, 'Fruits et légumes')).toBeVisible()
  await expect(heading(page, 'Autres')).toBeVisible()
  await expect(page.getByRole('checkbox')).toHaveCount(2)
})

test('retirer une recette, puis se raviser', async ({ page }) => {
  await addBoth(page)
  await button(page, 'Retirer Cake à la banane des courses').click()
  await expect(page.getByText('Cake à la banane : ingrédients retirés.')).toBeVisible()
  await expect(row(page, 'farine de blé')).toContainText('250 g')
  await expect(heading(page, 'Pour cette recette')).toBeVisible()
  await button(page, 'Annuler').click()
  await expect(row(page, 'farine de blé')).toContainText('450 g')
})

test('les courses finies, la liste se vide en un geste', async ({ page }) => {
  await addBoth(page)
  await article(page, 'bananes').check()
  await article(page, 'lait').check()
  await button(page, 'Retirer les 2 articles cochés').click()
  await expect(page.getByText('2 articles retirés.')).toBeVisible()
  await expect(article(page, 'lait')).toBeHidden()
  await expect(article(page, 'œufs')).toBeVisible()
  for (const checkbox of await page.getByRole('checkbox').all()) await checkbox.check()
  await expect(page.getByText('Tout est pris')).toBeVisible()
  await button(page, 'Vider la liste').click()
  await expect(page.getByText('Votre liste est vide.')).toBeVisible()
  await button(page, 'Annuler').click()
  await expect(article(page, 'œufs')).toBeChecked()

  // L'annulation ne survit pas à un changement de page.
  await button(page, 'Vider la liste').click()
  await page.getByRole('link', { name: 'Voir les recettes' }).click()
  await navLink(page).click()
  await expect(page.getByText('Votre liste est vide.')).toBeVisible()
  await expect(button(page, 'Annuler')).toBeHidden()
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
  await expect(navLink(page)).toBeHidden()
  await page.goto('/recipes/houmous')
  await expect(heading(page, 'Ingrédients')).toBeVisible()
  await expect(button(page, 'Ajouter aux courses')).toBeHidden()
  await page.goto('/shopping')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page introuvable')

  await page.goto('/settings')
  await feature.check()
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
    await button(page, "J'ai tout").click()
    await expect(button(page, 'Annuler')).toBeVisible()
    expect(await violations(), 'liste').toEqual([])
  })
}
