import { describe, expect, test } from 'vitest'
import type { Recipe } from '../api/types'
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
  ['Il me reste des aubergines et de la feta, tu as une idée ?', 'aubergines feta'],
  ["Bon, ce soir j'ai envie de lasagnes, plutôt avec des épinards", 'lasagnes épinards'],
  ["Qu'est-ce que je pourrais faire avec des poireaux", 'poireaux'],
  ['un dessert à la mandarine', 'mandarine'],
  ['', ''],
])('"%s" cherche "%s"', (spoken, search) => {
  expect(toSearch(spoken, [])).toBe(search)
})

describe('une phrase qui ne trouve rien garde les mots des recettes', () => {
  const recipe = (title: string, ...names: string[]) =>
    ({ title, ingredients: names.map((name) => ({ name })) }) as Recipe
  const recipes = [
    recipe('Kugel de courgettes', 'courgette', 'œuf'),
    recipe('Taboulé', 'boulgour', 'tomate', 'soja'),
    recipe('Tarte aux pêches', 'pêche', 'farine'),
  ]

  test.each([
    ['mes voisins adorent le taboulé à la tomate', 'taboulé tomate'],
    ['un kugal aux courgettes', 'kugel courgettes'],
    ['soja et boulbourg', 'soja boulgour'],
    ['une tarte aux pêches et aux navets', 'tarte pêches'],
    // Aucun mot connu : la phrase reste, et Internet est proposé.
    ['une paella', 'paella'],
  ])('"%s" cherche "%s"', (spoken, search) => {
    expect(toSearch(spoken, recipes)).toBe(search)
  })
})
