import { expect, test } from 'vitest'
import { describeDuration, formatDuration, parseDuration, totalDuration } from './duration'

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
  [{ duration: 'PT45M' }, 2700, '45 min'],
  [{ duration: 'PT2H', restDuration: 'PT1H30M' }, 12_600, '2 h + 1 h 30 de repos = 3 h 30'],
])('durée de la recette : %o', (recipe, total, text) => {
  expect(totalDuration(recipe)).toBe(total)
  expect(describeDuration(recipe)?.replaceAll('\u00a0', ' ')).toBe(text)
})
