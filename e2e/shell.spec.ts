import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { openMenu, settle } from './navigation'

test('la navigation mène à chaque page', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('On cuisine quoi ?')
  for (const name of ['Favoris', 'Courses', 'Réglages']) {
    const link = page.getByRole('navigation').getByRole('link', { name })
    await openMenu(page)
    await link.click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name)
    await expect(page.getByRole('dialog')).toBeHidden()
    // Sur grand écran, les liens restent là. Sur téléphone, une flèche ramène à la liste.
    const back = page.getByRole('link', { name: 'Retour, Obi-Wan Quinoa' })
    if ((page.viewportSize()?.width ?? 0) < 768) {
      await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeHidden()
      await back.click()
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('On cuisine quoi ?')
    } else await expect(link).toHaveAttribute('aria-current', 'page')
  }
})

test("la flèche ramène à l'écran précédent, là où on l'avait laissé", async ({ page }) => {
  await page.goto('/?diet=VEGETARIAN')
  const menu = page.getByRole('button', { name: 'Menu', exact: true })
  await expect(page.getByRole('main').getByRole('listitem').first()).toBeVisible()
  test.skip(!(await menu.isVisible()), 'sur écran large, les liens sont en haut de la page')
  const back = page.getByRole('link', { name: 'Retour, Obi-Wan Quinoa' })
  const top = () => page.evaluate(() => window.scrollY)
  await page.evaluate(() => window.scrollTo(0, 500))
  await expect.poll(top).toBe(500)
  // Le menu passe dans la barre de recherche, qui reste en haut.
  await expect(menu).toBeInViewport({ ratio: 1 })
  // Un vrai toucher : `click()` ferait d'abord défiler la page.
  const box = await menu.boundingBox()
  await page.touchscreen.tap((box?.x ?? 0) + 22, (box?.y ?? 0) + 22)
  await page.getByRole('link', { name: 'Réglages' }).click()
  await back.click()
  await expect(page).toHaveURL('/?diet=VEGETARIAN')
  await expect.poll(top).toBe(500)

  await page.goto('/recipes/houmous')
  await page.getByRole('button', { name: 'Ajouter aux courses' }).click()
  await page.getByRole('link', { name: 'Voir la liste de courses' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Courses')
  await back.click()
  await expect(page).toHaveURL('/recipes/houmous')

  // Page ouverte directement : la liste.
  await page.goto('/settings')
  await back.click()
  await expect(page).toHaveURL('/')
})

test('la croix prend la place exacte du menu, et le nom ne bouge pas', async ({ page }) => {
  await page.goto('/')
  const menu = page.getByRole('button', { name: 'Menu', exact: true })
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  test.skip(!(await menu.isVisible()), 'pas de menu sur grand écran')
  const name = (selector: string) =>
    page.locator(selector).evaluate((element) => {
      const text = document.createRange()
      text.selectNodeContents(element)
      const { x, y, width } = text.getBoundingClientRect()
      return { x, y, width }
    })
  const before = [await menu.boundingBox(), await name('header a[href="/"].text-sun')]
  await menu.click()
  await settle(page)
  const close = page.getByRole('button', { name: 'Fermer le menu' })
  expect([await close.boundingBox(), await name('dialog[open] p')]).toEqual(before)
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
    await settle(page)
    expect((await new AxeBuilder({ page }).analyze()).violations, 'menu').toEqual([])
  })
}
