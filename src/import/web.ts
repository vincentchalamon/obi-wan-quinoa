import { registerPlugin } from '@capacitor/core'
import { createValue } from '../app/store'
import { findLink } from './link'
import { readPhoto } from './page'
import { givenUp } from './state'
import { type Page, readPage } from './structured'

/* Les pages web affichées dans l'application. L'APK seulement : un navigateur interdit de lire la page d'un autre site. */

type Place = { x: number; y: number; width: number; height: number }
type Listen = {
  addListener(event: 'start', listener: (page: { url: string }) => void): Promise<unknown>
  addListener(
    event: 'read',
    listener: (page: { url: string; html: string; isLast: boolean }) => void,
  ): Promise<unknown>
  addListener(event: 'fail', listener: () => void): Promise<unknown>
}

/** Code natif : android/app/src/main/java/.../WebPagePlugin.java */
export const WebPage = registerPlugin<
  Listen & {
    show(place: Place & { url: string }): Promise<void>
    capture(): Promise<{ image?: string }>
    hide(): Promise<void>
    back(): Promise<{ done: boolean }>
    reload(): Promise<void>
    close(options?: { duration: number }): Promise<void>
  }
>('WebPage')

export type Found = Page & { photo: Promise<Blob | undefined> }

/** La page affichée. `found` : sa recette, prête à importer. `picture` : son image, pendant qu'elle est cachée. */
export type Web = { url: string; status: 'READING' | 'READ' | 'FAILED'; found?: Found; picture?: string }

export const web = createValue<Web | undefined>(undefined)

let isListening = false

export function openWeb(url: string) {
  if (!isListening) listen()
  isListening = true
  web.set({ url, status: 'READING' })
}

/** `duration` : le temps de repartir, avec sa barre. */
export function closeWeb(duration = 0) {
  if (web.get()) WebPage.close({ duration })
}

function listen() {
  WebPage.addListener('start', ({ url }) => {
    if (!web.get()) return
    web.set({ url, status: 'READING' })
    // Le bouton redevient celui de la nouvelle page.
    givenUp.set(undefined)
  })
  // Une première fois dès que la page est là, une dernière quand elle ne change plus.
  WebPage.addListener('read', ({ url, html, isLast }) => {
    const current = web.get()
    if (!current || current.found || current.status === 'FAILED') return
    const found = readPage(html, findLink(url) ?? url)
    if (found) web.set({ url, status: 'READ', found: { ...found, photo: readPhoto(found.image) } })
    else if (isLast) web.set({ url, status: 'READ' })
  })
  WebPage.addListener('fail', () => {
    const current = web.get()
    if (current) web.set({ url: current.url, status: 'FAILED' })
  })
}
