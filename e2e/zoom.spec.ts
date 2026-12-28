import { expect, type Page, test } from '@playwright/test'
import { settle } from './navigation'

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

  await page.goto('/shopping')
  await page.getByRole('button', { name: 'Ajouter des articles' }).click()
  expect(await overflow(page), 'ajout').toBeLessThanOrEqual(0)

  await page.goto('/?maxDuration=120&maxCalories=1000')
  await page.getByRole('button', { name: 'Filtres' }).click()
  await settle(page)
  expect(await overflow(page), 'filtres').toBeLessThanOrEqual(0)
  // Tous les crans des échelles restent à l'écran.
  for (const name of ['2 h', '1000']) {
    const box = await page.getByRole('radio', { name, exact: true }).boundingBox()
    expect(box?.x).toBeGreaterThanOrEqual(0)
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0)
  }
})

test('pincer ne zoome pas, et les champs font au moins 16 px', async ({ page }) => {
  const client = await page.context().newCDPSession(page)
  for (const path of ['/', '/recipes/houmous', '/recipes/houmous/cook', '/shopping']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    // Deux vrais points de contact : le pincement tout fait de Chromium ne tient pas compte de la page.
    for (const gap of [30, 60, 90, 120]) {
      await client.send('Input.dispatchTouchEvent', {
        type: gap === 30 ? 'touchStart' : 'touchMove',
        touchPoints: [
          { x: 180 - gap, y: 300, id: 0 },
          { x: 180 + gap, y: 300, id: 1 },
        ],
      })
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    expect(await page.evaluate(() => window.visualViewport?.scale), path).toBe(1)
    // iOS zoome sur un champ dont le texte fait moins de 16 px.
    for (const field of await page
      .locator('input:not([type=radio], [type=checkbox]), textarea, select')
      .all()) {
      const size = await field.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize))
      expect(size, path).toBeGreaterThanOrEqual(16)
    }
  }
})
