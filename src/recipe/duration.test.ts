import { expect, test } from 'vitest'
import { describeDuration, describeParts, formatDuration, parseDuration, totalDuration } from './duration'

test.each([
  ['PT45S', 45, '45 s'],
  ['PT2M', 120, '2 min'],
  ['PT1M30S', 90, '1 min 30'],
  ['PT1H', 3600, '1 h'],
  ['PT1H15M', 4500, '1 h 15'],
  ['PT26H', 93_600, '26 h'],
])('%s : %d secondes, %s', (iso, seconds, text) => {
  expect(parseDuration(iso)).toBe(seconds)
  expect(formatDuration(seconds).replaceAll('\u00a0', ' ')).toBe(text)
})

test.each([
  [{ duration: 'PT45M' }, 2700, ['Durée : 45 min']],
  [{ duration: 'PT2H', restDuration: 'PT1H30M' }, 12_600, ['Durée : 2 h + 1 h 30 de repos = 3 h 30']],
  [
    { duration: 'PT1H10M', cookingDuration: 'PT25M', cookingEstimated: true, pauseDuration: 'PT30M' },
    4200,
    ['Durée : 1 h 10', 'Dont cuisson : ~25 min', 'Dont repos : 30 min'],
  ],
  [{}, Number.POSITIVE_INFINITY, []],
])('durée de la recette : %o', (recipe, total, lines) => {
  expect(totalDuration(recipe)).toBe(total)
  expect(describeDuration(recipe).map((line) => line.replaceAll('\u00a0', ' '))).toEqual(lines)
})

test('le détail : une cuisson inconnue reste en préparation, les repos se suivent', () => {
  const describe = (recipe: Parameters<typeof describeParts>[0]) =>
    describeParts(recipe).map(({ name, value }) => `${name} ${value.replaceAll('\u00a0', ' ')}`)
  expect(describe({ duration: 'PT45M' })).toEqual(['Préparation 45 min'])
  expect(describe({ duration: 'PT45M', cookingDuration: 'PT45M' })).toEqual(['Cuisson 45 min'])
  expect(describe({ duration: 'PT25M', restDuration: 'PT2H' })).toEqual(['Préparation 25 min', 'Repos 2 h'])
  expect(
    describe({
      duration: 'PT1H30M',
      cookingDuration: 'PT20M',
      cookingEstimated: true,
      pauseDuration: 'PT30M',
      restDuration: 'PT15M',
    }),
  ).toEqual(['Préparation 40 min', 'Cuisson ~20 min', 'Repos 45 min'])
})
