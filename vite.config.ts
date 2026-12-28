import { createHash } from 'node:crypto'
import { copyFileSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

// Modes : `production` pour l'APK, `pwa` pour GitHub Pages, `e2e` et `e2e-pwa` pour les tester.
export default defineConfig(({ mode }) => {
  const recipes = mode === 'test' || mode.startsWith('e2e') ? 'e2e/recipes' : 'recipes'
  const isPwa = mode.endsWith('pwa')
  return {
    base: isPwa ? '/obi-wan-quinoa/' : '/',
    plugins: [react(), tailwindcss(), isPwa && pwa()],
    resolve: { alias: { '#recipes': fileURLToPath(new URL(recipes, import.meta.url)) } },
    // Le lecteur de PDF, chargé à la demande.
    build: { chunkSizeWarningLimit: 600 },
    // Le lecteur de photos.
    worker: { format: 'es' },
    test: { include: ['src/**/*.test.ts'] },
  }
})

/** De quoi lire une photo : 24 Mo, que tout le monde n'utilise pas. */
const isLarge = (name: string) => /\.(?:onnx|wasm|bin)$/.test(name)

/** Ajoute au build le service worker, avec la liste des fichiers, et la page 404 de GitHub Pages. */
function pwa(): Plugin {
  let dist: string
  let base: string

  return {
    name: 'pwa',
    apply: 'build',
    configResolved(config) {
      dist = join(config.root, config.build.outDir)
      base = config.base
    },
    closeBundle() {
      const names = readdirSync(dist, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => join(entry.parentPath, entry.name).slice(dist.length + 1))
        .sort()
      const hash = createHash('sha256')
      for (const name of names) hash.update(name).update(readFileSync(join(dist, name)))
      const constants = {
        VERSION: `quinoa-${hash.digest('hex').slice(0, 12)}`,
        HOME: base,
        FILES: names
          .filter((name) => !isLarge(name) && !isForApk(name))
          .map((name) => base + (name === 'index.html' ? '' : name)),
        MODELS: names.filter(isLarge).map((name) => base + name),
      }
      const header = Object.entries(constants).map(
        ([name, value]) => `const ${name} = ${JSON.stringify(value)}\n`,
      )
      writeFileSync(join(dist, 'sw.js'), header.join('') + readFileSync('src/sw.js', 'utf8'))
      // GitHub Pages ne connaît que les fichiers : une recette ouverte par son adresse passe par ici.
      copyFileSync(join(dist, 'index.html'), join(dist, '404.html'))
    },
  }
}

/** Ce que seul l'APK utilise (`src/fridge/`). */
const isForApk = (name: string) => /\/(?:vectors|codes)-/.test(name)
