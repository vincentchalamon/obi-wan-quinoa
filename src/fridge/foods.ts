import { simplify } from '../api/text'
import type { Ingredient } from '../api/types'

/* Les produits qu'une photo reconnaît, et les ingrédients des recettes qu'ils permettent. */

/**
 * `label` : les mots de l'étiquette qui le désignent, sans accents. `also` : ses autres noms dans une recette, écrits
 * comme par `simplify`. `except` : ce qui commence pareil sans être le même produit. `isVague` : l'emballage se
 * reconnaît, mais pas ce qu'il contient.
 */
type Food = { label?: RegExp; also?: RegExp; except?: RegExp; isVague?: boolean }

/** Les noms sont aussi ceux de `vectors.json` et de `codes.json`. */
export const FOODS: Record<string, Food> = {
  tomate: { except: /^tomate (sechee|pelee|concassee)/ },
  'tomates cerises': {},
  carotte: { except: /en sucre/ },
  poivron: {},
  œufs: { label: /\boe?ufs?\b/ },
  courgette: {},
  aubergine: {},
  concombre: {},
  oignon: {},
  'oignon rouge': { also: /^oignon\b/ },
  échalote: {},
  ail: {},
  'pommes de terre': {},
  'patate douce': {},
  salade: { also: /^(laitue|roquette|mache|batavia|mesclun|pousse$)/ },
  épinards: {},
  brocoli: {},
  'chou-fleur': {},
  'chou romanesco': { also: /^romanesco\b/ },
  'chou vert': { also: /^chou (frise|pointu)\b/ },
  'chou rouge': {},
  'choux de Bruxelles': {},
  champignons: {},
  poireau: {},
  'haricots verts': {},
  'petits pois': {},
  fenouil: {},
  céleri: {},
  radis: {},
  betterave: {},
  endives: {},
  blettes: {},
  citrouille: { also: /^(potiron|puree de (citrouille|potiron))\b/ },
  'courge butternut': { also: /^butternut\b/ },
  potimarron: {},
  avocat: {},
  asperges: {},
  artichaut: {},
  navet: {},
  panais: {},
  maïs: { label: /\bmais\b/ },
  // "Citron" seul est souvent un parfum : thé, yaourt, confiture.
  citron: { label: /jus de citron/, also: /^jus de citron\b/, except: /citron (vert|confit)/ },
  'citron vert': { also: /^jus de citron vert\b/ },
  orange: { also: /^jus orange\b/ },
  mandarines: { also: /^clementine\b/ },
  pamplemousse: { also: /^jus de pamplemousse\b/ },
  pomme: { except: /^pomme de terre/ },
  poire: {},
  pêche: {},
  nectarine: {},
  abricots: { except: /sec\b/ },
  prunes: { also: /^(mirabelle|quetsche)\b/ },
  cerises: {},
  bananes: {},
  fraises: {},
  framboises: {},
  myrtilles: {},
  kiwi: {},
  ananas: {},
  mangue: {},
  papaye: {},
  melon: {},
  pastèque: {},
  grenade: {},
  'fruit de la passion': {},
  raisin: { except: /sec\b/ },
  figues: { except: /seche\b/ },
  gingembre: { label: /gingembre|ginger/, except: /moulu|poudre|confit|marine/ },
  persil: {},
  basilic: {},
  menthe: {},
  coriandre: { except: /moulu|poudre/ },
  ciboulette: {},
  lait: {
    label: /\b(lait|milk)\b(?! (de )?(coco|amande|soja|avoine))/,
    except: /coco|soja|avoine|amande|riz|vegetal|concentre/,
  },
  "lait d'avoine": { label: /\b(avoine|oat)\b/, also: /^(lait vegetal|boisson avoine)\b/ },
  'lait de soja': { label: /\b(boisson|lait).*soja/, also: /^(lait vegetal|boisson soja)\b/ },
  'jus de fruits': { label: /\b(jus|nectar)\b/ },
  yaourt: {
    label: /\b(yaourt|yogourt|yogurt|yoghurt|skyr|brasse)\b/,
    also: /^skyr\b/,
    except: /soja|vegetal/,
  },
  crème: { label: /\bcreme\b/, except: /soja|coco|vegetal|amande|marron|patissiere|tartre/ },
  margarine: { label: /margarine/ },
  beurre: { label: /\b(beurre|butter)\b(?! de cacah)/, except: /cacahuete|amande|cacao/ },
  fromage: {
    label:
      /\b(fromage|emmental|comte|cheddar|roquefort|reblochon|parmigiano|parmesan|grana|chevre|gruyere|mascarpone|mimolette)\b/,
    also: /^(emmental|comte|cheddar|roquefort|reblochon|parmesan|pecorino|(buche de )?chevre|gruyere|cantal|beaufort|tomme|vieu lille|mimolette|brie|camembert|raclette)\b/,
    except: /^fromage (blanc|frai|a la creme)/,
  },
  feta: { label: /\bfeta\b/ },
  mozzarella: { label: /mozzarella/ },
  ricotta: { label: /ricotta/ },
  'fromage râpé': { label: /\brape(e|s|es)?\b/, also: /^(gruyere|emmental|comte)\b/ },
  tofu: { label: /\btofu\b/ },
  pain: { except: /epice/ },
  pâtes: {
    label: /\b(pates|spaghetti|penne|linguine|lasagnes?|coquillettes?|farfalle|fusilli|gnocchi)\b/,
    also: /^(coquillette|linguine|penne|spaghetti|macaroni|fusilli|farfalle|tagliatelle|lasagne)\b/,
    except: /^pate (brisee|sablee|feuilletee|filo|miso|a |de )/,
  },
  riz: { label: /\b(riz|risotto|basmati)\b/ },
  lentilles: { label: /lentilles?/ },
  'pois chiches': { label: /pois chiches?/ },
  'haricots rouges': { label: /haricots? rouges?/ },
  quinoa: { label: /quinoa/ },
  'semoule ou boulgour': {
    label: /\b(boulgour|bulgur|semoule|couscous)\b/,
    also: /^(semoule|boulgour|couscous)\b/,
  },
  farine: { label: /\bfarine\b/, except: /pois chiche|sarrasin|riz|coco|mais|chataigne/ },
  sucre: { label: /\bsucre\b/, also: /^cassonade\b/, except: /glace|vanille/ },
  miel: { label: /\bmiel\b/ },
  "sirop d'érable": { label: /\berable\b|maple/ },
  confiture: { label: /confiture/ },
  compote: { label: /compote/ },
  chocolat: { label: /chocolat|cacao|\bnoir \d/, except: /blanc/ },
  'noix ou noisettes': {
    label: /\b(noix|noisettes?|cajou)\b/,
    also: /^(noix|noisette)\b/,
    except: /^noix de (coco|cajou|muscade)/,
  },
  amandes: { label: /amandes?/ },
  moutarde: { label: /moutarde|mustard/ },
  ketchup: { label: /ketchup/ },
  mayonnaise: { label: /mayonnaise/ },
  'sauce soja': { label: /sauce soja|soja sauce|\bshoyu\b|soy sauce/ },
  'sauce barbecue': { label: /barbecue|\bbbq\b/ },
  miso: { label: /\bmiso\b/, also: /^pate (de )?miso\b/ },
  "huile d'olive": { label: /huile d.?olive|olio|olive oil/ },
  vinaigre: { label: /vinaigre/ },
  'sauce ou pulpe de tomate': {
    label: /tomates? (concassee|pelee)s?|pulpe|sauce tomate|passata/,
    also: /^(sauce tomate|tomate (concassee|pelee)|(pulpe|coulis|puree) de tomate|passata)\b/,
  },
  'gingembre mariné': { label: /gingembre|ginger/ },
  bière: { label: /\b(biere|beer)\b/ },
  vin: {},
  conserve: { isVague: true },
  'reste dans une boîte': { isVague: true },
  // Reconnus à leur code-barres seulement.
  'beurre de cacahuète': {},
  gnocchi: {},
  "lait d'amande": {},
  'lait de coco': {},
  'levure chimique': {},
  mascarpone: {},
  'pâte brisée': {},
  'pâte feuilletée': {},
}

/** Ce qui précède le produit dans un ingrédient : "gousse d'ail", "jaunes d'œufs", "grosses tomates". */
const PART =
  /^(zeste|feuille|gousse|botte|brin|branche|tranche|boule|boite|bouquet|filet|cerneau|blanc|jaune|pepite|poudre|eclat|pousse|gros|grosse|petite?|jeune|belle?|beau) (de )?/

/** Le nom du produit s'il est connu, écrit comme les autres : "Courgettes" devient "courgette". */
export function toFood(text: string): string {
  const name = simplify(text)
  return Object.keys(FOODS).find((food) => simplify(food) === name) ?? text.trim().toLowerCase()
}

/** Pendant qu'on écrit : ceux dont un mot commence ainsi. */
export function suggestFoods(text: string): string[] {
  const start = simplify(text)
  return Object.keys(FOODS)
    .filter((food) => !FOODS[food]?.isVague && ` ${simplify(food)}`.includes(` ${start}`))
    .slice(0, 5)
}

/** Le premier mot décide : un citron donne du "jus de citron", mais du vin ne donne pas de "vinaigre de vin". */
export function isMadeWith(ingredient: string, food: string): boolean {
  const { also, except } = Object.hasOwn(FOODS, food) ? (FOODS[food] as Food) : {}
  const name = simplify(food)
  let text = simplify(ingredient)
  while (true) {
    if (`${text} `.startsWith(`${name} `) || also?.test(text)) return !except?.test(text)
    const rest = text.replace(PART, '')
    if (rest === text) return false
    text = rest
  }
}

/** Ceux des produits qui servent dans la recette. */
export function findUsed({ ingredients }: { ingredients: Ingredient[] }, foods: string[]): string[] {
  return foods.filter((food) => ingredients.some(({ name }) => isMadeWith(name, food)))
}

/** Les recettes qui utilisent le plus de produits d'abord. À égalité, un poivron compte plus que du beurre. */
export function sortByFoods<T extends { ingredients: Ingredient[] }>(recipes: T[], foods: string[]): T[] {
  if (foods.length === 0) return recipes
  const used = new Map(recipes.map((recipe) => [recipe, findUsed(recipe, foods)]))
  const all = [...used.values()].flat()
  const rarity = (recipe: T) =>
    used.get(recipe)?.reduce((sum, food) => sum + 1 / all.filter((other) => other === food).length, 0) ?? 0
  const count = (recipe: T) => used.get(recipe)?.length ?? 0
  return recipes.toSorted((a, b) => count(b) - count(a) || rarity(b) - rarity(a))
}
