import { ALLERGENS, DIETS, RECIPE_TYPES, type RecipeQuery, SEASONS } from '../api/types'
import { toFood } from '../fridge/foods'
import { formatDuration } from './duration'

/** Crans des échelles : chacun change vraiment le nombre de recettes trouvées. */
export const CALORIES = [300, 400, 500, 600, 800, 1000]
/** En minutes. */
export const DURATIONS = [20, 30, 45, 60, 90, 120]

/** Filtres lus dans l'adresse. Les valeurs inconnues sont ignorées. */
export function parseQuery(params: URLSearchParams): RecipeQuery {
  const types = params.getAll('type')
  const diets = params.getAll('diet')
  const excludedAllergens = params.getAll('without')
  const seasons = params.getAll('season')
  return {
    search: params.get('q')?.trim() ?? '',
    foods: [...new Set(params.getAll('with').map(toFood))].filter(Boolean),
    recommended: params.get('recommended') === 'true',
    mine: params.get('mine') === 'true',
    types: RECIPE_TYPES.filter((type) => types.includes(type)),
    diets: DIETS.filter((diet) => diets.includes(diet)),
    excludedAllergens: ALLERGENS.filter((allergen) => excludedAllergens.includes(allergen)),
    seasons: SEASONS.filter((season) => seasons.includes(season)),
    maxDuration: DURATIONS.find((duration) => String(duration) === params.get('maxDuration')),
    restExcluded: params.get('rest') === 'excluded',
    maxCalories: CALORIES.find((calories) => String(calories) === params.get('maxCalories')),
  }
}

export function toSearchParams(query: RecipeQuery): URLSearchParams {
  const params = new URLSearchParams()
  if (query.search) params.set('q', query.search)
  for (const food of query.foods) params.append('with', food)
  if (query.recommended) params.set('recommended', 'true')
  if (query.mine) params.set('mine', 'true')
  for (const type of query.types) params.append('type', type)
  for (const diet of query.diets) params.append('diet', diet)
  for (const allergen of query.excludedAllergens) params.append('without', allergen)
  for (const season of query.seasons) params.append('season', season)
  if (query.maxDuration) {
    params.set('maxDuration', String(query.maxDuration))
    if (query.restExcluded) params.set('rest', 'excluded')
  }
  if (query.maxCalories) params.set('maxCalories', String(query.maxCalories))
  return params
}

/** Toutes les recettes. */
export const EVERYTHING = parseQuery(new URLSearchParams())

/** "Voir 3 recettes sans filtre" : le texte cherché et les produits du frigo restent. */
export function clearFilters({ search, foods }: RecipeQuery): RecipeQuery {
  return { ...EVERYTHING, search, foods }
}

/** "1 h max, repos exclu". Rien sans limite. */
export function describeMaxDuration({ maxDuration, restExcluded }: RecipeQuery): string | undefined {
  if (!maxDuration) return undefined
  return `${formatDuration(maxDuration * 60)} max, repos ${restExcluded ? 'exclu' : 'compris'}`
}

/** Ajoute la valeur si elle est absente, la retire sinon. */
export function toggle<T>(values: T[], value: T): T[] {
  return values.includes(value) ? values.filter((other) => other !== value) : [...values, value]
}
