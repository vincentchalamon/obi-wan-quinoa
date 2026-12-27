import { createStore } from '../app/store'
import { UNDO_DELAY } from '../cooking/state'
import type { Item } from './shopping'

/** Liste de courses, gardée sur l'appareil. */
export const shopping = createStore('shopping', { items: [] as Item[] })

// Application fermée avant la fin d'une annulation : c'est retiré.
if (shopping.get().items.some(({ dropped }) => dropped)) removeDropped()

export function shop(change: (items: Item[]) => Item[]) {
  shopping.set({ items: change(shopping.get().items) })
}

/** Retire des articles. Ils restent à leur place, grisés, tant que cela s'annule. `by` : le bouton touché. */
export function drop(by: string, match: (item: Item) => boolean) {
  const dropped = { by, at: Date.now() }
  shop((items) => items.map((item) => (match(item) && !item.dropped ? { ...item, dropped } : item)))
  window.setTimeout(purge, UNDO_DELAY)
}

export function undoDrop(by: string) {
  shop((items) => items.map((item) => (item.dropped?.by === by ? { ...item, dropped: undefined } : item)))
  purge()
}

/** Tout part ensemble, après le dernier geste : rien ne bouge sous le doigt pendant qu'on en retire plusieurs. */
function purge() {
  const times = shopping.get().items.flatMap(({ dropped }) => dropped?.at ?? [])
  if (times.length === 0 || Date.now() - Math.max(...times) < UNDO_DELAY) return
  // Le bouton "Annuler" disparaît : le focus va au titre de la page.
  if (document.activeElement?.getAttribute('data-undo') === 'shopping') {
    document.querySelector('h1')?.focus({ preventScroll: true })
  }
  removeDropped()
}

function removeDropped() {
  shopping.set({ items: shopping.get().items.filter(({ dropped }) => !dropped) })
}
