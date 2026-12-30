import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { button, choosePdf, dialog, importRecipe, install, title } from './importing'

/** Une réponse de Wikimedia Commons, écrite par nous. */
const found = (index: number, name: string, license: string, author = '') => ({
  index,
  title: `File:${name}.jpg`,
  imageinfo: [
    {
      url: `https://upload.wikimedia.org/${index}.jpg`,
      width: 2000,
      thumburl: `https://thumb.wikimedia.org/${index}/500px-photo.jpg`,
      descriptionurl: `https://commons.wikimedia.org/wiki/File:${index}.jpg`,
      extmetadata: { LicenseShortName: { value: license }, Artist: { value: author } },
    },
  ],
})
const PHOTOS = [
  found(2, 'Aubergines au four', 'CC0'),
  found(1, 'Aubergines grillées', 'CC BY-SA 4.0', '<a href="https://exemple.fr">Marie &amp; Paul</a>'),
  found(3, 'Interdite', 'CC BY-NC 2.0', 'Jean'),
]
const SEARCH = 'Chercher une photo sur Internet'
const tiles = (page: Page) => dialog(page).getByRole('listitem').getByRole('button')
const photo = (page: Page) => page.getByRole('group', { name: 'Photo' })

/** Ce qui est cherché. `answers` : une réponse par recherche, puis toujours la dernière. */
async function serve(page: Page, ...answers: object[]) {
  const searches: (string | null)[] = []
  const body = readFileSync('e2e/recipes/cookies.webp')
  const headers = { 'Access-Control-Allow-Origin': '*' }
  await page.route(/^https:\/\/(thumb|upload)\.wikimedia\.org\//, (route) =>
    route.fulfill({ body, contentType: 'image/webp', headers }),
  )
  await page.route('https://commons.wikimedia.org/**', (route) => {
    const json = answers[Math.min(searches.length, answers.length - 1)]
    searches.push(new URL(route.request().url()).searchParams.get('gsrsearch'))
    return route.fulfill({ json, headers })
  })
  return searches
}

test.beforeEach(async ({ page }) => {
  await install(page)
  await page.goto('/')
  await importRecipe(page)
  await button(page, 'Enregistrer').click()
  await expect(page.getByText('Mes recettes')).toBeVisible()
  await button(page, 'Modifier').click()
})

test("une photo trouvée garde son crédit, jusqu'à ce qu'elle change", async ({ page }) => {
  const searches = await serve(page, { query: { pages: PHOTOS } })
  await button(page, SEARCH).click()
  await expect(tiles(page)).toHaveCount(2)
  await expect(tiles(page).first()).toHaveAccessibleName('Aubergines grillées')
  expect(searches).toEqual(['Aubergines laquées filetype:bitmap'])
  await tiles(page).first().click()
  await expect(dialog(page)).toBeHidden()
  await expect(button(page, SEARCH)).toBeFocused()
  await page.reload()
  await button(page, 'Enregistrer').click()

  const credit = page.getByText('Photo : Marie & Paul, recadrée, CC BY-SA 4.0')
  await expect(credit).toBeVisible()
  await expect(credit.getByRole('link', { name: 'Photo' })).toHaveAttribute(
    'href',
    'https://commons.wikimedia.org/wiki/File:1.jpg',
  )
  await page.reload()
  await expect(credit).toBeVisible()

  await button(page, 'Modifier').click()
  await button(page, 'Retirer la photo').click()
  await expect(button(page, 'Prendre une photo')).toBeFocused()
  await button(page, 'Enregistrer').click()
  await expect(title(page)).toHaveText('Aubergines laquées')
  await expect(credit).toBeHidden()
})

test('imprimé, le crédit ne se mêle pas à la recette réimportée', async ({ page }) => {
  await serve(page, { query: { pages: PHOTOS } })
  await button(page, SEARCH).click()
  await tiles(page).first().click()
  await button(page, 'Enregistrer').click()
  await expect(page.getByText('Marie & Paul')).toBeVisible()
  const pdf = await page.pdf({ format: 'A4' })
  await page.goto('/')
  await choosePdf(page, pdf)
  await expect(title(page)).toHaveText('Relire la recette')
  await expect(page.getByRole('region', { name: 'Préparation' }).getByRole('listitem')).toHaveCount(3)
  await button(page, 'Enregistrer').click()
  await expect(title(page)).toHaveText('Aubergines laquées')
  await expect(page.getByText('Marie & Paul')).toHaveCount(0)
})

test("maintenir une photo l'agrandit, relâcher ne la prend pas", async ({ page }) => {
  await serve(page, { query: { pages: PHOTOS } })
  await button(page, SEARCH).click()
  const box = await tiles(page).first().boundingBox()
  if (!box) throw new Error('Photo invisible')
  const touch = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', up = 0) =>
    touch.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x: box.x + 40, y: box.y + 60 - up }],
    })
  const credit = page.getByText('Marie & Paul, CC BY-SA 4.0')
  await send('touchStart')
  await expect(credit).toBeVisible()
  await send('touchMove', 20)
  await send('touchMove', 40)
  await expect(credit).toBeVisible()
  await send('touchEnd')
  await expect(credit).toBeHidden()
  await expect(dialog(page)).toBeVisible()
  await tiles(page).first().click()
  await expect(dialog(page)).toBeHidden()
})

test('site occupé, puis aucune photo, puis une autre recherche', async ({ page }) => {
  const searches = await serve(
    page,
    { error: { code: 'cirrussearch-too-busy-error' } },
    { batchcomplete: true },
    { query: { pages: PHOTOS } },
  )
  await button(page, SEARCH).click()
  await expect(dialog(page).getByRole('alert')).toContainText('Pas de réponse')
  await button(page, 'Réessayer').click()
  await expect(dialog(page).getByText('Aucune photo. Essayez avec moins de mots.')).toBeVisible()
  await page.getByLabel('Nom du plat').fill('aubergines')
  await page.getByLabel('Nom du plat').press('Enter')
  await expect(tiles(page)).toHaveCount(2)
  expect(searches.at(-1)).toBe('aubergines filetype:bitmap')
})

test('un site muet finit par se dire', async ({ page }) => {
  await page.route('https://commons.wikimedia.org/**', () => {})
  await page.clock.install()
  await button(page, SEARCH).click()
  await expect(dialog(page).getByText('Recherche...')).toBeVisible()
  await page.clock.runFor(11_000)
  await expect(dialog(page).getByRole('alert')).toContainText('Pas de réponse')
})

test('les boutons de la photo tiennent sur une ligne', async ({ page }) => {
  await expect(button(page, 'Retirer la photo')).toBeVisible()
  const tops = await photo(page)
    .getByRole('button', { name: /^(Prendre|Choisir|Chercher)/ })
    .evaluateAll((buttons) => buttons.map((element) => element.getBoundingClientRect().top))
  expect(tops).toHaveLength(3)
  expect(new Set(tops).size).toBe(1)
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`accessibilité et texte à 200 %, thème ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await serve(page, { query: { pages: PHOTOS } })
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%'
    })
    await button(page, SEARCH).click()
    await expect(tiles(page)).toHaveCount(2)
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    const overflow = await page.evaluate(() => {
      const sheet = document.querySelector('dialog') as HTMLElement
      return Math.max(
        sheet.scrollWidth - sheet.clientWidth,
        document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
    })
    expect(overflow).toBe(0)
  })
}
