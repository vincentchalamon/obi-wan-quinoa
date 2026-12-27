import { expect, test } from 'vitest'
import { recipes } from '../api/recipes'
import { matchIngredients } from './matching'

const match = (names: string[], ...texts: string[]) =>
  matchIngredients(
    names.map((name) => ({ name })),
    texts.map((text) => ({ text })),
  ).map((found) => found.map(({ ingredient, partial }) => ingredient.name + (partial ? ' (au total)' : '')))

test('accents, pluriels et précisions du nom sont ignorés', () => {
  expect(match(['œufs', 'farine de blé'], "Ajouter l'oeuf et la farine.")).toEqual([
    ['œufs', 'farine de blé'],
  ])
})

test('le nom le plus complet gagne', () => {
  const names = ['lait de coco', 'coco râpée', 'sucre roux', 'sucre glace']
  expect(match(names, 'Verser le lait de coco.', 'Saupoudrer de sucre glace.')).toEqual([
    ['lait de coco'],
    ['sucre glace'],
  ])
})

test("à défaut d'être cité en entier, c'est le nom le plus court", () => {
  const names = ['carottes', 'carottes en sucre']
  expect(match(names, 'Ajouter les carottes.', 'Décorer avec les carottes en sucre.')).toEqual([
    ['carottes'],
    ['carottes en sucre'],
  ])
})

test('moule beurré, eau de cuisson, sauce : ce ne sont pas des ingrédients', () => {
  const names = ['beurre', 'farine de blé', 'eau', 'sauce soja']
  const texts = ['Verser dans le moule beurré et fariné.', "Blanchir à l'eau bouillante.", 'Verser la sauce.']
  expect(match(names, ...texts)).toEqual([[], [], []])
  expect(match(names, "Mélanger l'eau et la sauce soja.")).toEqual([['eau', 'sauce soja']])
  expect(match(['sauce tomate'], 'Verser la sauce.', 'Verser la sauce tomate.')).toEqual([
    [],
    ['sauce tomate'],
  ])
})

test('les petits mots ne comptent pas', () => {
  expect(match(['yaourt à la grecque'], 'Préchauffer le four à 180 °C.')).toEqual([[]])
})

test('même nom : la précision citée départage', () => {
  const ingredients = [
    { name: 'beurre', precision: 'pour la pâte' },
    { name: 'beurre', precision: 'pour le caramel' },
  ]
  const steps = ['Sabler la pâte avec le beurre.', 'Verser le beurre dans le caramel.', 'Couper le beurre.']
  const found = matchIngredients(
    ingredients,
    steps.map((text) => ({ text })),
  ).map((matches) =>
    matches.map(({ ingredient }) => ingredients.indexOf(ingredient as (typeof ingredients)[0])),
  )
  expect(found).toEqual([[0], [1], [0, 1]])
})

test('"saler et poivrer" cite le sel et le poivre', () => {
  expect(match(['sel', 'poivre noir'], 'Saler et poivrer.')).toEqual([['sel', 'poivre noir']])
  expect(match(['sel', 'poivre'], 'Salez et poivrez.')).toEqual([['sel', 'poivre']])
})

test('au total : ingrédient cité deux fois, ou seulement en partie', () => {
  expect(match(['beurre', 'sel'], 'Fondre le beurre.', 'Ajouter le beurre et le sel.')).toEqual([
    ['beurre (au total)'],
    ['beurre (au total)', 'sel'],
  ])
  expect(match(['crème'], 'Verser la moitié de la crème.')).toEqual([['crème (au total)']])
})

test("non reconnu : rien, plutôt qu'une erreur", () => {
  expect(match(['œufs'], 'Monter les blancs en neige.')).toEqual([[]])
})

test('toutes les recettes', async () => {
  const lines = recipes.flatMap(({ title, ingredients, steps }) => [
    `# ${title}`,
    ...matchIngredients(ingredients, steps).map((found, index) =>
      `${index + 1}. ${steps[index]?.text}\n   ${found
        .map(({ ingredient, partial }) => ingredient.name + (partial ? ' (au total)' : ''))
        .join(', ')}`.trimEnd(),
    ),
    '',
  ])
  await expect(lines.join('\n')).toMatchFileSnapshot('./matching.snap.txt')
})
