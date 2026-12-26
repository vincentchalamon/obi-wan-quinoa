/*
 * PWA seulement : garde toute l'application sur l'appareil, recettes et photos comprises.
 * `VERSION`, `HOME` et `FILES` sont ajoutés au build (vite.config.ts). Une nouvelle version attend la
 * fermeture de l'application : jamais de changement au milieu d'une recette.
 */
self.addEventListener('install', (event) => {
  const requests = FILES.map((url) => new Request(url, { cache: 'reload' }))
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(requests)))
})

// Les caches sont communs à tous les sites de vincentchalamon.github.io : n'effacer que les nôtres.
// "menu-v..." : application web de la version 1.
const isObsolete = (name) => /^(quinoa-|menu-v)/.test(name) && name !== VERSION

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) => Promise.all(names.filter(isObsolete).map((name) => caches.delete(name)))),
  )
})

self.addEventListener('fetch', (event) => {
  const { method, mode, url } = event.request
  // Toutes les pages sont le même document : le routeur fait le reste.
  const path = mode === 'navigate' ? HOME : new URL(url).pathname
  if (method !== 'GET' || new URL(url).origin !== location.origin || !FILES.includes(path)) return
  event.respondWith(
    caches
      .open(VERSION)
      .then((cache) => cache.match(path))
      .then((cached) => cached ?? fetch(event.request)),
  )
})
