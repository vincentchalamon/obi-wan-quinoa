import { describe, expect, test } from 'vitest'
import { matchIngredients } from '../cooking/matching'
import { readRecipe } from '../recipe/allergens'
import { parseDuration, totalDuration } from '../recipe/duration'
import { findAisle } from '../shopping/aisles'
import { isTapWater } from '../shopping/shopping'
import { normalize, type RecipeFile, toRecipes } from './recipes'
import { DIETS, type Ingredient, RECIPE_TYPES, type Recipe, SEASONS, UNITS } from './types'

/*
 * Les recettes sont des fichiers écrits à la main : TypeScript ne les vérifie pas. Ces tests refusent ce que
 * l'application afficherait mal, et les erreurs faciles à commettre.
 */

const recipes = toRecipes(
  import.meta.glob<RecipeFile>('../../recipes/*.json', { eager: true, import: 'default' }),
  import.meta.glob<string>('../../recipes/*.webp', { eager: true, import: 'default' }),
)
const testRecipes = toRecipes(
  import.meta.glob<RecipeFile>('../../e2e/recipes/*.json', { eager: true, import: 'default' }),
  import.meta.glob<string>('../../e2e/recipes/*.webp', { eager: true, import: 'default' }),
)

const DURATION = /^PT(?=\d)(\d+H)?(\d+M)?(\d+S)?$/
const LICENSE = /^(CC0|Domaine public|CC BY(-SA)? \d\.\d)$/

const describeIngredient = ({ name, precision }: Ingredient) => normalize(`${name} ${precision ?? ''}`)

function expectKeys(value: object, required: string[], optional: string[] = []) {
  expect(Object.keys(value)).toEqual(expect.arrayContaining(required))
  expect([...required, ...optional]).toEqual(expect.arrayContaining(Object.keys(value)))
}

const texts = ({ steps, tips = '' }: Recipe) =>
  [...steps.map(({ text }) => text), ...tips.split('\n')].filter(Boolean)

test.each(recipes)('$id a une photo', ({ image }) => {
  expect(image).toBeTruthy()
})

describe.each([...recipes, ...testRecipes])('$id', (recipe) => {
  const {
    id,
    title,
    type,
    diets,
    allergens,
    seasons,
    servings,
    calories,
    cookware,
    ovenTemperature,
    ingredients,
    steps,
    photo,
  } = recipe

  test('champs et valeurs connus', () => {
    expect(id).toMatch(/^[a-z]+(-[a-z]+)*$/)
    expectKeys(
      recipe,
      [
        'id',
        'title',
        'type',
        'diets',
        'allergens',
        'seasons',
        'servings',
        'calories',
        'duration',
        'recommended',
        'ingredients',
        'steps',
        'image',
      ],
      [
        'cookingDuration',
        'cookingEstimated',
        'pauseDuration',
        'restDuration',
        'cookware',
        'ovenTemperature',
        'tips',
        'photo',
      ],
    )
    expect(RECIPE_TYPES).toContain(type)
    expect(DIETS).toEqual(expect.arrayContaining(diets))
    expect(new Set(diets).size).toBe(diets.length)
    expect(seasons.length).toBeGreaterThan(0)
    expect(SEASONS).toEqual(expect.arrayContaining(seasons))
    expect(new Set(seasons).size).toBe(seasons.length)
    expect(typeof recipe.recommended).toBe('boolean')
    for (const positive of [servings, calories]) {
      expect(Number.isInteger(positive)).toBe(true)
      expect(positive).toBeGreaterThan(0)
    }
    for (const ingredient of ingredients) {
      expectKeys(ingredient, ['name'], ['precision', 'quantity'])
      if (!ingredient.quantity) continue
      expectKeys(ingredient.quantity, ['value', 'unit'])
      expect(UNITS).toContain(ingredient.quantity.unit)
      expect(ingredient.quantity.value).toBeGreaterThan(0)
    }
    for (const step of steps) {
      expectKeys(step, ['text'], ['duration'])
      if (step.duration) expect(step.duration).toMatch(DURATION)
    }
  })

  test('durée arrondie à 5 min, qui laisse le temps du plus long minuteur', () => {
    for (const iso of [recipe.duration ?? '', recipe.restDuration ?? 'PT15M']) {
      expect(iso).toMatch(DURATION)
      expect(parseDuration(iso) % 300).toBe(0)
    }
    expect(parseDuration(recipe.duration ?? '')).toBeGreaterThan(0)
    const parts = [recipe.cookingDuration, recipe.pauseDuration].flatMap((iso) => iso ?? [])
    for (const iso of parts) expect(iso).toMatch(DURATION)
    for (const iso of parts) expect(parseDuration(iso) % 300).toBe(0)
    const inside = parts.reduce((total, iso) => total + parseDuration(iso), 0)
    expect(inside).toBeLessThanOrEqual(parseDuration(recipe.duration ?? ''))
    if (recipe.cookingEstimated !== undefined) {
      expect(recipe.cookingEstimated).toBe(true)
      expect(recipe.cookingDuration).toBeDefined()
    }
    if (recipe.pauseDuration) expect(parseDuration(recipe.pauseDuration)).toBeGreaterThanOrEqual(15 * 60)
    // Un repos plus court compte dans la recette.
    if (recipe.restDuration) expect(parseDuration(recipe.restDuration)).toBeGreaterThanOrEqual(15 * 60)
    const timers = steps.map(({ duration }) => (duration ? parseDuration(duration) : 0))
    expect(totalDuration(recipe)).toBeGreaterThanOrEqual(Math.max(...timers))
  })

  test('textes courts et bien écrits', () => {
    expect(title.length).toBeLessThanOrEqual(45)
    expect(title).toMatch(/^\p{Lu}.*[^.\s]$/u)
    if (cookware) expect(cookware).toMatch(/^\p{Ll}.{1,50}[^.\s]$/u)
    for (const text of [
      title,
      ...texts(recipe),
      ...ingredients.flatMap(({ name, precision = '' }) => [name, precision]),
    ])
      expect(text).not.toMatch(/\s{2}|^\s|\s$|[’“”–—…]|oe(?!l)|c\. à [cs]\./)
    for (const text of texts(recipe)) expect(text).toMatch(/^\p{Lu}.*[.!]$/u)
  })

  test('aucune quantité dans le texte des étapes : elle ne suivrait pas les portions', () => {
    for (const { text } of steps)
      expect(text.replace(/\d+( à \d+)? (min|h|s|mm|cm)\b|\d+ °C/g, '')).not.toMatch(/\d/)
  })

  test('températures : "180 °C", seule écriture que l\'application convertit', () => {
    for (const text of texts(recipe)) expect(text.replace(/(?<![\d.,])\d+ °C/g, '')).not.toContain('°')
  })

  test('la température annoncée est la première des étapes', () => {
    const temperatures = steps.flatMap(({ text }) =>
      [...text.matchAll(/(\d+) °C/g)].map(([, value]) => Number(value)),
    )
    expect(temperatures[0]).toBe(ovenTemperature)
  })

  test('ingrédients : ni doublon, ni oubli dans les étapes', () => {
    const names = ingredients.map(describeIngredient)
    expect(new Set(names).size).toBe(names.length)
    const cited = new Set(
      matchIngredients(ingredients, steps).flatMap((found) => found.map(({ ingredient }) => ingredient)),
    )
    expect(ingredients.filter((ingredient) => !cited.has(ingredient)).map(({ name }) => name)).toEqual([])
  })

  test('ingrédients : chacun a un rayon dans la liste de courses', () => {
    const unknown = ingredients.filter(
      (ingredient) => !isTapWater(ingredient) && findAisle(ingredient.name, ingredient.precision) === 'OTHER',
    )
    expect(unknown).toEqual([])
  })

  test('allergènes et régimes : ceux des ingrédients', () => {
    const found = readRecipe(ingredients)
    expect(found.unknown).toEqual([])
    expect(allergens).toEqual(found.allergens)
    expect(DIETS.filter((diet) => diet !== 'LOW_FAT' && diets.includes(diet))).toEqual(found.diets)
  })

  test('photo créditée', () => {
    expect(!!photo).toBe(!!recipe.image)
    if (!photo) return
    expectKeys(photo, ['license', 'source'], ['author'])
    expect(photo.license).toMatch(LICENSE)
    expect(photo.source).toMatch(/^https:\/\//)
    if (photo.license.startsWith('CC BY')) expect(photo.author).toBeTruthy()
  })
})
