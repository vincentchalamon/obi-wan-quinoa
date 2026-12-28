import { createStore } from '../app/store'
import type { UnitSystem } from '../recipe/quantity'

export type Theme = 'system' | 'light' | 'dark'
export type Engine = 'google' | 'duckduckgo'

/** `index.html` lit aussi cette clé, pour poser le thème avant le premier affichage. */
export const settings = createStore('settings', {
  units: 'metric' as UnitSystem,
  theme: 'system' as Theme,
  /** Moteur de la recherche sur Internet. */
  engine: 'google' as Engine,
  /** Fonctionnalité "Liste de courses". Désactivée, elle n'apparaît nulle part, et la liste est gardée. */
  shopping: true,
  /** Fonctionnalité "Dans mon frigo", dans l'APK seulement. Désactivée, elle ne prend pas de place. */
  fridge: false,
})

export function followTheme() {
  const apply = () => {
    const { theme } = settings.get()
    if (theme === 'system') delete document.documentElement.dataset.theme
    else document.documentElement.dataset.theme = theme
  }
  apply()
  settings.subscribe(apply)
}
