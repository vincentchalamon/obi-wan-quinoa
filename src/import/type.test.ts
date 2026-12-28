import { expect, test } from 'vitest'
import { guessType } from './type'

test.each([
  ['Muffins', ['200 g de farine', '2 bananes'], 'DESSERT'],
  ['Muffins au bacon', ['200 g de farine', '100 g de bacon'], 'MAIN_COURSE'],
  ['Délice du jeudi', ['120 g de sucre', '200 g de farine', "50 ml d'huile d'olive"], 'DESSERT'],
  ['Pâte à pain', ['500 g de farine', '1 c. à soupe de sucre'], 'MAIN_COURSE'],
  ['Porc au caramel', ['500 g de porc', '100 g de sucre'], 'MAIN_COURSE'],
  ['Sauce au chocolat', ['100 g de chocolat'], 'SAUCE'],
  ['Limonade', ['100 g de sucre', '4 citrons'], 'DRINK'],
])('%s, %j : %s', (title, lines, type) => {
  expect(guessType(title, lines)).toBe(type)
})
