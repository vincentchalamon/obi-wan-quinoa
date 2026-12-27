import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

const RECIPE = '/recipes/pancakes-aux-noix'
const step = (page: Page) => page.getByRole('heading', { level: 1 })
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const timers = (page: Page) => page.getByRole('region', { name: 'Minuteurs' })
const tabs = (page: Page) => page.getByRole('navigation', { name: 'Recettes en cours' }).getByRole('link')

/** Commence une autre recette : elle en est à l'étape 2. */
async function startOther(page: Page, id: string) {
  await page.goto(`/recipes/${id}/cook`)
  await button(page, 'Suivante').click()
  await expect(step(page)).toContainText('Étape 2 :')
}

/** Va à l'étape voulue avec "Suivante", comme en cuisinant. */
async function cookUntil(page: Page, number: number) {
  await page.goto(`${RECIPE}/cook`)
  for (let current = 1; current < number; current++) {
    await expect(step(page)).toContainText(`Étape ${current} :`)
    await button(page, 'Suivante').click()
  }
  await expect(step(page)).toContainText(`Étape ${number} :`)
}

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-24T18:00:00') })
  // Compte les sonneries sans dépendre du son de la machine.
  await page.addInitScript(() => {
    Object.assign(window, {
      ringing: 0,
      Audio: class {
        paused = true
        loop = false
        constructor(public src?: string) {}
        play() {
          if (!this.src || !this.loop)
            return Promise.reject(new Error('Sonnerie sans fichier ou sans boucle'))
          this.paused = false
          Object.assign(window, { ringing: 1 })
          return Promise.resolve()
        }
        pause() {
          this.paused = true
          Object.assign(window, { ringing: 0 })
        }
      },
    })
  })
})

const ringing = (page: Page) => page.evaluate(() => Reflect.get(window, 'ringing'))

test('de la fiche à la dernière étape', async ({ page }) => {
  await page.goto(`${RECIPE}?servings=2`)
  await page.getByRole('link', { name: 'Mode cuisine' }).click()
  await expect(step(page)).toContainText('Mélanger la farine')
  await expect(page.getByRole('list', { name: 'Quantités de cette étape' })).toContainText('125 g')
  await expect(page.getByText('Ensuite : Creuser un puits')).toBeVisible()
  await expect(button(page, 'Précédente')).toHaveAttribute('aria-disabled', 'true')

  for (let i = 0; i < 6; i++) await button(page, 'Suivante').click()
  await expect(step(page)).toContainText('Étape 7 :')
  await button(page, 'Terminer').click()
  await expect(page).toHaveURL(`${RECIPE}?servings=2`)
  await expect(page.getByRole('link', { name: 'Mode cuisine' })).toBeVisible()
})

test("la progression et les portions reprennent où l'on en était", async ({ page }) => {
  await page.goto(`${RECIPE}/cook?servings=2`)
  await button(page, 'Suivante').click()
  await page.goto(RECIPE)
  await expect(page.getByRole('status')).toHaveText('2 portions')
  await page.getByRole('link', { name: "Reprendre à l'étape 2" }).click()
  await expect(step(page)).toContainText('Creuser un puits')
  await expect(page.getByRole('list', { name: 'Quantités de cette étape' })).toContainText('150 ml')

  await page.clock.fastForward('13:00:00')
  await page.reload()
  await expect(step(page)).toContainText('Étape 1 :')
})

test('deux minuteurs, un détour, puis le retour', async ({ page }) => {
  await cookUntil(page, 4)
  await button(page, 'Lancer un minuteur de 15 min').click()
  await expect(page.getByRole('timer')).toHaveText('15:00')
  await expect(button(page, 'Pause')).toBeFocused()
  await expect(timers(page).getByRole('button')).toHaveCount(0)
  await button(page, 'Suivante').click()
  await button(page, 'Lancer un minuteur de 2 min').click()
  await button(page, 'Suivante').click()

  await page.clock.fastForward('01:42')
  await expect(timers(page).getByRole('listitem')).toHaveText([
    /Étape 5, bientôt fini.*00:1\d/,
    /Étape 4.*13:1\d/,
  ])

  await timers(page).getByRole('button', { name: 'Étape 4' }).click()
  await expect(step(page)).toContainText('Laisser reposer la pâte.')
  await expect(page.getByRole('timer')).toHaveText(/13:1\d/)
  await button(page, 'Pause').click()
  await page.clock.fastForward('05:00')
  await expect(button(page, 'Reprendre')).toBeVisible()
  await expect(page.getByRole('timer')).toHaveText(/13:1\d/)

  await button(page, "Revenir à l'étape 6").click()
  await expect(step(page)).toContainText('Étape 6 :')
  await expect(step(page)).toBeFocused()
  await expect(button(page, 'Précédente')).toHaveText('Précédente')
})

test("arrêter un minuteur, puis annuler l'arrêt", async ({ page }) => {
  await cookUntil(page, 4)
  await button(page, 'Lancer un minuteur de 15 min').click()
  await page.clock.fastForward('05:00')
  await button(page, 'Arrêter le minuteur').click()
  await expect(page.getByRole('timer')).toBeHidden()
  await expect(button(page, 'Lancer un minuteur de 15 min')).toBeVisible()
  await expect(button(page, "Annuler l'arrêt du minuteur")).toBeFocused()

  await page.clock.fastForward('01:00')
  await button(page, "Annuler l'arrêt du minuteur").click()
  await expect(page.getByRole('timer')).toHaveText(/0?[89]:\d\d/)
  await expect(button(page, 'Pause')).toBeFocused()

  await button(page, 'Arrêter le minuteur').click()
  await button(page, 'Suivante').click()
  await button(page, 'Précédente').click()
  await expect(button(page, 'Lancer un minuteur de 15 min')).toBeVisible()
  await expect(button(page, "Annuler l'arrêt du minuteur")).toBeHidden()
  await page.clock.fastForward('15:00')
  await expect(page.getByRole('alert')).toBeHidden()
})

test('seul "Suivante" marque une étape comme faite', async ({ page }) => {
  await cookUntil(page, 3)
  await button(page, 'Étape 3 sur 7').click()
  const steps = page.getByRole('main').getByRole('listitem')
  await expect(steps).toHaveCount(7)
  await expect(steps.filter({ hasText: 'Faite' })).toHaveCount(2)
  await steps.filter({ hasText: 'Empiler' }).getByRole('button').click()
  await expect(step(page)).toContainText('Étape 7 :')
  await expect(step(page)).toBeFocused()

  await button(page, 'Étape 7 sur 7').click()
  await expect(steps.filter({ hasText: 'Faite' })).toHaveCount(2)
  await button(page, 'Fermer').click()
  await button(page, 'Ingrédients').click()
  await expect(page.getByRole('list', { name: 'Ingrédients' })).toContainText("sirop d'érable, pour servir")
})

test('les recettes en cours se retrouvent depuis tout écran', async ({ page }) => {
  await page.goto('/')
  await expect(tabs(page)).toHaveCount(0)
  await startOther(page, 'pesto')
  await cookUntil(page, 3)
  await expect(tabs(page)).toHaveText([/Pesto.*Étape 2/])
  for (const path of ['/', '/favorites', '/shopping', '/settings', RECIPE]) {
    await page.goto(path)
    await expect(tabs(page), path).toHaveText([/Pesto.*Étape 2/, /Pancakes aux noix.*Étape 3/])
  }
  await tabs(page).filter({ hasText: 'Pancakes' }).click()
  await expect(page).toHaveURL(`${RECIPE}/cook`)
  await expect(step(page)).toContainText('Étape 3 :')
  await expect(step(page)).toBeFocused()

  // Terminée, elle n'est plus en cours.
  for (let i = 0; i < 4; i++) await button(page, 'Suivante').click()
  await button(page, 'Terminer').click()
  await expect(page).toHaveURL(RECIPE)
  await expect(tabs(page)).toHaveText([/Pesto/])
})

test("passer d'une recette à l'autre ne s'empile pas dans l'historique", async ({ page }) => {
  await startOther(page, 'pesto')
  await page.goto(`${RECIPE}?servings=2`)
  await page.getByRole('link', { name: 'Mode cuisine' }).click()
  await button(page, 'Suivante').click()
  await tabs(page).click()
  await expect(page).toHaveURL('/recipes/pesto/cook')
  await tabs(page).click()
  await expect(page).toHaveURL(`${RECIPE}/cook`)
  await expect(page.getByRole('list', { name: 'Quantités de cette étape' })).toContainText('150 ml')
  await tabs(page).click()
  await expect(page).toHaveURL('/recipes/pesto/cook')
  await page.goBack()
  await expect(page).toHaveURL(`${RECIPE}?servings=2`)
})

test("abandonner une recette, puis annuler l'abandon", async ({ page }) => {
  await cookUntil(page, 4)
  await button(page, 'Lancer un minuteur de 15 min').click()
  await page.goto(RECIPE)
  await button(page, 'Abandonner').click()
  await expect(page.getByRole('link', { name: 'Mode cuisine' })).toBeVisible()
  await expect(tabs(page)).toHaveCount(0)
  await expect(timers(page)).toBeHidden()

  await expect(button(page, "Annuler l'abandon")).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('link', { name: "Reprendre à l'étape 4" })).toBeVisible()
  await expect(timers(page)).toContainText('Étape 4')
  await expect(tabs(page)).toHaveText([/Étape 4/])

  await button(page, 'Abandonner').click()
  await page.reload()
  await expect(page.getByRole('link', { name: 'Mode cuisine' })).toBeVisible()
  await expect(button(page, "Annuler l'abandon")).toBeHidden()
})

test('un minuteur se termine sur un autre écran', async ({ page }) => {
  await page.goto(RECIPE)
  await button(page, 'Lancer un minuteur de 2 min').click()
  await expect(timers(page)).toContainText('Pancakes aux noix')
  await page.getByRole('link', { name: 'Toutes les recettes' }).click()
  await page.getByRole('link', { name: 'Réglages' }).click()
  expect(await ringing(page)).toBe(0)

  await page.clock.fastForward('02:00')
  const alert = page.getByRole('alert')
  await expect(alert).toContainText('Étape 5 terminée')
  await expect.poll(() => ringing(page)).toBe(1)

  await alert.getByRole('button', { name: '+1 min' }).click()
  await expect(alert).toBeHidden()
  await expect.poll(() => ringing(page)).toBe(0)

  await page.clock.fastForward('01:00')
  await expect.poll(() => ringing(page)).toBe(1)
  await page.clock.fastForward('00:31')
  await expect.poll(() => ringing(page)).toBe(0)
  await expect(alert).toBeVisible()

  await alert.getByRole('button', { name: 'Étape 5 terminée' }).click()
  await expect(step(page)).toContainText('Étape 5 :')
  await alert.getByRole('button', { name: 'OK' }).click()
  await expect(alert).toBeHidden()
  await expect(step(page)).toBeFocused()
  await expect(button(page, 'Lancer un minuteur de 2 min')).toBeVisible()
})

test('un minuteur survit au rechargement', async ({ page }) => {
  await cookUntil(page, 4)
  await button(page, 'Lancer un minuteur de 15 min').click()
  await page.clock.fastForward('05:00')
  await page.reload()
  await expect(page.getByRole('timer')).toHaveText(/09:5\d|10:00/)
})

test('toucher un minuteur garde les portions choisies', async ({ page }) => {
  await page.goto(`${RECIPE}?servings=2`)
  await button(page, 'Lancer un minuteur de 15 min').click()
  await page.goto(`${RECIPE}?servings=6`)
  await page.getByRole('link', { name: /^Reprendre/ }).click()
  await button(page, 'Suivante').click()
  await timers(page).getByRole('button', { name: 'Étape 4' }).click()
  await expect(page).toHaveURL(`${RECIPE}/cook?servings=6`)
  await page.getByRole('link', { name: 'Pancakes aux noix' }).click()
  await timers(page).getByRole('button', { name: 'Étape 4' }).click()
  await expect(page).toHaveURL(`${RECIPE}/cook?servings=6`)
})

test('pire cas : rien ne recouvre le minuteur ni les boutons', async ({ page }) => {
  await startOther(page, 'pesto')
  await startOther(page, 'houmous')
  await cookUntil(page, 4)
  await button(page, 'Lancer un minuteur de 15 min').click()
  await button(page, 'Suivante').click()
  await button(page, 'Suivante').click()
  await button(page, 'Lancer un minuteur de 1 min').click()
  await button(page, 'Suivante').click()
  await page.clock.fastForward('01:00')
  await expect(page.getByRole('alert')).toBeVisible()
  await button(page, 'Étape 7 sur 7').click()
  await page
    .getByRole('main')
    .getByRole('listitem')
    .filter({ hasText: 'Verser une petite' })
    .getByRole('button')
    .click()
  await button(page, 'Lancer un minuteur de 2 min').click()

  for (const element of [
    page.getByRole('timer'),
    button(page, 'Pause'),
    timers(page).getByRole('button', { name: 'Étape 4' }),
    page.getByRole('alert').getByRole('button', { name: 'OK' }),
    tabs(page).filter({ hasText: 'Pesto' }),
    tabs(page).filter({ hasText: 'Houmous' }),
    button(page, 'Précédente'),
    button(page, "Revenir à l'étape 7"),
    button(page, 'Suivante'),
  ]) {
    // `trial` échoue si un autre élément recouvre le centre.
    await expect(element).toBeInViewport({ ratio: 1 })
    await element.click({ trial: true, timeout: 1000 })
  }
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`accessibilité, thème ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    const audit = async (screen: string) => {
      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(violations, screen).toEqual([])
    }
    await startOther(page, 'pesto')
    await startOther(page, 'houmous')
    await cookUntil(page, 4)
    await button(page, 'Lancer un minuteur de 15 min').click()
    await button(page, 'Suivante').click()
    await button(page, 'Lancer un minuteur de 2 min').click()
    await button(page, 'Suivante').click()
    await page.clock.fastForward('01:45')
    await expect(timers(page)).toContainText('bientôt fini')
    await audit('étape')
    await button(page, 'Étape 6 sur 7').click()
    await audit('liste des étapes')
    await button(page, 'Ingrédients').click()
    await page.clock.fastForward('00:15')
    await expect(page.getByRole('alert')).toBeVisible()
    await audit('ingrédients et minuteur terminé')
    await page.getByRole('link', { name: 'Pancakes aux noix' }).click()
    await expect(page.getByRole('heading', { name: 'Préparation' })).toBeVisible()
    await audit('fiche')
  })
}
