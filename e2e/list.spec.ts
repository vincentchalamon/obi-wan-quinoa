import { readdirSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { settle } from './navigation'

const cards = (page: Page) => page.getByRole('main').getByRole('heading', { level: 2 })
const search = (page: Page) => page.getByRole('searchbox', { name: 'Rechercher une recette' })

async function scrollToEnd(page: Page) {
  await expect(async () => {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await expect(page.getByRole('button', { name: 'Afficher plus' })).toBeHidden({ timeout: 200 })
  }).toPass()
}

test('le défilement charge toutes les recettes, sans doublon', async ({ page }) => {
  await page.goto('/')
  await scrollToEnd(page)
  const titles = await cards(page).allTextContents()
  expect(new Set(titles).size).toBe(titles.length)
  expect(titles).toHaveLength(readdirSync('e2e/recipes').filter((file) => file.endsWith('.json')).length)
})

test('deux recettes par ligne, même sur un téléphone de 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  const tops = await page
    .getByRole('main')
    .getByRole('listitem')
    .evaluateAll((items) => items.map((item) => item.getBoundingClientRect().top))
  // La grande recette d'abord, puis deux par ligne.
  expect(tops.length).toBeGreaterThan(2)
  expect(tops[2]).toBe(tops[1])
})

test("la recherche filtre pendant la frappe et se garde dans l'adresse", async ({ page }) => {
  await page.goto('/')
  await search(page).pressSequentially('framboise')
  await expect(cards(page)).toHaveText(['Verrine chocolat framboise'])
  await expect(page).toHaveURL('/?q=framboise')
  await page.reload()
  await expect(search(page)).toHaveValue('framboise')
  await expect(cards(page)).toHaveText(['Verrine chocolat framboise'])
})

test('aucun résultat : la recherche continue sur Internet', async ({ page, context }) => {
  await context.route('https://www.google.com/**', (route) => route.fulfill({ body: 'Résultats' }))
  await page.goto('/?q=licorne&type=SAUCE&diet=GLUTEN_FREE')
  await expect(page.getByText('Aucune recette ne correspond à "licorne".')).toBeVisible()
  // Les filtres n'y sont pour rien.
  await expect(page.getByRole('button', { name: /sans filtre|Effacer/ })).toBeHidden()

  const link = page.getByRole('link', { name: 'Chercher sur Internet' })
  await expect(link).toHaveAccessibleDescription(/^Pour garder une recette trouvée/)
  const popup = page.waitForEvent('popup')
  await link.click()
  const { searchParams } = new URL((await popup).url())
  expect(searchParams.get('q')).toBe('recette végétarienne licorne sauce sans gluten')
  // De retour, la recherche est toujours là.
  await expect(search(page)).toHaveValue('licorne')
})

test('aucun résultat : les recettes cachées par les filtres passent avant Internet', async ({ page }) => {
  await page.goto('/?q=houmous&type=DESSERT')
  await expect(page.getByText('Aucune recette ne correspond à "houmous" avec ces filtres.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Chercher sur Internet' })).toBeVisible()
  await page.getByRole('button', { name: 'Voir 1 recette sans filtre' }).click()
  await expect(cards(page)).toHaveText(['Houmous'])
  await expect(search(page)).toHaveValue('houmous')
  await expect(page).toHaveURL('/?q=houmous')
})

test('aucun résultat sans texte : rien à chercher sur Internet', async ({ page }) => {
  await page.goto('/?mine=true')
  await expect(page.getByText('Aucune recette ne correspond à ces filtres.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Chercher sur Internet' })).toBeHidden()
  await page.getByRole('button', { name: 'Effacer les filtres' }).click()
  await expect(cards(page).first()).toBeVisible()
  await expect(page).toHaveURL('/')
})

test('le panneau applique les filtres, puis chacun se retire', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Filtres' }).click()
  const panel = page.getByRole('dialog', { name: 'Filtres' })
  await panel.getByRole('checkbox', { name: 'Dessert' }).check()
  await panel.getByRole('checkbox', { name: 'Sans gluten' }).check()
  await panel.getByRole('radio', { name: '300' }).check()
  await expect(panel.getByRole('group', { name: 'Calories par portion 300 kcal max' })).toBeVisible()
  await panel.getByRole('button', { name: 'Voir 2 recettes' }).click()
  await expect(panel).toBeHidden()
  await expect(cards(page)).toHaveText(['Riz au lait', 'Verrine chocolat framboise'])

  await page.getByRole('button', { name: '300 kcal max' }).click()
  await expect(cards(page)).toHaveText(['Mousse au chocolat', 'Riz au lait', 'Verrine chocolat framboise'])
  await expect(page).toHaveURL('/?type=DESSERT&diet=GLUTEN_FREE')
})

test("plusieurs saisons : l'une ou l'autre, retirées une par une", async ({ page }) => {
  await page.goto('/?q=tarte')
  await page.getByRole('button', { name: 'Filtres' }).click()
  const panel = page.getByRole('dialog', { name: 'Filtres' })
  await panel.getByRole('checkbox', { name: 'Été' }).check()
  await expect(panel.getByRole('button', { name: 'Aucune recette' })).toBeVisible()
  await panel.getByRole('checkbox', { name: 'Hiver' }).check()
  await panel.getByRole('button', { name: 'Voir 2 recettes' }).click()
  await expect(page).toHaveURL('/?q=tarte&season=SUMMER&season=WINTER')
  await page.getByRole('button', { name: 'Été' }).click()
  await expect(cards(page)).toHaveText(['Tarte aux poireaux', 'Tarte aux pommes'])
  await expect(page).toHaveURL('/?q=tarte&season=WINTER')
})

test("allergènes à éviter : ni l'un ni l'autre, retirés un par un", async ({ page }) => {
  await page.goto('/?type=DESSERT')
  await page.getByRole('button', { name: 'Filtres' }).click()
  const allergens = page.getByRole('group', { name: 'Allergènes à éviter' })
  await expect(allergens.getByRole('checkbox')).toHaveCount(14)
  await allergens.getByRole('checkbox', { name: 'Gluten' }).check()
  await expect(page.getByRole('button', { name: 'Voir 3 recettes' })).toBeVisible()
  await allergens.getByRole('checkbox', { name: 'Fruits à coque' }).check()
  await page.getByRole('button', { name: 'Voir 2 recettes' }).click()
  await expect(cards(page)).toHaveText(['Mousse au chocolat', 'Riz au lait'])
  await expect(page).toHaveURL('/?type=DESSERT&without=GLUTEN&without=NUTS')

  await page.getByRole('button', { name: 'Sans fruits à coque' }).click()
  await expect(cards(page)).toHaveText(['Mousse au chocolat', 'Riz au lait', 'Verrine chocolat framboise'])
  await expect(page).toHaveURL('/?type=DESSERT&without=GLUTEN')
})

test('la recherche se change et se vide dans les filtres, et suffit pour effacer', async ({ page }) => {
  await page.goto('/?q=chocolat')
  await page.getByRole('button', { name: 'Filtres' }).click()
  const panel = page.getByRole('dialog', { name: 'Filtres' })
  const field = panel.getByRole('searchbox', { name: 'Rechercher une recette' })
  await expect(field).toHaveValue('chocolat')
  await field.fill('houmous')
  await expect(panel.getByRole('button', { name: 'Voir 1 recette', exact: true })).toBeVisible()
  await panel.getByRole('button', { name: 'Vider la recherche' }).click()
  await expect(field).toHaveValue('')
  await field.fill('houmous')
  await panel.getByRole('button', { name: 'Voir 1 recette', exact: true }).click()
  await expect(panel).toBeHidden()
  await expect(page).toHaveURL('/?q=houmous')
  await expect(search(page)).toHaveValue('houmous')

  await page.getByRole('button', { name: 'Filtres' }).click()
  await panel.getByRole('button', { name: 'Effacer' }).click()
  await expect(page).toHaveURL('/')
})

test("la croix vide la recherche, sans ouvrir le clavier s'il est fermé", async ({ page }) => {
  await page.goto('/?q=houmous')
  const clear = page.getByRole('button', { name: 'Vider la recherche' })
  await clear.click()
  await expect(page).toHaveURL('/')
  await expect(search(page)).toHaveValue('')
  await expect(search(page)).not.toBeFocused()
  await expect(clear).toBeHidden()

  // En train d'écrire, on continue. Vidée avant d'être cherchée, elle ne revient pas.
  await search(page).fill('noix')
  await clear.click()
  await expect(search(page)).toBeFocused()
  await page.waitForTimeout(400)
  await expect(page).toHaveURL('/')

  await search(page).fill('noix')
  await expect(page).toHaveURL('/?q=noix')
  await clear.focus()
  await page.keyboard.press('Enter')
  await expect(search(page)).toBeFocused()
  await expect(page).toHaveURL('/')
})

test('le bouton compte les recettes, recherche comprise', async ({ page }) => {
  await page.goto('/?q=chocolat&type=DESSERT')
  await page.getByRole('button', { name: 'Filtres' }).click()
  const panel = page.getByRole('dialog', { name: 'Filtres' })
  const dessert = panel.getByRole('checkbox', { name: 'Dessert' })
  await expect(panel.getByRole('button', { name: 'Voir 2 recettes' })).toBeVisible()
  await panel.getByRole('radio', { name: '300' }).check()
  await expect(panel.getByRole('button', { name: 'Voir 1 recette', exact: true })).toBeVisible()

  await dessert.uncheck()
  await panel.getByRole('checkbox', { name: 'Sauce' }).check()
  const none = panel.getByRole('button', { name: 'Aucune recette' })
  await expect(none).toHaveAttribute('aria-disabled', 'true')
  await none.click({ force: true })
  await expect(panel).toBeVisible()

  await panel.getByRole('button', { name: 'Effacer' }).click()
  await expect(panel).toBeHidden()
  // Tout : la recherche aussi.
  await expect(page).toHaveURL('/')
  await expect(search(page)).toHaveValue('')

  // Plus rien à effacer : le bouton ne ferme pas le panneau.
  await page.getByRole('button', { name: 'Filtres' }).click()
  for (const all of await panel.getByRole('radio', { name: 'Tout' }).all()) await expect(all).toBeChecked()
  // Un clic forcé n'attend pas la fin du glissement.
  await settle(page)
  const clear = panel.getByRole('button', { name: 'Effacer' })
  await expect(clear).toHaveAttribute('aria-disabled', 'true')
  await clear.click({ force: true })
  await expect(panel).toBeVisible()
})

test('le curseur suit le doigt, cran par cran', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Filtres' }).click()
  const scale = page.getByRole('group', { name: 'Durée' })
  await settle(page)
  await scale.scrollIntoViewIfNeeded()
  const center = async (index: number) => {
    const { x, y, width } = (await scale.locator('label').nth(index).boundingBox()) ?? {
      x: 0,
      y: 0,
      width: 0,
    }
    return { x: x + width / 2, y: y + 18 }
  }
  const [from, to] = [await center(6), await center(1)]
  const client = await page.context().newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: { x: number; y: number }[]) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: points })
  await touch('touchStart', [from])
  for (let i = 1; i <= 8; i++)
    await touch('touchMove', [{ x: from.x + ((to.x - from.x) * i) / 8, y: from.y }])
  await expect(page.getByRole('group', { name: 'Durée 30 min max' })).toBeVisible()
  await touch('touchEnd', [])
  await expect(scale.getByRole('radio', { name: '30 min' })).toBeChecked()
})

for (const [name, last] of [
  ['Durée', '2 h'],
  ['Calories par portion', '1000'],
] as const) {
  test(`échelle "${name}" : tous les crans visibles, réglable au clavier`, async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Filtres' }).click()
    const scale = page.getByRole('group', { name })
    await settle(page)
    // Le plus petit téléphone : chaque cran garde 44 px.
    if (test.info().project.name === 'small-phone') await page.setViewportSize({ width: 320, height: 568 })
    const stops = await scale.locator('label').evaluateAll((labels) =>
      labels.map((label) => {
        const { left, right, width, height } = label.getBoundingClientRect()
        return { inside: left >= 0 && right <= window.innerWidth, size: Math.min(width, height) }
      }),
    )
    expect(stops).toHaveLength(7)
    for (const { inside, size } of stops) {
      expect(inside).toBe(true)
      expect(size).toBeGreaterThanOrEqual(44)
    }
    await scale.getByRole('radio', { name: 'Tout' }).focus()
    await page.keyboard.press('ArrowLeft')
    await expect(scale.getByRole('radio', { name: last, exact: true })).toBeChecked()
  })
}

test('durée maximale : le repos final compte, ou non', async ({ page }) => {
  await page.goto('/?type=DESSERT')
  await page.getByRole('button', { name: 'Filtres' }).click()
  const panel = page.getByRole('dialog', { name: 'Filtres' })
  const included = panel.getByRole('radio', { name: 'Repos compris' })
  await expect(included).toBeHidden()
  await panel.getByRole('radio', { name: '30 min' }).check()
  await expect(included).toBeChecked()
  await expect(panel.getByRole('button', { name: 'Aucune recette' })).toBeVisible()
  await panel.getByRole('radio', { name: 'Repos exclu' }).check()
  await expect(panel.getByRole('group', { name: 'Durée 30 min max, repos exclu' })).toBeVisible()
  await panel.getByRole('button', { name: 'Voir 2 recettes' }).click()
  await expect(cards(page)).toHaveText(['Mousse au chocolat', 'Verrine chocolat framboise'])
  await expect(page).toHaveURL('/?type=DESSERT&maxDuration=30&rest=excluded')

  await page.getByRole('button', { name: '30 min max, repos exclu' }).click()
  await expect(page).toHaveURL('/?type=DESSERT')
})

test('fermer le panneau ne change rien et rend le focus', async ({ page }) => {
  await page.goto('/?type=SAUCE')
  const open = page.getByRole('button', { name: 'Filtres' })
  await open.click()
  const panel = page.getByRole('dialog', { name: 'Filtres' })
  await panel.getByRole('checkbox', { name: 'Dessert' }).check()
  await panel.getByRole('button', { name: 'Revenir sans changer les filtres' }).click()
  await expect(panel).toBeHidden()
  await expect(page).toHaveURL('/?type=SAUCE')
  await expect(open).toBeFocused()

  await open.click()
  await expect(panel.getByRole('checkbox', { name: 'Dessert' })).not.toBeChecked()
  await expect(panel.getByRole('checkbox', { name: 'Sauce' })).toBeChecked()
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
})

test("au retour d'une fiche, la position est retrouvée", async ({ page }) => {
  await page.goto('/')
  await scrollToEnd(page)
  const last = cards(page).last()
  await last.scrollIntoViewIfNeeded()
  const before = await page.evaluate(() => window.scrollY)
  expect(before).toBeGreaterThan(1000)
  const title = await last.textContent()
  await last.click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(title ?? '')
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
  await page.goBack()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('On cuisine quoi ?')
  await expect(last).toBeInViewport()
  expect(Math.abs((await page.evaluate(() => window.scrollY)) - before)).toBeLessThan(2)
})

test('retour en haut, sans perdre les filtres', async ({ page }) => {
  await page.goto('/?diet=VEGETARIAN')
  await expect(cards(page).first()).toBeVisible()
  const up = page.getByRole('button', { name: 'Revenir en haut' })
  await expect(up).toBeHidden()
  await scrollToEnd(page)
  await up.click()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
  await expect(up).toBeHidden()
  await expect(page).toHaveURL('/?diet=VEGETARIAN')
})

test('la recherche et les filtres restent en haut pendant le défilement', async ({ page }) => {
  await page.goto('/?diet=VEGETARIAN')
  await expect(cards(page).first()).toBeVisible()
  const filters = page.getByRole('button', { name: 'Filtres 1 actif' })
  const before = await search(page).boundingBox()
  await scrollToEnd(page)
  await expect(search(page)).toBeInViewport({ ratio: 1 })
  await expect(filters).toBeInViewport({ ratio: 1 })
  // Le menu prend la place de la loupe, sans pousser le texte.
  expect((await search(page).boundingBox())?.x).toBe(before?.x)

  // Les résultats commencent sous la barre, sans revenir au titre.
  await search(page).fill('chocolat')
  await expect(page).toHaveURL('/?q=chocolat&diet=VEGETARIAN')
  await expect(cards(page).first()).toBeInViewport()
  await expect(search(page)).toBeFocused()
})

test('le menu suit le défilement : "Recettes" remonte sans perdre les filtres', async ({ page }) => {
  await page.goto('/?diet=VEGETARIAN')
  await expect(cards(page).first()).toBeVisible()
  const menu = page.getByRole('button', { name: 'Menu', exact: true })
  test.skip(!(await menu.isVisible()), 'sur écran large, les liens sont en haut de la page')
  await scrollToEnd(page)
  await menu.click()
  await page.getByRole('link', { name: 'Recettes', exact: true }).click()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
  await expect(page).toHaveURL('/?diet=VEGETARIAN')
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`liste et filtres accessibles, thème ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    await page.goto('/?type=DESSERT&type=SNACK&without=NUTS&recommended=true')
    await expect(cards(page).first()).toBeVisible()
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    await scrollToEnd(page)
    expect((await new AxeBuilder({ page }).analyze()).violations, 'barre collée').toEqual([])
    await page.goto('/?q=houmous&type=DESSERT')
    await expect(page.getByRole('link', { name: 'Chercher sur Internet' })).toBeVisible()
    expect((await new AxeBuilder({ page }).analyze()).violations, 'aucun résultat').toEqual([])
    await page.getByRole('button', { name: 'Filtres' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await settle(page)
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  })
}

test('pas de micro dans un navigateur', async ({ page }) => {
  await page.goto('/')
  await expect(search(page)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Dicter la recherche' })).toHaveCount(0)
})
