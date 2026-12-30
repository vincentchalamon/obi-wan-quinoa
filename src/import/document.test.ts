import { expect, test } from 'vitest'
import { dropQuantities, readDocument } from './document'

const LINES = [
  "2 gousses d'ail",
  '1 oignon jaune',
  "5 tbsp huile d'olive",
  '100 ml eau',
  '450 g farine',
  '130 g chocolat noir',
  '100 g beurre fondu (pour la pâte)',
  '30 g beurre (pour le moule)',
  '1 citron',
  '3 tomates rondes, en dés',
]

test.each([
  ["Hache l'2 gousses d'ail et l'1 oignon jaune.", "Hache l'ail et l'oignon jaune."],
  ["Chauffe l'5 tbsp huile d'olive.", "Chauffe l'huile d'olive."],
  ["Ajoute une cuillère de 5 tbsp huile d'olive.", "Ajoute une cuillère d'huile d'olive."],
  ["Verse l'100 ml eau.", "Verse l'eau."],
  ['Pèse 450 g farine.', 'Pèse la farine.'],
  // Un autre nombre, une autre quantité.
  ['Pèse 1450 g farine.', 'Pèse 1450 g farine.'],
  ['Ajoute 50 g farine.', 'Ajoute 50 g farine.'],
  // Deux beurres : la précision dit lequel.
  ['Incorpore le 30 g beurre (pour le moule).', 'Incorpore le beurre (pour le moule).'],
  ["Verse le jus d'un demi 1 citron.", "Verse le jus d'un demi citron."],
  ['Coupe 3 tomates rondes, en dés.', 'Coupe les tomates rondes.'],
])('"%s" devient "%s"', (step, expected) => {
  expect(dropQuantities(step, LINES)).toBe(expected)
})

test('une apostrophe typographique ne coupe pas le nom', () => {
  const lines = ['1 l de lait d\u2019amande', '20 cl de lait de coco']
  expect(dropQuantities('Verser 1 l de lait d\u2019amande.', lines)).toBe("Verser le lait d'amande.")
})

test('un document devient un brouillon', () => {
  const at = (y: number, text: string, height = 10) => ({
    page: 1,
    x: 20,
    y,
    width: text.length * 5,
    height,
    text,
  })
  const [draft] = readDocument(
    [
      at(20, 'Gâteau au yaourt', 24),
      at(40, 'Goûter, végétarien'),
      at(70, 'Ingrédients', 16),
      at(100, 'Pour la pâte :'),
      at(120, '200 g farine'),
      at(140, 'sel, poivre'),
      at(180, 'Préparation', 16),
      at(210, 'Verser les 200 g farine. (1min 30s)'),
      at(260, 'Un conseil de cuisson.'),
      at(300, 'Conseils', 16),
      at(330, 'Baisser le four à 325 °F si le'),
      at(346, 'dessus dore trop vite.'),
      at(370, 'Se garde trois jours.'),
      at(394, 'Un site de recettes', 7),
    ],
    'Recette de Gâteau au yaourt - Exemple.fr - Desserts',
  )
  expect(draft).toEqual({
    title: 'Gâteau au yaourt',
    type: 'SNACK',
    servings: undefined,
    minutes: undefined,
    calories: undefined,
    ingredients: [
      { text: '200 g de farine, pour la pâte', exact: true },
      { text: 'sel, pour la pâte', exact: true },
      { text: 'poivre, pour la pâte', exact: true },
    ],
    steps: [{ text: 'Verser la farine (1 min 30).' }, { text: 'Un conseil de cuisson.' }],
    tips: 'Baisser le four à 160 °C si le dessus dore trop vite.\nSe garde trois jours.',
    ignored: ['Un site de recettes'],
  })
})
