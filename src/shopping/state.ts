import { createStore } from '../app/store'
import { UNDO_DELAY } from '../cooking/state'
import { type Item, markDropped, purgeDropped, restoreDropped } from './shopping'

/** Liste de courses, gardée sur l'appareil. */
export const shopping = createStore('shopping', { items: [] as Item[] })

// Application fermée avant la fin d'une annulation : c'est retiré.
shop((items) => purgeDropped(items, Number.POSITIVE_INFINITY))

export function shop(change: (items: Item[]) => Item[]) {
  const { items } = shopping.get()
  const next = change(items)
  if (next !== items) shopping.set({ items: next })
}

/** Retire des articles. Ils restent à leur place, grisés, tant que cela s'annule. `by` : le bouton touché. */
export function drop(by: string, label: string, match: (item: Item) => boolean) {
  shop((items) => markDropped(items, { by, label, at: Date.now() }, match))
  window.setTimeout(purge, UNDO_DELAY)
}

export function undoDrop(by: string) {
  shop((items) => restoreDropped(items, by))
  purge()
}

function purge() {
  const undo = document.activeElement?.closest('[data-undo=shopping]')
  shop((items) => purgeDropped(items, Date.now() - UNDO_DELAY))
  // Le bouton "Annuler" a disparu : le focus va au titre de la page.
  if (undo && !shopping.get().items.some(({ dropped }) => dropped)) {
    document.querySelector('h1')?.focus({ preventScroll: true })
  }
}
