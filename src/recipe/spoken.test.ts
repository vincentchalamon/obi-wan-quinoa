import { expect, test } from 'vitest'
import { toSearch } from './spoken'

test.each([
  ['Courgettes.', 'Courgettes'],
  ['Je cherche une recette avec des pois chiches', 'pois chiches'],
  ["J'ai envie d'un curry de lentilles", 'curry lentilles'],
  ["s'il te plaît, trouve-moi un gâteau au chocolat", 'gâteau chocolat'],
  ['riz au lait', 'riz lait'],
  ['un plat', 'un plat'],
  ['un plat de lentilles', 'lentilles'],
  ['une recette avec un plat à gratin', 'plat gratin'],
  ['', ''],
])('"%s" cherche "%s"', (spoken, search) => {
  expect(toSearch(spoken)).toBe(search)
})
