import { createStore } from './store'

/** Vrai dans l'application web installable (GitHub Pages), faux dans l'APK : les deux ont chacune leur build. */
export const isPwa = import.meta.env.MODE.endsWith('pwa')

export const isAndroid = /Android/.test(navigator.userAgent)
export const isIPhone = /iPhone/.test(navigator.userAgent)

/** Ouverte depuis l'écran d'accueil, et non dans un onglet. */
export const isInstalled = window.matchMedia('(display-mode: standalone)').matches

/** Messages déjà lus. */
export const hints = createStore('hints', { timerRead: false })

export function setUpPwa() {
  if (!isPwa) return
  navigator.serviceWorker?.register(`${import.meta.env.BASE_URL}sw.js`).catch(console.error)

  // Données de la version 1 (menus, courses), que plus rien ne lit.
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith('owq.')) localStorage.removeItem(key)
  }
}
