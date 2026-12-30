import type { Allergen, Diet, Recipe, RecipeSummary, RecipeType, Season } from '../api/types'

export const TYPE_LABELS: Record<RecipeType, string> = {
  STARTER: 'Entrée',
  MAIN_COURSE: 'Plat',
  SIDE_DISH: 'Accompagnement',
  DESSERT: 'Dessert',
  BREAKFAST: 'Petit-déjeuner',
  SNACK: 'Goûter',
  DRINK: 'Boisson',
  SAUCE: 'Sauce',
}

export const DIET_LABELS: Record<Diet, string> = {
  VEGETARIAN: 'Végétarien',
  VEGAN: 'Vegan',
  GLUTEN_FREE: 'Sans gluten',
  LACTOSE_FREE: 'Sans lactose',
  LOW_FAT: 'Pauvre en graisses',
}

export const ALLERGEN_LABELS: Record<Allergen, string> = {
  GLUTEN: 'Gluten',
  MILK: 'Lait',
  EGG: 'Œufs',
  NUTS: 'Fruits à coque',
  PEANUT: 'Arachide',
  SOY: 'Soja',
  SESAME: 'Sésame',
  MUSTARD: 'Moutarde',
  CELERY: 'Céleri',
  SULPHITES: 'Sulfites',
  FISH: 'Poisson',
  CRUSTACEANS: 'Crustacés',
  MOLLUSCS: 'Mollusques',
  LUPIN: 'Lupin',
}

export const SEASON_LABELS: Record<Season, string> = {
  SPRING: 'Printemps',
  SUMMER: 'Été',
  AUTUMN: 'Automne',
  WINTER: 'Hiver',
}

/** "Dessert, 320 kcal" */
export function describeSummary({ type, calories }: Pick<RecipeSummary, 'type' | 'calories'>): string {
  return calories ? `${TYPE_LABELS[type]}, ${calories}\u00a0kcal` : TYPE_LABELS[type]
}

/** Un plat vegan est forcément végétarien et sans lactose : inutile de le répéter. */
export function describeDiets(diets: Diet[]): string[] {
  const implied: Diet[] = diets.includes('VEGAN') ? ['VEGETARIAN', 'LACTOSE_FREE'] : []
  return diets.filter((diet) => !implied.includes(diet)).map((diet) => DIET_LABELS[diet].toLowerCase())
}

/** Une recette sans allergène le dit : l'absence de la ligne se lirait comme un oubli. */
export function describeAllergens({ allergens, mine }: Pick<Recipe, 'allergens' | 'mine'>) {
  // Une recette importée n'a pas été relue : rien n'y est garanti.
  if (allergens.length === 0)
    return { text: mine ? 'Aucun allergène repéré' : 'Aucun des 14 allergènes majeurs' }
  return {
    label: mine ? 'Allergènes repérés' : 'Allergènes',
    text: allergens.map((allergen) => ALLERGEN_LABELS[allergen].toLowerCase()).join(', '),
  }
}
