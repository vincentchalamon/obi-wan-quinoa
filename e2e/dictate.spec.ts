import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { button, dialog, install, title } from './importing'

/** Dit les mots l'un après l'autre. "·" : un silence. */
async function say(page: Page, text: string, from = 0) {
  let at = from
  const words = text.split(' ').flatMap((text) => {
    at += text === '·' ? 2000 : 300
    return text === '·' ? [] : [{ text, at }]
  })
  await page.evaluate((words) => Reflect.get(window, 'hear')('segment', { words }), words)
}

const RECIPE =
  "Gratin de courges · pour 4 personnes · 500 g de courge · 20 cl de crème · une gousse d'ail · Éplucher la courge · Enfourner pendant 40 minutes"

test.beforeEach(async ({ page }) => {
  await install(page)
  await page.goto('/')
  await button(page, 'Ajouter une recette').click()
  await button(page, 'Dicter la recette').click()
  await expect(title(page)).toHaveText('Quelle recette ?')
})

test("la recette se range pendant la dictée, puis se relit et s'enregistre", async ({ page }) => {
  await say(page, RECIPE)
  await expect(title(page)).toHaveText('Gratin de courges')
  await expect(page.getByText('4 portions')).toBeVisible()
  await expect(page.getByText('3 ingrédients')).toBeVisible()
  await expect(page.getByText('2 étapes')).toBeVisible()

  await button(page, 'Terminer').click()
  await expect(title(page)).toHaveText('Relire la recette')
  await expect(page.getByLabel('Titre')).toHaveValue('Gratin de courges')
  await button(page, /500 g.*courge/).click()
  await dialog(page).getByLabel('Ingrédient').fill('600 g de courge')
  await button(page, 'Valider').click()
  await expect(button(page, /600 g.*courge/)).toBeVisible()
})

test('une quantité se corrige à la voix', async ({ page }) => {
  await say(page, 'Gâteau · 200 g de sucre · non 150 g')
  await expect(page.getByRole('listitem').filter({ hasText: 'sucre' })).toContainText('150 g')
})

test('une pause garde ce qui est dit', async ({ page }) => {
  await say(page, 'Gratin · 500 g de courge')
  await button(page, "Mettre l'écoute en pause").click()
  await expect(page.getByRole('status')).toHaveText('En pause')
  await button(page, "Reprendre l'écoute").click()
  await say(page, '20 cl de crème', 9000)
  await expect(page.getByText('2 ingrédients')).toBeVisible()
})

test('abandonner demande un accord', async ({ page }) => {
  await say(page, RECIPE)
  await button(page, 'Abandonner la dictée').click()
  await expect(dialog(page)).toContainText('Il faudra redire toute la recette.')
  await dialog(page).getByRole('button', { name: 'Abandonner', exact: true }).click()
  await expect(page).toHaveURL('/')
})

test('sans micro, la page dit quoi faire', async ({ page }) => {
  await page.evaluate(() => Reflect.get(window, 'endDictation')('DENIED'))
  await expect(page.getByRole('status')).toHaveText(
    'Micro refusé. Autorisez-le dans les réglages du téléphone.',
  )
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`accessibilité et texte à 200 %, thème ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%'
    })
    const check = async (step: string) => {
      expect((await new AxeBuilder({ page }).analyze()).violations, step).toEqual([])
      const overflow = () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      expect(await page.evaluate(overflow), step).toBe(0)
    }
    await check('au début')
    await say(page, RECIPE)
    await expect(page.getByText('2 étapes')).toBeVisible()
    await check('pendant la dictée')
    await button(page, 'Terminer').click()
    await expect(title(page)).toHaveText('Relire la recette')
    await check('à la relecture')
  })
}
