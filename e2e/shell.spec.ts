import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { openMenu } from './navigation'

test('la navigation mène à chaque page', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('On cuisine quoi ?')
  for (const name of ['Favoris', 'Courses', 'Réglages']) {
    const link = page.getByRole('navigation').getByRole('link', { name })
    await openMenu(page)
    await link.click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name)
    await expect(page.getByRole('dialog')).toBeHidden()
    await openMenu(page)
    await expect(link).toHaveAttribute('aria-current', 'page')
    await page.keyboard.press('Escape')
  }
})

test('le menu se ferme par son bouton, et rend le focus', async ({ page }) => {
  await page.goto('/')
  await openMenu(page)
  const close = page.getByRole('button', { name: 'Fermer le menu' })
  test.skip(!(await close.isVisible()), 'pas de menu sur grand écran')
  await close.click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeFocused()
})

test("rien n'est posé sous les boutons du téléphone", async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('main').getByRole('listitem').first()).toBeVisible()
  const covered = await page.evaluate(() => {
    document.documentElement.style.setProperty('--safe-bottom', '48px')
    window.scrollTo(0, 400)
    return !document.elementFromPoint(window.innerWidth / 2, window.innerHeight - 24)?.closest('main')
  })
  expect(covered).toBe(true)
})

test('une adresse inconnue propose de revenir aux recettes', async ({ page }) => {
  await page.goto('/nulle-part')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page introuvable')
  await page.getByRole('link', { name: 'Voir les recettes' }).click()
  await expect(page).toHaveURL('/')
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`accessibilité, thème ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    for (const path of ['/', '/favorites', '/shopping', '/settings', '/nulle-part']) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(violations, path).toEqual([])
    }
    await page.goto('/')
    await openMenu(page)
    expect((await new AxeBuilder({ page }).analyze()).violations, 'menu').toEqual([])
  })
}
