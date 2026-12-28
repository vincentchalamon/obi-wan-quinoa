import { expect, test } from 'vitest'
import type { RecipeSummary } from '../api/types'
import { toBlocks } from './blocks'

/** Une lettre par recette, en majuscule si elle est recommandée. */
const layout = (letters: string, isRanked = false) =>
  toBlocks(
    [...letters].map(
      (id): RecipeSummary => ({
        id,
        title: id,
        type: 'DESSERT',
        calories: 100,
        ingredients: [],
        recommended: id !== id.toLowerCase(),
      }),
    ),
    isRanked,
  ).map(({ before, featured, after }) =>
    [before, [featured], after].map((recipes) => recipes.map(({ id }) => id).join('')).join('|'),
  )

test('la grande recette est la première recommandée, sinon la première', () => {
  expect(layout('abcde')).toEqual(['|a|bcde'])
  expect(layout('abCDe')).toEqual(['|C|abDe'])
})

test('recettes triées : la grande est la première, recommandée ou non', () => {
  expect(layout('abCDe', true)).toEqual(['|a|bCDe'])
})

test('sa place alterne', () => {
  expect(layout('abcdefghijklmno')).toEqual(['|a|bcde', 'gh|f|ij', '|k|lmno'])
})

test('un bloc incomplet ne laisse pas de trou au-dessus de la grande recette', () => {
  expect(layout('abcdefg')).toEqual(['|a|bcde', '|f|g'])
  expect(layout('abcdefgh')).toEqual(['|a|bcde', 'gh|f|'])
  expect(layout('')).toEqual([])
})
