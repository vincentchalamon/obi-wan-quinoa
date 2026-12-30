import type { RecipeQuery } from '../api/types'
import type { Engine } from '../settings/settings'
import { ALLERGEN_LABELS, DIET_LABELS, TYPE_LABELS } from './labels'

/**
 * Ce que l'utilisateur taperait lui-même : "recette végétarienne ramen sans gluten". Saison, durée et calories n'y sont
 * pas : un moteur de recherche les comprend mal. Du frigo, trois produits : aucune page ne les aurait tous.
 */
export function toWebSearch({ search, foods, types, diets, excludedAllergens }: RecipeQuery): string {
  const [type, ...otherTypes] = types
  return [
    'recette',
    diets.includes('VEGAN') ? 'vegan' : 'végétarienne',
    search,
    ...foods.slice(0, 3),
    // Entrée ou dessert : une page ne dit pas les deux.
    type && otherTypes.length === 0 ? TYPE_LABELS[type] : '',
    ...diets.filter((diet) => diet !== 'VEGAN' && diet !== 'VEGETARIAN').map((diet) => DIET_LABELS[diet]),
    ...excludedAllergens.map((allergen) => `sans ${ALLERGEN_LABELS[allergen]}`),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
}

/** `hl`, `kl` : des résultats en français. */
export function toWebLink(query: RecipeQuery, engine: Engine): string {
  const q = toWebSearch(query)
  return engine === 'duckduckgo'
    ? `https://duckduckgo.com/?${new URLSearchParams({ q, kl: 'fr-fr' })}`
    : `https://www.google.com/search?${new URLSearchParams({ q, hl: 'fr' })}`
}
