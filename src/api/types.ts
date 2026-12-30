/* Forme des recettes de `recipes/`. Après un changement ici, adapter aussi `contract.test.ts`. */

export const RECIPE_TYPES = [
  'STARTER',
  'MAIN_COURSE',
  'SIDE_DISH',
  'DESSERT',
  'BREAKFAST',
  'SNACK',
  'DRINK',
  'SAUCE',
] as const
export type RecipeType = (typeof RECIPE_TYPES)[number]

export const DIETS = ['VEGETARIAN', 'VEGAN', 'GLUTEN_FREE', 'LACTOSE_FREE', 'LOW_FAT'] as const
export type Diet = (typeof DIETS)[number]

/** Les 14 à déclaration obligatoire dans l'Union européenne, les plus fréquents d'abord. */
export const ALLERGENS = [
  'GLUTEN',
  'MILK',
  'EGG',
  'NUTS',
  'PEANUT',
  'SOY',
  'SESAME',
  'MUSTARD',
  'CELERY',
  'SULPHITES',
  'FISH',
  'CRUSTACEANS',
  'MOLLUSCS',
  'LUPIN',
] as const
export type Allergen = (typeof ALLERGENS)[number]

export const SEASONS = ['SPRING', 'SUMMER', 'AUTUMN', 'WINTER'] as const
export type Season = (typeof SEASONS)[number]

export const UNITS = [
  'GRAM',
  'MILLILITER',
  'TEASPOON',
  'TABLESPOON',
  'PIECE',
  'PINCH',
  'CLOVE',
  'SPRIG',
  'BRANCH',
  'LEAF',
  'SLICE',
  'BUNCH',
  'SACHET',
  'JAR',
] as const
export type Unit = (typeof UNITS)[number]

export type Quantity = { value: number; unit: Unit }
export type Ingredient = { name: string; precision?: string; quantity?: Quantity }

/**
 * `text` : sans quantité, elle ne suivrait pas les portions. Une température s'écrit "180 °C", l'affichage
 * la convertit. `duration` : durée ISO-8601 ("PT15M").
 */
export type Step = { text: string; duration?: string }

/** `source` : page d'origine. `license` : "CC0", "Domaine public", "CC BY 4.0", "CC BY-SA 4.0"... */
export type PhotoCredit = { author?: string; license: string; source: string }

export type Recipe = {
  id: string
  title: string
  type: RecipeType
  diets: Diet[]
  /** Ceux des ingrédients, même facultatifs ou au choix. */
  allergens: Allergen[]
  /** Pour le filtre seulement. Les quatre : faisable toute l'année. */
  seasons: Season[]
  servings: number
  /** Par portion. Peut manquer dans une recette importée, comme la durée. */
  calories?: number
  /** Jusqu'au dernier geste, repos en cours de recette compris. ISO-8601 ("PT1H30M"), comme les étapes. */
  duration?: string
  /** Part de `duration` au four ou sur le feu. Absente si elle est incertaine : la fiche la compte en préparation. */
  cookingDuration?: string
  /** Déduite d'une cuisson que la recette ne chiffre pas : "~20 min". */
  cookingEstimated?: boolean
  /** Part de `duration` où il n'y a qu'à attendre, à partir de 15 min en tout : une pâte qui repose. */
  pauseDuration?: string
  /** Attente finale, quand il ne reste qu'à démouler, garnir ou servir. Le total se calcule. */
  restDuration?: string
  cookware?: string
  /** En degrés Celsius. */
  ovenTemperature?: number
  ingredients: Ingredient[]
  steps: Step[]
  tips?: string
  image?: string
  photo?: PhotoCredit
  recommended: boolean
  /** Recette importée, gardée sur l'appareil (`mine.ts`). */
  mine?: { source?: string; unknown: string[] }
}

export type RecipeSummary = Pick<
  Recipe,
  'id' | 'title' | 'type' | 'calories' | 'image' | 'recommended' | 'mine' | 'ingredients'
>

export type RecipeQuery = {
  search: string
  /** Produits du frigo : au moins un. Les recettes qui en utilisent le plus viennent en premier. */
  foods: string[]
  recommended: boolean
  /** Importées seulement. */
  mine: boolean
  /** L'un ou l'autre. */
  types: RecipeType[]
  /** Tous à la fois. */
  diets: Diet[]
  /** Aucun d'eux. */
  excludedAllergens: Allergen[]
  /** L'une ou l'autre. */
  seasons: Season[]
  /** En minutes. */
  maxDuration?: number
  restExcluded: boolean
  maxCalories?: number
}

export type RecipePage = { items: RecipeSummary[]; hasNext: boolean }
