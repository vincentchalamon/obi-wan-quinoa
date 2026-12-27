import { parseDuration, totalDuration } from '../recipe/duration'
import type { Recipe, RecipePage, RecipeQuery } from './types'

/*
 * Les recettes sont des fichiers de `recipes/`, embarqués dans l'application : un JSON et une photo par
 * recette, dont le nom est l'identifiant. Les tests lisent celles de `e2e/recipes/` (voir vite.config.ts), pour
 * ne pas dépendre du contenu.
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

/** Sans accents ni majuscules, pour que "oeuf" trouve "Œuf". */
export function normalize(text: string): string {
  return text.toLowerCase().replaceAll('œ', 'oe').normalize('NFD').replace(/\p{M}/gu, '')
}

export function matches(recipe: Recipe, query: RecipeQuery): boolean {
  const { recommended, types, diets, excludedAllergens, seasons, restExcluded } = query
  const { maxDuration = Number.POSITIVE_INFINITY, maxCalories = Number.POSITIVE_INFINITY } = query
  const duration = restExcluded ? parseDuration(recipe.duration) : totalDuration(recipe)
  const searched = normalize(
    [recipe.title, recipe.cookware, ...recipe.ingredients.map(({ name }) => name)].join('\n'),
  )
  const words = searched.split(/[^a-z0-9]+/)
  return (
    (!recommended || recipe.recommended) &&
    (types.length === 0 || types.includes(recipe.type)) &&
    diets.every((diet) => recipe.diets.includes(diet)) &&
    !excludedAllergens.some((allergen) => recipe.allergens.includes(allergen)) &&
    (seasons.length === 0 || seasons.some((season) => recipe.seasons.includes(season))) &&
    duration <= maxDuration * 60 &&
    recipe.calories <= maxCalories &&
    normalize(query.search)
      .split(/\s+/)
      // Le singulier doit être un mot entier : "pois" ne trouve pas "poivron".
      .every(
        (word) => searched.includes(word) || (word.length > 1 && words.includes(word.replace(/[sx]$/, ''))),
      )
  )
}

export function countRecipes(query: RecipeQuery): number {
  return recipes.filter((recipe) => matches(recipe, query)).length
}

export async function listRecipes(query: RecipeQuery, page: number): Promise<RecipePage> {
  const found = recipes.filter((recipe) => matches(recipe, query))
  const end = (page + 1) * PAGE_SIZE
  return { items: found.slice(end - PAGE_SIZE, end), hasNext: found.length > end }
}

export async function getRecipe(id: string): Promise<Recipe | undefined> {
  return recipes.find((recipe) => recipe.id === id)
}
