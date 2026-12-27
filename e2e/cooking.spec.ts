import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { openMenu } from './navigation'

const RECIPE = '/recipes/pancakes-aux-noix'
const step = (page: Page) => page.getByRole('heading', { level: 1 })
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const panel = (page: Page) => page.getByRole('region', { name: 'En cours' })
const recipes = (page: Page) => panel(page).getByRole('link')

/** Toujours ouvert sur grand écran en mode cuisine : il n'y a alors pas de barre à toucher. */
async function openPanel(page: Page) {
  await expect(panel(page)).toBeVisible()
  const bar = panel(page).getByRole('button', { name: 'Recettes et minuteurs en cours' })
  if ((await bar.count()) > 0 && (await bar.getAttribute('aria-expanded')) === 'false') await bar.click()
}

/** Un doigt qui glisse. */
async function swipe(page: Page, from: { x: number; y: number }, dx: number, dy: number) {
  const client = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', ratio = 0) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x: from.x + dx * ratio, y: from.y + dy * ratio }],
    })
  await send('touchStart')
  for (const ratio of [0.2, 0.4, 0.6, 0.8, 1]) await send('touchMove', ratio)
  await send('touchEnd')
}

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
  await expect(panel(page)).toHaveCount(0)
  await button(page, 'Suivante').click()
  await button(page, 'Lancer un minuteur de 2 min').click()
  await button(page, 'Suivante').click()

  await page.clock.fastForward('01:42')
  await openPanel(page)
  await expect(panel(page).getByRole('listitem')).toHaveText([
    /Étape 5, bientôt fini.*00:1\d/,
    /Étape 4.*13:1\d/,
  ])

  await panel(page).getByRole('button', { name: 'Étape 4' }).click()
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
  await expect(step(page)).toContainText('Étape 7 :')
})

test('du mode cuisine, on revient en haut de la fiche', async ({ page }) => {
  for (const back of ['le titre', 'le téléphone']) {
    await page.goto(RECIPE)
    await page.getByRole('heading', { name: 'Préparation' }).scrollIntoViewIfNeeded()
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200)
    await page.getByRole('link', { name: 'Mode cuisine' }).last().click()
    await expect(step(page)).toContainText('Étape 1 :')
    if (back === 'le titre') await page.getByRole('link', { name: 'Pancakes aux noix' }).click()
    else await page.goBack()
    await expect(page).toHaveURL(RECIPE)
    await expect(step(page)).toHaveText('Pancakes aux noix')
    await expect.poll(() => page.evaluate(() => window.scrollY), back).toBe(0)
  }
})

test('les recettes en cours se retrouvent depuis tout écran, sauf celle affichée', async ({ page }) => {
  await page.goto('/')
  await expect(panel(page)).toHaveCount(0)
  await startOther(page, 'pesto')
  await cookUntil(page, 3)
  await openPanel(page)
  await expect(recipes(page)).toHaveText([/Pesto.*Étape 2 sur 4/])
  for (const path of ['/', '/favorites', '/shopping', '/settings']) {
    await page.goto(path)
    await openPanel(page)
    await expect(recipes(page), path).toHaveText([/Pesto.*Étape 2/, /Pancakes aux noix.*Étape 3/])
  }
  await page.goto(RECIPE)
  await openPanel(page)
  await expect(recipes(page)).toHaveText([/Pesto/])

  await page.goto('/')
  await openPanel(page)
  await recipes(page).filter({ hasText: 'Pancakes' }).click()
  await expect(page).toHaveURL(`${RECIPE}/cook`)
  await expect(step(page)).toContainText('Étape 3 :')
  await expect(step(page)).toBeFocused()

  // Terminée, elle n'est plus en cours.
  for (let i = 0; i < 4; i++) await button(page, 'Suivante').click()
  await button(page, 'Terminer').click()
  await expect(page).toHaveURL(RECIPE)
  await page.goto('/')
  await openPanel(page)
  await expect(recipes(page)).toHaveText([/Pesto/])
})

test("passer d'une recette à l'autre ne s'empile pas dans l'historique", async ({ page }) => {
  await startOther(page, 'pesto')
  await page.goto(`${RECIPE}?servings=2`)
  // Pas même une étape de faite : elle reste pourtant en cours en la quittant.
  await page.getByRole('link', { name: 'Mode cuisine' }).click()
  await recipes(page).click()
  await expect(page).toHaveURL('/recipes/pesto/cook')
  await recipes(page).click()
  await expect(page).toHaveURL(`${RECIPE}/cook`)
  await expect(step(page)).toContainText('Étape 1 :')
  await recipes(page).click()
  await expect(page).toHaveURL('/recipes/pesto/cook')
  await page.goBack()
  await expect(page).toHaveURL(`${RECIPE}?servings=2`)
})

test('plusieurs minuteurs : tous pour la recette affichée, le prochain et leur nombre pour les autres', async ({
  page,
}) => {
  await startOther(page, 'pesto')
  await cookUntil(page, 4)
  await button(page, 'Lancer un minuteur de 15 min').click()
  await button(page, 'Suivante').click()
  await button(page, 'Lancer un minuteur de 2 min').click()
  await button(page, 'Suivante').click()
  await openPanel(page)
  await expect(panel(page).getByRole('listitem')).toHaveText([
    /Étape 5/,
    /Étape 4/,
    'Recettes en cours',
    /Pesto/,
  ])

  await recipes(page).click()
  await expect(page).toHaveURL('/recipes/pesto/cook')
  // Choisir une recette réduit le panneau, juste après le changement d'adresse.
  await expect(panel(page).getByRole('button', { expanded: true })).toHaveCount(0)
  await openPanel(page)
  await expect(panel(page).getByRole('listitem')).toHaveText([/Pancakes.*2 minuteurs.*Étape 5/])
})

test('le panneau suit le doigt, sans toucher ce qui est dessous', async ({ page }) => {
  await startOther(page, 'pesto')
  await page.goto('/')
  const bar = panel(page).getByRole('button', { name: 'Recettes et minuteurs en cours' })
  const box = await recipes(page).boundingBox()
  const from = { x: (box?.x ?? 0) + 40, y: (box?.y ?? 0) + 20 }
  await swipe(page, from, 0, -100)
  await expect(bar).toHaveAttribute('aria-expanded', 'true')
  await expect(page).toHaveURL('/')
  // La barre monte pendant l'ouverture.
  await panel(page).evaluate((element) =>
    Promise.all(element.getAnimations({ subtree: true }).map(({ finished }) => finished)),
  )
  const opened = await bar.boundingBox()
  await swipe(page, { x: from.x, y: (opened?.y ?? 0) + 10 }, 0, 80)
  await expect(bar).toHaveAttribute('aria-expanded', 'false')
})

for (const place of ['la fiche', 'le mode cuisine', 'le panneau']) {
  test(`abandonner depuis ${place}, puis annuler`, async ({ page }) => {
    await startOther(page, 'pesto')
    await cookUntil(page, 4)
    await button(page, 'Lancer un minuteur de 15 min').click()
    await button(page, 'Suivante').click()
    const undo = button(page, /^Annuler l'abandon/)

    if (place === 'la fiche') {
      await page.goto(RECIPE)
      await button(page, 'Abandonner').click()
    } else if (place === 'le mode cuisine') {
      await button(page, 'Étape 5 sur 7').click()
      await button(page, 'Abandonner la recette').click()
      await expect(page).toHaveURL(RECIPE)
    } else {
      await page.goto('/')
      await openPanel(page)
      await button(page, 'Abandonner : Pancakes aux noix').click()
      await expect(panel(page)).toContainText('Abandonnée')
    }
    await expect(page.getByText('Recette abandonnée, minuteurs arrêtés.')).toBeAttached()
    await expect(panel(page)).not.toContainText('Étape 4')
    if (place !== 'le mode cuisine') await expect(undo).toBeFocused()

    await undo.click()
    await expect(undo).toBeHidden()
    await page.goto('/')
    await openPanel(page)
    await expect(panel(page).getByRole('listitem')).toHaveText([/Pesto/, /Pancakes.*Étape 5 sur 7.*Étape 4/])

    // Sans annuler : 5 s, puis elle est à recommencer.
    await button(page, 'Abandonner : Pancakes aux noix').click()
    await expect(undo).toBeVisible()
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    await page.clock.runFor(5000)
    await expect(panel(page).getByRole('listitem')).toHaveText([/Pesto/])
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
    await page.goto(RECIPE)
    await expect(page.getByRole('link', { name: 'Mode cuisine' }).first()).toBeVisible()
    await expect(undo).toBeHidden()
  })
}

test('un minuteur se termine sur un autre écran', async ({ page }) => {
  await page.goto(RECIPE)
  await button(page, 'Lancer un minuteur de 2 min').click()
  await expect(panel(page)).toContainText('Étape 5')
  await page.getByRole('link', { name: 'Toutes les recettes' }).click()
  await openMenu(page)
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
  await page
    .getByRole('link', { name: /^Reprendre/ })
    .first()
    .click()
  await button(page, 'Suivante').click()
  await panel(page).getByRole('button', { name: 'Étape 4' }).click()
  await expect(page).toHaveURL(`${RECIPE}/cook?servings=6`)
  await page.getByRole('link', { name: 'Pancakes aux noix' }).click()
  await panel(page).getByRole('button', { name: 'Étape 4' }).click()
  await expect(page).toHaveURL(`${RECIPE}/cook?servings=6`)
})

test("glisser à l'horizontale change d'étape", async ({ page }) => {
  await cookUntil(page, 2)
  const width = page.viewportSize()?.width ?? 0
  const y = 150
  const left = () => swipe(page, { x: 250, y }, -180, 0)
  await left()
  await expect(step(page)).toContainText('Étape 3 :')
  await swipe(page, { x: 60, y }, 180, 0)
  await expect(step(page)).toContainText('Étape 2 :')
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)

  // Le bord est au geste retour du téléphone, et un défilement n'est pas un glissement.
  await swipe(page, { x: 5, y }, 180, 0)
  await swipe(page, { x: 200, y: y + 50 }, -70, -100)
  await expect(step(page)).toContainText('Étape 2 :')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)

  // À la dernière étape, glisser ne termine pas la recette.
  for (let i = 0; i < 5; i++) await button(page, 'Suivante').click()
  await expect(step(page)).toContainText('Étape 7 :')
  await left()
  await expect(page).toHaveURL(`${RECIPE}/cook`)
  await expect(step(page)).toContainText('Étape 7 :')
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
    panel(page).getByRole('button', { name: 'Étape 4' }),
    page.getByRole('alert').getByRole('button', { name: 'OK' }),
    recipes(page).and(page.getByRole('link', { name: 'Pesto' })),
    recipes(page).and(page.getByRole('link', { name: 'Houmous' })),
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
    await audit('étape')
    await openPanel(page)
    await expect(panel(page)).toContainText('bientôt fini')
    await audit('panneau ouvert')
    await button(page, 'Étape 6 sur 7').click()
    await audit('liste des étapes')
    await page.clock.fastForward('00:15')
    await expect(page.getByRole('alert')).toBeVisible()
    await audit('minuteur terminé')
    await page.getByRole('link', { name: 'Pancakes aux noix' }).click()
    await expect(page.getByRole('heading', { name: 'Préparation' })).toBeVisible()
    await audit('fiche')
  })
}
