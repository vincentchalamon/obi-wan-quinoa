import { normalize } from '../api/recipes'
import type { Ingredient, Quantity, Recipe, Unit } from '../api/types'
import { parseIngredient } from '../import/ingredient'
import { scale } from '../recipe/quantity'
import { AISLES, type Aisle, findAisle } from './aisles'

/** Un ingrédient d'une recette, déjà adapté aux portions, ou un article ajouté à la main. */
export type Item = Ingredient & {
  id: string
  /** Absent : ajouté à la main. */
  recipe?: { id: string; servings: number }
  /** Pris, ou déjà à la maison. */
  checked: boolean
  dropped?: Dropped
}

/** Retiré par ce bouton, à cette heure : cela s'annule encore. `label` : ce qui a été retiré. */
export type Dropped = { by: string; label: string; at: number }

/** Le même produit pour toutes les recettes : une seule ligne, une seule case. */
export type Row = {
  /** Stable quand on coche. */
  key: string
  name: string
  note: string
  quantities: Quantity[]
  ids: string[]
  checked: boolean
  /** Tout est retiré. */
  dropped?: Dropped
}

/** Écrits autrement, mais c'est le même produit au magasin. Sans accents ni pluriel, comme `toProduct`. */
const SYNONYMS: Record<string, string> = {
  'beurre doux': 'beurre',
  'cerneau de noix': 'noix',
  'jeune pousse epinard': 'pousse epinard',
  'oeuf entier': 'oeuf',
  'oignon jaune': 'oignon',
  'sel fin': 'sel',
  'sucre en poudre': 'sucre',
  'tomate ronde': 'tomate',
  'vinaigre de pomme': 'vinaigre de cidre',
}

/** Ces précisions ne servent qu'en cuisine. Les autres aident à choisir : "non traité", "végétarien". */
const KITCHEN_ONLY =
  /^(pour|les?|la|mou|froid|tres froid|chaud|fondu|battu|en des|en chemise|bombee|sortis|zeste et jus|quelques gouttes|a temperature|a fondre|avec la peau|sans le vert|feuilles|de la boite|(pele|epluche|epepine|egrappe|cisele|concasse)e?s?)\b/

/** Laisse le choix : ne vaut que si toutes les recettes le laissent. */
const OPTIONAL = /^(facultatif|ou )/

const DIVISIBLE: Unit[] = ['GRAM', 'MILLILITER', 'TEASPOON', 'TABLESPOON']

/** Eau du robinet et glaçons. */
export function isTapWater({ name }: Ingredient): boolean {
  return /^(eau( (glacee|froide|tiede|chaude|bouillante))?|glacons?)$/.test(normalize(name))
}

/** Portions à acheter. Rien si tout est coché : ces courses sont finies, la recette peut être ajoutée de nouveau. */
export function findServings(items: Item[], recipeId: string): number | undefined {
  return items.find(({ recipe, checked, dropped }) => recipe?.id === recipeId && !checked && !dropped)?.recipe
    ?.servings
}

/** Ajoute la recette, ou change ses portions. Ce qui est déjà coché le reste, sauf s'il en faut plus. */
export function addRecipe(items: Item[], recipe: Recipe, servings: number): Item[] {
  const checked = findServings(items, recipe.id) ? items.filter((item) => item.checked && !item.dropped) : []
  const added = recipe.ingredients
    .filter((ingredient) => !isTapWater(ingredient))
    .map(({ name, precision, quantity }): Item => {
      const id = `${recipe.id}/${name}/${precision ?? ''}`
      const scaled = quantity && scale(quantity, servings, recipe.servings)
      const old = checked.find((item) => item.id === id)
      return {
        id,
        name,
        precision,
        quantity: scaled,
        recipe: { id: recipe.id, servings },
        checked: !!old && (old.quantity?.value ?? 0) >= (scaled?.value ?? 0),
      }
    })
  return [...removeRecipe(items, recipe.id), ...added]
}

/** Recettes dont il reste au moins un article, coché ou non. */
export function findRecipes(items: Item[]): { id: string; servings: number }[] {
  return [...new Map(items.flatMap(({ recipe }) => (recipe ? [[recipe.id, recipe]] : []))).values()]
}

export function removeRecipe(items: Item[], recipeId: string): Item[] {
  return items.filter(({ recipe }) => recipe?.id !== recipeId)
}

/** "1 oignon jaune" : la quantité est lue, et s'ajoute à celle des recettes. Déjà pris, l'article redevient à prendre. */
export function addArticle(items: Item[], text: string): Item[] {
  const item = { id: `/${crypto.randomUUID()}`, ...parseIngredient(text), checked: false }
  const isTaken = (other: Item) => !other.recipe && other.checked && toProduct(other) === toProduct(item)
  return [...items.filter((other) => !isTaken(other)), item]
}

export function check(items: Item[], ids: string[], checked: boolean): Item[] {
  return items.map((item) => (ids.includes(item.id) ? { ...item, checked } : item))
}

/** Retire sans effacer : cela s'annule encore. Ce qui l'est déjà garde son heure et son bouton. */
export function markDropped(items: Item[], dropped: Dropped, match: (item: Item) => boolean): Item[] {
  return items.map((item) => (match(item) && !item.dropped ? { ...item, dropped } : item))
}

export function restoreDropped(items: Item[], by: string): Item[] {
  return items.map((item) => (item.dropped?.by === by ? { ...item, dropped: undefined } : item))
}

/** Le dernier geste, tant qu'il s'annule. */
export function findLastDrop(items: Item[]): Dropped | undefined {
  return items.flatMap(({ dropped }) => dropped ?? []).sort((a, b) => b.at - a.at)[0]
}

/** Tout part ensemble, après le dernier geste : rien ne bouge sous le doigt pendant qu'on en retire plusieurs. */
export function purgeDropped(items: Item[], before: number): Item[] {
  const last = findLastDrop(items)
  return last && last.at <= before ? items.filter(({ dropped }) => !dropped) : items
}

/**
 * Une ligne par produit. Ce qui est coché et ce qui reste à prendre ne se mélangent pas. Ce qui est retiré ne compte
 * plus, mais garde sa ligne s'il ne reste rien d'autre.
 */
export function toRows(items: Item[]): Row[] {
  const groups = Map.groupBy(items, (item) => `${toProduct(item)} ${item.checked}`)
  return [...groups.values()]
    .map((all) => {
      const left = all.filter(({ dropped }) => !dropped)
      return { all, group: left.length > 0 ? left : all }
    })
    .map(({ all, group }) => ({
      key: all[0]?.id ?? '',
      // Le dernier geste : c'est lui qui s'annule ici.
      dropped: findLastDrop(group),
      name: chooseName(group),
      note: describePrecisions(group),
      quantities: sum(group.flatMap(({ quantity }) => quantity ?? [])),
      ids: group.map(({ id }) => id),
      checked: group.every(({ checked }) => checked),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
}

/** Rayons qui ont au moins un article, dans l'ordre. */
export function toAisles(items: Item[]): { aisle: Aisle; rows: Row[] }[] {
  const groups = Map.groupBy(items, ({ name, precision }) => findAisle(name, precision))
  return AISLES.flatMap((aisle) => {
    const group = groups.get(aisle)
    return group ? [{ aisle, rows: toRows(group) }] : []
  })
}

function toProduct({ name }: Item): string {
  const product = normalize(name)
    .replace(/\bd'/g, '')
    .split(/[^a-z]+/)
    .map((word) => (word.length > 3 ? word.replace(/s$|([ae]u)x$/, '$1') : word))
    .join(' ')
    .trim()
  // "Chocolat noir 70 %" n'est pas n'importe quel chocolat noir.
  const strength = /\d+(?= ?%)/.exec(name)?.[0] ?? ''
  return `${SYNONYMS[product] ?? product} ${strength}`
}

/** "oignon", "oignons" et "oignons jaunes" donnent "oignons" : le plus simple, puis le pluriel. */
function chooseName(items: Item[]): string {
  const countWords = (name: string) => name.split(' ').length
  return items
    .map(({ name }) => name)
    .reduce((best, name) => {
      const difference = countWords(name) - countWords(best) || best.length - name.length
      return difference < 0 ? name : best
    })
}

function describePrecisions(items: Item[]): string {
  const all = items.map(({ precision }) => precision?.split(', ') ?? [])
  // Sans doublon, même écrit avec d'autres majuscules.
  const parts = new Map(all.flat().map((part) => [normalize(part), part]))
  return [...parts]
    .filter(([key]) => !KITCHEN_ONLY.test(key))
    .filter(([key, part]) => !OPTIONAL.test(key) || all.every((others) => others.includes(part)))
    .map(([, part]) => part)
    .join(', ')
}

/** Une quantité par unité : des grammes et des pièces ne s'additionnent pas. Rien ne s'achète à la pincée. */
export function sum(quantities: Quantity[]): Quantity[] {
  const totals = new Map<Unit, number>()
  for (const { unit, value } of quantities) totals.set(unit, (totals.get(unit) ?? 0) + value)
  totals.delete('PINCH')
  return [...totals].map(([unit, value]) => ({
    unit,
    // Un demi-œuf s'achète entier. L'arrondi à deux décimales évite que trois tiers fassent deux.
    value: DIVISIBLE.includes(unit) ? value : Math.ceil(Number(value.toFixed(2))),
  }))
}

/** Une seule écriture, que la variété vienne du nom ("oignon rouge") ou d'une précision ("oignon", "jaune"). */
export function describeRow({ name, note }: Pick<Row, 'name' | 'note'>): string {
  if (!note) return name
  const isPlural = /s$/.test(name) && /^(jaune|rouge|blanc|vert|noir)$/.test(note)
  const isApart = /^(facultatif|gros|petite?|moyen|moitié|environ)/.test(note)
  return `${name}${isApart ? ',' : ''} ${note}${isPlural ? 's' : ''}`
}
