import { describe, expect, test } from 'vitest'
import { matchIngredients } from '../cooking/matching'
import { parseDuration, totalDuration } from '../recipe/duration'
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

/** Aliments d'origine animale, laitiers ou contenant du gluten, sauf les exceptions retirées avant. */
const NOT = {
  VEGETARIAN:
    /\b(viande|poulet|dinde|canard|boeuf|veau|porc|agneau|jambon|lardons?|bacon|saucisses?|chorizo|poisson|saumon|thon|cabillaud|anchois|crevettes?|gelatine)\b/,
  VEGAN: /\b(oeufs?|miel)\b/,
  LACTOSE_FREE:
    /\b(lait|beurre|creme|yaourts?|skyr|fromages?|mascarpone|ricotta|mozzarella|parmesan|feta|chevre|gruyere|emmental|comte|cheddar|roquefort|reblochon|petits?-suisses?|chocolat (blanc|au lait))\b/,
  GLUTEN_FREE:
    /\b(farine|pates?|semoule|boulgour|chapelure|pain|biscuits?|seitan|sauce soja|flocons d'avoine)\b/,
}
const EXCEPTIONS =
  /\b(lait|creme|beurre|yaourts?) (vegetale?|vegan|de (coco|soja|riz|cajou|cacahuetes?|cacao)|d'(amandes?|avoine))\b|\bfarine de (riz|mais|pois chiches|sarrasin|lentilles|coco|chataigne)\b|\bpates? de (curry|tomates?|sesame|riz)\b|\bsans (gluten|lactose)\b/g

/** Leur recette traditionnelle utilise de la présure animale. */
const RENNET_CHEESES =
  /\b(parmesan|grana padano|pecorino|roquefort|gorgonzola|reblochon|vieux[- ]lille|comte|gruyere)\b/

const describeIngredient = ({ name, precision }: Ingredient) => normalize(`${name} ${precision ?? ''}`)

function isAllowed(ingredient: Ingredient, diet: keyof typeof NOT): boolean {
  const text = describeIngredient(ingredient)
  if (diet === 'GLUTEN_FREE' && text.includes('sans gluten')) return true
  if (diet === 'LACTOSE_FREE' && text.includes('sans lactose')) return true
  return !NOT[diet].test(text.replace(EXCEPTIONS, ''))
}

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
        'seasons',
        'servings',
        'calories',
        'duration',
        'recommended',
        'ingredients',
        'steps',
        'image',
      ],
      ['restDuration', 'cookware', 'ovenTemperature', 'tips', 'photo'],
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
    for (const iso of [recipe.duration, recipe.restDuration ?? 'PT15M']) {
      expect(iso).toMatch(DURATION)
      expect(parseDuration(iso) % 300).toBe(0)
    }
    expect(parseDuration(recipe.duration)).toBeGreaterThan(0)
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

  test('régimes cohérents avec les ingrédients', () => {
    if (diets.includes('VEGAN')) expect(diets).toEqual(expect.arrayContaining(['VEGETARIAN', 'LACTOSE_FREE']))
    for (const diet of diets) {
      if (!(diet in NOT)) continue
      expect(
        ingredients.filter((ingredient) => !isAllowed(ingredient, diet as keyof typeof NOT)),
        diet,
      ).toEqual([])
    }
    if (!diets.includes('VEGETARIAN')) return
    const rennet = ingredients.map(describeIngredient).filter((text) => RENNET_CHEESES.test(text))
    expect(rennet.filter((text) => !text.includes('vegetarien'))).toEqual([])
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
