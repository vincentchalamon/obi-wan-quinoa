import { expect, type Page, test } from '@playwright/test'

const countPages = async (page: Page) =>
  (await page.pdf({ preferCSSPageSize: true })).toString('latin1').match(/\/Type \/Page\b(?!s)/g)?.length

const color = (page: Page, property: 'color' | 'backgroundColor') =>
  page.evaluate((name) => getComputedStyle(document.documentElement)[name], property)

test("le bouton ouvre l'aperçu avant impression", async ({ page }) => {
  await page.addInitScript(() => {
    window.print = () => {
      document.title = 'Imprimé'
    }
  })
  await page.goto('/recipes/houmous')
  await page.getByRole('button', { name: 'Enregistrer en PDF' }).click()
  await expect(page).toHaveTitle('Imprimé')
})

test('sur le papier : clair, sans bouton ni minuteur, avec les portions choisies', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('settings', '{"theme":"dark"}'))
  await page.goto('/recipes/poulet-roti-au-citron?servings=3')
  await page.getByRole('button', { name: 'Lancer un minuteur de 1 h 15' }).click()
  await expect(page.getByRole('region', { name: 'Minuteurs' })).toBeVisible()

  await page.emulateMedia({ media: 'print', colorScheme: 'dark' })
  await expect(page.getByRole('button')).toHaveCount(0)
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Minuteurs' })).toBeHidden()
  expect(await color(page, 'backgroundColor')).toBe('rgb(255, 255, 255)')
  await expect(page.getByRole('heading', { level: 1 })).toHaveCSS('color', 'rgb(26, 43, 33)')
  await expect(page.getByText('3 portions', { exact: true }).filter({ visible: true })).toHaveCount(1)
  expect(await countPages(page)).toBe(1)
})

test("sur le papier, la durée d'une étape est en gras, une seule fois", async ({ page }) => {
  await page.goto('/recipes/granola')
  const step = page.getByRole('listitem').filter({ hasText: 'Étaler sur la plaque' })
  const duration = step.getByText('25 min').filter({ visible: true })
  // À l'écran, c'est le bouton du minuteur.
  await expect(duration).toHaveRole('button')
  await page.emulateMedia({ media: 'print' })
  await expect(duration).toHaveCount(1)
  await expect(duration).toHaveCSS('font-weight', '700')
})
