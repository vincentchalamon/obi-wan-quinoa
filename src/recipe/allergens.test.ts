import { expect, test } from 'vitest'
import { readContents, readRecipe } from './allergens'

const read = (name: string, precision?: string) => readContents({ name, precision })

test('un produit piège ne passe jamais pour un produit sans allergène', () => {
  const traps = [
    'sauce teriyaki',
    'sauce',
    'sauce au poivre',
    'nuoc-mam',
    'sauce worcestershire',
    'béchamel',
    'pesto',
    'brie',
    'croûtons',
    'levure',
    'levure maltée',
    'pains pour hamburger',
    'noix de Saint-Jacques',
    'pommes dauphine',
    'glace au café',
    "chips à l'oignon",
    'beignets de courgettes',
    'gratin de courgettes',
    'velouté de tomates',
    'mélange pour gâteau',
    'préparation pour risotto',
    'blancs restants',
    'oignons frits',
    'cornichons',
    'surimi',
  ]
  expect(traps.filter((name) => read(name)?.length === 0)).toEqual([])
})

test.each([
  ['lait de coco', []],
  ['farine de riz', []],
  ['farine sans gluten', []],
  ['noix de muscade', []],
  ['noix de beurre', ['MILK']],
  ['sucre semoule', []],
  ['sucre glace', []],
  ['levure de boulanger', []],
  ['crème liquide végétale', []],
  ['crème de marrons', []],
  ['lait de soja', ['SOY']],
  ["pâte d'amande", ['NUTS']],
  ['pâte à tartiner', ['MILK', 'NUTS', 'SOY']],
  ['beurre pour le moule', ['MILK']],
  ['mélange de champignons', []],
  ['Œufs', ['EGG']],
  ['pâte de curry', ['MUSTARD', 'CRUSTACEANS']],
  ['pâte de curry végétarienne', ['MUSTARD']],
  ['saucisses végétales au tofu', ['SOY']],
  ['steaks végétaux', undefined],
  ['lorem ipsum', undefined],
])('%s : %j', (name, contents) => {
  expect(read(name)).toEqual(contents)
})

test('la précision compte, sauf si elle dit seulement à quoi sert le produit', () => {
  expect(read('miel', "ou sirop d'érable")).toEqual(['HONEY'])
  expect(read('huile', 'ou beurre')).toEqual(['MILK'])
  expect(read('beurre', 'pour les moules')).toEqual(['MILK'])
})

test.each([
  ['farine de blé', 'ou mélange sans gluten', 'GLUTEN'],
  ['farine', 'sans gluten si besoin', 'GLUTEN'],
  ['farine', 'sans gluten pour les intolérants', 'GLUTEN'],
  ["flocons d'avoine", 'sans gluten si intolérant', 'GLUTEN'],
  ['sauce soja', 'ou tamari sans gluten', 'GLUTEN'],
  ['lait', 'végétal ou non', 'MILK'],
  ['lait végétal ou de vache', '', 'MILK'],
  ['lait', 'coco, vache...', 'MILK'],
  ['crème', 'coco ou fraîche', 'MILK'],
  ['yaourt au coco', '', 'MILK'],
  ['saucisses', 'végétariennes ou non', 'MEAT'],
] as const)('un choix laissé ouvert ne retire rien : %s, %s', (name, precision, content) => {
  expect(read(name, precision)).toContain(content)
})

const diets = (...names: string[]) => readRecipe(names.map((name) => ({ name }))).diets

test('régimes déduits', () => {
  expect(diets('riz', 'tomates')).toEqual(['VEGETARIAN', 'VEGAN', 'GLUTEN_FREE', 'LACTOSE_FREE'])
  expect(diets('riz', 'miel')).toEqual(['VEGETARIAN', 'GLUTEN_FREE', 'LACTOSE_FREE'])
  expect(diets('riz', 'lait sans lactose')).toEqual(['VEGETARIAN', 'GLUTEN_FREE', 'LACTOSE_FREE'])
  expect(diets('riz', 'gélatine')).toEqual(['GLUTEN_FREE', 'LACTOSE_FREE'])
  expect(diets('riz', 'saumon')).toEqual(['GLUTEN_FREE', 'LACTOSE_FREE'])
})

test("un régime possible n'est pas annoncé", () => {
  const read = (name: string, precision: string) => readRecipe([{ name, precision }]).diets
  expect(read('crème fraîche', 'sans lactose si besoin')).not.toContain('LACTOSE_FREE')
  expect(read('parmesan', 'végétarien si possible')).not.toContain('VEGETARIAN')
})

test('un parmesan non précisé contient de la présure animale', () => {
  expect(diets('riz', 'parmesan')).toEqual(['GLUTEN_FREE'])
  expect(diets('riz', 'parmesan végétarien')).toEqual(['VEGETARIAN', 'GLUTEN_FREE'])
})

test("un produit inconnu est nommé, et aucun régime n'est annoncé", () => {
  expect(readRecipe([{ name: 'riz' }, { name: 'beurre' }, { name: 'lorem ipsum' }])).toEqual({
    allergens: ['MILK'],
    diets: [],
    unknown: ['lorem ipsum'],
  })
})
