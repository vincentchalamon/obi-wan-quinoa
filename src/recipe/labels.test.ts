import { expect, test } from 'vitest'
import { describeDiets } from './labels'

test('un plat vegan ne répète pas végétarien et sans lactose', () => {
  expect(describeDiets(['VEGETARIAN', 'VEGAN', 'LACTOSE_FREE', 'GLUTEN_FREE'])).toEqual([
    'vegan',
    'sans gluten',
  ])
  expect(describeDiets(['VEGETARIAN'])).toEqual(['végétarien'])
})
