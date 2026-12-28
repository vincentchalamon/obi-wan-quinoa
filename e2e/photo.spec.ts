import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { button, chooseFiles, dialog, install, photograph, print, title } from './importing'

test.beforeEach(async ({ page }) => {
  // La lecture prend quelques secondes.
  test.slow()
  await install(page)
  await page.goto('/')
})

const COOKIES = `
  <h1 style="font-size: 52px; font-weight: normal; margin: 0 0 24px">Sablés au sésame</h1>
  <div style="display: grid; grid-template-columns: 250px 1fr; gap: 40px">
    <div>
      POUR 6 PERSONNES<br>CUISSON : 12 min<br><br>
      • 120 g de beurre<br>• 90 g de sésame<br>doré<br>• 2 œufs<br>• 250 g de farine
    </div>
    <div>
      <p style="margin-top: 0">Mélangez la farine avec le beurre froid, puis versez les œufs battus.</p>
      <p>Étalez la pâte et parsemez-la de sésame.</p>
      <p>Faites cuire 12 minutes à 170 °C.</p>
    </div>
  </div>`

const reading = { timeout: 30_000 }

test('une page de livre se relit à côté de sa photo', async ({ page }) => {
  await chooseFiles(page, [await photograph(page, COOKIES)])
  await expect(title(page)).toHaveText('Lecture de la recette')
  await expect(title(page)).toHaveText('Relire la recette', reading)
  await expect(page.getByLabel('Titre')).toHaveValue('Sablés au sésame')
  await expect(page.getByLabel('Portions')).toHaveValue('6')
  await expect(page.getByRole('region', { name: 'Ingrédients' }).getByRole('listitem')).toHaveCount(4)
  await expect(page.getByRole('region', { name: 'Préparation' }).getByRole('listitem')).toHaveCount(3)

  await button(page, /90 g.*sésame doré/).click()
  await expect(dialog(page).getByRole('img', { name: 'Extrait de la photo' })).toBeVisible()
  await dialog(page).getByRole('textbox').fill('80 g de sésame')
  await button(page, 'Valider').click()
  // L'extrait reste après une correction.
  await button(page, /80 g.*sésame/).click()
  await expect(dialog(page).getByRole('img', { name: 'Extrait de la photo' })).toBeVisible()
  await button(page, 'Fermer').click()
  await expect(page.locator('dialog')).toHaveCount(0)

  // Rouverte, la relecture garde la photo.
  await page.waitForTimeout(500)
  await page.reload()
  await page.getByText('Voir la photo').click()
  await expect(page.getByRole('img', { name: 'Page 1' })).toBeVisible()

  await button(page, 'Enregistrer').click()
  await expect(title(page)).toHaveText('Sablés au sésame')
  await expect(page.getByText('Ma recette')).toBeVisible()
})

test('une page photographiée couchée est redressée', async ({ page }) => {
  await chooseFiles(page, [await photograph(page, COOKIES, 90)])
  await expect(page.getByLabel('Titre')).toHaveValue('Sablés au sésame', reading)
  await expect(button(page, /250 g.*farine/)).toBeVisible()
})

test('une photo sans recette le dit, et propose de recommencer', async ({ page }) => {
  await chooseFiles(page, [await photograph(page, '')])
  await expect(title(page)).toHaveText('Impossible de déchiffrer cette recette', reading)
  await expect(button(page, 'Prendre une photo')).toBeVisible()
})

test('une photo lue en partie se complète', async ({ page }) => {
  const list = '<h1>Sablés au sésame</h1>120 g de beurre<br>90 g de sésame<br>2 œufs'
  await chooseFiles(page, [await photograph(page, list)])
  await expect(title(page)).toHaveText('Relire la recette', reading)
  await expect(page.getByText("La photo n'a été lue qu'en partie.")).toBeVisible()
  await expect(page.getByRole('region', { name: 'Ingrédients' }).getByRole('listitem')).toHaveCount(3)
  await expect(button(page, 'Ajouter une étape')).toBeVisible()
})

test('un PDF avec des photos est refusé, sans rien ignorer en silence', async ({ page }) => {
  const pdf = { name: 'recette.pdf', mimeType: 'application/pdf', buffer: await print(page, COOKIES) }
  await chooseFiles(page, [await photograph(page, COOKIES), pdf])
  await expect(title(page)).toHaveText('Trop de fichiers à la fois')
  await expect(button(page, 'Choisir une photo ou un PDF')).toBeVisible()
})

test('annuler arrête la lecture', async ({ page }) => {
  await chooseFiles(page, [await photograph(page, COOKIES)])
  await button(page, 'Annuler').click()
  await expect(page).toHaveURL('/')
  await expect.poll(() => page.workers().length).toBe(0)
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`accessibilité et texte à 200 %, thème ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%'
    })
    const check = async (step: string) => {
      expect((await new AxeBuilder({ page }).analyze()).violations, step).toEqual([])
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflow, step).toBe(0)
    }
    await chooseFiles(page, [await photograph(page, COOKIES)])
    await expect(title(page)).toHaveText('Relire la recette', reading)
    await page.getByText('Voir la photo').click()
    await check('relecture')
    await button(page, /90 g.*sésame/).click()
    await check('ingrédient')
  })
}
