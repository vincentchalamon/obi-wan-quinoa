/*
 * PWA seulement : garde toute l'application sur l'appareil, recettes et photos comprises.
 * `VERSION`, `HOME`, `FILES` et `MODELS` sont ajoutés au build (vite.config.ts). Une nouvelle version attend la
 * fermeture de l'application : jamais de changement au milieu d'une recette.
 */
self.addEventListener('install', (event) => {
  const requests = FILES.map((url) => new Request(url, { cache: 'reload' }))
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(requests)))
})

/** Les modèles qui lisent une photo, gardés au premier usage, et d'une version à l'autre. */
const MODELS_CACHE = 'quinoa-models'

// Les caches sont communs à tous les sites de vincentchalamon.github.io : n'effacer que les nôtres.
// "menu-v..." : application web de la version 1.
const isObsolete = (name) => /^(quinoa-|menu-v)/.test(name) && ![VERSION, MODELS_CACHE].includes(name)

self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      caches.keys().then((names) => Promise.all(names.filter(isObsolete).map((name) => caches.delete(name)))),
      caches.has(MODELS_CACHE).then(async (isUsed) => {
        if (!isUsed) return
        const cache = await caches.open(MODELS_CACHE)
        const isOld = ({ url }) => !MODELS.includes(new URL(url).pathname)
        await Promise.all((await cache.keys()).filter(isOld).map((request) => cache.delete(request)))
      }),
    ]),
  )
})

self.addEventListener('fetch', (event) => {
  const { method, mode, url } = event.request
  // Toutes les pages sont le même document : le routeur fait le reste.
  const path = mode === 'navigate' ? HOME : new URL(url).pathname
  if (method !== 'GET' || new URL(url).origin !== location.origin) return
  if (MODELS.includes(path)) return event.respondWith(readModel(path))
  if (!FILES.includes(path)) return
  event.respondWith(
    caches
      .open(VERSION)
      .then((cache) => cache.match(path))
      .then((cached) => cached ?? fetch(event.request)),
  )
})

async function readModel(path) {
  const cache = await caches.open(MODELS_CACHE)
  const cached = await cache.match(path)
  if (cached) return cached
  const response = await fetch(path)
  // Plus de place : la photo se lit quand même.
  if (response.ok) await cache.put(path, response.clone()).catch(console.error)
  return response
}
