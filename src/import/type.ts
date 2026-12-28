import { normalize } from '../api/recipes'
import type { RecipeType } from '../api/types'
import { parseIngredient } from './ingredient'

const TYPES: [RecipeType, RegExp][] = [
  ['MAIN_COURSE', /\b(plats?|main)\b/],
  ['SAUCE', /\bsauces?\b/],
  ['DRINK', /\b(boissons?|cocktails?|drinks?|smoothies?)\b/],
  ['BREAKFAST', /\b(petit[- ]dejeuner|breakfast|brunch)\b/],
  ['SNACK', /\b(gouters?|snacks?|en-cas)\b/],
  ['DESSERT', /\b(desserts?|gateaux?|patisseries?|biscuits?|cakes?|confiserie|douceurs?)\b/],
  ['SIDE_DISH', /\b(accompagnements?|side dish)\b/],
  ['STARTER', /\b(entrees?|aperitifs?|amuse|starters?|appetizers?|soupes?)\b/],
]

/** Une catégorie peut ne rien dire ("Bio et veggie") : les mots-clés distinguent au moins un dessert. */
export const readType = (category: string, keywords = ''): RecipeType | undefined =>
  TYPES.find(([, words]) => words.test(category))?.[0] ??
  (/\bdesserts?\b/.test(keywords) ? 'DESSERT' : undefined)

const DRINK =
  /^(?:smoothie|milk-?shake|cocktail|limonade|citronnade|the glace|chocolat chaud|vin chaud|punch)\b/
const SAUCE = /^(?:sauces?|vinaigrette|mayonnaise|pesto|ketchup)\b/
/** Sucrés, sauf s'ils contiennent du salé : "muffins au bacon". */
const PASTRY =
  /\b(?:muffins?|cup-?cakes?|(?:mug|carrot|pan)?-?cakes?|gateaux?|cookies?|biscuits?|sables?|brownies?|madeleines?|financiers?|macarons?|crepes?|pancakes?|gaufres?|beignets?|brioches?|cheesecakes?|tiramisu|clafoutis|fraisiers?|crumbles?|charlottes?|eclairs?|meringues?|fondants?|moelleux|tart(?:e|elette)s?|compotes?|glaces?|sorbets?|mousses?|pain d'epices?|foret[- ]noire|banana bread)\b/

const SWEET =
  /^(?:sucre|cassonade|vergeoise|miel|sirop|chocolat|confiture|pepites? de chocolat|lait concentre sucre)/
const SALTY =
  /\b(?:poivre|oignons?|ail|echalotes?|tomates?|sauce soja|tofu|moutarde|viande|poulet|dinde|porc|canard|veau|agneau|lardons?|bacon|jambon|chorizo|saucisses?|saumon|thon|crevettes?|bouillon|parmesan|emmental|gruyere|comte|mozzarella|feta|chevre|roquefort|legumes?|pommes? de terre|courges?|courgettes?|aubergines?|poireaux?|epinards?|lentilles?|pois chiches|cumin|curry)\b|b(?:oe|œ)uf|^olives?\b/
/** Une cuillère de sucre adoucit une sauce, pas un dessert. */
const LARGE_UNITS = ['GRAM', 'MILLILITER', 'PIECE']

/** Quand la source ne le dit pas : le titre, le sucre, et rien de salé. */
export function guessType(title: string, lines: string[]): RecipeType {
  const name = normalize(title)
  if (SAUCE.test(name)) return 'SAUCE'
  if (DRINK.test(name)) return 'DRINK'
  const ingredients = lines
    .map(parseIngredient)
    .map(({ name, quantity }) => ({ name: normalize(name), quantity }))
  if (ingredients.some(({ name }) => SALTY.test(name))) return 'MAIN_COURSE'
  const isSweet = ingredients.some(
    ({ name, quantity }) =>
      SWEET.test(name) && !!quantity && quantity.value >= (LARGE_UNITS.includes(quantity.unit) ? 40 : 2),
  )
  return isSweet || PASTRY.test(name) ? 'DESSERT' : 'MAIN_COURSE'
}
