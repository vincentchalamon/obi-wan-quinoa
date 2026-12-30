import { describe, expect, test } from 'vitest'
import { type RecipeFile, toRecipes } from '../api/recipes'
import type { Unit } from '../api/types'
import { parseIngredient, writeIngredient } from './ingredient'

/** "50 GRAM | beurre | fondu" */
function describeParsed(line: string): string {
  const { name, precision, quantity } = parseIngredient(line)
  return [quantity ? `${quantity.value} ${quantity.unit}` : '-', name, precision].filter(Boolean).join(' | ')
}

const WRITINGS: [Unit, number, string][] = [
  ['GRAM', 1, 'g, gr, gr., grammes, gramme, grams, G'],
  ['GRAM', 1000, 'kg, kilo, kilogrammes'],
  ['MILLILITER', 1, 'ml, mL, millilitres'],
  ['MILLILITER', 10, 'cl, centilitres'],
  ['MILLILITER', 1000, 'l, L, litres'],
  [
    'TABLESPOON',
    1,
    'cs, CS, càs, cas, c.s., c. à s., c à s, c.à.s, c. à soupe, cuil. à soupe, cuill. à soupe, cuillère à soupe, cuillères a soupe, cuillerées à soupe, cuillère(s) à soupe, cuillère soupe, cuillère rase à soupe, tbsp, tablespoons',
  ],
  ['TEASPOON', 1, 'cc, càc, c. à c., c. à café, cuillères à café, cuillère à cafe, cuil. à thé, tsp'],
  ['CLOVE', 1, 'gousses, gousse(s)'],
  ['SLICE', 1, 'tranches, slices'],
  ['PINCH', 1, 'pincées, pincée(s)'],
]

describe.each(WRITINGS)('%s x %i', (unit, factor, writings) => {
  test.each(writings.split(', '))('"%s", avec ou sans espace, avec ou sans "de"', (writing) => {
    for (const line of [`3 ${writing} de cumin`, `3${writing} de cumin`, `3 ${writing} cumin`])
      expect(parseIngredient(line), line).toEqual({ name: 'cumin', quantity: { value: 3 * factor, unit } })
  })
})

test.each([
  ['1/2', 0.5],
  ['½', 0.5],
  ['0,5', 0.5],
  ['0.5', 0.5],
  ['un demi', 0.5],
  ['1 1/2', 1.5],
  ['1½', 1.5],
  ['1 et demi', 1.5],
  ['un', 1],
  ['deux', 2],
  ['une dizaine de', 10],
  ['3 à 4', 3],
  ['3-4', 3],
  ['15/20', 15],
  ['environ 3', 3],
  ['1 000', 1000],
])('nombre : "%s"', (number, value) => {
  expect(parseIngredient(`${number} citrons`)).toEqual({
    name: 'citrons',
    quantity: { value, unit: 'PIECE' },
  })
})

test.each([
  // Une unité ne se confond pas avec le début d'un mot.
  ['1 laitue', '1 PIECE | laitue'],
  ['2 litchis', '2 PIECE | litchis'],
  ['2 cassis', '2 PIECE | cassis'],
  ['50 grosses crevettes', '50 PIECE | grosses crevettes'],
  ['1 potiron', '1 PIECE | potiron'],
  ['1 bouquet garni', '1 PIECE | bouquet garni'],
  ['1 bouquet de persil', '1 BUNCH | persil'],
  ['1 gousse de vanille', '1 PIECE | gousse de vanille'],
  ['1 c. à café de ras el hanout', '1 TEASPOON | ras el hanout'],
  // La quantité à la fin.
  ['Beurre : 10 g', '10 GRAM | beurre'],
  ['beurre (≈ 15g)', '15 GRAM | beurre'],
  ['œufs : 3', '3 PIECE | œufs'],
  ['tomates x2', '2 PIECE | tomates'],
  ['choux 3', '- | choux 3'],
  ['noix : 12', '12 PIECE | noix'],
  ['tomates 🍅 : 200 g', '200 GRAM | tomates 🍅'],
  ['250 ml crème 35 %', '250 MILLILITER | crème 35 %'],
  ['chocolat à 70 %', '- | chocolat à 70 %'],
  ['farine T45', '- | farine T45'],
  // Rien ne se perd.
  ['2 boîtes de 400 g de pois chiches', '2 PIECE | boîtes de 400 g de pois chiches'],
  ['1 boîte de tomates pelées (400 g)', '1 PIECE | boîte de tomates pelées | 400 g'],
  ['1 c. à soupe (15 g) de beurre', '1 TABLESPOON | beurre | 15 g'],
  ['1 verre de vin blanc', '1 PIECE | verre de vin blanc'],
  ['Quelques feuilles de basilic', '- | quelques feuilles de basilic'],
  ['3 grosses c. à soupe rases de sucre', '3 TABLESPOON | sucre | grosses, rases'],
  // La précision.
  ['100 g beurre fondu, tiédi (pour la pâte)', '100 GRAM | beurre fondu | tiédi (pour la pâte)'],
  ['1 citron (jaune (jus et zeste))', '1 PIECE | citron | jaune (jus et zeste)'],
  // Calculs.
  ['2 x 125 g de mozzarella', '250 GRAM | mozzarella'],
  ['1 c. à soupe et demie de miel', '1.5 TABLESPOON | miel'],
  ['6 oz de cheddar', '170.1 GRAM | cheddar'],
  ['1 livre de fraises', '500 GRAM | fraises'],
  ['1 tasse de sucre', '236.6 MILLILITER | sucre'],
  ['¼ de càc de sel', '0.25 TEASPOON | sel'],
  // Écritures des sites.
  ['3 Œuf(s)', '3 PIECE | œufs'],
  ['1 Pâte(s) brisée(s)', '1 PIECE | pâte brisée'],
  ['- 200 g d’épinards ;', '200 GRAM | épinards'],
  ['Du sel', '- | sel'],
  ['un peu de sel', '- | sel | un peu'],
  ['1 kg PDT', '1000 GRAM | PDT'],
  ['50 g', '50 GRAM'],
])('"%s" : %s', (line, expected) => {
  expect(describeParsed(line)).toBe(expected)
})

test.each([
  ['1500 g de farine', '1 ½ kg de farine'],
  ['0,25 l de lait', '250 ml de lait'],
  ['1 1/2 citron', '1 ½ citron'],
  ['2 gousses ail', "2 gousses d'ail"],
  ['12 g', '12 g'],
])('"%s" se réécrit "%s"', (line, written) => {
  expect(writeIngredient(parseIngredient(line))).toBe(written)
})

const recipes = toRecipes(
  import.meta.glob<RecipeFile>('../../recipes/*.json', { eager: true, import: 'default' }),
  {},
)

test('rouvrir puis fermer un ingrédient ne change rien', () => {
  const lines = recipes.flatMap(({ ingredients }) => ingredients.map(writeIngredient))
  expect(lines.length).toBeGreaterThan(1000)
  expect(lines.filter((line) => writeIngredient(parseIngredient(line)) !== line)).toEqual([])
})

test('une longueur', () => {
  expect(describeParsed('3 cm de gingembre frais')).toBe('1 PIECE | gingembre frais | morceau de 3 cm')
  expect(describeParsed(writeIngredient(parseIngredient('3 cm de gingembre')))).toBe(
    '1 PIECE | gingembre | morceau de 3 cm',
  )
})
