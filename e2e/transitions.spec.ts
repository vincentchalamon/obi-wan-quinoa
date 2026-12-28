import { expect, type Page, test } from '@playwright/test'
import { button, dialog, importRecipe, install } from './importing'

/** Sens de chaque glissement demandé au navigateur. */
const slides = (page: Page) => page.evaluate(() => Reflect.get(window, 'slides') as string[])
const heading = (page: Page) => page.getByRole('heading', { level: 1 })

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const slides: (string | undefined)[] = []
    const leaving: (string | undefined)[] = []
    Object.assign(window, { slides, leaving })
    const start = document.startViewTransition
    document.startViewTransition = (update) => {
      slides.push(document.documentElement.dataset.motion)
      return start.call(document, async () => {
        leaving.push(document.querySelector('h1')?.textContent)
        await (typeof update === 'function' ? update() : update?.update?.())
      })
    }
  })
})

test('une page avance, puis recule', async ({ page }) => {
  await page.goto('/?q=pancakes')
  await page
    .getByRole('main')
    .getByRole('link', { name: /Pancakes/ })
    .click()
  await expect(heading(page)).toHaveText('Pancakes aux noix')
  await page.getByRole('link', { name: 'Mode cuisine' }).click()
  await expect(heading(page)).toContainText('Étape 1')
  await page.getByRole('link', { name: 'Pancakes aux noix' }).click()
  await expect(heading(page)).toHaveText('Pancakes aux noix')
  await page.goBack()
  await expect(heading(page)).toHaveText('On cuisine quoi ?')
  expect(await slides(page)).toEqual(['forward', 'forward', 'back', 'back'])
})

/** Titre de la page au moment où elle part : elle ne doit pas être déjà vide. */
const leaving = (page: Page) => page.evaluate(() => Reflect.get(window, 'leaving') as string[])

test('un import avance, puis recule ou laisse la place à la fiche', async ({ page }) => {
  await install(page)
  await page.goto('/')
  await importRecipe(page)
  await button(page, "Abandonner l'import").click()
  await expect(heading(page)).toHaveText('On cuisine quoi ?')
  await expect(page.getByText('Import à terminer')).toBeHidden()
  await button(page, "Annuler l'abandon").click()
  await expect(heading(page)).toHaveText('Aubergines laquées')
  expect(await slides(page)).toEqual(['forward', 'back', 'forward'])
  await button(page, 'Enregistrer').click()
  await expect(page.getByText('Ma recette')).toBeVisible()
  await button(page, 'Modifier').click()
  await expect(heading(page)).toHaveText('Modifier la recette')
  await button(page, 'Fermer').click()
  await expect(heading(page)).toHaveText('Aubergines laquées')
  await button(page, 'Modifier').click()
  await button(page, 'Supprimer la recette').click()
  await dialog(page).getByRole('button', { name: 'Supprimer' }).click()
  await expect(heading(page)).toHaveText('On cuisine quoi ?')
  await expect(page.getByText('Import à terminer')).toBeHidden()
  expect((await slides(page)).slice(3)).toEqual(['forward', 'forward', 'back', 'forward', 'back'])
  expect((await leaving(page)).filter((title) => !title)).toEqual([])
})

test('rien ne glisse sur la même page', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Recommandées' }).click()
  await expect(page).toHaveURL('/?recommended=true')
  expect(await slides(page)).toEqual([])
})

test("rien ne glisse d'une recette à l'autre en mode cuisine", async ({ page }) => {
  await page.goto('/recipes/houmous/cook')
  await page.getByRole('button', { name: 'Suivante' }).click()
  await page.goto('/recipes/pancakes-aux-noix/cook')
  await page
    .getByRole('region', { name: 'En cours' })
    .getByRole('link', { name: /Houmous/ })
    .first()
    .click()
  await expect(page).toHaveURL('/recipes/houmous/cook')
  expect(await slides(page)).toEqual([])
})

test('retour déjà animé par le navigateur : la page ne glisse pas une seconde fois', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(PopStateEvent.prototype, 'hasUAVisualTransition', { get: () => true }),
  )
  await page.goto('/?q=pancakes')
  await page
    .getByRole('main')
    .getByRole('link', { name: /Pancakes/ })
    .click()
  await expect(heading(page)).toHaveText('Pancakes aux noix')
  await page.goBack()
  await expect(heading(page)).toHaveText('On cuisine quoi ?')
  expect(await slides(page)).toEqual(['forward', 'none'])
})

test("moins d'animations demandées : rien ne bouge", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/?q=pancakes')
  await page.evaluate(() => {
    const animations: string[] = []
    Object.assign(window, { animations })
    const watch = () => {
      for (const animation of document.getAnimations())
        animations.push((animation as CSSAnimation).animationName)
      requestAnimationFrame(watch)
    }
    watch()
  })
  await page
    .getByRole('main')
    .getByRole('link', { name: /Pancakes/ })
    .click()
  await expect(heading(page)).toHaveText('Pancakes aux noix')
  await page.goBack()
  await expect(heading(page)).toHaveText('On cuisine quoi ?')
  expect(await page.evaluate(() => Reflect.get(window, 'animations'))).toEqual([])
})
