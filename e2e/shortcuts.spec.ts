import { expect, type Page, test } from '@playwright/test'
import { button, importRecipe, install, print, title } from './importing'

/** Raccourcis de l'icône, dans l'APK : le faux pont joue Android. */

const launch = (page: Page, id: string) =>
  page.evaluate((id) => Reflect.get(window, 'browse')('launch', { id }), id)
const listCalls = (page: Page) => page.evaluate(() => Reflect.get(window, 'shortcutCalls'))
const willPick = (page: Page, uri: string) =>
  page.evaluate((uri) => Reflect.set(window, 'picked', [{ uri, type: 'application/pdf' }]), uri)

test.beforeEach(async ({ page }) => {
  await install(page)
  await page.goto('/')
  await expect(title(page)).toHaveText('On cuisine quoi ?')
})

test('la dictée est proposée si le téléphone sait dicter', async ({ page }) => {
  await expect.poll(() => listCalls(page)).toEqual([{ method: 'publish', options: { hasDictation: true } }])
})

test('"Courses" ouvre la liste, et le retour ramène où on était', async ({ page }) => {
  await page.goto('/recipes/crepes')
  await launch(page, 'SHOPPING')
  await expect(title(page)).toHaveText('Courses')
  await page.goBack()
  await expect(page).toHaveURL('/recipes/crepes')
})

for (const [id, isCamera] of [
  ['PHOTO', true],
  ['FILE', false],
] as const) {
  test(`${id} : ce qui est choisi se lit aussitôt`, async ({ page }) => {
    const pdf = await print(
      page,
      `<h1>Crêpes</h1><h2>Ingrédients</h2>
      <ul><li>250 g de farine</li><li>3 œufs</li><li>50 cl de lait</li></ul>
      <h2>Préparation</h2><p>Mélanger, puis cuire 2 min par face.</p>`,
    )
    // Rien de choisi : rien ne bouge.
    await launch(page, id)
    await expect
      .poll(async () => (await listCalls(page)).at(-1))
      .toEqual({ method: 'pick', options: { isCamera } })
    await expect(page).toHaveURL('/')

    await willPick(page, `data:application/pdf;base64,${pdf.toString('base64')}`)
    await launch(page, id)
    await expect(title(page)).toHaveText('Relire la recette')
    await expect(page.getByLabel('Titre')).toHaveValue('Crêpes')
  })
}

test('un fichier illisible le dit', async ({ page }) => {
  await willPick(page, '/absent.pdf')
  await page.route('**/absent.pdf', (route) => route.fulfill({ status: 404 }))
  await launch(page, 'FILE')
  await expect(title(page)).toHaveText('La lecture a échoué')
})

test("un import qui attend passe d'abord", async ({ page }) => {
  await importRecipe(page)
  // Le temps de l'écrire sur l'appareil.
  await page.waitForTimeout(500)
  await page.goto('/')
  await expect(page.getByText('Import à terminer')).toBeVisible()
  await launch(page, 'PHOTO')
  await expect(title(page)).toHaveText('Aubergines laquées')
  expect((await listCalls(page)).map(({ method }: { method: string }) => method)).not.toContain('pick')
})

test('un PDF de deux recettes attend son choix, un échec se remplace', async ({ page }) => {
  const recipe = (name: string) => `<h1>${name}</h1><h2>Ingrédients</h2>
    <ul><li>250 g de farine</li><li>3 œufs</li><li>50 cl de lait</li></ul>
    <h2>Préparation</h2><p>Mélanger, puis cuire 2 min par face.</p>`
  const both = `${recipe('Crêpes')}<div style="break-before: page">${recipe('Gaufres')}</div>`
  await willPick(page, '/absent.pdf')
  await page.route('**/absent.pdf', (route) => route.fulfill({ status: 404 }))
  await launch(page, 'FILE')
  await expect(title(page)).toHaveText('La lecture a échoué')
  await willPick(page, `data:application/pdf;base64,${(await print(page, both)).toString('base64')}`)
  await launch(page, 'FILE')
  await expect(title(page)).toHaveText('Quelle recette ajouter ?')

  const picks = async () =>
    (await listCalls(page)).filter(({ method }: { method: string }) => method === 'pick').length
  const before = await picks()
  await launch(page, 'PHOTO')
  await launch(page, 'DICTATION')
  await expect(title(page)).toHaveText('Quelle recette ajouter ?')
  expect(await picks()).toBe(before)
})

test('la dictée démarre, et un second raccourci ne la coupe pas', async ({ page }) => {
  await launch(page, 'DICTATION')
  await expect(page.getByText("J'écoute")).toBeVisible()
  await launch(page, 'DICTATION')
  await expect(button(page, "Mettre l'écoute en pause")).toBeVisible()
})
