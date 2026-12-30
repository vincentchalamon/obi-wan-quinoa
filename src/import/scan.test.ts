import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { openDictionary } from './dictionary'
import { readDocument } from './document'
import type { ReadLine } from './dots'
import { findExcerpts, findFailure, type Page, tidyRead, toFragments } from './scan'

const isWord = openDictionary(readFileSync('src/import/models/words.bin'))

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
  ['1poignée de noix', '1 poignée de noix'],
  ['3-4cuillers de miel', '3-4 cuillers de miel'],
  ['four à I8o° (th.6)', 'four à 180° (th.6)'],
  ['four chaud (18oc)', 'four chaud (180 °C)'],
  ['Pour l mug', 'Pour 1 mug'],
  ["battez àl'’aide d'un fouet", "battez à l'aide d'un fouet"],
  ['laissez reposer.Ajoutez', 'laissez reposer. Ajoutez'],
  ['1 • Faites chauffer', '1. Faites chauffer'],
  ['20œufs', '2 œufs'],
  ['21 de bouillon', '2 l de bouillon'],
  ['un cceur fondant', 'un cœur fondant'],
  ['2v½ cuil. à soupe', '2½ cuil. à soupe'],
  ['l pincée de sel', '1 pincée de sel'],
  ['pendant 4S min', 'pendant 45 min'],
  ["écrasezl'ail", "écrasez l'ail"],
  ['Pelezles poires', 'Pelez les poires'],
  ['·3 0eufs', '·3 œufs'],
  ['2oufs', '2 œufs'],
  ['½2 sachet', '½ sachet'],
  ['½4 oignon', '1/4 oignon'],
  ['2½/2 cuil. à soupe', '2½ cuil. à soupe'],
  ['Beurre (11/2 cuil. à soupe)', 'Beurre (1½ cuil. à soupe)'],
  ['2 OEUFS', '2 ŒUFS'],
  ['1½2 cuil. à café', '½ cuil. à café'],
  ['1/1/2 citron', '1/2 citron'],
  ['1/ c. à soupe', '½ c. à soupe'],
  ['14 c. à café', '1/4 c. à café'],
  ['- 200 g de riz', '• 200 g de riz'],
  ['four à 180 C', 'four à 180 °C'],
  ["I'huile", "l'huile"],
  ["un rond d'l cm", "un rond d'1 cm"],
  ["un peu d'l huile", "un peu d'l huile"],
  ['7.5 g de sel', '7,5 g de sel'],
  ['20 c de lait', '20 cl de lait'],
  ['1 pinée de sel', '1 pincée de sel'],
  ['Levure : I pinée', 'Levure : 1 pincée'],
  ['farine de mais', 'farine de maïs'],
  ['5minCUISSON', '5min CUISSON'],
  ['CUISSON 12+10 min', 'CUISSON 12 min 10 min'],
  ['CEu.....', 'Œuf.....'],
  ['Cue .... 1', 'Œuf .... 1'],
  ['.Sel, poivre', '• Sel, poivre'],
  [', 300 g de tofu', '• 300 g de tofu'],
  ['elle ua lever', 'elle va lever'],
  ['une crème bien lise', 'une crème bien lisse'],
  ['2,5 1 de lait', '2,5 l de lait'],
  ["des jaunes d'cufs", "des jaunes d'œufs"],
  ["un dé d'à peu près l cm", "un dé d'à peu près 1 cm"],
  // Rien à corriger.
  [', 2 fois', ', 2 fois'],
  ['Cuire', 'Cuire'],
  ['1/2 citron', '1/2 citron'],
  ['1 ½ citron', '1 ½ citron'],
  ['14 crevettes', '14 crevettes'],
  ['mais pas trop', 'mais pas trop'],
  ['du bœuf', 'du bœuf'],
  ['21 biscuits', '21 biscuits'],
  ['INGRÉDIENTS • 8 biscuits', 'INGRÉDIENTS • 8 biscuits'],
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
  const [draft, ...others] = readDocument(toFragments([BOOK], isWord))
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

test('une photo floue ou écrite à la main est refusée', () => {
  const write = (score: number, text?: string) =>
    page(BOOK.lines.map((line) => ({ ...line, score, text: text ?? line.text })))
  expect(findFailure([write(0.98)], isWord)).toBeUndefined()
  // Mal éclairée, mais ses mots existent.
  expect(findFailure([write(0.85)], isWord)).toBeUndefined()
  // Une autre langue.
  expect(findFailure([write(0.98, 'Whisk the eggs with sugar')], isWord)).toBeUndefined()
  expect(findFailure([write(0.9, 'Afaurer le vin blene, le niveou')], isWord)).toBe('HANDWRITTEN')
  expect(findFailure([write(0.7, 'Afaurer le vin blene, le niveou')], isWord)).toBe('BLURRED')
  // Trop peu de lignes pour juger.
  expect(findFailure([page(BOOK.lines.slice(0, 3))], isWord)).toBeUndefined()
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
  const [draft, ...others] = readDocument(toFragments([CARD], isWord))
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
  const [draft] = readDocument(toFragments([page([...lines, ...steps])], isWord))
  expect(draft?.steps.map(({ text }) => text)).toEqual([
    'Mélangez le miel avec 2 Oranges pressées et 4 Citrons pressés, puis versez.',
  ])
})

/** Des titres au milieu de leur colonne, et des pointillés jusqu'aux quantités. */
const DOTS = page([
  line(0.2, 0.1, 'CAKE AU CITRON', 0.07),
  line(0.1, 0.2, 'Pour l moule Préparation : 8 min Cuisson : 3O min Difficulté : facile'),
  line(0.12, 0.3, 'INGRÉDIENTS', 0.05),
  line(0.65, 0.3, 'Recette', 0.05),
  line(0.02, 0.4, 'Farine de blé.......2oo g', 0.03),
  line(0.02, 0.44, 'Sucre ..'),
  line(0.26, 0.44, '.1 cuil. à soupe', 0.025),
  line(0.02, 0.48, 'Sel, poivre'),
  line(0.02, 0.52, 'Lait.…'),
  line(0.3, 0.52, '..40 cl'),
  line(0.02, 0.56, 'Beurre fondu...'),
  line(0.34, 0.56, '..30 q'),
  line(0.02, 0.6, 'Citrons non traités.. 2'),
  line(0.5, 0.4, 'Mélangez la farine et le sucre auec'),
  line(0.5, 0.44, 'le lait. Salez et poiurez.'),
  line(0.5, 0.52, 'Ajoutez le beurre et le jus des citrons.'),
  line(0.5, 0.6, 'Enfournez pendant 30 minutes.'),
])

test('des pointillés séparent les produits de leurs quantités', () => {
  const [draft, ...others] = readDocument(toFragments([DOTS], isWord))
  expect(others).toEqual([])
  expect(draft).toMatchObject({ title: 'Cake au citron', servings: 1, minutes: 40 })
  expect(draft?.ingredients.map(({ text }) => text)).toEqual([
    '200 g de farine de blé',
    '1 c. à soupe de sucre',
    'sel',
    'poivre',
    '400 ml de lait',
    '30 g de beurre fondu',
    '2 citrons non traités',
  ])
  expect(draft?.steps.map(({ text }) => text)).toEqual([
    'Mélangez la farine et le sucre avec le lait. Salez et poivrez.',
    'Ajoutez le beurre et le jus des citrons.',
    'Enfournez pendant 30 minutes.',
  ])
})

test("un conseil au bas d'une colonne ne coupe pas les autres", () => {
  const tip = [line(0.38, 0.47, 'Conseil', 0.045), line(0.36, 0.52, 'Une noix par part.')]
  const lines = COLUMNS.lines.filter(({ start }) => start < 0.6)
  const more = [line(0.72, 0.55, '5. Laissez refroidir.')]
  const [draft] = readDocument(toFragments([page([...lines, ...tip, ...more])], isWord))
  expect(draft?.steps.map(({ text }) => text).slice(-2)).toEqual([
    'Enfournez pendant 45 minutes.',
    'Laissez refroidir.',
  ])
})

test("le titre d'une partie entre deux puces, et un produit sans quantité ni majuscule", () => {
  const lines = COLUMNS.lines.filter(({ text }) => !/^(?:·1|de noix|\. Sel)/.test(text))
  const part = [line(0.07, 0.42, 'La croûte'), line(0.07, 0.46, '.2 œufs'), line(0.07, 0.5, '.90 g de miel')]
  const [crust] = readDocument(toFragments([page([...lines, ...part])], isWord))
  expect(crust?.ingredients.map(({ text }) => text)).toEqual([
    '200 g de farine',
    '100 ml de lait',
    '2 œufs, pour la croûte',
    '90 g de miel, pour la croûte',
  ])

  const names = ['Farine : 2 cuil. à soupe', 'Sucre : 3 cuil. à soupe', 'œuf', 'Lait : 1 cuil. à soupe']
  const list = names.map((text, index) => line(0.02, 0.4 + index * 0.04, text))
  const others = DOTS.lines.filter(({ left, start }) => left > 0.4 || start < 0.35)
  const [cake] = readDocument(toFragments([page([...others, ...list])], isWord))
  expect(cake?.ingredients.map(({ text }) => text)).toContain('œuf')
  expect(cake?.type).toBe('DESSERT')
})

/** Une grande initiale, les étapes sur deux colonnes, et le bord de la page voisine. */
const COLUMNS = page([
  line(0.1, 0.1, 'P', 0.07),
  line(0.135, 0.105, "AIN D'ÉPICES AU LAIT", 0.035),
  line(0, 0.2, 'ate'),
  line(0, 0.3, 'fre'),
  line(0, 0.4, 'une'),
  line(0.08, 0.2, 'INGRÉDIENTS', 0.045),
  line(0.1, 0.25, 'POUR 4', 0.035),
  line(0.09, 0.29, 'PERSONNES'),
  line(0.07, 0.34, '.200 g de farine'),
  line(0.07, 0.38, '.10 cl de lait'),
  line(0.07, 0.42, '·1poignée'),
  line(0.08, 0.45, 'de noix'),
  line(0.07, 0.49, '. Sel'),
  line(0.55, 0.22, 'PRÉPARATION', 0.045),
  line(0.36, 0.3, '1. Tamisez la farine (uoir'),
  line(0.36, 0.33, 'astuces plus bas), puis'),
  line(0.36, 0.36, 'versez le lait en mélan-'),
  line(0.36, 0.39, 'geant.'),
  line(0.36, 0.43, '2. Hachez les noix.'),
  line(0.72, 0.3, '3. Ajoutez les noix et'),
  line(0.72, 0.33, 'le sel.'),
  line(0.72, 0.37, '4. Enfournez pendant'),
  line(0.72, 0.4, '45 minutes.'),
  line(0.55, 0.6, 'ASTUCES', 0.045),
  line(0.4, 0.66, 'Une farine tamisée ne fait pas de grumeaux, même vite.'),
])

test("des étapes sur deux colonnes se lisent l'une après l'autre", () => {
  const [draft, ...others] = readDocument(toFragments([COLUMNS], isWord))
  expect(others).toEqual([])
  expect(draft).toMatchObject({ title: "Pain d'épices au lait", servings: 4 })
  expect(draft?.ingredients.map(({ text }) => text)).toEqual([
    '200 g de farine',
    '100 ml de lait',
    '1 poignée de noix',
    'sel',
  ])
  expect(draft?.steps.map(({ text }) => text)).toEqual([
    'Tamisez la farine (voir astuces plus bas), puis versez le lait en mélangeant.',
    'Hachez les noix.',
    'Ajoutez les noix et le sel.',
    'Enfournez pendant 45 minutes.',
  ])
})

/** Les ingrédients sur trois colonnes, et des étapes sans titre. */
const WIDE = page([
  line(0.2, 0.08, 'Les goûters du jeudi', 0.05),
  line(0.2, 0.14, 'CRÊPES AUX NOIX', 0.05),
  line(0.05, 0.22, 'NIVEAU : facile-POUR : 6 personnes-PRÉPARATION : 20 min-CUISSON : (O min'),
  line(0.4, 0.3, 'Ingridients', 0.05),
  line(0.05, 0.36, '3 œufs'),
  line(0.05, 0.4, '30 cl de lait'),
  line(0.05, 0.44, '150 g de farine'),
  line(0.4, 0.36, 'POUR LA GARNITURE'),
  line(0.4, 0.4, '100 g de noix'),
  line(0.4, 0.44, '50 g de miel'),
  line(0.75, 0.36, 'POUR SERVIR'),
  line(0.75, 0.4, '1 citron'),
  line(0.75, 0.44, '20 g de sucre'),
  line(0.4, 0.52, 'Matériel', 0.05),
  line(0.4, 0.58, 'Une poêle'),
  line(0.05, 0.66, '1 • Fouettez les œufs, le lait et la'),
  line(0.05, 0.7, 'farine.'),
  line(0.05, 0.74, '2 • Mélangez les noix et le miel dans'),
  line(0.55, 0.66, 'un bol.'),
  line(0.55, 0.7, '3 • Faites cuire les crêpes, puis'),
  line(0.55, 0.74, 'servez avec le citron et le sucre.'),
])

test('des ingrédients sur trois colonnes et des étapes sans titre', () => {
  const [draft, ...others] = readDocument(toFragments([WIDE], isWord))
  expect(others).toEqual([])
  // La cuisson est illisible : pas de durée trop courte.
  expect(draft).toMatchObject({ title: 'Crêpes aux noix', servings: 6, minutes: undefined })
  expect(draft?.ingredients.map(({ text }) => text)).toEqual([
    '3 œufs',
    '300 ml de lait',
    '150 g de farine',
    '100 g de noix, pour la garniture',
    '50 g de miel, pour la garniture',
    '1 citron, pour servir',
    '20 g de sucre, pour servir',
  ])
  expect(draft?.steps.map(({ text }) => text)).toEqual([
    'Fouettez les œufs, le lait et la farine.',
    'Mélangez les noix et le miel dans un bol.',
    'Faites cuire les crêpes, puis servez avec le citron et le sucre.',
  ])
})

test("la moitié d'une recette reste à compléter", () => {
  const [list, ...none] = readDocument(
    toFragments([page(CARD.lines.filter(({ start }) => start < 0.6))], isWord),
  )
  expect(none).toEqual([])
  expect(list).toMatchObject({ title: 'Biscuit au miel', isPartial: true })
  expect(list?.ingredients.map(({ text }) => text)).toContain('120 g de farine')

  const alone = ['120 g de beurre', '90 g de sésame', '2 œufs'].map((text, index) =>
    line(0.1, 0.3 + index * 0.04, text),
  )
  const [short] = readDocument(
    toFragments([page([line(0.1, 0.1, 'Sablés au sésame', 0.06), ...alone])], isWord),
  )
  expect(short).toMatchObject({ title: 'Sablés au sésame', steps: [], isPartial: true })

  const [steps] = readDocument(toFragments([page(CARD.lines.filter(({ start }) => start > 0.66))], isWord))
  expect(steps).toMatchObject({ ingredients: [], isPartial: true })
  expect(steps?.steps.length).toBeGreaterThan(2)

  expect(readDocument(toFragments([page([line(0.1, 0.1, 'Sortie')])], isWord))).toEqual([])
})

/** `texts` : une ligne par texte, l'une sous l'autre. */
const column = (x: number, y: number, texts: string[], pitch = 0.04) =>
  texts.map((text, index) => line(x, y + index * pitch, text))
const readFirst = (...lines: ReadLine[]) => {
  const [draft, ...others] = readDocument(toFragments([page(lines)], isWord))
  expect(others).toEqual([])
  return {
    ...draft,
    ingredients: draft?.ingredients.map(({ text }) => text),
    steps: draft?.steps.map(({ text }) => text),
  }
}
const TITLE = line(0.05, 0.1, 'Galettes au sarrasin', 0.06)

test('des ingrédients en un seul paragraphe, avec ou sans titre', () => {
  const ingredients = ['200 g de farine de sarrasin', '3 œufs battus', '50 g de beurre', 'sel', 'poivre']
  const steps = ['Mélangez la farine et les œufs.', 'Ajoutez le beurre, puis salez et poivrez.']
  const titled = readFirst(
    TITLE,
    ...column(0.05, 0.2, [
      'Ingrédients : 200 g de farine de sarrasin, 3 œufs',
      '(battus), 50 g de beurre, sel, poivre.',
    ]),
    ...column(0.05, 0.36, [
      'Préparation : Mélangez la farine et les œufs.',
      'Ajoutez le beurre, puis salez et poivrez.',
    ]),
  )
  expect(titled.ingredients).toEqual([ingredients[0], '3 œufs, battus', ...ingredients.slice(2)])
  expect(titled.steps?.join(' ')).toBe(steps.join(' '))

  const bulleted = readFirst(
    TITLE,
    ...column(0.05, 0.2, ['200 g de farine de sarrasin • 3 œufs battus • 50 g', 'de beurre • sel • poivre']),
    ...column(0.05, 0.36, steps),
  )
  expect(bulleted).toMatchObject({ title: 'Galettes au sarrasin', ingredients })
  expect(bulleted.steps?.join(' ')).toBe(steps.join(' '))
})

test('des étapes dont la colonne commence plus haut ou plus bas que les ingrédients', () => {
  for (const [top, title] of [
    [0.2, 'Marche à suivre'],
    [0.34, "Mode d'emploi"],
  ] as const) {
    const draft = readFirst(
      TITLE,
      line(0.05, 0.27, 'Il vous faut', 0.045),
      ...column(0.05, 0.33, ['200 g de farine', '3 œufs', '50 g de beurre', '10 cl de lait']),
      line(0.45, top, title, 0.045),
      ...column(0.45, top + 0.06, ['Étape 1', 'Mélangez la farine et les œufs.'], 0.04),
      ...column(0.45, top + 0.16, ['Étape 2', 'Ajoutez le beurre et le lait.'], 0.04),
    )
    expect(draft.ingredients).toEqual(['200 g de farine', '3 œufs', '50 g de beurre', '100 ml de lait'])
    expect(draft.steps).toEqual(['Mélangez la farine et les œufs.', 'Ajoutez le beurre et le lait.'])
  }
})

test('les parties sans "Pour la", et un texte centré', () => {
  const center = (y: number, text: string) => line(0.65 - text.length * 0.00675, y, text)
  const draft = readFirst(
    TITLE,
    line(0.05, 0.2, 'Ingrédients', 0.045),
    ...column(0.05, 0.26, ['Pâte', '200 g de farine', '3 œufs', 'Garniture', '50 g de noix', '1 poire']),
    line(0.6, 0.2, 'Préparation', 0.045),
    center(0.26, 'Mélangez la farine et les œufs dans'),
    center(0.3, 'un grand bol.'),
    center(0.34, 'Coupez la poire et hachez'),
    center(0.38, 'les noix, puis garnissez.'),
  )
  expect(draft.ingredients).toEqual([
    '200 g de farine, pour la pâte',
    '3 œufs, pour la pâte',
    '50 g de noix, pour la garniture',
    '1 poire, pour la garniture',
  ])
  expect(draft.steps?.join(' ')).toBe(
    'Mélangez la farine et les œufs dans un grand bol. Coupez la poire et hachez les noix, puis garnissez.',
  )
})

test('un titre sur deux lignes, sans titre au-dessus des ingrédients', () => {
  const draft = readFirst(
    line(0.05, 0.08, 'Galettes au sarrasin et aux', 0.06),
    line(0.05, 0.15, 'noix', 0.06),
    // La première puce n'a pas été lue.
    ...column(0.05, 0.25, ['200 g de farine de sarrasin', '• 3 œufs', '• 50 g de noix', '• 10 cl de lait']),
    ...column(0.55, 0.25, ['Mélangez la farine, les œufs et le', 'lait.', 'Ajoutez les noix.']),
  )
  expect(draft.title).toBe('Galettes au sarrasin et aux noix')
  expect(draft.ingredients).toEqual([
    '200 g de farine de sarrasin',
    '3 œufs',
    '50 g de noix',
    '100 ml de lait',
  ])
})

test("une étape ne s'arrête pas sur un mot en suspens", () => {
  const draft = readFirst(
    TITLE,
    line(0.05, 0.2, 'Ingrédients', 0.045),
    ...column(0.05, 0.26, ['200 g de farine', '3 œufs', '50 g de beurre']),
    line(0.05, 0.42, 'Préparation', 0.045),
    ...column(0.05, 0.48, ['Pétrissez la pâte.', 'Les galettes cuisent à', '180 °C pendant 15 min.']),
  )
  expect(draft.steps?.join(' ')).toBe('Pétrissez la pâte. Les galettes cuisent à 180 °C pendant 15 min.')
})

test("un point perdu à la fin d'une ligne", () => {
  const draft = readFirst(
    TITLE,
    line(0.05, 0.2, 'Ingrédients', 0.045),
    ...column(0.05, 0.26, ['200 g de farine', '3 œufs', '50 g de beurre']),
    line(0.05, 0.42, 'Préparation', 0.045),
    ...column(0.05, 0.48, ['Étalez la pâte dans un moule beurré', 'Placez les œufs au centre.']),
  )
  expect(draft.steps?.join(' ')).toBe('Étalez la pâte dans un moule beurré. Placez les œufs au centre.')
})

test('un nombre de pièces, seul sur sa ligne', () => {
  const read = (text: string) =>
    readFirst(
      TITLE,
      line(0.05, 0.15, text),
      line(0.05, 0.2, 'Ingrédients', 0.045),
      ...column(0.05, 0.26, ['200 g de farine', '3 œufs', '50 g de beurre']),
      line(0.05, 0.42, 'Préparation', 0.045),
      ...column(0.05, 0.48, ['Reposer', '1 à 2 heures minimum.', 'Mélangez la farine et les œufs.']),
    )
  expect(read('POUR 18 BISCUITS').servings).toBe(18)
  expect(read('POUR 30 MINUTES').servings).toBeUndefined()
  // La durée d'une étape n'est pas celle de la recette.
  expect(read('POUR 18 BISCUITS').minutes).toBeUndefined()
})

test('un titre dont les mots se touchent, coupé grâce au texte', () => {
  const read = (step: string) =>
    readFirst(
      line(0.05, 0.08, 'KOLOKITHOPITA', 0.07),
      line(0.05, 0.2, 'Ingrédients', 0.045),
      ...column(0.05, 0.26, ['200 g de farine', '3 œufs', '50 g de beurre']),
      line(0.05, 0.42, 'Préparation', 0.045),
      ...column(0.05, 0.48, ['Mélangez la farine et les œufs.', step]),
    ).title
  expect(read('Laissez refroidir le thopita.')).toBe('Koloki thopita')
  expect(read('Laissez refroidir.')).toBe('Kolokithopita')
})

test('une image par ingrédient, sans titre', () => {
  const draft = readFirst(
    line(0.05, 0.08, 'Tartines', 0.06),
    line(0.05, 0.14, 'au chèvre, noix', 0.05),
    line(0.05, 0.2, 'ET MIEL', 0.05),
    line(0.05, 0.26, 'pour 4 personnes'),
    line(0.1, 0.4, '80 g'),
    line(0.08, 0.44, 'de chèvre'),
    line(0.3, 0.48, '30 g'),
    line(0.29, 0.52, 'de noix'),
    line(0.1, 0.6, '15 g'),
    line(0.08, 0.64, 'de miel'),
    ...column(0.5, 0.2, [
      'Coupez le chèvre en rondelles et',
      'posez-le sur le pain.',
      'Faites griller 5 minutes au four.',
      'Ajoutez les noix et le miel.',
    ]),
    line(0.5, 0.7, 'www.exemple-de-cuisine.fr'),
    line(0.5, 0.75, 'LA CUISINE POUR TOUS'),
  )
  expect(draft).toMatchObject({ title: 'Tartines au chèvre, noix et miel', servings: 4, isPartial: true })
  expect(draft.ingredients).toEqual(['80 g de chèvre', '30 g de noix', '15 g de miel'])
  expect(draft.steps?.join(' ')).toBe(
    'Coupez le chèvre en rondelles et posez-le sur le pain. Faites griller 5 minutes au four. Ajoutez les noix et le miel.',
  )
})

test('un dessin et un encadré entre deux colonnes', () => {
  const draft = readFirst(
    TITLE,
    line(0.05, 0.2, 'Ingrédients', 0.045),
    ...column(0.05, 0.26, ['• 200 g de farine', '• 3 œufs', '• Sel, poivre']),
    line(0.3, 0.34, 'H'),
    line(0.5, 0.2, 'Préparation', 0.045),
    ...column(0.45, 0.26, ['Mélangez la farine et les œufs.', 'Salez, poivrez et', 'servez.']),
    line(0.2, 0.36, 'ASTUCES'),
    line(0.06, 0.4, 'Les œufs se cassent plus facilement sur un plan de travail.'),
    line(0.06, 0.43, 'Battez-les à part.'),
  )
  expect(draft.ingredients).toEqual(['200 g de farine', '3 œufs', 'sel', 'poivre'])
  expect(draft.steps?.join(' ')).toBe('Mélangez la farine et les œufs. Salez, poivrez et servez.')
})

test('la première étape de la colonne de droite, un peu plus haut que celle de gauche', () => {
  const draft = readFirst(
    TITLE,
    line(0.05, 0.2, 'Ingrédients', 0.045),
    ...column(0.05, 0.26, ['200 g de farine', '3 œufs', '50 g de noix']),
    ...column(0.05, 0.45, ['1 • Mélangez la farine', 'et les œufs.', '2 • Pétrissez bien.']),
    ...column(0.5, 0.444, ['3 • Hachez les noix.', '4 • Ajoutez-les à la', 'pâte et servez.']),
  )
  expect(draft.ingredients).toEqual(['200 g de farine', '3 œufs', '50 g de noix'])
  expect(draft.steps?.join(' ')).toBe(
    'Mélangez la farine et les œufs. Pétrissez bien. Hachez les noix. Ajoutez-les à la pâte et servez.',
  )
})

test('la suite et le début de deux ingrédients, au même interligne', () => {
  const draft = readFirst(
    TITLE,
    line(0.05, 0.2, 'Ingrédients', 0.045),
    ...column(0.05, 0.26, ['1 c. à soupe d’huile', 'de noix', '12 cl de crème', 'Sel et poivre']),
    ...column(0.05, 0.46, ['ÉPAISSISSEMENT', '20 g de fécule']),
    line(0.5, 0.2, 'Préparation', 0.045),
    line(0.5, 0.26, 'POUR 4 PERSONNES'),
    ...column(0.5, 0.32, ['Fouettez la crème et l’huile.', 'Salez, poivrez et servez.']),
  )
  expect(draft.ingredients).toEqual([
    "1 c. à soupe d'huile de noix",
    '120 ml de crème',
    'sel',
    'poivre',
    "20 g de fécule, pour l'épaississement",
  ])
  expect(draft.servings).toBe(4)
  expect(draft.steps?.join(' ')).toBe("Fouettez la crème et l'huile. Salez, poivrez et servez.")
})

test('un titre sans son initiale dessinée, sous le nom de la collection', () => {
  const draft = readFirst(
    line(0.1, 0.05, 'CUISINE DU JARDIN', 0.03),
    line(0.1, 0.16, 'OURIANDISE', 0.033),
    line(0.1, 0.2, 'DESÉSAME', 0.033),
    line(0.1, 0.26, 'Une gouriandise au goût de sésame.'),
    line(0.05, 0.36, 'Ingrédients', 0.045),
    ...column(0.05, 0.42, ['200 g de farine', '3 œufs', '50 g de beurre']),
    line(0.05, 0.6, 'Préparation : 15 min Cuisson : 1 h 10 environ'),
    line(0.05, 0.66, 'Préparation', 0.045),
    ...column(0.05, 0.72, ['Mélangez la farine et les œufs.', 'Ajoutez le beurre.']),
  )
  expect(draft.title).toBe('Gouriandise de sésame')
  expect(draft.minutes).toBe(85)
})

test("le nom d'origine, après le titre, et un encadré pour servir", () => {
  const draft = readFirst(
    line(0.05, 0.08, 'Galettes dorées', 0.08),
    line(0.07, 0.16, 'aux noix > Galetten', 0.045),
    line(0.05, 0.25, 'Ingrédients', 0.045),
    ...column(0.05, 0.31, ['200 g de farine', '3 œufs', '50 g de noix']),
    line(0.05, 0.5, 'POUR SERVIR —'),
    ...column(0.05, 0.54, [
      'Ces galettes se mangent',
      'avec du miel, dilué dans',
      '1 cuillerée à café de lait.',
    ]),
    line(0.5, 0.25, 'Préparation', 0.045),
    ...column(0.5, 0.31, ['Mélangez la farine et les œufs.', 'Ajoutez les noix.']),
  )
  expect(draft.title).toBe('Galettes dorées aux noix')
  expect(draft.ingredients).toEqual(['200 g de farine', '3 œufs', '50 g de noix'])
})

test('des ingrédients en une phrase, puis le détail par partie', () => {
  const draft = readFirst(
    line(0.05, 0.08, 'FRAISIER AU TAHIN'),
    line(0.05, 0.16, '3 œufs, 200 g de farine, 80 g de sucre, 50 g de beurre'),
    line(0.05, 0.2, '20 cl de lait, 300 g de fraises, 40 g de tahin'),
    ...column(0.05, 0.28, ['Pour la crème :', '* 20 cl de lait', '* 40 g de tahin']),
    ...column(0.5, 0.28, ['Pour le biscuit :', '* 3 œufs', '* 200 g de farine']),
    line(0.05, 0.45, 'PREPARATION'),
    ...column(0.05, 0.5, ['1) Fouettez les œufs et la farine.', '2) Ajoutez le lait et le tahin.']),
  )
  expect(draft.ingredients).toHaveLength(7)
  expect(draft.type).toBe('DESSERT')
  expect(draft.steps).toEqual(['Fouettez les œufs et la farine.', 'Ajoutez le lait et le tahin.'])
})
