import { describe, expect, test } from 'vitest'
import { matchIngredients } from '../cooking/matching'
import { parseDuration, totalDuration } from '../recipe/duration'
import { findAisle } from '../shopping/aisles'
import { isTapWater } from '../shopping/shopping'
import { normalize, type RecipeFile, toRecipes } from './recipes'
import {
  ALLERGENS,
  type Allergen,
  DIETS,
  type Ingredient,
  RECIPE_TYPES,
  type Recipe,
  SEASONS,
  UNITS,
} from './types'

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

/**
 * Ce qui trahit un allergène, une fois les exceptions retirées. Un produit du commerce compte pour ce qu'il contient
 * souvent : céleri et blé d'un bouillon, soja du chocolat, œufs des lasagnes, sulfites du vinaigre.
 */
const CONTAINS: Record<Allergen, RegExp> = {
  GLUTEN:
    /^(?!.*sans gluten).*\b(farine|ble|seigle|orge|epeautre|avoine|pain|chapelure|panure|panko|semoule|boulgour|couscous|seitan|biscuits?|pates?|nouilles?|vermicelles?|coquillettes?|linguines?|pennes?|fusillis?|farfalles?|macaronis?|spaghettis?|tagliatelles?|lasagnes?|gnocchis?|levure chimique|sauce soja|bouillon|allumettes vegetales)\b/,
  MILK: /\b(lait|beurre|creme|yaourts?|skyr|fromages?|mascarpone|ricotta|mozzarella|parmesan|pecorino|feta|chevre|gruyere|emmental|comte|cheddar|roquefort|reblochon|vieux-lille|petits?-suisses?|chocolat blanc)\b/,
  EGG: /\b(oeufs?|mayonnaise|lasagnes?|tagliatelles?)\b/,
  NUTS: /\b(amandes?|noisettes?|noix|cajou|pistaches?|pecan|macadamia|pralin)\b/,
  PEANUT: /\b(cacahuetes?|arachides?)\b/,
  SOY: /\b(soja|tofu|tempeh|edamame|miso|chocolat|allumettes vegetales)\b/,
  SESAME: /\b(sesame|tahini|gomasio)\b/,
  MUSTARD: /\b(moutarde|curry)\b/,
  CELERY: /\b(celeri|bouillon)\b/,
  SULPHITES: /\b(vin|vinaigre|cidre|moutarde|tomates? sechees?|coco rapee)\b/,
  FISH: /\b(poissons?|saumon|thon|cabillaud|anchois)\b/,
  CRUSTACEANS: /\b(crevettes?|crabe|homard|langoustines?)\b/,
  MOLLUSCS: /\b(moules|huitres|palourdes|calamars?|poulpe|seiche)\b/,
  LUPIN: /\blupin\b/,
}

/** Aliments d'origine animale ou laitiers. Le gluten est vérifié avec les allergènes. */
const NOT = {
  VEGETARIAN:
    /\b(viande|poulet|dinde|canard|boeuf|veau|porc|agneau|jambon|lardons?|bacon|saucisses?|chorizo|poisson|saumon|thon|cabillaud|anchois|crevettes?|gelatine)\b/,
  VEGAN: /\b(oeufs?|miel)\b/,
  LACTOSE_FREE: CONTAINS.MILK,
}

/** Le premier mot trompe : "lait de coco", "farine de riz", "noix de muscade". La suite compte : "lait de soja". */
const EXCEPTIONS =
  /\b(lait|creme|beurre|yaourts?)(?= (vegetale?|vegan|de (coco|soja|riz|cajou|cacahuetes?|cacao)|d'(amandes?|avoine))\b)|\bfarine(?= de (riz|mais|pois chiches|sarrasin|lentilles|coco|chataigne)\b)|\b(pates?|nouilles?|vermicelles?)(?= de (curry|tomates?|sesame|riz|tamarin)\b)|\bnoix(?= de (coco|muscade)\b)/g

/** Leur recette traditionnelle utilise de la présure animale. */
const RENNET_CHEESES =
  /\b(parmesan|grana padano|pecorino|roquefort|gorgonzola|reblochon|vieux[- ]lille|comte|gruyere)\b/

const describeIngredient = ({ name, precision }: Ingredient) => normalize(`${name} ${precision ?? ''}`)
const withoutExceptions = (ingredient: Ingredient) => describeIngredient(ingredient).replace(EXCEPTIONS, '')

function isAllowed(ingredient: Ingredient, diet: keyof typeof NOT): boolean {
  const text = withoutExceptions(ingredient)
  return !NOT[diet].test(text) || (diet === 'LACTOSE_FREE' && text.includes('sans lactose'))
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

  test('ingrédients : chacun a un rayon dans la liste de courses', () => {
    const unknown = ingredients.filter(
      (ingredient) => !isTapWater(ingredient) && findAisle(ingredient.name, ingredient.precision) === 'OTHER',
    )
    expect(unknown).toEqual([])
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

  test('allergènes : ceux des ingrédients, et cohérents avec les régimes', () => {
    const names = ingredients.map(withoutExceptions)
    expect(allergens).toEqual(
      ALLERGENS.filter((allergen) => names.some((name) => CONTAINS[allergen].test(name))),
    )
    // Le régime et l'allergène à éviter donnent les mêmes recettes. Un lait sans lactose reste du lait.
    expect(diets.includes('GLUTEN_FREE')).toBe(!allergens.includes('GLUTEN'))
    if (!allergens.includes('MILK')) expect(diets).toContain('LACTOSE_FREE')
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
