import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { openMenu } from '../navigation'

/** L'application web installable, sur le même sous-chemin que GitHub Pages. */

const title = (page: Page) => page.getByRole('heading', { level: 1 })
const isLoaded = (image: Element) => (image as HTMLImageElement).naturalWidth > 0

async function launchTimer(page: Page) {
  await page.goto('recipes/pancakes-aux-noix/cook')
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Suivante', exact: true }).click()
  await page.getByRole('button', { name: 'Lancer un minuteur de 15 min' }).click()
}

test('tout fonctionne sans connexion, même une recette jamais ouverte', async ({ page, context }) => {
  await page.goto('')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await context.setOffline(true)
  await page.reload()
  await expect(title(page)).toHaveText('On cuisine quoi ?')
  await expect.poll(() => page.locator('main img').first().evaluate(isLoaded)).toBe(true)

  await page.goto('recipes/houmous')
  await expect(title(page)).toHaveText('Houmous')
  await page.getByRole('link', { name: 'Mode cuisine' }).click()
  await expect(page).toHaveURL(/\/obi-wan-quinoa\/recipes\/houmous\/cook$/)
})

test('toucher "Recettes" sur la liste garde les filtres', async ({ page }) => {
  await page.goto('?q=houmous')
  await openMenu(page)
  await page.getByRole('link', { name: 'Recettes', exact: true }).click()
  await expect(page).toHaveURL(/q=houmous$/)
})

test("pas d'import par lien : un navigateur interdit de lire un autre site", async ({ page }) => {
  await page.goto('?q=introuvable')
  await expect(page.getByRole('button', { name: 'Effacer les filtres' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Importer une recette' })).toBeHidden()
})

test("l'application est installable", async ({ page, request, baseURL }) => {
  await page.goto('')
  const href = await page.locator('link[rel=manifest]').getAttribute('href')
  const url = new URL(href ?? '', baseURL)
  const manifest = await (await request.get(url.href)).json()
  expect(new URL(manifest.start_url, url).href).toBe(baseURL)
  // iOS ne sait pas afficher un SVG sur l'écran d'accueil.
  for (const { src } of manifest.icons) {
    const icon = await request.get(new URL(src, url).href)
    expect(icon.headers()['content-type'], src).toBe('image/png')
  }
})

test("l'icône de l'iPhone se trouve depuis n'importe quelle page", async ({ page, request, baseURL }) => {
  await page.goto('recipes/houmous/cook')
  const href = await page.locator('link[rel=apple-touch-icon]').getAttribute('href')
  const icon = await request.get(new URL(href ?? '', baseURL).href)
  expect(icon.headers()['content-type']).toBe('image/png')
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`la barre d'état de l'iPhone prolonge le bandeau, thème ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await page.goto('')
    const background = (selector: string) =>
      page.locator(selector).evaluate((element) => getComputedStyle(element).backgroundColor)
    await expect(title(page)).toBeVisible()
    expect(await background('html')).toBe(await background('header'))
    expect(await background('body')).toBe('rgba(0, 0, 0, 0)')
  })
}

test('les données de la version 1 sont effacées, pas celles des autres sites', async ({ page }) => {
  await page.goto('manifest.webmanifest')
  await page.evaluate(async () => {
    localStorage.setItem('owq.menu', '{}')
    localStorage.setItem('autre', '1')
    await caches.open('menu-v23')
    await caches.open('autre')
  })
  await page.goto('')
  await expect
    .poll(() => page.evaluate(() => caches.keys()))
    .toEqual(['autre', expect.stringMatching(/^quinoa-/)])
  const keys = await page.evaluate(() => Object.keys(localStorage))
  expect(keys).toContain('autre')
  expect(keys).not.toContain('owq.menu')
})

test("au premier minuteur, le rappel s'affiche jusqu'à ce qu'il soit lu", async ({ page }) => {
  await launchTimer(page)
  const hint = page.getByText("gardez l'application ouverte")
  await expect(hint).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.getByRole('button', { name: 'Compris' }).click()
  await expect(hint).toBeHidden()
  await page.goto('settings')
  await expect(page.getByRole('button', { name: 'Pancakes aux noix' })).toBeVisible()
  await expect(hint).toBeHidden()
})

for (const { device, userAgent, shown, hidden } of [
  {
    device: 'Android',
    userAgent: 'Mozilla/5.0 (Linux; Android 16)',
    shown: 'Application Android',
    hidden: "Installer sur l'iPhone",
  },
  {
    device: 'iPhone',
    userAgent: 'Mozilla/5.0 (iPhone)',
    shown: "Installer sur l'iPhone",
    hidden: 'Application Android',
  },
]) {
  test.describe(device, () => {
    test.use({ userAgent })

    for (const colorScheme of ['light', 'dark'] as const) {
      test(`les réglages proposent la bonne installation, thème ${colorScheme}`, async ({ page }) => {
        await page.emulateMedia({ colorScheme })
        await page.goto('settings')
        await expect(page.getByRole('heading', { name: shown })).toBeVisible()
        await expect(page.getByRole('heading', { name: hidden })).toBeHidden()
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
      })
    }
  })
}
