import { expect, test } from 'vitest'
import { describeAllergens, describeDiets } from './labels'

test('un plat vegan ne répète pas végétarien et sans lactose', () => {
  expect(describeDiets(['VEGETARIAN', 'VEGAN', 'LACTOSE_FREE', 'GLUTEN_FREE'])).toEqual([
    'vegan',
    'sans gluten',
  ])
  expect(describeDiets(['VEGETARIAN'])).toEqual(['végétarien'])
})

test("les allergènes sont listés, et leur absence s'écrit", () => {
  expect(describeAllergens(['GLUTEN', 'EGG', 'NUTS'])).toBe('Allergènes : gluten, œufs, fruits à coque')
  expect(describeAllergens([])).toBe('Aucun des 14 allergènes majeurs')
})
