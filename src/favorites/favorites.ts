import { createStore } from '../app/store'

/** Identifiants des recettes favorites, la dernière ajoutée en premier. */
export const favorites = createStore('favorites', { recipes: [] as string[] })

export function toggleFavorite(id: string) {
  const { recipes } = favorites.get()
  favorites.set({
    recipes: recipes.includes(id) ? recipes.filter((other) => other !== id) : [id, ...recipes],
  })
}
