import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

const servings = (page: Page) => page.getByRole('status')
const ingredient = (page: Page, name: string) => page.getByRole('listitem').filter({ hasText: name })

test('la fiche affiche toute la recette', async ({ page }) => {
  await page.goto('/recipes/poulet-roti-au-citron')
  await expect(page).toHaveTitle('Poulet rôti au citron - Obi-Wan Quinoa')
  await expect(page.getByText('Plat, sans gluten, sans lactose')).toBeVisible()
  await expect(page.locator('header').getByRole('listitem')).toHaveText([
    'Durée : 2 h 10',
    '480 kcal par portion',
    'Aucun des 14 allergènes majeurs',
    'Contenant : plat à four',
    'Four : 200 °C',
  ])
  await expect(ingredient(page, 'pommes de terre').first()).toContainText('800 g')
  await expect(ingredient(page, 'Enfourner')).toContainText('1 h 15')
})

test('le repos final est à part, avec le total', async ({ page }) => {
  await page.goto('/recipes/gaspacho')
  await expect(page.getByText('Durée : 25 min + 2 h de repos = 2 h 25')).toBeVisible()
})

test('la fiche liste les allergènes', async ({ page }) => {
  await page.goto('/recipes/pancakes-aux-noix')
  await expect(page.getByText('Allergènes : gluten, lait, œufs, fruits à coque')).toBeVisible()
})

test('conseils et crédit de la photo', async ({ page }) => {
  await page.goto('/recipes/cake-a-la-banane')
  await expect(page.getByRole('heading', { name: 'Conseils' })).toBeVisible()
  await expect(page.getByText('Se garde trois jours')).toBeVisible()
  await expect(page.getByText('Photo : Billatq at English Wikipedia, recadrée, Domaine public')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Domaine public' })).toHaveAttribute(
    'href',
    'https://creativecommons.org/publicdomain/mark/1.0/deed.fr',
  )
  await page.goto('/recipes/pesto')
  await expect(page.getByRole('heading', { name: 'Préparation' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Conseils' })).toBeHidden()
  await expect(page.getByRole('link', { name: 'Photo' })).toBeHidden()
})

test('les quantités suivent le nombre de portions', async ({ page }) => {
  await page.goto('/recipes/pancakes-aux-noix')
  await expect(servings(page)).toHaveText('4 portions')
  await expect(page.getByText('Recette prévue pour')).toBeHidden()
  await page.getByRole('button', { name: 'Une portion de moins' }).click()
  await expect(servings(page)).toHaveText('3 portions')
  await expect(ingredient(page, 'farine de blé')).toContainText('188 g')
  const ingredients = page.getByRole('region', { name: 'Ingrédients' })
  await expect(ingredients.getByRole('listitem').filter({ hasText: 'œufs' })).toContainText('1 ½')
  await expect(page.getByText('Recette prévue pour 4 portions')).toBeVisible()

  await page.reload()
  await expect(servings(page)).toHaveText('3 portions')
  await page.getByRole('button', { name: 'Une portion de plus' }).click()
  await expect(page).toHaveURL('/recipes/pancakes-aux-noix')
})

test("jamais moins d'une portion", async ({ page }) => {
  await page.goto('/recipes/pancakes-aux-noix?servings=1')
  await expect(servings(page)).toHaveText('1 portion')
  await expect(page.getByRole('button', { name: 'Une portion de moins' })).toHaveAttribute(
    'aria-disabled',
    'true',
  )
  await page.goto('/recipes/pancakes-aux-noix?servings=-3')
  await expect(servings(page)).toHaveText('4 portions')
})

test('changer les portions garde la position, puis le retour retrouve la liste filtrée', async ({ page }) => {
  await page.goto('/?type=DESSERT')
  await page.getByRole('link', { name: 'Riz au lait' }).click()
  const more = page.getByRole('button', { name: 'Une portion de plus' })
  await more.evaluate((element) => element.scrollIntoView({ block: 'center' }))
  const before = await page.evaluate(() => window.scrollY)
  await more.click()
  await expect(servings(page)).toHaveText('5 portions')
  expect(await page.evaluate(() => window.scrollY)).toBe(before)
  await page.getByRole('link', { name: 'Toutes les recettes' }).click()
  await expect(page).toHaveURL('/?type=DESSERT')
})

test('arrivée directe sur une fiche : le retour mène à la liste', async ({ page }) => {
  await page.goto('/recipes/houmous')
  await page.getByRole('link', { name: 'Toutes les recettes' }).click()
  await expect(page).toHaveURL('/')
})

test('recette inconnue', async ({ page }) => {
  await page.goto('/recipes/licorne')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page introuvable')
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`fiche accessible, thème ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    for (const id of ['cake-a-la-banane?servings=3', 'riz-au-lait']) {
      await page.goto(`/recipes/${id}`)
      await expect(page.getByRole('heading', { name: 'Préparation' })).toBeVisible()
      expect((await new AxeBuilder({ page }).analyze()).violations, id).toEqual([])
    }
  })
}
