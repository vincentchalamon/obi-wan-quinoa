import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

const add = (page: Page, title: string) => page.getByRole('button', { name: `Ajouter ${title} aux favoris` })
const remove = (page: Page, title: string) =>
  page.getByRole('button', { name: `Retirer ${title} des favoris` })
const PANCAKES = 'Pancakes aux noix'

async function save(page: Page) {
  await page.goto('/recipes/pancakes-aux-noix')
  await add(page, PANCAKES).click()
  await expect(remove(page, PANCAKES)).toBeVisible()
}

test('les favoris sont gardés, le dernier ajouté en premier', async ({ page }) => {
  await page.goto('/favorites')
  await expect(page.getByText("Aucun favori pour l'instant.")).toBeVisible()

  await save(page)
  await page.goto('/recipes/houmous')
  await add(page, 'Houmous').click()
  await page.goto('/favorites')
  await expect(page.getByRole('main').getByRole('listitem')).toHaveText([/Houmous/, /Pancakes aux noix/])

  await page.getByRole('link', { name: PANCAKES }).click()
  await page.getByRole('link', { name: 'Favoris' }).first().click()
  await expect(page).toHaveURL('/favorites')
})

test('retirer un favori, puis se raviser', async ({ page }) => {
  await save(page)
  await page.goto('/favorites')
  await remove(page, PANCAKES).click()
  await add(page, PANCAKES).click()
  await page.reload()
  await remove(page, PANCAKES).click()
  await expect(add(page, PANCAKES)).toBeVisible()
  await page.reload()
  await expect(page.getByText("Aucun favori pour l'instant.")).toBeVisible()
})

test('une recette supprimée depuis est ignorée', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('favorites', JSON.stringify({ recipes: ['licorne', 'houmous'] })),
  )
  await page.goto('/favorites')
  await expect(page.getByRole('main').getByRole('listitem')).toHaveText([/Houmous/])
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`favoris accessibles, thème ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await save(page)
    await page.goto('/favorites')
    await expect(page.getByRole('link', { name: PANCAKES })).toBeVisible()
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  })
}
