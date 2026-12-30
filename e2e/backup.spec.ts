import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { button, dialog, importRecipe, install, title } from './importing'

const HOUR = 3_600_000

test.beforeEach(async ({ page }) => {
  await install(page)
  await page.goto('/')
})

/** Le fichier écrit par le faux Android. */
const written = (page: Page) => page.evaluate(() => (Reflect.get(window, 'files') as string[]).at(-1) ?? '')

async function save(page: Page): Promise<Buffer> {
  await page.goto('/settings')
  await button(page, 'Sauvegarder').click()
  await expect(page.getByText(/^Dernière sauvegarde : /)).toBeVisible()
  return Buffer.from(await written(page), 'base64')
}

async function restore(page: Page, buffer: Buffer, name = 'obi-wan-quinoa-2026-12-29.zip') {
  await page.goto('/settings')
  await page.getByLabel('Fichier de sauvegarde').setInputFiles({ name, mimeType: 'application/zip', buffer })
}

const wipe = (page: Page) =>
  page.evaluate(async () => {
    localStorage.clear()
    await new Promise((resolve) => {
      const opening = indexedDB.open('quinoa')
      opening.onsuccess = () => {
        const clearing = opening.result.transaction('recipes', 'readwrite')
        clearing.objectStore('recipes').clear()
        clearing.oncomplete = () => {
          opening.result.close()
          resolve(undefined)
        }
      }
    })
  })

async function saveRecipe(page: Page) {
  await importRecipe(page)
  await button(page, 'Enregistrer').click()
  await expect(page.getByText('Mes recettes')).toBeVisible()
}

test('tout revient après une réinstallation', async ({ page }) => {
  await saveRecipe(page)
  await button(page, 'Ajouter Aubergines laquées aux favoris').click()
  await page.goto('/settings')
  await page.getByRole('radio', { name: 'US' }).check()
  await page.getByRole('radio', { name: 'DuckDuckGo' }).check()
  await page.getByRole('radio', { name: 'Sombre' }).check()
  const file = await save(page)

  await wipe(page)
  await restore(page, file)
  const sheet = dialog(page)
  await expect(sheet.getByText('1 recette à ajouter')).toBeVisible()
  await expect(sheet.getByText('1 favori à ajouter')).toBeVisible()
  await expect(sheet.getByRole('listitem')).toHaveText(['Aubergines laquées'])
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await sheet.getByRole('button', { name: 'Restaurer' }).click()

  const confirmation = page.getByRole('status').filter({ hasText: '1 recette restaurée, avec 1 favori.' })
  await expect(confirmation).toBeInViewport({ ratio: 1 })
  await expect(page).toHaveURL('/settings')
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await confirmation.getByRole('link', { name: 'Voir mes recettes' }).click()
  await expect(page).toHaveURL('/?mine=true')
  await page.getByRole('link', { name: /Aubergines laquées/ }).click()
  await expect(button(page, 'Retirer Aubergines laquées des favoris')).toBeVisible()
  const photo = page.locator('main img, header img').first()
  await expect.poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
  await page.goto('/settings')
  await expect(page.getByRole('radio', { name: 'US' })).toBeChecked()
  await expect(page.getByRole('radio', { name: 'DuckDuckGo' })).toBeChecked()
  await expect(page.getByRole('radio', { name: 'Sombre' })).toBeChecked()

  await restore(page, file)
  await expect(dialog(page).getByText('Aucune recette à ajouter, 1 déjà là')).toBeVisible()
  await expect(dialog(page).getByRole('button', { name: 'Restaurer' })).toBeHidden()
})

test('des favoris seuls reviennent aussi', async ({ page }) => {
  await saveRecipe(page)
  await button(page, 'Ajouter Aubergines laquées aux favoris').click()
  const file = await save(page)
  await page.evaluate(() => localStorage.clear())
  await restore(page, file)
  await dialog(page).getByRole('button', { name: 'Restaurer' }).click()
  await expect(page.getByText('1 favori restauré.')).toBeInViewport()
  await expect(page.getByRole('link', { name: 'Voir mes recettes' })).toBeHidden()
})

test('le bandeau attend, se repousse, et disparaît une fois la sauvegarde faite', async ({ page }) => {
  await page.clock.install()
  await page.reload()
  await saveRecipe(page)
  const banner = page.getByRole('region', { name: 'Sauvegarde' })
  await page.goto('/')
  await expect(title(page)).toBeVisible()
  await expect(banner).toBeHidden()

  await page.clock.fastForward(12 * HOUR)
  await page.goto('/')
  await expect(banner).toContainText('Vos recettes ne sont pas sauvegardées.')
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await banner.getByRole('button', { name: 'Plus tard' }).click()
  await expect(banner).toBeHidden()
  await expect(title(page)).toBeFocused()

  await page.clock.fastForward(7 * 24 * HOUR)
  await page.goto('/')
  await banner.getByRole('link', { name: 'Sauvegarder' }).click()
  await expect(page).toHaveURL('/settings#backup')
  await expect(button(page, 'Restaurer')).toBeInViewport()
  await button(page, 'Sauvegarder').click()
  await expect(page.getByText(/^Dernière sauvegarde : /)).toBeVisible()
  await page.goBack()
  await expect(title(page)).toHaveText('On cuisine quoi ?')
  await expect(banner).toBeHidden()
  expect((await written(page)).length).toBeGreaterThan(0)
  await page.clock.fastForward(30 * 24 * HOUR)
  await page.goto('/')
  await expect(title(page)).toBeVisible()
  await expect(banner).toBeHidden()
})

test("renoncer au fichier, ou échouer, n'est pas une sauvegarde", async ({ page }) => {
  await page.goto('/settings')
  await page.evaluate(() => Reflect.set(window, 'backupAnswer', 'CANCEL'))
  await button(page, 'Sauvegarder').click()
  await expect(page.getByText('Aucune sauvegarde pour le moment.')).toBeVisible()
  await page.evaluate(() => Reflect.set(window, 'backupAnswer', 'FAIL'))
  await button(page, 'Sauvegarder').click()
  await expect(page.getByRole('alert')).toContainText('La sauvegarde a échoué.')
  await expect(page.getByText('Aucune sauvegarde pour le moment.')).toBeVisible()
})

test('un autre fichier est refusé', async ({ page }) => {
  await restore(page, readFileSync('e2e/recipes/crepes.webp'), 'crepes.zip')
  await expect(dialog(page).getByRole('alert')).toContainText("n'est pas une sauvegarde")
  await expect(dialog(page).getByRole('button', { name: 'Restaurer' })).toBeHidden()
})

for (const theme of ['light', 'dark'] as const) {
  test(`réglages accessibles et police à 200 %, thème ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme })
    await page.goto('/settings')
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    await page.evaluate(() => document.documentElement.style.setProperty('font-size', '200%'))
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow).toBe(0)
  })
}
