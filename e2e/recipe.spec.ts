import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { settle } from './navigation'

const servings = (page: Page) => page.getByRole('status')
/** Assez petit pour que le titre sorte de l'écran, même sur tablette. */
async function scrollToEnd(page: Page) {
  await page.setViewportSize({ width: page.viewportSize()?.width ?? 0, height: 400 })
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
}
const ingredient = (page: Page, name: string) => page.getByRole('listitem').filter({ hasText: name })

test('la fiche affiche toute la recette', async ({ page }) => {
  await page.goto('/recipes/poulet-roti-au-citron')
  await expect(page).toHaveTitle('Poulet rôti au citron - Obi-Wan Quinoa')
  await expect(page.getByText('Plat, sans gluten, sans lactose')).toBeVisible()
  const facts = page.locator('header').getByRole('listitem').filter({ visible: true })
  // Les pictos remplacent "Durée", "Contenant" et "Four", sauf pour un lecteur d'écran.
  await expect(facts).toHaveText([
    /^Durée : 2\sh\s10, détail/,
    '480 kcal par portion',
    'Aucun des 14 allergènes majeurs',
    'Contenant : plat à four',
    'Four : 200 °C',
  ])
  for (const label of ['Durée : ', 'Contenant : ', 'Four : '])
    await expect(facts.getByText(label, { exact: true }).filter({ visible: true }).first()).toHaveCSS(
      'width',
      '1px',
    )
  await expect(ingredient(page, 'pommes de terre').first()).toContainText('800 g')
  await expect(ingredient(page, 'Enfourner')).toContainText('1 h 15')
})

test('le retour ne se touche que sur son texte et sa flèche', async ({ page }) => {
  await page.goto('/recipes/crepes')
  const link = await page.getByRole('link', { name: 'Toutes les recettes' }).boundingBox()
  await page.mouse.click((link?.x ?? 0) + (link?.width ?? 0) + 20, (link?.y ?? 0) + 20)
  await expect(page).toHaveURL('/recipes/crepes')
  await page.getByRole('link', { name: 'Toutes les recettes' }).click()
  await expect(page).toHaveURL('/')
})

test('la durée totale, puis son détail : préparation, cuisson et repos', async ({ page }) => {
  const parts = page.locator('header dl > div')
  const open = (total: RegExp) => page.getByRole('button', { name: total })
  await page.goto('/recipes/gaspacho')
  await expect(parts).toHaveCount(0)
  await open(/^2\sh\s25 ?, détail$/).click()
  await expect(parts).toHaveText(['Préparation25 min', 'Repos2 h'])
  await open(/^2\sh\s25 ?, détail$/).click()
  await expect(parts).toHaveCount(0)

  // La cuisson est estimée, le repos est au milieu de la recette.
  await page.goto('/recipes/crepes')
  await open(/^1\sh\s45 ?, détail$/).click()
  await expect(parts).toHaveText(['Préparation15 min', 'Cuisson~30 min', 'Repos1 h'])
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])

  // Rien à détailler.
  await page.goto('/recipes/pesto')
  await expect(page.locator('header').getByRole('listitem').filter({ visible: true }).first()).toHaveText(
    /^Durée : \d+\smin/,
  )
  await expect(page.getByRole('button', { name: /détail/ })).toHaveCount(0)
})

test('favori et PDF sont à côté du retour, sans se toucher', async ({ page }) => {
  await page.goto('/recipes/houmous')
  const back = await page.getByRole('link', { name: 'Toutes les recettes' }).boundingBox()
  const star = await page.getByRole('button', { name: 'Ajouter Houmous aux favoris' }).boundingBox()
  const pdf = await page.getByRole('button', { name: 'Enregistrer en PDF' }).boundingBox()
  if (!back || !star || !pdf) throw new Error('Bouton absent')
  expect(star.y).toBeCloseTo(back.y, 0)
  expect(star.width).toBeGreaterThanOrEqual(44)
  expect(back.x + back.width).toBeLessThanOrEqual(star.x)
  expect(star.x + star.width).toBeLessThan(pdf.x)
})

test('la fiche liste les allergènes', async ({ page }) => {
  await page.goto('/recipes/pancakes-aux-noix')
  await expect(
    page.getByRole('listitem').filter({ hasText: 'Allergènes : gluten, lait, œufs, fruits à coque' }),
  ).toBeVisible()
})

test('conseils et crédit de la photo', async ({ page }) => {
  await page.goto('/recipes/cake-a-la-banane')
  await expect(page.getByRole('heading', { name: 'Conseils' })).toBeVisible()
  await expect(page.getByText('Se garde trois jours')).toBeVisible()
  await expect(page.getByText('Photo : Billatq at English Wikipedia, recadrée, Domaine public')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Domaine public' })).toHaveAttribute(
    'href',
    'https://creativecommons.org/publicdomain/mark/1.0/deed.fr',
  )
  await page.goto('/recipes/pesto')
  await expect(page.getByRole('heading', { name: 'Préparation' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Conseils' })).toBeHidden()
  await expect(page.getByRole('link', { name: 'Photo' })).toBeHidden()
})

test('les quantités suivent le nombre de portions', async ({ page }) => {
  await page.goto('/recipes/pancakes-aux-noix')
  await expect(servings(page)).toHaveText('4 portions')
  await expect(page.getByText('Recette prévue pour')).toBeHidden()
  await page.getByRole('button', { name: 'Une portion de moins' }).click()
  await expect(servings(page)).toHaveText('3 portions')
  await expect(ingredient(page, 'farine de blé')).toContainText('188 g')
  const ingredients = page.getByRole('region', { name: 'Ingrédients' })
  await expect(ingredients.getByRole('listitem').filter({ hasText: 'œufs' })).toContainText('1 ½')
  await expect(page.getByText('Recette prévue pour 4 portions')).toBeVisible()

  await page.reload()
  await expect(servings(page)).toHaveText('3 portions')
  await page.getByRole('button', { name: 'Une portion de plus' }).click()
  await expect(page).toHaveURL('/recipes/pancakes-aux-noix')
})

test("jamais moins d'une portion", async ({ page }) => {
  await page.goto('/recipes/pancakes-aux-noix?servings=1')
  await expect(servings(page)).toHaveText('1 portion')
  await expect(page.getByRole('button', { name: 'Une portion de moins' })).toHaveAttribute(
    'aria-disabled',
    'true',
  )
  await page.goto('/recipes/pancakes-aux-noix?servings=-3')
  await expect(servings(page)).toHaveText('4 portions')
})

test('changer les portions garde la position, puis le retour retrouve la liste filtrée', async ({ page }) => {
  await page.goto('/?type=DESSERT')
  await page.getByRole('link', { name: 'Riz au lait' }).click()
  const more = page.getByRole('button', { name: 'Une portion de plus' })
  await more.waitFor()
  await settle(page)
  await more.evaluate((element) => element.scrollIntoView({ block: 'center' }))
  const before = await page.evaluate(() => window.scrollY)
  await more.click()
  await expect(servings(page)).toHaveText('5 portions')
  expect(await page.evaluate(() => window.scrollY)).toBe(before)
  await page.getByRole('link', { name: 'Toutes les recettes' }).click()
  await expect(page).toHaveURL('/?type=DESSERT')
})

test('arrivée directe sur une fiche : le retour mène à la liste', async ({ page }) => {
  await page.goto('/recipes/houmous')
  await page.getByRole('link', { name: 'Toutes les recettes' }).click()
  await expect(page).toHaveURL('/')
})

test("l'en-tête suit le défilement, avec un retour et le titre", async ({ page }) => {
  await page.goto('/?type=DESSERT')
  await page.getByRole('link', { name: 'Riz au lait' }).click()
  const back = page.getByRole('link', { name: 'Retour aux recettes' })
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Riz au lait')
  await expect(back).toBeHidden()
  await scrollToEnd(page)
  await expect(back).toBeInViewport({ ratio: 1 })
  await back.click()
  await expect(page).toHaveURL('/?type=DESSERT')
})

test("l'en-tête apparaît même si le titre sort de l'écran dès l'ouverture", async ({ page }) => {
  // Page rouverte déjà défilée : le navigateur annonce d'un coup le titre visible, puis sorti.
  await page.addInitScript(() => {
    window.IntersectionObserver = class extends IntersectionObserver {
      constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        const all: IntersectionObserverEntry[] = []
        super((entries, observer) => {
          all.push(...entries)
          if (all.length > 1) callback(all, observer)
        }, options)
      }
    }
  })
  await page.goto('/recipes/riz-au-lait')
  await expect(page.getByRole('heading', { name: 'Préparation' })).toBeVisible()
  await scrollToEnd(page)
  await expect(page.getByRole('link', { name: 'Retour aux recettes' })).toBeInViewport({ ratio: 1 })
})

test('le mode cuisine est toujours à portée', async ({ page }) => {
  await page.goto('/recipes/risotto-aux-champignons')
  const cook = page.getByRole('link', { name: 'Mode cuisine' })
  await expect(cook).toBeInViewport({ ratio: 1 })
  await scrollToEnd(page)
  await expect(cook.first()).toBeInViewport({ ratio: 1 })
  await page.goto('/recipes/licorne')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page introuvable')
  await expect(cook).toBeHidden()
})

test('retour en haut', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 400 })
  await page.goto('/recipes/risotto-aux-champignons')
  const up = page.getByRole('button', { name: 'Revenir en haut' })
  await expect(page.getByRole('heading', { name: 'Préparation' })).toBeVisible()
  await expect(up).toBeHidden()
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await up.click()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
  await expect(up).toBeHidden()
})

test('recette inconnue', async ({ page }) => {
  await page.goto('/recipes/licorne')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page introuvable')
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`fiche accessible, thème ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    for (const id of ['cake-a-la-banane?servings=3', 'riz-au-lait']) {
      await page.goto(`/recipes/${id}`)
      await expect(page.getByRole('heading', { name: 'Préparation' })).toBeVisible()
      expect((await new AxeBuilder({ page }).analyze()).violations, id).toEqual([])
      await scrollToEnd(page)
      await expect(page.getByRole('link', { name: 'Retour aux recettes' })).toBeInViewport({ ratio: 1 })
      expect((await new AxeBuilder({ page }).analyze()).violations, `${id}, en bas`).toEqual([])
    }
  })
}
