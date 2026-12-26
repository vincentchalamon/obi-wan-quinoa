import { describe, expect, test } from 'vitest'
import type { Ingredient, Recipe } from '../api/types'
import { findAisle } from './aisles'
import {
  addArticle,
  addRecipe,
  aisleOf,
  check,
  clear,
  findServings,
  type Item,
  removeRecipe,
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
  test("ils gardent leur ligne, et ne s'ajoutent pas deux fois", () => {
    const items = addArticle(addArticle(addRecipe([], cake, 2), 'carotte'), 'carotte')
    expect(toRows(items).map(({ name }) => name)).toEqual(['carotte', 'carotte', 'œuf'])
  })

  test('coché puis ajouté de nouveau : à prendre', () => {
    const items = check(addArticle([], 'lait'), ['/lait'], true)
    expect(addArticle(items, 'lait')).toMatchObject([{ name: 'lait', checked: false }])
  })
})

test('retirer une recette laisse les autres', () => {
  const items = addArticle(addRecipe(addRecipe([], soup, 2), cake, 2), 'lait')
  expect(names(removeRecipe(items, 'soupe'))).toEqual(['carotte', 'œuf', 'lait'])
})

test("vider : d'abord ce qui est coché, tout sinon", () => {
  const items = addArticle(addArticle([], 'lait'), 'pain')
  expect(clear(items)).toEqual([])
  const checked = check(items, ['/lait'], true)
  expect(names(clear(checked))).toEqual(['pain'])
  expect(clear(check(checked, ['/pain'], true))).toEqual([])
})

describe('rayons', () => {
  test("dans l'ordre du magasin, le placard en dernier", () => {
    const items = addArticle(addArticle(addRecipe(addRecipe([], soup, 2), cake, 2), 'éponge'), 'riz')
    expect(toAisles(items).map(({ aisle }) => aisle)).toEqual([
      'PRODUCE',
      'FRESH',
      'GROCERY',
      'OTHER',
      'CUPBOARD',
    ])
  })

  test.each([
    ['lait de coco', 'GROCERY'],
    ['lait', 'FRESH'],
    ['pâte brisée', 'FRESH'],
    ['pâtes', 'GROCERY'],
    ['tomates concassées', 'GROCERY'],
    ['tomates cerises', 'PRODUCE'],
    ['haricots rouges', 'GROCERY'],
    ['haricots verts', 'PRODUCE'],
    ['sucre glace', 'CUPBOARD'],
    ['piment', 'CUPBOARD'],
    ['papier cuisson', 'OTHER'],
  ])('%s : %s', (name, aisle) => {
    expect(findAisle(name)).toBe(aisle)
  })

  test('surgelé seulement si la recette le demande', () => {
    expect(findAisle('framboises', 'surgelées')).toBe('FROZEN')
    expect(findAisle('myrtilles', 'fraîches ou surgelées')).toBe('PRODUCE')
  })

  test("un article ajouté à la main n'est jamais supposé à la maison", () => {
    expect(aisleOf({ name: 'farine' })).toBe('GROCERY')
    expect(aisleOf({ name: 'farine', recipe: { id: 'cake', servings: 2 } })).toBe('CUPBOARD')
  })
})
