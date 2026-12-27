import { normalize } from '../api/recipes'
import { createStore } from '../app/store'
import type { Answers, Content } from './allergens'

/** Ce que l'utilisateur a dit des produits que l'application ne connaît pas. Vaut pour toutes ses recettes. */
export const products = createStore('products', { answers: {} as Answers })

export function answer(name: string, contents: Content[]) {
  products.set({ answers: { ...products.get().answers, [normalize(name)]: contents } })
}
