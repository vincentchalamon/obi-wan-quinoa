import { createStore, createValue } from '../app/store'
import type { Item } from './shopping'

/** Liste de courses, gardée sur l'appareil. */
export const shopping = createStore('shopping', { items: [] as Item[] })

/** Dernier changement à annuler, tant que rien d'autre n'a changé. */
export const undo = createValue<{ message: string; items: Item[] } | undefined>(undefined)

/** `message` : pour un geste qui touche plusieurs articles, ce qui vient d'être fait. Il peut alors être annulé. */
export function shop(change: (items: Item[]) => Item[], message?: string) {
  const { items } = shopping.get()
  shopping.set({ items: change(items) })
  undo.set(message ? { message, items } : undefined)
}
