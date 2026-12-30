import { createValue } from '../app/store'
import { findUsed, sortByFoods } from '../fridge/foods'
import { totalDuration } from '../recipe/duration'
import { normalize } from './text'
import type { Recipe, RecipePage, RecipeQuery } from './types'

export { normalize }

/*
 * Les recettes du catalogue sont des fichiers de `recipes/`, embarqués dans l'application : un JSON et une photo par
 * recette, dont le nom est l'identifiant. Les tests lisent celles de `e2e/recipes/` (voir vite.config.ts), pour
 * ne pas dépendre du contenu. Celles que l'utilisateur importe s'y ajoutent (`mine.ts`).
 */

export const PAGE_SIZE = 10

export type RecipeFile = Omit<Recipe, 'id' | 'image'>

export function toRecipes(files: Record<string, RecipeFile>, photos: Record<string, string>): Recipe[] {
  return Object.entries(files).map(([path, recipe]) => ({
    ...recipe,
    id: path.slice(path.lastIndexOf('/') + 1, -'.json'.length),
    image: photos[path.replace('.json', '.webp')],
  }))
}

export const recipes = toRecipes(
  import.meta.glob<RecipeFile>('#recipes/*.json', { eager: true, import: 'default' }),
  import.meta.glob<string>('#recipes/*.webp', { eager: true, import: 'default' }),
)

/** Recettes importées, la dernière en premier. */
export const mine = createValue<Recipe[]>([])

export const allRecipes = () => [...mine.get(), ...recipes]

export function findRecipe(id: string): Recipe | undefined {
  return allRecipes().find((recipe) => recipe.id === id)
}

export function matchesText({ title, cookware, ingredients }: Recipe, search: string): boolean {
  const searched = normalize([title, cookware, ...ingredients.map(({ name }) => name)].join('\n'))
  const words = searched.split(/[^a-z0-9]+/)
  return (
    normalize(search)
      .split(/\s+/)
      // Le singulier doit être un mot entier : "pois" ne trouve pas "poivron".
      .every(
        (word) => searched.includes(word) || (word.length > 1 && words.includes(word.replace(/[sx]$/, ''))),
      )
  )
}

export function matches(recipe: Recipe, query: RecipeQuery): boolean {
  const { foods, recommended, types, diets, excludedAllergens, seasons, restExcluded } = query
  const { calories = Number.POSITIVE_INFINITY } = recipe
  const { maxDuration, maxCalories } = query
  const duration = totalDuration(restExcluded ? { duration: recipe.duration } : recipe)
  return (
    (!recommended || recipe.recommended) &&
    (!query.mine || !!recipe.mine) &&
    (types.length === 0 || types.includes(recipe.type)) &&
    diets.every((diet) => recipe.diets.includes(diet)) &&
    !excludedAllergens.some((allergen) => recipe.allergens.includes(allergen)) &&
    // Un produit inconnu contient peut-être l'allergène à éviter.
    (excludedAllergens.length === 0 || !recipe.mine?.unknown.length) &&
    (seasons.length === 0 || seasons.some((season) => recipe.seasons.includes(season))) &&
    (maxDuration === undefined || duration <= maxDuration * 60) &&
    (maxCalories === undefined || calories <= maxCalories) &&
    (foods.length === 0 || findUsed(recipe, foods).length > 0) &&
    matchesText(recipe, query.search)
  )
}

export function countRecipes(query: RecipeQuery): number {
  return allRecipes().filter((recipe) => matches(recipe, query)).length
}

export async function listRecipes(query: RecipeQuery, page: number): Promise<RecipePage> {
  const found = sortByFoods(
    allRecipes().filter((recipe) => matches(recipe, query)),
    query.foods,
  )
  const end = (page + 1) * PAGE_SIZE
  return { items: found.slice(end - PAGE_SIZE, end), hasNext: found.length > end }
}
