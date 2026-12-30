import { describe, expect, test } from 'vitest'
import { type Fragment, readLayout } from './layout'

/* Les mises en page rencontrées sur des sites et dans des PDF, avec des recettes à nous. */

type Options = { height?: number; page?: number; width?: number }

/** Un texte à sa place, environ 5 points par lettre. */
const at = (
  x: number,
  y: number,
  text: string,
  { height = 10, page = 1, width }: Options = {},
): Fragment => ({
  page,
  x,
  y,
  width: width ?? text.length * 5,
  height,
  text,
})
const big = { height: 16 }
const list = (x: number, y: number, texts: string[], gap = 20) =>
  texts.map((text, index) => at(x, y + index * gap, text))

const INGREDIENTS = ['200 g de farine', '3 œufs', '10 cl de lait', '1 pincée de sel']
const STEPS = ['1. Mélanger la farine et les œufs.', '2. Ajouter le lait et le sel.']

test("l'un sous l'autre, avec le titre, les portions et les durées", () => {
  const [recipe, ...others] = readLayout([
    at(20, 30, 'Pâte à gaufres', { height: 24 }),
    at(20, 50, 'Dessert facile'),
    at(20, 70, 'Préparation : 20 min'),
    at(200, 70, 'Cuisson : 1 h 05'),
    at(20, 90, '210 kcal par portion'),
    at(20, 120, 'Ingrédients', big),
    at(200, 120, 'Pour 4 personnes'),
    ...list(20, 150, INGREDIENTS),
    at(20, 250, 'Préparation', big),
    ...list(20, 280, STEPS),
    at(20, 340, 'Commentaires', big),
    at(20, 370, 'Délicieux, merci !'),
  ])
  expect(others).toEqual([])
  expect(recipe).toEqual({
    title: 'Pâte à gaufres',
    subtitle: 'Dessert facile',
    servings: 4,
    minutes: 85,
    cooking: 65,
    calories: 210,
    ingredients: INGREDIENTS,
    steps: STEPS,
    ignored: ['Délicieux, merci !'],
  })
})

test('côte à côte, les ingrédients à gauche ou à droite', () => {
  for (const [left, other] of [
    [20, 250],
    [350, 20],
  ] as const) {
    const [recipe] = readLayout([
      at(left, 30, 'INGRÉDIENTS', big),
      at(other, 30, 'PRÉPARATION', big),
      ...INGREDIENTS.flatMap((text, index) => [
        at(left, 60 + index * 20, text),
        ...(STEPS[index] ? [at(other, 60 + index * 20, STEPS[index])] : []),
      ]),
    ])
    expect(recipe?.ingredients).toEqual(INGREDIENTS)
    expect(recipe?.steps).toEqual(STEPS)
  }
})

test('quantité au-dessus du produit, sur plusieurs colonnes', () => {
  const cell = (x: number, y: number, amount: string, name: string) => [at(x, y, amount), at(x, y + 14, name)]
  const [recipe] = readLayout([
    at(20, 30, 'Ingrédients', big),
    ...cell(20, 60, '200 g', 'de farine'),
    ...cell(150, 60, '3', 'œufs'),
    ...cell(280, 60, '10 cl', 'de lait'),
    ...cell(20, 110, '1 pincée', 'de sel'),
    at(20, 170, 'Préparation', big),
    ...list(20, 200, STEPS),
  ])
  expect(recipe?.ingredients).toEqual(INGREDIENTS)
})

test('deux recettes sans titre "Ingrédients", quantités après le produit', () => {
  // Pas à la même hauteur : une ligne identique à la même place serait un en-tête.
  const recipe = (page: number, title: string, product: string, top: number) => [
    at(100, top, title, { height: 20, page }),
    at(400, top + 40, 'Beurre : 60 g', { page }),
    at(390, top + 60, `${product} :`, { page, width: 60 }),
    // Centrée, à la ligne.
    at(410, top + 72, '35 g', { page, width: 20 }),
    at(400, top + 92, 'Sucre : 10 g', { page }),
    at(400, top + 112, 'Lait : 5 cl', { page }),
    at(100, top + 40, 'La pâte', { height: 14, page }),
    at(100, top + 60, 'Mélanger le tout doucement, puis', { page }),
    at(100, top + 72, 'cuire dix minutes.', { page }),
  ]
  const recipes = readLayout([
    ...recipe(1, 'Sablés au miel', 'Farine de seigle', 40),
    ...recipe(2, 'Sablés au sésame', 'Farine de blé', 60),
  ])
  expect(recipes.map(({ title, ingredients, steps }) => ({ title, ingredients, steps }))).toEqual([
    {
      title: 'Sablés au miel',
      ingredients: ['Beurre : 60 g', 'Farine de seigle : 35 g', 'Sucre : 10 g', 'Lait : 5 cl'],
      steps: ['Mélanger le tout doucement, puis cuire dix minutes.'],
    },
    {
      title: 'Sablés au sésame',
      ingredients: ['Beurre : 60 g', 'Farine de blé : 35 g', 'Sucre : 10 g', 'Lait : 5 cl'],
      steps: ['Mélanger le tout doucement, puis cuire dix minutes.'],
    },
  ])
})

/** Une recette dont seules les étapes, ou seuls les ingrédients, changent. */
const withSteps = (...fragments: Fragment[]) =>
  readLayout([
    at(20, 30, 'Ingrédients', big),
    ...list(20, 60, INGREDIENTS),
    at(20, 160, 'Préparation', big),
    ...fragments,
  ])[0]
const withIngredients = (...fragments: Fragment[]) =>
  readLayout([
    at(20, 30, 'Ingrédients', big),
    ...fragments,
    at(20, 400, 'Préparation', big),
    ...list(20, 430, STEPS),
  ])[0]

test('un ingrédient coupé en deux lignes reste entier', () => {
  const recipe = withIngredients(
    at(20, 60, '200 g de chocolat noir ou'),
    at(20, 72, 'au lait'),
    at(20, 95, '3 œufs'),
    at(20, 118, '1 brocoli (environ 300 g'),
    at(20, 130, 'sans le pied)'),
    at(20, 153, 'sel'),
  )
  expect(recipe?.ingredients).toEqual([
    '200 g de chocolat noir ou au lait',
    '3 œufs',
    '1 brocoli (environ 300 g sans le pied)',
    'sel',
  ])
})

test("une fraction plus haute que les titres n'arrête pas la liste", () => {
  const recipe = withIngredients(
    at(20, 60, '3 œufs'),
    at(20, 80, '½', { height: 17, width: 8 }),
    at(32, 80, 'pot de yaourt'),
    at(20, 100, '200 g de farine'),
  )
  expect(recipe?.ingredients).toEqual(['3 œufs', '½ pot de yaourt', '200 g de farine'])
})

test('sans aucune quantité, chaque ligne reste un ingrédient', () => {
  const names = ['farine', 'œufs', 'lait', 'sel']
  expect(withIngredients(...list(20, 60, names))?.ingredients).toEqual(names)
})

test('les parties sont gardées, les publicités et le choix des portions non', () => {
  const recipe = withIngredients(
    at(20, 50, 'Publicité'),
    at(200, 50, '4 personnes'),
    at(20, 70, 'Pour la pâte :'),
    at(20, 90, '200 g de farine'),
    at(20, 110, '3 œufs'),
    at(20, 130, 'Pour le glaçage :'),
    at(20, 150, '100 g de sucre glace'),
  )
  expect(recipe?.ingredients).toEqual([
    'Pour la pâte :',
    '200 g de farine',
    '3 œufs',
    'Pour le glaçage :',
    '100 g de sucre glace',
  ])
  expect(recipe?.servings).toBe(4)
})

test('un numéro en marge, à la première ligne ou au milieu de son étape', () => {
  const steps = [
    'Mélanger la farine et les œufs dans un saladier.',
    "Ajouter le lait jusqu'à obtenir une pâte lisse.",
  ]
  const lines = [
    at(50, 190, 'Mélanger la farine et les œufs'),
    at(50, 204, 'dans un saladier.'),
    at(50, 218, "Ajouter le lait jusqu'à obtenir"),
    at(50, 232, 'une pâte lisse.'),
  ]
  expect(withSteps(at(20, 191, '1', big), at(20, 219, '2', big), ...lines)?.steps).toEqual(steps)
  expect(withSteps(at(20, 197, '1'), at(20, 225, '2'), ...lines)?.steps).toEqual(steps)
})

test("une étape continue à la page suivante, sans l'en-tête ni le pied de page", () => {
  const frame = (page: number) => [
    at(20, 10, 'Le site des gaufres', { page }),
    at(20, 820, `https://exemple.fr ${page}/2`, { page }),
  ]
  const recipe = withSteps(
    ...frame(1),
    at(20, 780, 'Mélanger la farine et les œufs, puis laisser'),
    ...frame(2),
    at(20, 30, 'reposer une heure.', { page: 2 }),
    at(20, 60, 'Ajouter le lait.', { page: 2 }),
  )
  expect(recipe?.steps).toEqual([
    'Mélanger la farine et les œufs, puis laisser reposer une heure.',
    'Ajouter le lait.',
  ])
})

test('les titres de parties et les boutons ne sont pas des étapes', () => {
  const recipe = withSteps(
    at(20, 190, 'Pour la pâte'),
    at(20, 210, 'Mélanger la farine et les œufs.'),
    at(20, 240, 'Cuisson'),
    at(20, 260, 'Cuire dix minutes.'),
    at(20, 290, 'Ajouter aux favoris'),
  )
  expect(recipe?.steps).toEqual(['Mélanger la farine et les œufs.', 'Cuire dix minutes.'])
})

test('le titre du document désigne le bon texte, même plus petit', () => {
  const page = [
    at(20, 20, 'Exemple.fr', { height: 30 }),
    at(20, 50, 'Gaufres de Mamie', { height: 14 }),
    at(20, 80, 'Ingrédients', big),
    ...list(20, 110, INGREDIENTS),
    at(20, 200, 'Préparation', big),
    ...list(20, 230, STEPS),
  ]
  expect(readLayout(page, 'Gaufres de mamie')[0]?.title).toBe('Gaufres de Mamie')
  expect(readLayout(page, 'Tarte au citron')[0]?.title).toBe('Tarte au citron')
  expect(readLayout(page)[0]?.title).toBe('Exemple.fr')
})

describe('les durées', () => {
  const read = (...texts: string[]) =>
    readLayout([
      ...texts.map((text, index) => at(20, 20 + index * 20, text)),
      at(20, 110, 'Ingrédients', big),
      ...list(20, 140, INGREDIENTS),
      at(20, 230, 'Préparation', big),
      ...list(20, 260, STEPS),
    ])[0]

  test('de nos fiches : sans le repos final, avec la cuisson et le repos', () => {
    const sheet = read(
      'Durée : 1 h 20 + 1 h de repos = 2 h 20',
      'Dont cuisson : ~25 min',
      'Dont repos : 30 min',
      '320 kcal par portion',
    )
    expect(sheet).toMatchObject({ minutes: 80, cooking: 25, pause: 30, calories: 320 })
    expect(read('Durée : 1 h 20')).toMatchObject({ minutes: 80, cooking: undefined, pause: undefined })
  })

  test("d'un autre document", () => {
    const parts = read('Préparation : 20 min', 'Cuisson : 35 min', 'Repos : 1 h')
    expect(parts).toMatchObject({ minutes: 115, cooking: 35, pause: 60 })
    // Plus longue que le tout : mal lue.
    expect(read('Durée : 30 min', 'Cuisson : 35 min')).toMatchObject({ minutes: 30 })
    expect(read('Durée : 30 min', 'Cuisson : 35 min')?.cooking).toBeUndefined()
  })
})

test('trop peu de lignes comprises : illisible', () => {
  const garbled = ['2OO q de farlne', 'oignon de pin', 'Zeur', 'lait', 'Beuve', 'Sncre']
  expect(withIngredients(...list(20, 60, garbled))).toBeUndefined()
  expect(readLayout([])).toEqual([])
  expect(readLayout([at(20, 20, 'Facture', big), at(20, 50, '12 euros')])).toEqual([])
})
