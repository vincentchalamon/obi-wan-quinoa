import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { abandon, button, choosePdf, dialog, importRecipe, install, print, refuse, title } from './importing'

test.beforeEach(async ({ page }) => {
  await install(page)
  await page.goto('/')
})

const CREPES = `
  <h1>Crêpes au sarrasin</h1>
  <p>Pour 3 personnes</p>
  <h2>Ingrédients</h2>
  <ul><li>250 g de farine de sarrasin</li><li>50 cl d'eau</li><li>1 œuf</li><li>1 pincée de sel</li></ul>
  <h2>Préparation</h2>
  <ol>
    <li>Mélanger la farine, le sel et l'eau, puis ajouter l'œuf.</li>
    <li>Laisser reposer la pâte. (1h)</li>
    <li>Cuire chaque crêpe 2 min par face.</li>
  </ol>
  <h2>Bon à savoir</h2>
  <p>Beurrer la poêle avant chaque crêpe.</p>`

/** Ce que l'appareil garde, sauf ce qui change à chaque import. */
const readStored = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<object[]>((resolve) => {
        const opening = indexedDB.open('quinoa')
        opening.onsuccess = () => {
          const request = opening.result.transaction('recipes').objectStore('recipes').getAll()
          request.onsuccess = () =>
            resolve(
              request.result.map((recipe: object) => ({
                ...recipe,
                ...{ id: '', addedAt: 0, photo: undefined, source: undefined },
              })),
            )
        }
      }),
  )

test("une recette importée, imprimée puis choisie, revient à l'identique", async ({ page }) => {
  await importRecipe(page)
  await button(page, 'Corriger').click()
  const long = "Le lendemain, elles se réchauffent dix minutes à 160 °C, sous une feuille d'aluminium,"
  await page.getByLabel('Conseils').fill(`${long} ${long.toLowerCase()} et au four.\nSe congèlent bien.`)
  await button(page, 'Enregistrer').click()
  await expect(page.getByText('Mes recettes')).toBeVisible()
  await expect(page.getByText('Se congèlent bien.')).toBeVisible()
  const pdf = await page.pdf({ format: 'A4' })
  await page.goto('/')
  await choosePdf(page, pdf)
  await expect(title(page)).toHaveText('Relire la recette')
  await button(page, 'Enregistrer').click()
  await expect(page.getByText('Mes recettes')).toBeVisible()
  const [first, second, ...others] = await readStored(page)
  expect(others).toEqual([])
  expect(second).toEqual(first)
})

test('un document se relit avant sa fiche, avec les lignes laissées de côté', async ({ page }) => {
  await choosePdf(page, await print(page, CREPES))
  await expect(title(page)).toHaveText('Relire la recette')
  await expect(page.getByLabel('Titre')).toHaveValue('Crêpes au sarrasin')
  await expect(page.getByLabel('Portions')).toHaveValue('3')
  await expect(button(page, /500 ml.*eau/)).toBeVisible()
  await expect(button(page, /^Laisser reposer la pâte \(1 h\)\. Minuteur : 1 h$/)).toBeVisible()

  await page.getByText(/Lignes laissées de côté/).click()
  await button(page, 'Beurrer la poêle avant chaque crêpe.').click()
  await expect(page.getByRole('status')).toHaveText('Remise à la fin de la préparation.')
  await expect(page.getByRole('region', { name: 'Préparation' }).getByRole('listitem')).toHaveCount(4)

  // Rouverte, la recette reste à relire.
  await page.waitForTimeout(500)
  await page.reload()
  await expect(title(page)).toHaveText('Relire la recette')
  await button(page, 'Enregistrer').click()
  await expect(title(page)).toHaveText('Crêpes au sarrasin')
  await expect(page.getByText('Beurrer la poêle avant chaque crêpe.')).toBeVisible()
})

test("un document de deux recettes demande laquelle, et l'abandon ramène à la liste", async ({ page }) => {
  const second = CREPES.replace('Crêpes au sarrasin', 'Galettes au miel').replace(
    "50 cl d'eau",
    '3 c. à soupe de miel',
  )
  await choosePdf(page, await print(page, `${CREPES}<div style="break-before: page">${second}</div>`))
  await expect(title(page)).toHaveText('Quelle recette ajouter ?')
  await button(page, /Galettes au miel/).click()
  await expect(page.getByLabel('Titre')).toHaveValue('Galettes au miel')
  await expect(button(page, /miel/)).toBeVisible()
  await abandon(page)
  await expect(page).toHaveURL('/')
})

test('abandonner un document demande un accord, par la croix comme par le retour', async ({ page }) => {
  await choosePdf(page, await print(page, CREPES))
  await page.getByLabel('Titre').fill('Galettes')
  for (const leave of [() => button(page, "Abandonner l'import").click(), () => page.goBack()]) {
    await leave()
    await expect(dialog(page)).toContainText("Abandonner l'import ?")
    await refuse(page)
    await expect(page.getByLabel('Titre')).toHaveValue('Galettes')
  }
  await abandon(page)
  await expect(page).toHaveURL('/')
  await expect(title(page)).toHaveText('On cuisine quoi ?')
  await expect(page.getByText('Import à terminer')).toHaveCount(0)
})

const DRAWING = '<svg width="300" height="300"><circle cx="150" cy="150" r="99" /></svg>'

for (const { name, html, message } of [
  {
    name: 'un document sans recette',
    html: '<h1>Facture</h1><p>Total : 12 euros</p>',
    message: 'déchiffrer',
  },
  { name: 'des images de pages', html: DRAWING, message: 'Aucun texte dans ce PDF' },
  { name: "un fichier qui n'est pas un PDF", html: undefined, message: "Impossible d'ouvrir ce fichier" },
]) {
  test(`${name} le dit, et propose un autre fichier`, async ({ page }) => {
    await choosePdf(page, html ? await print(page, html) : Buffer.from('bonjour'))
    await expect(title(page)).toContainText(message)
    const chooser = page.waitForEvent('filechooser')
    await button(page, 'Choisir une photo ou un PDF').click()
    const pdf = await print(page, CREPES)
    await (await chooser).setFiles({ name: 'crepes.pdf', mimeType: 'application/pdf', buffer: pdf })
    await expect(title(page)).toHaveText('Relire la recette')
  })
}

test('sans le lecteur de PDF, un message, puis un nouvel essai', async ({ page }) => {
  await page.route(/\/pdf-[^/]*\.js$/, (route) => route.abort())
  const pdf = await print(page, CREPES)
  await choosePdf(page, pdf)
  await expect(title(page)).toHaveText('La lecture a échoué')
  await page.unrouteAll()
  const chooser = page.waitForEvent('filechooser')
  await button(page, 'Choisir une photo ou un PDF').click()
  await (await chooser).setFiles({ name: 'crepes.pdf', mimeType: 'application/pdf', buffer: pdf })
  await expect(title(page)).toHaveText('Relire la recette')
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
    await choosePdf(page, await print(page, '<p>Rien</p>'))
    await expect(title(page)).toContainText('déchiffrer')
    await check('erreur')
    const chooser = page.waitForEvent('filechooser')
    await button(page, 'Choisir une photo ou un PDF').click()
    const pdf = await print(page, `${CREPES}<div style="break-before: page">${CREPES}</div>`)
    await (await chooser).setFiles({ name: 'crepes.pdf', mimeType: 'application/pdf', buffer: pdf })
    await expect(title(page)).toHaveText('Quelle recette ajouter ?')
    await check('choix')
    await button(page, /Crêpes/)
      .first()
      .click()
    await page.getByText(/Lignes laissées de côté/).click()
    await check('relecture')
  })
}
