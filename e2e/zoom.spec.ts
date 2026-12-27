import { expect, type Page, test } from '@playwright/test'

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.screen.width)

/** Réglage de taille de police d'Android. */
test('police à 200 % : rien ne dépasse en largeur', async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      document.documentElement.style.fontSize = '200%'
    })
  })
  await page.goto('/recipes/houmous/cook')
  await page.getByRole('button', { name: 'Suivante' }).click()
  await page.goto('/recipes/risotto-aux-champignons?servings=50')
  await page.getByRole('button', { name: 'Ajouter aux courses' }).click()
  for (const path of [
    '/?type=SIDE_DISH&diet=LOW_FAT&without=NUTS&maxDuration=90&rest=excluded&maxCalories=300',
    '/recipes/risotto-aux-champignons?servings=50',
    '/recipes/risotto-aux-champignons/cook',
    '/shopping',
    '/settings',
    '/nulle-part',
  ]) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    expect(await overflow(page), path).toBeLessThanOrEqual(0)
  }

  await page.goto('/?maxDuration=120&maxCalories=1000')
  await page.getByRole('button', { name: 'Filtres' }).click()
  expect(await overflow(page), 'filtres').toBeLessThanOrEqual(0)
  // Les échelles, elles, défilent : elles s'ouvrent sur le cran choisi.
  for (const name of ['2 h', '1000']) {
    const box = await page.getByRole('radio', { name, exact: true }).boundingBox()
    expect(box?.x).toBeGreaterThanOrEqual(0)
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0)
  }
})
