import { expect, test } from 'vitest'
import codes from './codes.json'
import { FOODS, findUsed, isMadeWith, sortByFoods, suggestFoods, toFood } from './foods'
import vectors from './vectors.json'

const recipe = (id: string, ...names: string[]) => ({ id, ingredients: names.map((name) => ({ name })) })

test('chaque produit reconnu a sa ligne', () => {
  for (const name of [...Object.keys(vectors), ...Object.keys(codes)]) expect(FOODS).toHaveProperty([name])
})

test.each([
  ['tomates cerises', 'tomate'],
  ["gousses d'ail", 'ail'],
  ["jaunes d'œufs", 'œufs'],
  ['jus de citron', 'citron'],
  ['grosses carottes', 'carotte'],
  ['oignon jaune', 'oignon'],
  ['oignons', 'oignon rouge'],
  ['spaghettis', 'pâtes'],
  ['comté végétarien', 'fromage'],
  ['potiron', 'citrouille'],
  ['lentilles corail', 'lentilles'],
  ['tofu fumé', 'tofu'],
  ['tempeh', 'tempeh'],
])('%s : avec %s', (ingredient, food) => {
  expect(isMadeWith(ingredient, food)).toBe(true)
})

test.each([
  ['pommes de terre', 'pomme'],
  ['tomates séchées', 'tomate'],
  ['lait de coco', 'lait'],
  ['beurre de cacahuète', 'beurre'],
  ['vinaigre de vin', 'vin'],
  ['pâte brisée', 'pâtes'],
  ['citron vert', 'citron'],
  ['noix de coco râpée', 'noix ou noisettes'],
  ['raisins secs', 'raisin'],
  ['fromage blanc', 'fromage'],
])('%s : pas avec %s', (ingredient, food) => {
  expect(isMadeWith(ingredient, food)).toBe(false)
})

test('un nom écrit retrouve celui de la liste, un autre est gardé', () => {
  expect(toFood('Courgettes')).toBe('courgette')
  expect(toFood('oeuf')).toBe('œufs')
  expect(toFood(' Tempeh ')).toBe('tempeh')
})

test('pendant la saisie : par le début de chaque mot, jamais un emballage', () => {
  expect(suggestFoods('Pêch')).toEqual(['pêche'])
  expect(suggestFoods('soja')).toEqual(['lait de soja', 'sauce soja'])
  expect(suggestFoods('conserve')).toEqual([])
})

test('les recettes qui utilisent le plus de produits, puis les plus rares', () => {
  const recipes = [
    recipe('beurre 1', 'beurre'),
    recipe('beurre 2', 'beurre', 'farine'),
    recipe('poivron', 'poivron rouge'),
    recipe('deux', 'beurre', 'poivrons'),
  ]
  const foods = ['beurre', 'poivron']
  expect(findUsed(recipes[3] as (typeof recipes)[0], foods)).toEqual(foods)
  expect(sortByFoods(recipes, foods).map(({ id }) => id)).toEqual(['deux', 'poivron', 'beurre 1', 'beurre 2'])
  expect(sortByFoods(recipes, [])).toBe(recipes)
})
