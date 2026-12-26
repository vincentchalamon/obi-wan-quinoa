import { expect, test } from 'vitest'
import { describeMaxDuration, parseQuery, toggle, toSearchParams } from './query'

const roundTrip = (search: string) => toSearchParams(parseQuery(new URLSearchParams(search))).toString()

test("les filtres font l'aller-retour avec l'adresse", () => {
  const search =
    'q=riz&recommended=true&type=DESSERT&type=SNACK&diet=VEGAN&without=MILK&without=NUTS&season=SPRING&season=WINTER&maxDuration=60&rest=excluded&maxCalories=300'
  expect(roundTrip(search)).toBe(search)
  expect(roundTrip('')).toBe('')
})

test('les valeurs inconnues ou vides sont ignorées', () => {
  expect(
    roundTrip('q=+&type=PIZZA&diet=&without=KIWI&season=ETE&maxDuration=50&maxCalories=350&recommended=1'),
  ).toBe('')
})

test('le repos ne compte que si une durée est choisie', () => {
  expect(roundTrip('rest=excluded')).toBe('')
})

test('la limite de durée est écrite en entier', () => {
  const describe = (search: string) =>
    describeMaxDuration(parseQuery(new URLSearchParams(search)))?.replaceAll('\u00a0', ' ')
  expect(describe('')).toBeUndefined()
  expect(describe('maxDuration=45')).toBe('45 min max, repos compris')
  expect(describe('maxDuration=90&rest=excluded')).toBe('1 h 30 max, repos exclu')
})

test('toggle ajoute ou retire', () => {
  expect(toggle(['a'], 'b')).toEqual(['a', 'b'])
  expect(toggle(['a', 'b'], 'a')).toEqual(['b'])
})
