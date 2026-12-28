import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

/** L'APK, vu de la page : un faux pont Capacitor note les appels et répond à la place d'Android. */

const COOK = '/recipes/pancakes-aux-noix/cook'
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const step = (page: Page) => page.getByRole('heading', { level: 1 })

type Bridge = {
  /** Réponse d'Android, puis celle de l'utilisateur à la prochaine demande. */
  permission: string
  answer: string
  /** Étapes dont l'alarme est programmée, par identifiant. */
  alarms: Record<number, number>
  ringing: boolean
  /** Nom du document envoyé à l'impression. */
  printed?: string
  /** Écoute en cours, à laquelle le test répond. */
  listening?: { resolve(heard: { text?: string }): void; reject(error: { code: string }): void }
  /** Arrêt demandé, sans perdre ce qui a été dit. */
  stopped: boolean
  emit(event: string, data: object): void
}
const bridge = <T>(page: Page, read: (bridge: Bridge) => T) =>
  page.evaluate(`(${read})(window.bridge)`) as Promise<T>

const alarms = (page: Page) => bridge(page, ({ alarms }) => Object.values(alarms).sort())

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-24T18:00:00') })
  await page.addInitScript(() => {
    type Options = { id: number; step: number; name: string; eventName: string }
    const listeners: Record<string, (data: object) => void> = {}
    const state = {
      permission: 'prompt',
      answer: 'granted',
      alarms: {} as Record<number, number>,
      ringing: false,
      printed: undefined as string | undefined,
      listening: undefined as object | undefined,
      stopped: false,
      emit: (event: string, data: object) => listeners[event]?.(data),
    }
    const calls: Record<string, (options: Options) => unknown> = {
      checkPermissions: () => ({ notifications: state.permission }),
      requestPermissions: () => {
        if (state.permission !== 'granted') state.permission = state.answer
        return { notifications: state.permission }
      },
      schedule: ({ id, step }) => {
        state.alarms[id] = step + 1
      },
      cancel: ({ id }) => {
        delete state.alarms[id]
      },
      isAvailable: () => ({ available: true }),
      listen: () =>
        new Promise((resolve, reject) => {
          state.listening = { resolve, reject }
        }),
      stop: () => {
        state.stopped = true
      },
      print: ({ name }) => {
        state.printed = name
      },
    }
    const promise = (...names: string[]) => names.map((name) => ({ name, rtype: 'promise' }))
    const events = [{ name: 'addListener' }, ...promise('removeListener')]
    Object.assign(window, {
      bridge: state,
      CapacitorCustomPlatform: { name: 'android', plugins: {} },
      Capacitor: {
        PluginHeaders: [
          { name: 'Timers', methods: [...promise(...Object.keys(calls)), ...events] },
          { name: 'Print', methods: promise('print') },
          { name: 'Voice', methods: [...promise('isAvailable', 'listen', 'stop', 'cancel'), ...events] },
          { name: 'App', methods: [...promise('minimizeApp'), ...events] },
          { name: 'SystemBars', methods: promise('setStyle') },
        ],
        nativePromise: async (_plugin: string, method: string, options: Options) => calls[method]?.(options),
        nativeCallback: (
          _plugin: string,
          _method: string,
          { eventName }: Options,
          listener: (data: object) => void,
        ) => {
          listeners[eventName] = listener
          return eventName
        },
      },
      Audio: class {
        paused = true
        play() {
          this.paused = false
          state.ringing = true
          return Promise.resolve()
        }
        pause() {
          this.paused = true
          state.ringing = false
        }
      },
    })
  })
})

/** Minuteurs de l'étape 4 (15 min), puis de l'étape 5 (2 min). */
async function launchFirst(page: Page) {
  await page.goto(COOK)
  for (let i = 0; i < 3; i++) await button(page, 'Suivante').click()
  await button(page, 'Lancer un minuteur de 15 min').click()
}
async function launchSecond(page: Page) {
  await button(page, 'Suivante').click()
  // L'identifiant d'un minuteur vient de l'heure : un humain ne touche pas deux boutons en 100 ms.
  await page.clock.runFor(1000)
  await button(page, 'Lancer un minuteur de 2 min').click()
}

test("l'alarme suit le minuteur, et la page se tait", async ({ page }) => {
  await launchFirst(page)
  await expect.poll(() => alarms(page)).toEqual([4])
  await button(page, 'Pause').click()
  await expect.poll(() => alarms(page)).toEqual([])
  await button(page, 'Reprendre').click()
  await expect.poll(() => alarms(page)).toEqual([4])

  await page.clock.fastForward('15:00')
  await expect(page.getByRole('alert')).toBeVisible()
  expect(await bridge(page, ({ ringing }) => ringing)).toBe(false)
  await page.getByRole('alert').getByRole('button', { name: 'OK' }).click()
  await expect.poll(() => alarms(page)).toEqual([])
})

test('notifications refusées puis acceptées : tous les minuteurs ont leur alarme', async ({ page }) => {
  await page.addInitScript(() => Object.assign(Reflect.get(window, 'bridge'), { answer: 'denied' }))
  await launchFirst(page)
  await expect(page.getByText('Notifications refusées')).toBeVisible()
  await bridge(page, (state) => {
    state.answer = 'granted'
  })
  await launchSecond(page)
  await expect.poll(() => alarms(page)).toEqual([4, 5])
  await expect(page.getByText('Notifications refusées')).toBeHidden()
})

test("notifications refusées : la page sonne, jusqu'à l'accord donné dans les réglages", async ({ page }) => {
  await page.addInitScript(() => Object.assign(Reflect.get(window, 'bridge'), { answer: 'denied' }))
  await launchFirst(page)
  await launchSecond(page)
  await page.clock.fastForward('02:00')
  await expect.poll(() => bridge(page, ({ ringing }) => ringing)).toBe(true)

  await bridge(page, (state) => {
    state.permission = 'granted'
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect.poll(() => alarms(page)).toEqual([4])
  await expect(page.getByText('Notifications refusées')).toBeHidden()
})

test('toucher la notification ouvre son étape, sans perdre les portions ni le retour', async ({ page }) => {
  await page.goto('/')
  await page.goto('/recipes/pancakes-aux-noix?servings=6')
  await page.getByRole('link', { name: 'Mode cuisine' }).click()
  await expect(step(page)).toContainText('Étape 1 :')
  await bridge(page, ({ emit }) => emit('open', { recipeId: 'pancakes-aux-noix', step: 3 }))
  await expect(step(page)).toContainText('Étape 4 :')
  await expect(page).toHaveURL(`${COOK}?servings=6`)

  // Bouton retour d'Android : la fiche, puis la sortie, sans repasser par le mode cuisine.
  await page.getByRole('link', { name: 'Pancakes aux noix' }).click()
  await expect(page).toHaveURL('/recipes/pancakes-aux-noix?servings=6')
  await bridge(page, ({ emit }) => void setTimeout(() => emit('backButton', { canGoBack: true })))
  await expect(page).toHaveURL('/')
})

test("le PDF s'ouvre dans l'aperçu d'Android, au nom de la recette", async ({ page }) => {
  await page.goto('/recipes/houmous')
  await button(page, 'Enregistrer en PDF').click()
  expect(await bridge(page, ({ printed }) => printed)).toBe('Houmous')
})

const search = (page: Page) => page.getByRole('searchbox', { name: 'Rechercher une recette' })
const cards = (page: Page) => page.getByRole('main').getByRole('heading', { level: 2 })

async function dictate(page: Page) {
  await button(page, 'Dicter la recherche').click()
  await expect(search(page)).toHaveAttribute('placeholder', 'Je vous écoute...')
  await expect.poll(() => bridge(page, ({ listening }) => !!listening)).toBe(true)
}

test("dicter la recherche : la liste suit les mots, l'écoute s'arrête seule", async ({ page }) => {
  await page.goto('/?type=BREAKFAST')
  await dictate(page)
  await bridge(page, ({ emit }) => emit('partial', { text: 'une recette avec des noix' }))
  await expect(search(page)).toHaveValue('noix')
  await page.clock.runFor(300)
  await expect(page).toHaveURL('/?q=noix&type=BREAKFAST')

  await bridge(page, ({ listening }) => listening?.resolve({ text: 'Une recette de pancakes aux noix' }))
  await expect(button(page, 'Dicter la recherche')).toBeVisible()
  await page.clock.runFor(300)
  await expect(page).toHaveURL('/?q=pancakes+noix&type=BREAKFAST')
  await expect(search(page)).toHaveValue('pancakes noix')
  await expect(cards(page)).toHaveText(['Pancakes aux noix'])
})

test('toucher à nouveau le micro arrête, écrire annule', async ({ page }) => {
  await page.goto('/')
  await dictate(page)
  await button(page, "Arrêter l'écoute").click()
  expect(await bridge(page, ({ stopped }) => stopped)).toBe(true)
  await bridge(page, ({ listening }) => listening?.resolve({ text: 'houmous' }))
  await expect(search(page)).toHaveValue('houmous')

  await dictate(page)
  await search(page).fill('noix')
  await expect(button(page, 'Dicter la recherche')).toBeVisible()
  await bridge(page, ({ listening }) => listening?.resolve({ text: 'houmous' }))
  await page.clock.runFor(300)
  await expect(page).toHaveURL('/?q=noix')
  await expect(search(page)).toHaveValue('noix')
})

test("dictée ratée : le message dit quoi faire, l'ancienne recherche reste", async ({ page }) => {
  await page.goto('/?q=noix')
  await dictate(page)
  await bridge(page, ({ listening }) => listening?.resolve({ text: '' }))
  await expect(page.getByText('Rien entendu')).toBeVisible()
  await expect(search(page)).toHaveValue('noix')

  await dictate(page)
  await expect(page.getByText('Rien entendu')).toBeHidden()
  await bridge(page, ({ listening }) => listening?.reject({ code: 'DENIED' }))
  await expect(page.getByText('Micro refusé')).toBeVisible()
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  }

  // L'application est passée derrière : rien à dire.
  await dictate(page)
  await bridge(page, ({ listening }) => listening?.resolve({}))
  await expect(button(page, 'Dicter la recherche')).toBeVisible()
  await expect(page.getByText('Rien entendu')).toBeHidden()
  await expect(search(page)).toHaveValue('noix')
})

test('police à 200 % : le micro laisse de la place au texte', async ({ page }) => {
  await page.goto('/')
  await expect(button(page, 'Dicter la recherche')).toBeVisible()
  await page.addStyleTag({ content: 'html { font-size: 200% }' })
  const width = async () => (await search(page).boundingBox())?.width
  await expect.poll(width).toBeGreaterThan(55)
  await page.evaluate(() => window.scrollTo(0, 900))
  await expect.poll(width).toBeGreaterThan(55)
})
