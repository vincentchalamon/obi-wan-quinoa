import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { button, call, dialog, importRecipe, install, refuse, title } from './importing'
import { openMenu } from './navigation'

const steps = (page: Page) => page.getByRole('region', { name: 'Préparation' }).getByRole('listitem')
/** Deux fois sur grand écran, quand l'en-tête apparaît. */
const resume = (page: Page, name: string) =>
  page.getByRole('link', { name }).filter({ visible: true }).first()
const alarms = (page: Page) => page.evaluate(() => Object.values(Reflect.get(window, 'alarms')))

/** La fiche d'une recette importée. */
test.beforeEach(async ({ page }) => {
  await install(page)
  await page.goto('/')
  await importRecipe(page)
  await button(page, 'Enregistrer').click()
  await expect(page.getByText('Mes recettes')).toBeVisible()
})

test("modifier garde le favori, l'adresse et le minuteur", async ({ page }) => {
  const address = page.url()
  await button(page, 'Ajouter Aubergines laquées aux favoris').click()
  await button(page, 'Modifier').click()
  await expect(title(page)).toHaveText('Modifier la recette')
  await page.getByLabel('Titre').fill('Aubergines du dimanche')
  await page.getByLabel('Portions').fill('2')
  await button(page, /Badigeonner/).click()
  await dialog(page).getByRole('textbox').fill('Badigeonner les aubergines et cuire 40 min.')
  await button(page, 'Valider').click()
  await button(page, 'Enregistrer').click()

  await expect(page).toHaveURL(address)
  await expect(title(page)).toHaveText('Aubergines du dimanche')
  await expect(button(page, 'Lancer un minuteur de 40 min')).toBeVisible()
  await expect(button(page, 'Retirer Aubergines du dimanche des favoris')).toBeVisible()
  await page.reload()
  await expect(title(page)).toHaveText('Aubergines du dimanche')
  await expect(page.getByLabel('Ingrédients').getByText('2 portions')).toBeVisible()
  await page.getByRole('link', { name: /Toutes les recettes/ }).click()
  await expect(page).toHaveURL('/')
})

test("quitter ne demande un accord que s'il y a des changements", async ({ page }) => {
  const address = page.url()
  await button(page, 'Modifier').click()
  await button(page, 'Fermer').click()
  await expect(page).toHaveURL(address)

  await button(page, 'Modifier').click()
  await page.getByLabel('Titre').fill('Autre')
  await page.goBack()
  await expect(dialog(page)).toContainText('Abandonner les modifications ?')
  await refuse(page)
  await expect(page.getByLabel('Titre')).toHaveValue('Autre')
  await button(page, 'Fermer').first().click()
  await button(page, 'Abandonner').click()
  await expect(page).toHaveURL(address)
  await expect(title(page)).toHaveText('Aubergines laquées')

  await button(page, 'Modifier').click()
  await expect(title(page)).toHaveText('Modifier la recette')
  await call(page, 'back')
  await expect(page).toHaveURL(address)
})

test('des modifications interrompues attendent leur retour', async ({ page }) => {
  await button(page, 'Modifier').click()
  await page.getByLabel('Titre').fill('Autre')
  await call(page, 'share', 'https://exemple.fr/inconnue')
  await expect(title(page)).toHaveText('La page ne répond pas')
  await page.goBack()
  await expect(page.getByLabel('Titre')).toHaveValue('Autre')

  // Même si Android a fermé l'application.
  await page.goto('/?mine=true')
  await page.getByRole('link', { name: /Aubergines laquées/ }).click()
  await button(page, 'Modifier').click()
  await expect(page.getByText("Ces modifications n'étaient pas encore enregistrées.")).toBeVisible()
  await expect(page.getByLabel('Titre')).toHaveValue('Autre')
  await button(page, 'Fermer').first().click()
  await button(page, 'Abandonner').click()
  await button(page, 'Modifier').click()
  await expect(page.getByLabel('Titre')).toHaveValue('Aubergines laquées')
})

test("un double appui n'enregistre qu'une fois", async ({ page }) => {
  await button(page, 'Lancer un minuteur de 25 min').click()
  const address = page.url()
  await button(page, 'Modifier').click()
  await steps(page).first().getByRole('button').click()
  await button(page, 'Supprimer').click()
  await button(page, 'Enregistrer').evaluate((save: HTMLButtonElement) => {
    save.click()
    save.click()
  })
  await expect(page).toHaveURL(address)
  await expect(resume(page, "Reprendre à l'étape 2")).toBeVisible()
  await expect.poll(() => alarms(page)).toEqual([2])
})

test('une recette en cours suit ses étapes, et son alarme aussi', async ({ page }) => {
  await button(page, 'Lancer un minuteur de 25 min').click()
  await expect(resume(page, "Reprendre à l'étape 3")).toBeVisible()
  await expect.poll(() => alarms(page)).toEqual([3])
  await button(page, 'Modifier').click()
  await steps(page).first().getByRole('button').click()
  await button(page, 'Supprimer').click()
  await button(page, 'Enregistrer').click()
  await expect(resume(page, "Reprendre à l'étape 2")).toBeVisible()
  await expect(button(page, 'Lancer un minuteur de 25 min')).toBeHidden()
  await expect.poll(() => alarms(page)).toEqual([2])

  // Supprimer l'étape du minuteur l'arrête.
  await button(page, 'Modifier').click()
  await steps(page).last().getByRole('button').click()
  await button(page, 'Supprimer').click()
  await button(page, 'Enregistrer').click()
  await expect.poll(() => alarms(page)).toEqual([])
  await expect(resume(page, "Reprendre à l'étape 1")).toBeVisible()
})

test('supprimer se confirme, et ne laisse que les courses', async ({ page }) => {
  const address = page.url()
  await button(page, 'Ajouter Aubergines laquées aux favoris').click()
  await button(page, /Ajouter aux courses/).click()
  await button(page, 'Lancer un minuteur de 25 min').click()
  await button(page, 'Modifier').click()
  await button(page, 'Supprimer la recette').click()
  await refuse(page, 'Garder')
  await expect(title(page)).toHaveText('Modifier la recette')
  await button(page, 'Supprimer la recette').click()
  await dialog(page).getByRole('button', { name: 'Supprimer' }).click()

  await expect(page).toHaveURL('/')
  await expect(page.getByRole('link', { name: /Aubergines laquées/ })).toBeHidden()
  await expect(button(page, 'Mes recettes')).toBeHidden()
  await expect(page.getByLabel('Recettes et minuteurs en cours')).toBeHidden()
  await expect.poll(() => alarms(page)).toEqual([])
  await page.getByRole('link', { name: /Courses/ }).click()
  await expect(page.getByRole('checkbox', { name: /aubergines/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Aubergines laquées/ })).toBeHidden()
  await page.getByRole('link', { name: 'Obi-Wan Quinoa' }).click()
  await openMenu(page)
  await page.getByRole('link', { name: 'Favoris' }).click()
  await expect(page.getByRole('link', { name: /Aubergines laquées/ })).toBeHidden()
  await page.goto(address)
  await expect(title(page)).toHaveText('Page introuvable')
})

test("supprimer ramène à la liste, même si l'application a redémarré", async ({ page }) => {
  await button(page, 'Modifier').click()
  await expect(title(page)).toHaveText('Modifier la recette')
  await page.reload()
  await button(page, 'Supprimer la recette').click()
  await dialog(page).getByRole('button', { name: 'Supprimer' }).click()
  await expect(page).toHaveURL('/')
  await expect(title(page)).toBeVisible()
})

test('une recette du catalogue ne se modifie pas', async ({ page }) => {
  await page.goto('/recipes/houmous')
  await expect(title(page)).toHaveText('Houmous')
  await expect(button(page, 'Modifier')).toBeHidden()
  await page.goto('/recipes/houmous/edit')
  await expect(title(page)).toHaveText('Page introuvable')
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`accessibilité et texte à 200 %, thème ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%'
    })
    await button(page, 'Modifier').click()
    for (const open of [false, true]) {
      if (open) await button(page, 'Supprimer la recette').click()
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow).toBe(0)
    }
  })
}

const photo = (page: Page) => page.getByRole('group', { name: 'Photo' })

async function pickPhoto(
  page: Page,
  name: string,
  file: string | { name: string; mimeType: string; buffer: Buffer },
) {
  const chooser = page.waitForEvent('filechooser')
  await button(page, name).click()
  await (await chooser).setFiles(file)
}

test('la photo se change, se retire et se garde', async ({ page }) => {
  const address = page.url()
  await button(page, 'Modifier').click()
  const before = await photo(page).locator('img').getAttribute('src')
  await pickPhoto(page, 'Choisir une photo', 'e2e/recipes/cookies.webp')
  await expect(photo(page).locator('img')).not.toHaveAttribute('src', before as string)

  // Interrompue, elle attend son retour.
  await page.reload()
  await expect(page.getByText("Ces modifications n'étaient pas encore enregistrées.")).toBeVisible()
  await button(page, 'Enregistrer').click()
  await expect(page).toHaveURL(address)

  await button(page, 'Modifier').click()
  await button(page, 'Retirer la photo').click()
  await expect(photo(page).locator('img')).toHaveCount(0)
  await expect(button(page, 'Prendre une photo')).toBeFocused()
  await button(page, 'Fermer').first().click()
  await expect(dialog(page)).toContainText('Abandonner les modifications ?')
  await refuse(page)
  await button(page, 'Enregistrer').click()
  await expect(page.getByRole('main').locator('img')).toHaveCount(0)

  await button(page, 'Modifier').click()
  await pickPhoto(page, 'Prendre une photo', 'e2e/recipes/cookies.webp')
  await expect(photo(page).locator('img')).toBeVisible()
  await button(page, 'Enregistrer').click()
  await expect(page).toHaveURL(address)
  await expect(title(page)).toHaveText('Aubergines laquées')
  await page.reload()
  await expect(page.getByRole('main').locator('img').first()).toBeVisible()
})

/** La réduction attend `finishPhoto()`, comme sur un téléphone lent. */
const slowPhotos = (page: Page) =>
  page.evaluate(() => {
    const read = window.createImageBitmap.bind(window)
    window.createImageBitmap = async (image: ImageBitmapSource) => {
      await new Promise((resolve) => Object.assign(window, { finishPhoto: resolve }))
      return read(image)
    }
  })
const finishPhoto = (page: Page) => page.evaluate(() => Reflect.get(window, 'finishPhoto')())

test('enregistrer trop tôt attend la photo', async ({ page }) => {
  const address = page.url()
  await button(page, 'Modifier').click()
  await button(page, 'Retirer la photo').click()
  await slowPhotos(page)
  await pickPhoto(page, 'Choisir une photo', 'e2e/recipes/cookies.webp')
  await button(page, 'Enregistrer').click()
  await expect(button(page, 'Enregistrer')).toHaveAttribute('aria-busy', 'true')
  await finishPhoto(page)
  await expect(page).toHaveURL(address)
  await expect(page.getByRole('main').locator('img').first()).toBeVisible()
})

test("enregistrer trop tôt s'arrête si la photo ne s'ouvre pas", async ({ page }) => {
  await button(page, 'Modifier').click()
  await slowPhotos(page)
  await pickPhoto(page, 'Choisir une photo', {
    name: 'a.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from('non'),
  })
  await button(page, 'Enregistrer').click()
  await finishPhoto(page)
  await expect(page.getByRole('alert').filter({ hasText: "Cette photo ne s'ouvre pas." })).toBeVisible()
  await expect(button(page, 'Enregistrer')).toHaveAttribute('aria-busy', 'false')
  await expect(title(page)).toHaveText('Modifier la recette')
})

test("un fichier qui n'est pas une image se dit, et la photo reste", async ({ page }) => {
  await button(page, 'Modifier').click()
  await pickPhoto(page, 'Choisir une photo', {
    name: 'a.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from('non'),
  })
  await expect(page.getByRole('alert').filter({ hasText: "Cette photo ne s'ouvre pas." })).toBeVisible()
  await expect(photo(page).locator('img')).toBeVisible()
})
