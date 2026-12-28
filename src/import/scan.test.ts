import { expect, test } from 'vitest'
import { readDocument } from './document'
import { findExcerpts, isPrinted, type Page, type ReadLine, tidyRead, toFragments } from './scan'

test.each([
  ['• 15o g de beurre', '• 150 g de beurre'],
  ['20og de noix', '200 g de noix'],
  ['•10ogde sucre', '•100 g de sucre'],
  ['1ocl de crème', '10 cl de crème'],
  ['5 o g de sucre', '50 g de sucre'],
  ['soog de framboises', '500 g de framboises'],
  ["1 ld'eau", "1 l d'eau"],
  ['four à 18o °C', 'four à 180 °C'],
  ['PRÉPARATION:3O min', 'PRÉPARATION:30 min'],
  ['•4ceufs', '•4 œufs'],
  ["2 jaunes d'eufs", "2 jaunes d'œufs"],
  ['1/₂ gousse', '1/2 gousse'],
  ['puís 7 ou S minutes', 'puis 7 ou 8 minutes'],
  ['2 0 œufs', '2 œufs'],
  ['beurre pourles moules', 'beurre pour les moules'],
  ['un sirop«lisse»(110 °C)', 'un sirop «lisse» (110 °C)'],
  ['la crème: fouettez', 'la crème : fouettez'],
  // Rien à corriger.
  ['pourtant', 'pourtant'],
  ['1 0 œufs', '1 0 œufs'],
  ['1 oignon', '1 oignon'],
  ['2 œufs', '2 œufs'],
  ['un neuf', 'un neuf'],
  ['1 orange', '1 orange'],
])('"%s" devient "%s"', (read, expected) => {
  expect(tidyRead(read)).toBe(expected)
})

const TILT = 0.05

/** `x`, `y` : en largeurs de page. La page penche. */
function line(x: number, y: number, text: string, height = 0.03, score = 0.97): ReadLine {
  const width = text.length * height * 0.45
  return {
    text,
    score,
    left: x,
    right: x + width,
    height: height * (1 + (text.length % 3) * 0.05),
    start: y + x * TILT,
    end: y + (x + width) * TILT,
  }
}

const page = (lines: ReadLine[]): Page => ({ lines, ratio: 1.3, image: new Blob() })

const BOOK = page([
  line(0.05, 0.1, 'Sablés au sésame', 0.07),
  line(0.05, 0.25, 'POUR 6 PERSONNES'),
  line(0.05, 0.29, 'PRÉPARATION : 2O min'),
  line(0.05, 0.36, '• 12o g de beurre'),
  line(0.06, 0.4, 'mou'),
  line(0.05, 0.44, '3 œufs'),
  line(0.05, 0.52, 'POUR LA CRÈME'),
  line(0.05, 0.56, 'AU CAFÉ'),
  line(0.05, 0.6, '• 1o cl de lait'),
  line(0.05, 0.64, '• 1 œuf entier'),
  line(0.06, 0.68, "+ 3 jaunes d'œufs"),
  line(0.35, 0.25, 'Travaillez le beurre avec les œufs, puis'),
  line(0.35, 0.29, 'laissez reposer.'),
  line(0.35, 0.37, 'Faites cuire 12 minutes à 18o °C.'),
  // Le texte contourne une photo.
  line(0.45, 0.44, 'Laissez refroidir sur une grille avant de'),
  line(0.45, 0.48, 'servir.'),
  line(0.45, 0.56, '> Pour varier'),
  line(0.45, 0.6, 'Remplacez le sésame par du pavot.'),
  line(0.8, 0.9, 'X/K', 0.03, 0.4),
])

test('une page de livre penchée devient un brouillon', () => {
  const [draft, ...others] = readDocument(toFragments([BOOK]))
  expect(others).toEqual([])
  expect(draft?.title).toBe('Sablés au sésame')
  expect(draft?.servings).toBe(6)
  expect(draft?.ingredients.map(({ text }) => text)).toEqual([
    '120 g de beurre mou',
    '3 œufs',
    '100 ml de lait, pour la crème au café',
    '1 œuf entier, pour la crème au café',
    "3 jaunes d'œufs, pour la crème au café",
  ])
  expect(draft?.steps.map(({ text }) => text)).toEqual([
    'Travaillez le beurre avec les œufs, puis laissez reposer.',
    'Faites cuire 12 minutes à 180 °C.',
    'Laissez refroidir sur une grille avant de servir.',
  ])
  expect(draft?.ignored).toContain('Remplacez le sésame par du pavot.')
})

test('chaque ligne retrouve sa place sur la photo, même écrite deux fois', () => {
  const [butter, milk, first, second, nothing] = findExcerpts(
    ['120 g de beurre mou', '100 ml de lait', '3 œufs', '1 œuf entier', '3 citrons'],
    [BOOK],
  )
  // Deux lignes.
  expect(butter?.height).toBeGreaterThan(0.06)
  expect(milk?.top).toBeGreaterThan(0.5)
  expect(first?.top).toBeLessThan(0.45)
  expect(second?.top).toBeGreaterThan(0.6)
  expect(nothing).toBeUndefined()
})

test("l'écriture à la main se lit avec moins de confiance", () => {
  const write = (score: number) => page(BOOK.lines.map((line) => ({ ...line, score })))
  expect(isPrinted([BOOK])).toBe(true)
  expect(isPrinted([write(0.84)])).toBe(false)
  expect(isPrinted([page([])])).toBe(false)
})

/** Des titres à peine plus grands que le texte, et des numéros dans un rond, plus ou moins bien lus. */
const CARD = page([
  line(0.25, 0.1, 'BISCUIT', 0.06),
  line(0.3, 0.16, 'AU MIEL', 0.06),
  line(0.02, 0.3, 'Ce biscuit se garde longtemps dans une boîte.'),
  line(0.02, 0.4, 'Ingrédients pour 8 petits biscuits :', 0.036),
  line(0.02, 0.44, '9Og de miel (miel tiédi à feu doux dans une'),
  line(0.02, 0.48, 'petite casserole)'),
  line(0.02, 0.52, '12Og de farine'),
  line(0.02, 0.56, '2 œufs'),
  line(0.02, 0.64, 'Préparation:', 0.036),
  line(0.02, 0.68, '0Préchauffez le four à 170°C.'),
  line(0.02, 0.72, '② Dans un saladier, mélangez la farine et'),
  line(0.05, 0.76, 'le miel.'),
  line(0.02, 0.8, '3 Ajoutez les œufs battus avec une pincée'),
  line(0.05, 0.84, 'de sel.'),
  line(0.03, 0.88, '4'),
  line(0.05, 0.88, 'Versez dans un moule, puis enfournez'),
  line(0.05, 0.92, 'pendant 25 minutes.'),
  line(0.02, 0.96, 'Astuce: servez ce biscuit encore tiède.'),
])

test('des titres de la taille du texte et des numéros dans un rond', () => {
  const [draft, ...others] = readDocument(toFragments([CARD]))
  expect(others).toEqual([])
  expect(draft?.title).toBe('Biscuit au miel')
  expect(draft?.servings).toBe(8)
  expect(draft?.ingredients.map(({ text }) => text)).toEqual([
    '90 g de miel, miel tiédi à feu doux dans une petite casserole',
    '120 g de farine',
    '2 œufs',
  ])
  expect(draft?.steps.map(({ text }) => text)).toEqual([
    'Préchauffez le four à 170 °C.',
    'Dans un saladier, mélangez la farine et le miel.',
    'Ajoutez les œufs battus avec une pincée de sel.',
    'Versez dans un moule, puis enfournez pendant 25 minutes.',
  ])
})

test('une garniture au milieu des étapes ne devient pas des étapes', () => {
  const texts = ['Mélangez le miel avec', '2 Oranges pressées et', '4 Citrons pressés, puis versez.']
  const lines = CARD.lines.filter(({ start }) => start < 0.67)
  const steps = texts.map((text, index) => line(0.02, 0.68 + index * 0.04, text))
  const [draft] = readDocument(toFragments([page([...lines, ...steps])]))
  expect(draft?.steps.map(({ text }) => text)).toEqual([
    'Mélangez le miel avec 2 Oranges pressées et 4 Citrons pressés, puis versez.',
  ])
})
