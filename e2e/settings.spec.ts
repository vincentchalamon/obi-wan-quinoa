import { expect, type Page, test } from '@playwright/test'

const background = (page: Page) =>
  page.locator('#root').evaluate((root) => getComputedStyle(root).backgroundColor)

test("les unités US s'appliquent aux fiches et sont gardées", async ({ page }) => {
  await page.goto('/settings')
  await expect(page.getByRole('radio', { name: 'Métrique' })).toBeChecked()
  await page.getByRole('radio', { name: 'US' }).check()
  await page.goto('/recipes/cake-a-la-banane')
  await expect(page.getByText('Four : 350 °F')).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'farine de blé' })).toContainText('7 oz')
  await expect(page.getByText('Verser dans le moule et enfourner à 350 °F.')).toBeVisible()
  await expect(page.getByText('finir la cuisson à 400 °F.')).toBeVisible()
  await page.goto('/recipes/cake-a-la-banane/cook')
  await page.getByRole('button', { name: 'Étape 1 sur 5' }).click()
  await expect(page.getByRole('button', { name: 'enfourner à 350 °F' })).toBeVisible()
  await page.goto('/settings')
  await expect(page.getByRole('radio', { name: 'US' })).toBeChecked()
})

test('le moteur choisi sert à la recherche sur Internet', async ({ page }) => {
  const link = page.getByRole('link', { name: 'Chercher sur Internet' })
  await page.goto('/?q=licorne')
  await expect(link).toHaveAttribute('href', /^https:\/\/www\.google\.com\//)
  await page.goto('/settings')
  await expect(page.getByRole('radio', { name: 'Google' })).toBeChecked()
  await page.getByRole('radio', { name: 'DuckDuckGo' }).check()
  await expect(page.getByText('ne montre pas de photo')).toBeVisible()
  await page.goto('/?q=licorne')
  await expect(link).toHaveAttribute('href', /^https:\/\/duckduckgo\.com\//)
})

test("des réglages d'avant le choix du moteur gardent Google", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('settings', '{"units":"us"}'))
  await page.goto('/settings')
  await expect(page.getByRole('radio', { name: 'US' })).toBeChecked()
  await expect(page.getByRole('radio', { name: 'Google' })).toBeChecked()
})

test("le thème choisi remplace celui de l'appareil", async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/settings')
  expect(await background(page)).toBe('rgb(252, 253, 250)')
  await page.getByRole('radio', { name: 'Sombre' }).check()
  expect(await background(page)).toBe('rgb(18, 27, 22)')
  await page.getByRole('radio', { name: 'Auto' }).check()
  expect(await background(page)).toBe('rgb(252, 253, 250)')
})

test("pas d'éclair blanc : le thème est posé sans attendre l'application", async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/settings')
  await page.getByRole('radio', { name: 'Sombre' }).check()
  await page.route('**/assets/*.js', (route) => route.abort())
  await page.reload()
  expect(await background(page)).toBe('rgb(18, 27, 22)')
})

test('la version installée et la licence sont affichées en bas des réglages', async ({ page }) => {
  await page.goto('/settings')
  await expect(page.getByText('Version 1.2.3-beta.4')).toBeVisible()
  const link = (name: string) => page.getByRole('link', { name })
  const repository = 'https://github.com/vincentchalamon/obi-wan-quinoa'
  await expect(link('licence AGPL-3.0')).toHaveAttribute('href', `${repository}/blob/main/LICENSE`)
  await expect(link('Recettes : CC BY-SA 4.0')).toHaveAttribute('href', /creativecommons\.org.*by-sa\/4\.0/)
  await expect(link('Code source')).toHaveAttribute('href', repository)
})
