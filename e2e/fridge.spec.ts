import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import codes from '../src/fridge/codes.json' with { type: 'json' }
import vectors from '../src/fridge/vectors.json' with { type: 'json' }
import { button, call, dialog, install, title } from './importing'
import { openMenu, settle } from './navigation'

/** L'analyse est faite par Android : le faux pont dit ce qu'il aurait vu sur la photo. */

type Food = { vector: number[]; codes: string[]; lines: object[]; hasBadCode: boolean; light: number }
type Bridge = {
  status: { isAvailable: boolean; isReady: boolean; size: number }
  looks: { isWhole: boolean; image: string; finder: string; reader: string; characters: string }[]
  cleared: number
  answer?: { resolve(result: object): void; reject(error: object): void }
  emit(event: string, data: object): void
}
const bridge = <T>(page: Page, read: (bridge: Bridge) => T) =>
  page.evaluate(`(${read})(window.fridge)`) as Promise<T>

const toVector = (name: keyof typeof vectors) => {
  const bytes = Buffer.from(vectors[name], 'base64')
  const values = Array.from({ length: bytes.length / 2 }, (_, index) => bytes.readInt16LE(index * 2))
  return values.map((value) => value / Math.hypot(...values))
}
const food = (changes: Partial<Food> = {}) => ({
  box: [100, 100, 300, 300],
  vector: Array(768).fill(0),
  lines: [],
  codes: [],
  hasBadCode: false,
  light: 0.5,
  sharpness: 200,
  ...changes,
})
/** Reconnu à son code-barres. */
const sure = (name: keyof typeof codes, changes: Partial<Food> = {}) =>
  food({ codes: [`${Number.parseInt(codes[name].split(' ')[0] as string, 36)}`], ...changes })
/** À mi-chemin entre deux produits. */
const unsure = (a: keyof typeof vectors, b: keyof typeof vectors) => {
  const other = toVector(b)
  return food({ vector: toVector(a).map((value, index) => (value + (other[index] ?? 0)) / 2) })
}

type Options = { isOn?: boolean; isAvailable?: boolean; isReady?: boolean }

async function start(page: Page, { isOn = true, isAvailable = true, isReady = true }: Options = {}) {
  await install(page)
  await page.addInitScript(
    ({ isOn, status }) => {
      if (!localStorage.getItem('settings'))
        localStorage.setItem('settings', JSON.stringify({ fridge: isOn }))
      const capacitor = Reflect.get(window, 'Capacitor')
      const listeners: Record<string, (data: object) => void> = {}
      const wait = () =>
        new Promise((resolve, reject) => {
          state.answer = { resolve, reject }
        })
      const state = {
        status,
        looks: [] as object[],
        cleared: 0,
        answer: undefined as object | undefined,
        emit: (event: string, data: object) => listeners[event]?.(data),
      }
      const calls: Record<string, (options: object) => unknown> = {
        getStatus: () => state.status,
        download: wait,
        stop: () => (state.answer as { reject(error: object): void }).reject({ code: 'STOPPED' }),
        clear: () => {
          state.cleared++
        },
        look: (options) => {
          state.looks.push(options)
          return wait()
        },
      }
      Object.assign(window, { fridge: state })
      capacitor.PluginHeaders.push({
        name: 'Fridge',
        methods: [
          { name: 'addListener' },
          ...['removeListener', ...Object.keys(calls)].map((name) => ({ name, rtype: 'promise' })),
        ],
      })
      const { nativePromise, nativeCallback } = capacitor
      capacitor.nativePromise = async (plugin: string, method: string, options: object) =>
        plugin === 'Fridge' ? calls[method]?.(options) : nativePromise(plugin, method, options)
      capacitor.nativeCallback = (
        plugin: string,
        method: string,
        options: { eventName: string },
        listener: (data: object) => void,
      ) => {
        if (plugin === 'Fridge') listeners[options.eventName] = listener
        return plugin === 'Fridge' ? options.eventName : nativeCallback(plugin, method, options, listener)
      }
    },
    { isOn, status: { isAvailable, isReady, size: 75_966_740 } },
  )
}

async function takePhoto(page: Page, name: string | RegExp = /^(Prendre une|Autre) photo$/) {
  const chooser = page.waitForEvent('filechooser')
  await button(page, name).click()
  await (await chooser).setFiles('e2e/recipes/crepes.webp')
}

/** Ce qu'Android répond à la photo en cours. */
async function answer(page: Page, ...foods: object[]) {
  await expect.poll(() => bridge(page, ({ answer }) => !!answer)).toBe(true)
  await page.evaluate((foods) => {
    const state = Reflect.get(window, 'fridge')
    const { resolve } = state.answer
    state.answer = undefined
    resolve({ foods })
  }, foods)
}

const products = (page: Page) => page.getByRole('main').getByRole('heading', { level: 2 })
const product = (page: Page, name: string) => page.getByRole('listitem').filter({ hasText: name })

async function checkAccessibility(page: Page) {
  await settle(page)
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  }
}

test("désactivée d'office : activée dans les réglages, elle demande un téléchargement", async ({ page }) => {
  await start(page, { isOn: false, isReady: false })
  await page.goto('/')
  await expect(title(page)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Dans mon frigo' })).toHaveCount(0)
  await expect.poll(() => bridge(page, ({ cleared }) => cleared)).toBe(1)
  await page.goto('/fridge')
  await expect(title(page)).toHaveText('Page introuvable')

  await page.goto('/settings')
  const option = page.getByRole('switch', { name: 'Dans mon frigo' })
  await expect(option).not.toBeChecked()
  await expect(page.getByText('76 Mo à télécharger')).toBeVisible()
  await option.check()
  await page.getByRole('link', { name: 'Ouvrir "Dans mon frigo"' }).click()
  await expect(title(page)).toHaveText('Dans mon frigo')
  await expect(button(page, 'Prendre une photo')).toBeHidden()
  await checkAccessibility(page)

  await button(page, 'Télécharger (76 Mo)').click()
  await bridge(page, ({ emit }) => emit('download', { percent: 42 }))
  await expect(page.getByText('Téléchargement : 42 % de 76 Mo')).toBeVisible()
  await expect(page.getByRole('progressbar')).toHaveAttribute('value', '42')
  await checkAccessibility(page)
  await button(page, 'Arrêter').click()
  await expect(page.getByText('déjà téléchargé est gardé')).toBeVisible()

  await button(page, 'Reprendre le téléchargement').click()
  await bridge(page, ({ answer }) => answer?.reject({ code: 'OFFLINE' }))
  await expect(page.getByRole('alert')).toContainText('La connexion a été perdue')
  await checkAccessibility(page)
  await button(page, 'Réessayer').click()
  await bridge(page, ({ answer }) => answer?.resolve({}))
  await expect(button(page, 'Prendre une photo')).toBeVisible()
  await expect(page.getByText('Pour une bonne photo')).toBeVisible()
  await checkAccessibility(page)
})

test("téléphone trop ancien : l'option le dit, même reprise d'un autre téléphone", async ({ page }) => {
  await start(page, { isAvailable: false, isReady: false })
  await page.goto('/settings')
  const option = page.getByRole('switch', { name: 'Dans mon frigo' })
  await expect(option).toBeDisabled()
  await expect(option).not.toBeChecked()
  await expect(page.getByText('Pas sur ce téléphone')).toBeVisible()
  await page.goto('/')
  await openMenu(page)
  await expect(page.getByRole('link', { name: 'Dans mon frigo' })).toHaveCount(0)
})

test('une photo, plusieurs produits, puis les recettes qui les utilisent le mieux', async ({ page }) => {
  await start(page)
  await page.goto('/')
  await page.getByRole('link', { name: 'Dans mon frigo' }).last().click()
  await takePhoto(page)
  await expect(page.getByText('Recherche des produits...').last()).toBeVisible()
  await expect.poll(() => bridge(page, ({ looks }) => looks.length)).toBe(1)
  // Android ouvre ces fichiers lui-même : pas de contenu intégré au code.
  for (const file of await bridge(page, ({ looks }) =>
    looks.flatMap((look) => [look.finder, look.reader, look.characters]),
  ))
    expect(file).toMatch(/^\/assets\//)
  await bridge(page, ({ emit }) => emit('look', { food: 2, foods: 3 }))
  await expect(page.getByText('Produit 2 sur 3...').last()).toBeVisible()
  await checkAccessibility(page)
  await answer(page, sure('beurre'), sure('œufs'), sure('beurre'))
  await expect(products(page)).toHaveText(['beurre', 'œufs'])
  await checkAccessibility(page)

  await takePhoto(page)
  await answer(page, sure('farine'))
  await expect(products(page)).toHaveText(['farine', 'beurre', 'œufs'])
  await button(page, /^Voir \d+ recettes$/).click()
  await expect(page).toHaveURL('/?with=farine&with=beurre&with=%C5%93ufs')
  await expect(page.getByText(/^Avec farine, beurre, œufs$/).first()).toBeVisible()
  await expect(button(page, /^Avec 3 produits/)).toBeVisible()
  await checkAccessibility(page)

  // Le retour ramène aux produits, sans les avoir perdus.
  await call(page, 'back')
  await expect(products(page)).toHaveText(['farine', 'beurre', 'œufs'])
  await button(page, 'Retirer : beurre').click()
  await expect(products(page)).toHaveText(['farine', 'œufs'])
  await page.reload()
  await expect(products(page)).toHaveText(['farine', 'œufs'])

  await button(page, 'Tout retirer').click()
  await dialog(page).getByRole('button', { name: 'Tout retirer' }).click()
  await expect(page.getByText('Pour une bonne photo')).toBeVisible()
})

test('un doute : trois réponses au plus, un nom à écrire, ou une autre photo', async ({ page }) => {
  await start(page)
  await page.goto('/fridge')
  await takePhoto(page)
  await answer(page, unsure('citron', 'orange'), food(), food({ light: 0.05 }))
  await expect(products(page)).toHaveText(['Lequel ?', 'Produit non reconnu', 'Produit non reconnu'])
  await expect(page.getByText('Prenez le produit seul, de plus près.')).toHaveCount(1)
  await expect(page.getByText('La photo est trop sombre')).toBeVisible()
  await expect(button(page, /^Voir/)).toHaveCount(0)
  await checkAccessibility(page)

  await button(page, 'Autre...').click()
  await expect(dialog(page).getByText('Prenez le produit seul, de plus près.')).toBeVisible()
  await button(page, 'Fermer').click()
  await button(page, 'citron').click()
  await expect(products(page).first()).toHaveText('citron')
  await button(page, 'Corriger : citron').click()
  await expect(dialog(page).getByRole('button', { name: 'orange' })).toBeVisible()
  await expect(dialog(page).getByRole('button', { name: 'citron', exact: true })).toHaveCount(0)
  await dialog(page).getByLabel('Son nom').fill('Pêch')
  await dialog(page).getByRole('button', { name: 'pêche' }).click()
  await expect(products(page).first()).toHaveText('pêche')

  await button(page, 'Écrire son nom').first().click()
  await checkAccessibility(page)
  await dialog(page).getByLabel('Son nom').fill('Bananes')
  await button(page, 'Valider').click()
  await expect(products(page)).toHaveText(['pêche', 'bananes', 'Produit non reconnu'])

  await takePhoto(page, 'Reprendre la photo')
  await answer(page, sure('miel'))
  await expect(products(page)).toHaveText(['pêche', 'bananes', 'miel'])
})

test('un seul produit : la photo entière remplace ses morceaux', async ({ page }) => {
  await start(page)
  await page.goto('/fridge')
  await takePhoto(page)
  await answer(page, sure('miel'))
  await expect(button(page, "C'est un seul produit")).toHaveCount(0)
  await takePhoto(page)
  await answer(page, food(), food())
  await expect(page.getByText('2 produits sur cette photo.')).toBeVisible()
  await button(page, "C'est un seul produit").click()
  await answer(page, sure('beurre'))
  await expect(products(page)).toHaveText(['beurre', 'miel'])
  expect(await bridge(page, ({ looks }) => looks.map(({ isWhole }) => isWhole))).toEqual([false, false, true])
})

test('photo impossible à analyser : elle se reprend, et les autres produits restent', async ({ page }) => {
  await start(page)
  await page.goto('/fridge')
  await takePhoto(page)
  await answer(page, sure('miel'))
  await takePhoto(page)
  await expect.poll(() => bridge(page, ({ answer }) => !!answer)).toBe(true)
  await bridge(page, ({ answer }) => answer?.reject({ code: 'FAILED' }))
  await expect(page.getByText("Impossible d'analyser la photo : reprenez-la.")).toBeVisible()
  await expect(products(page)).toHaveText(['Produit non reconnu', 'miel'])

  await takePhoto(page, 'Reprendre la photo')
  await answer(page, unsure('citron', 'orange'))
  await expect(page.getByText("Impossible d'analyser la photo : reprenez-la.")).toBeHidden()
  await button(page, 'Autre...').click()
  await takePhoto(page, 'Reprendre la photo')
  await expect.poll(() => bridge(page, ({ answer }) => !!answer)).toBe(true)
  await bridge(page, ({ answer }) => answer?.reject({ code: 'FAILED' }))
  await expect(page.getByText("Impossible d'analyser la photo : reprenez-la.")).toBeVisible()
  await expect(products(page)).toHaveText(['Lequel ?', 'miel'])
})

test('date limite proche : un rappel, sans plus', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-24T18:00:00') })
  await start(page)
  await page.goto('/fridge')
  await takePhoto(page)
  const date = (text: string) => ({ lines: [{ text, height: 0.05 }] })
  await answer(
    page,
    sure('beurre', date("À consommer jusqu'au 26/12/26")),
    sure('mozzarella', date("À consommer jusqu'au 12/01/27")),
    sure('miel', date('À consommer de préférence avant le 25/12/26')),
  )
  await expect(page.getByText('À consommer vite')).toHaveCount(1)
  await expect(product(page, 'beurre')).toContainText("À consommer vite : jusqu'au 26 décembre.")
  // Demain, le frigo aura changé.
  await page.clock.fastForward('05:00:00')
  await page.reload()
  await expect(page.getByText('Pour une bonne photo')).toBeVisible()
})

test('aucune recette avec ces produits : la suite est sur Internet', async ({ page }) => {
  await start(page)
  await page.goto('/fridge')
  await takePhoto(page)
  await answer(page, food())
  await button(page, 'Écrire son nom').click()
  await dialog(page).getByLabel('Son nom').fill('papaye')
  await button(page, 'Valider').click()
  await expect(product(page, 'papaye')).toContainText('Aucune recette')
  await expect(page.getByText("Aucune de vos recettes n'utilise ce produit.")).toBeVisible()
  await button(page, 'Chercher sur Internet').click()
  await expect
    .poll(() =>
      page.evaluate(() =>
        (Reflect.get(window, 'webCalls') as { options: { url?: string } }[]).map(
          ({ options }) => options.url,
        ),
      ),
    )
    .toContain('https://www.google.com/search?q=recette+v%C3%A9g%C3%A9tarienne+papaye&hl=fr')
  await button(page, 'Fermer et revenir aux recettes').click()
  await expect(page.getByText('Aucune recette ne correspond à vos produits.')).toBeVisible()
  await call(page, 'back')
  await expect(products(page)).toHaveText(['papaye'])
})

test('dans la liste, les produits du frigo se combinent aux filtres et se retirent', async ({ page }) => {
  await start(page)
  await page.goto('/?with=banane&type=SNACK')
  await expect(products(page).first()).toBeVisible()
  await button(page, /^Avec banane/).click()
  await expect(page).toHaveURL('/?type=SNACK')

  await page.goto('/?with=papaye')
  await expect(page.getByText('Aucune recette ne correspond à vos produits.')).toBeVisible()
  await expect(button(page, 'Chercher sur Internet')).toBeVisible()
})

test('police à 200 % : rien ne dépasse', async ({ page }) => {
  await start(page)
  await page.goto('/fridge')
  await takePhoto(page)
  await answer(page, sure('sauce ou pulpe de tomate'), unsure('citron', 'orange'), food())
  await expect(products(page)).toHaveCount(3)
  await page.addStyleTag({ content: 'html { font-size: 200% }' })
  const overflow = () =>
    page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(await overflow()).toBeLessThanOrEqual(0)
})
