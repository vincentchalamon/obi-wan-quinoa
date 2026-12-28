import { expect, test } from 'vitest'
import { decide, describeUseBy, type Knowledge, readUseBy, type View } from './decide'
import { getKnowledge } from './knowledge'

/** Un axe par produit. */
const NAMES = ['beurre', 'fromage', 'lait', 'conserve', 'kiwi']
const axis = (index: number) => NAMES.map((_, other) => (other === index ? 1 : 0))
const knowledge: Knowledge = {
  vectors: new Map(NAMES.map((name, index) => [name, axis(index)])),
  codes: new Map([[3250391422593, 'pâtes']]),
}
/** `scores` : la ressemblance avec chacun. */
const view = (scores: number[], changes: Partial<View> = {}): View => ({
  vector: scores,
  lines: [],
  codes: [],
  hasBadCode: false,
  others: 0,
  light: 0.5,
  sharpness: 200,
  ...changes,
})
const line = (text: string, height = 0.1) => ({ text, height })
const answer = (...views: View[]) => {
  const { status, names } = decide(views, knowledge)
  return [status, ...names]
}

test("net : sûr. Proche : jusqu'à trois choix. Rien de ressemblant : inconnu", () => {
  expect(answer(view([0.3, 0.2, 0.1, 0, 0]))).toEqual(['SURE', 'beurre', 'fromage', 'lait'])
  expect(answer(view([0.3, 0.28, 0.2, 0, 0]))).toEqual(['CHOICE', 'beurre', 'fromage'])
  expect(answer(view([0.3, 0.29, 0.28, 0, 0.27]))).toEqual(['CHOICE', 'beurre', 'fromage', 'lait'])
  expect(answer(view([0.09, 0, 0, 0, 0]))).toEqual(['UNKNOWN'])
})

test("un emballage reconnu ne dit pas ce qu'il contient", () => {
  expect(answer(view([0, 0, 0, 0.3, 0]))).toEqual(['UNKNOWN'])
  expect(answer(view([0, 0, 0.28, 0.3, 0]))).toEqual(['CHOICE', 'lait'])
})

test("l'étiquette départage, si le nom est écrit en grand", () => {
  const scores = [0.28, 0.3, 0.1, 0, 0]
  expect(answer(view(scores, { lines: [line('BEURRE DOUX')] }))).toEqual([
    'SURE',
    'beurre',
    'fromage',
    'lait',
  ])
  const recipe = [line('Le Gourmand'), line('ajoutez le beurre', 0.02)]
  expect(answer(view(scores, { lines: recipe }))[0]).toBe('CHOICE')
})

test('deux photos se complètent', () => {
  const back = view([0.2, 0.21, 0.2, 0, 0])
  const front = view([0.3, 0.2, 0.1, 0, 0])
  expect(answer(back)[0]).toBe('CHOICE')
  expect(answer(back, front).slice(0, 2)).toEqual(['SURE', 'beurre'])
})

test('un code-barres connu suffit, même lu dans ses chiffres', () => {
  const scores = [0.3, 0, 0, 0, 0]
  expect(answer(view(scores, { codes: ['3250391422593'] }))).toEqual(['SURE', 'pâtes'])
  expect(answer(view(scores, { lines: [line('3 250391 422593')] }))).toEqual(['SURE', 'pâtes'])
  expect(answer(view(scores, { lines: [line('250391422593')] }))).toEqual(['SURE', 'pâtes'])
  expect(answer(view(scores, { codes: ['3250391422594'] }))[1]).toBe('beurre')
  // Le premier chiffre manque, et d'autres suivent.
  expect(answer(view(scores, { lines: [{ text: '250391-42259307>', height: 0.02 }] }))).toEqual([
    'SURE',
    'pâtes',
  ])
})

test('le conseil dit ce qui gêne le plus, sur la dernière photo', () => {
  const advise = (changes: Partial<View>) => decide([view([0]), view([0], changes)], knowledge).advice
  expect(advise({ light: 0.05, sharpness: 1 })).toBe('DARK')
  expect(advise({ sharpness: 1, hasBadCode: true })).toBe('BLURRED')
  expect(advise({ hasBadCode: true, others: 2 })).toBe('BAD_CODE')
  expect(advise({ others: 2 })).toBe('CROWDED')
  expect(advise({})).toBe('HIDDEN')
})

const TODAY = new Date('2026-12-28T18:00')
test.each([
  ["À consommer jusqu'au 29/12/26", '2026-12-29'],
  ["À consommer jusqu'au : 02.01.2027", '2027-01-02'],
  ['A consommer jusquau 02/01', '2027-01-02'],
  ["jusqu'au 27-12", '2026-12-27'],
  ['À consommer de préférence avant le 29/12/26', undefined],
  ["À consommer de préférence jusqu'au 29/12/26", undefined],
  ['29/12/26', undefined],
  ["jusqu'au 31/02/27", undefined],
  ["jusqu'au 29/12/21", undefined],
])('%s : %s', (text, date) => {
  expect(readUseBy([line(text)], TODAY)).toBe(date)
})

test.each([
  [['30/12/26 14:32'], '2026-12-30'],
  [['30/12/26', '30/12/26'], '2026-12-30'],
  // Peut-être une autre date que la limite.
  [['LOT 4512 30/12/26 14:32'], undefined],
  [['Emballé le 20/12/26', '30/12/26'], '2026-12-30'],
  [['20/12/26', '30/12/26'], undefined],
  [['20/12/26'], undefined],
])('date sur une autre ligne que "jusqu\'au" : %s', (others, date) => {
  expect(readUseBy([line("À consommer jusqu'au"), ...others.map((text) => line(text))], TODAY)).toBe(date)
})

test('la date qui suit "jusqu\'au" passe avant les autres', () => {
  const lines = [line('Emballé le 20/12/26'), line("À consommer jusqu'au 30/12/26 LOT 12"), line('28/12/26')]
  expect(readUseBy(lines, TODAY)).toBe('2026-12-30')
  expect(readUseBy([line("jusqu'au : voir couvercle. Emballé le 29/12/26")], TODAY)).toBeUndefined()
})

test('une date proche est rappelée, une date lointaine non', () => {
  expect(describeUseBy(undefined, TODAY)).toBeUndefined()
  expect(describeUseBy('2026-12-28', TODAY)).toBe("À consommer vite : jusqu'au 28 décembre.")
  expect(describeUseBy('2026-12-31', TODAY)).toBe("À consommer vite : jusqu'au 31 décembre.")
  expect(describeUseBy('2027-01-01', TODAY)).toBeUndefined()
  expect(describeUseBy('2026-12-27', TODAY)).toBe("Date dépassée : 27 décembre. À vérifier sur l'emballage.")
})

test('les données embarquées se relisent', async () => {
  const { vectors, codes } = await getKnowledge()
  expect(vectors.size).toBe(117)
  for (const vector of vectors.values()) {
    expect(vector).toHaveLength(768)
    expect(Math.hypot(...vector)).toBeCloseTo(1)
  }
  expect(codes.size).toBeGreaterThan(14000)
  expect(Math.min(...codes.keys())).toBeGreaterThan(0)
  expect(Math.max(...codes.keys())).toBeLessThan(10 ** 13)
})
