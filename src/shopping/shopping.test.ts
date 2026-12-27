import { describe, expect, test } from 'vitest'
import type { Ingredient, Recipe } from '../api/types'
import { findAisle } from './aisles'
import {
  addArticle,
  addRecipe,
  check,
  describeRow,
  findServings,
  type Item,
  markDropped,
  purgeDropped,
  removeRecipe,
  restoreDropped,
  sum,
  toAisles,
  toRows,
} from './shopping'

const recipe = (id: string, ingredients: Ingredient[], servings = 2) =>
  ({ id, servings, ingredients }) as Recipe
const piece = (name: string, value: number, precision?: string): Ingredient => ({
  name,
  precision,
  quantity: { value, unit: 'PIECE' },
})

const soup = recipe('soupe', [
  piece('carottes', 2, 'pelées, pour le bouillon'),
  { name: 'sel' },
  { name: 'eau', quantity: { value: 1000, unit: 'MILLILITER' } },
])
const cake = recipe('cake', [piece('carotte', 1, 'non traitée'), piece('œuf', 3)])
const names = (items: Item[]) => items.map(({ name }) => name)

describe('ajouter une recette', () => {
  test("ses ingrédients, aux portions choisies, sans l'eau du robinet", () => {
    const items = addRecipe([], soup, 3)
    expect(names(items)).toEqual(['carottes', 'sel'])
    expect(items[0]?.quantity).toEqual({ value: 3, unit: 'PIECE' })
    expect(findServings(items, 'soupe')).toBe(3)
    expect(findServings(items, 'cake')).toBeUndefined()
  })

  test('changer les portions remplace, et ne garde coché que ce qui suffit', () => {
    const items = addRecipe([], soup, 2)
    const checked = check(items, items.map(({ id }) => id).slice(0, 1), true)
    const isChecked = (servings: number) => addRecipe(checked, soup, servings).map((item) => item.checked)
    expect(isChecked(1)).toEqual([true, false])
    expect(isChecked(4)).toEqual([false, false])
  })

  test('une recette entièrement cochée peut être ajoutée de nouveau', () => {
    const items = addRecipe([], soup, 2)
    const done = check(
      items,
      items.map(({ id }) => id),
      true,
    )
    expect(findServings(done, 'soupe')).toBeUndefined()
    expect(addRecipe(done, soup, 2).map(({ checked }) => checked)).toEqual([false, false])
  })
})

describe('une ligne par produit', () => {
  const items = addRecipe(addRecipe([], soup, 2), cake, 1)

  test("singulier et pluriel s'additionnent, et s'arrondissent à la pièce entière", () => {
    expect(toRows(items)).toMatchObject([
      { name: 'carottes', note: 'non traitée', quantities: [{ value: 3, unit: 'PIECE' }] },
      { name: 'œuf', quantities: [{ value: 2, unit: 'PIECE' }] },
      { name: 'sel', quantities: [] },
    ])
  })

  test('déjà pris, puis de nouveau nécessaire : deux lignes', () => {
    const bought = check(addRecipe([], soup, 2), ['soupe/carottes/pelées, pour le bouillon'], true)
    const carrots = toRows(addRecipe(bought, cake, 2)).filter(({ name }) => name.startsWith('carotte'))
    expect(carrots).toHaveLength(2)
    expect(carrots.map(({ checked }) => checked).sort()).toEqual([false, true])
  })

  test('les synonymes se regroupent sous le nom le plus simple', () => {
    const pie = recipe('tarte', [
      piece('oignons jaunes', 2),
      piece('oignon', 1),
      piece('oignons', 1),
      piece('beurre doux', 1),
      piece('beurre', 1),
    ])
    expect(toRows(addRecipe([], pie, 2)).map(({ name }) => name)).toEqual(['beurre', 'oignons'])
  })

  test('facultatif seulement si toutes les recettes le disent', () => {
    const optional = recipe('pesto', [piece('citron', 1, 'non traité, facultatif')])
    const items = addRecipe([], optional, 2)
    expect(toRows(items)[0]?.note).toBe('non traité, facultatif')
    expect(toRows(addRecipe(items, recipe('houmous', [piece('citrons', 1)]), 2))[0]?.note).toBe('non traité')
  })

  test('grammes et pièces côte à côte, jamais de pincée', () => {
    expect(
      sum([
        { value: 1 / 3, unit: 'PIECE' },
        { value: 2 / 3, unit: 'PIECE' },
        { value: 100, unit: 'GRAM' },
        { value: 2, unit: 'PINCH' },
        { value: 50.5, unit: 'GRAM' },
      ]),
    ).toEqual([
      { value: 1, unit: 'PIECE' },
      { value: 150.5, unit: 'GRAM' },
    ])
  })
})

describe('articles ajoutés à la main', () => {
  const lines = (items: Item[]) => toRows(items).map(({ name, quantities }) => [name, quantities[0]?.value])

  test("la quantité est lue, et s'ajoute à celle des recettes", () => {
    const pie = recipe('tarte', [piece('oignon', 2, 'jaune')])
    const items = addArticle(addArticle(addRecipe([], pie, 2), '1 oignon jaune'), '1 oignon rouge')
    expect(lines(items)).toEqual([
      ['oignon', 3],
      ['oignon rouge', 1],
    ])
  })

  test('le pourcentage compte dans le choix du produit', () => {
    const items = addArticle(addArticle([], '100 g de chocolat noir'), '120g de chocolat noir 70%')
    expect(lines(items)).toEqual([
      ['chocolat noir', 100],
      ['chocolat noir 70%', 120],
    ])
  })

  test('sans quantité, rien ne change à ce qui est déjà là', () => {
    expect(lines(addArticle(addRecipe([], cake, 2), 'carottes'))).toEqual([
      ['carottes', 1],
      ['œuf', 3],
    ])
  })

  test('coché puis ajouté de nouveau : à prendre', () => {
    const items = addArticle([], 'lait').map((item) => ({ ...item, checked: true }))
    expect(addArticle(items, 'lait')).toMatchObject([{ name: 'lait', checked: false }])
  })

  test("plusieurs lignes d'un coup, dont une remplace un article coché : chacune a son identifiant", () => {
    const items = addArticle([], 'lait').map((item) => ({ ...item, checked: true }))
    const all = ['pain', 'lait', 'beurre'].reduce(addArticle, items)
    expect(names(all)).toEqual(['pain', 'lait', 'beurre'])
    expect(new Set(all.map(({ id }) => id)).size).toBe(3)
  })
})

test('retirer une recette laisse les autres', () => {
  const items = addArticle(addRecipe(addRecipe([], soup, 2), cake, 2), 'lait')
  expect(names(removeRecipe(items, 'soupe'))).toEqual(['carotte', 'œuf', 'lait'])
})

describe("retirer, tant que cela s'annule", () => {
  const drop = (items: Item[], by: string, match: (item: Item) => boolean, at = 1) =>
    markDropped(items, { by, label: by, at }, match)
  const items = addRecipe(addRecipe([], soup, 2), cake, 2)
  const carrots = (list: Item[]) => toRows(list).find(({ name }) => name.startsWith('carotte'))

  test('une recette retirée ne compte plus, le reste du produit reste à prendre', () => {
    const dropped = drop(items, 'recipe/soupe', ({ recipe }) => recipe?.id === 'soupe')
    expect(carrots(dropped)).toMatchObject({ quantities: [{ value: 1, unit: 'PIECE' }], dropped: undefined })
    expect(toRows(dropped).find(({ name }) => name === 'sel')?.dropped?.by).toBe('recipe/soupe')
    expect(findServings(dropped, 'soupe')).toBeUndefined()
    expect(addRecipe(dropped, soup, 2).every((item) => !item.dropped)).toBe(true)
  })

  test("deux gestes sur la même ligne : le dernier s'annule", () => {
    const first = drop(items, 'recipe/soupe', ({ recipe }) => recipe?.id === 'soupe')
    const both = drop(first, 'row/x', ({ name }) => name.startsWith('carotte'), 2)
    expect(carrots(both)?.dropped?.by).toBe('row/x')
  })

  test('annuler ne rend que ce que ce bouton a retiré', () => {
    const first = drop(items, 'row/sel', ({ name }) => name === 'sel')
    const both = drop(first, 'row/œuf', ({ name }) => name === 'œuf', 2)
    const restored = restoreDropped(both, 'row/œuf').filter(({ dropped }) => !dropped)
    expect(names(restored)).toEqual(['carottes', 'carotte', 'œuf'])
  })

  test('tout part ensemble, après le dernier geste', () => {
    const both = drop(
      drop(items, 'row/sel', ({ name }) => name === 'sel', 1000),
      'row/œuf',
      ({ name }) => name === 'œuf',
      5000,
    )
    expect(purgeDropped(both, 4999)).toBe(both)
    expect(names(purgeDropped(both, 5000))).toEqual(['carottes', 'carotte'])
    expect(purgeDropped(items, 5000)).toBe(items)
  })
})

test.each([
  ['oignon', 'jaune', 'oignon jaune'],
  ['oignons', 'jaune', 'oignons jaunes'],
  ['oignon rouge', '', 'oignon rouge'],
  ['farine de blé', 'T55', 'farine de blé T55'],
  ['noix', 'facultatif', 'noix, facultatif'],
])('%s + %s : une seule écriture', (name, note, expected) => {
  expect(describeRow({ name, note })).toBe(expected)
})

describe('rayons', () => {
  test("dans l'ordre du magasin, le surgelé en dernier", () => {
    const items = addArticle(addArticle(addRecipe(addRecipe([], soup, 2), cake, 2), 'petits pois'), 'éponge')
    expect(toAisles(items).map(({ aisle }) => aisle)).toEqual([
      'PRODUCE',
      'FRESH',
      'SAVORY',
      'OTHER',
      'FROZEN',
    ])
  })

  test.each([
    ['lait de coco', 'SAVORY'],
    ['lait', 'FRESH'],
    ['pâte brisée', 'FRESH'],
    ['pâtes', 'SAVORY'],
    ['tomates concassées', 'SAVORY'],
    ['tomates cerises', 'PRODUCE'],
    ['haricots rouges', 'SAVORY'],
    ['haricots verts', 'PRODUCE'],
    ['sucre glace', 'SWEET'],
    ['farine de blé', 'SWEET'],
    ['piment', 'SAVORY'],
    ['vinaigre de vin', 'SAVORY'],
    ['vin blanc sec', 'DRINKS'],
    ["sirop d'érable", 'SWEET'],
    ['bouillon de poulet', 'SAVORY'],
    ['poulet', 'MEAT'],
    ['allumettes végétales', 'FRESH'],
    ['pain de mie', 'BAKERY'],
    ['ketchup', 'SAVORY'],
    ['noix de muscade', 'SAVORY'],
    ['steaks hachés', 'MEAT'],
    ['raisins secs', 'SAVORY'],
    ['papier cuisson', 'OTHER'],
  ])('%s : %s', (name, aisle) => {
    expect(findAisle(name)).toBe(aisle)
  })

  test('surgelé seulement si la recette le demande', () => {
    expect(findAisle('framboises', 'surgelées')).toBe('FROZEN')
    expect(findAisle('myrtilles', 'fraîches ou surgelées')).toBe('PRODUCE')
  })
})
