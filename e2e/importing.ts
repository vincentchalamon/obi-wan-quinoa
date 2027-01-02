import { readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'

/** L'import n'existe que dans l'APK : un faux pont Capacitor répond à la place des sites et du menu "Partager". */

export const LINK = 'https://exemple.fr/aubergines'
/** Le shaoxing est inconnu de la table des allergènes. */
export const RECIPE = {
  '@type': 'Recipe',
  name: 'Aubergines laquées',
  recipeCategory: 'Plat principal',
  recipeYield: '6 personnes',
  totalTime: 'PT50M',
  cookTime: 'PT25M',
  nutrition: { calories: '410 kcal' },
  image: 'https://exemple.fr/aubergines.webp',
  recipeIngredient: ['3 aubergines', '10 cl de shaoxing', '60 g de beurre', '2 cuillères à soupe de sésame'],
  recipeInstructions: [
    { text: 'Préchauffer le four à 180°C' },
    { text: 'Fondre 60 g de beurre avec le shaoxing.' },
    { text: 'Badigeonner les aubergines, parsemer de sésame et cuire 25 min.' },
  ],
}

type Site = { status?: number; type?: string; location?: string; body?: string }
export const html = (recipe: object) =>
  `<script type="application/ld+json">${JSON.stringify(recipe)}</script>`
export const base64 = (text: string, encoding: BufferEncoding = 'utf8') =>
  Buffer.from(text, encoding).toString('base64')

/** `sites` : ce que répond chaque adresse, en base64. Une adresse absente ne répond pas. */
export async function install(page: Page, sites: Record<string, Site> = {}) {
  const photo = readFileSync('e2e/recipes/crepes.webp').toString('base64')
  const all = {
    [LINK]: { body: base64(html(RECIPE)) },
    'https://exemple.fr/aubergines.webp': { type: 'image/webp', body: photo },
    ...sites,
  }
  await page.addInitScript((sites: Record<string, Site>) => {
    const promise = (...names: string[]) => names.map((name) => ({ name, rtype: 'promise' }))
    const events = [{ name: 'addListener' }, ...promise('removeListener')]
    const listeners: Record<string, (data: object) => void> = {}
    const calls: string[] = []
    const alarms: Record<number, number> = {}
    const webCalls: { method: string; options: object }[] = []
    // Fichiers écrits, en base64. `backupAnswer` : ce que fait l'utilisateur, ou le téléphone.
    const files: string[] = []
    // Raccourcis de l'icône. `picked` : ce que l'utilisateur photographie ou choisit.
    const shortcutCalls: { method: string; options: object }[] = []
    // `finishDictation` : la fin de l'écoute, à la demande de la page ou du téléphone.
    let finishDictation: ((failure?: string) => void) | undefined
    Object.assign(window, {
      calls,
      alarms,
      sites,
      webCalls,
      shortcutCalls,
      picked: [],
      files,
      backupAnswer: 'SAVE',
      // Des pages déjà lues avant celle affichée.
      webHistory: 0,
      browse: (event: string, page: object) => listeners[event]?.(page),
      hear: (event: string, data: object) => listeners[event]?.(data),
      endDictation: (failure?: string) => finishDictation?.(failure),
      share: (text: string) => listeners.receive?.({ text }),
      back: () => listeners.backButton?.({ canGoBack: true }),
      CapacitorCustomPlatform: { name: 'android', plugins: {} },
      Capacitor: {
        PluginHeaders: [
          { name: 'CapacitorHttp', methods: promise('get') },
          { name: 'SharedText', methods: events },
          {
            name: 'Dictation',
            methods: [...promise('isAvailable', 'start', 'stop', 'cancel'), ...events],
          },
          { name: 'BackupFile', methods: promise('create', 'write', 'close', 'abort') },
          { name: 'Shortcuts', methods: [...promise('publish', 'pick'), ...events] },
          { name: 'App', methods: [...promise('minimizeApp'), ...events] },
          { name: 'SystemBars', methods: promise('setStyle') },
          {
            name: 'WebPage',
            methods: [...promise('show', 'capture', 'hide', 'back', 'reload', 'close'), ...events],
          },
          {
            name: 'Timers',
            methods: [...promise('checkPermissions', 'requestPermissions', 'schedule', 'cancel'), ...events],
          },
        ],
        nativePromise: async (
          plugin: string,
          method: string,
          options: { url: string; id: number; step: number; data: string },
        ) => {
          if (method === 'schedule') alarms[options.id] = options.step + 1
          if (method === 'cancel') delete alarms[options.id]
          if (plugin === 'BackupFile') {
            const answer = Reflect.get(window, 'backupAnswer')
            if (method === 'create' && answer !== 'CANCEL') files.push('')
            if (method === 'write' && answer === 'FAIL') throw new Error('No space left on device')
            if (method === 'write') files.push(files.pop() + options.data)
            if (method === 'abort') files.pop()
            return { isChosen: answer !== 'CANCEL' }
          }
          if (plugin === 'Shortcuts') {
            shortcutCalls.push({ method, options })
            return { files: Reflect.get(window, 'picked') }
          }
          if (plugin === 'Dictation') {
            if (method === 'isAvailable') return { available: true }
            if (method === 'start')
              return new Promise((resolve, reject) => {
                finishDictation = (code) => (code ? reject({ code }) : resolve({}))
              })
            finishDictation?.()
            return {}
          }
          if (plugin === 'WebPage') {
            webCalls.push({ method, options })
            const count = Reflect.get(window, 'webHistory')
            if (method === 'back') Reflect.set(window, 'webHistory', Math.max(0, count - 1))
            return { done: count > 0 }
          }
          if (plugin !== 'CapacitorHttp') return { notifications: 'granted' }
          calls.push(options.url)
          const site = sites[options.url]
          if (!site) throw new Error('Unable to resolve host')
          const { status = 200, type = 'text/html', location, body = '' } = site
          return {
            status,
            data: body,
            headers: { 'Content-Type': type, ...(location && { Location: location }) },
            url: options.url,
          }
        },
        nativeCallback: (
          _plugin: string,
          _method: string,
          { eventName }: { eventName: string },
          listener: (data: object) => void,
        ) => {
          listeners[eventName] = listener
          return eventName
        },
      },
    })
  }, all)
}

export const call = (page: Page, name: 'share' | 'back', text = '') =>
  page.evaluate(([name, text]) => Reflect.get(window, name as string)(text), [name, text])
export const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
export const title = (page: Page) => page.getByRole('heading', { level: 1 })
export const dialog = (page: Page) => page.getByRole('dialog')

/** Refuse, puis attend que le panneau ait quitté la page : un test enchaîne plus vite qu'un doigt. */
export async function refuse(page: Page, name = 'Continuer') {
  await dialog(page).getByRole('button', { name, exact: true }).click()
  await expect(page.locator('dialog')).toHaveCount(0)
}

/** Abandonne ce qui a été relu, ou dicté. */
export async function abandon(page: Page, name = "Abandonner l'import") {
  await button(page, name).click()
  await dialog(page).getByRole('button', { name: 'Abandonner', exact: true }).click()
}

/** Colle un lien depuis la liste. */
export async function paste(page: Page, link = LINK) {
  await button(page, 'Ajouter une recette').click()
  await page.getByLabel('Lien de la recette').fill(link)
}

export async function importRecipe(page: Page) {
  await paste(page)
  await expect(title(page)).toHaveText('Aubergines laquées')
}

/** Une page, telle qu'un navigateur l'imprime en PDF. */
export async function print(page: Page, html: string): Promise<Buffer> {
  const sheet = await page.context().newPage()
  await sheet.setContent(html)
  const pdf = await sheet.pdf({ format: 'A4' })
  await sheet.close()
  return pdf
}

export const choosePdf = (page: Page, buffer: Buffer) =>
  chooseFiles(page, [{ name: 'recette.pdf', mimeType: 'application/pdf', buffer }])

type File = { name: string; mimeType: string; buffer: Buffer }

export async function chooseFiles(page: Page, files: File[]) {
  await button(page, 'Ajouter une recette').click()
  const chooser = page.waitForEvent('filechooser')
  await button(page, 'Choisir une photo ou un PDF').click()
  await (await chooser).setFiles(files)
}

/** Une page de livre, photographiée : un peu penchée, sur une table. `turn` : téléphone tenu autrement. */
export async function photograph(page: Page, html: string, turn = 0): Promise<File> {
  const sheet = await page.context().newPage()
  await sheet.setViewportSize({ width: 1200, height: 1200 })
  await sheet.setContent(`
    <body style="margin: 0; background: #b9a68c">
      <div style="position: absolute; inset: 60px 150px; padding: 60px; background: #f4f1ea; color: #222; font: 24px/1.5 Georgia, serif; transform: rotate(${turn + 1.5}deg)">
        ${html}
      </div>
    </body>`)
  const buffer = await sheet.screenshot({ type: 'jpeg', quality: 85 })
  await sheet.close()
  return { name: 'page.jpg', mimeType: 'image/jpeg', buffer }
}
