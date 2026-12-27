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
  expect(describeAllergens({ allergens: ['GLUTEN', 'EGG', 'NUTS'] })).toBe(
    'Allergènes : gluten, œufs, fruits à coque',
  )
  expect(describeAllergens({ allergens: [] })).toBe('Aucun des 14 allergènes majeurs')
  const mine = { unknown: [] }
  expect(describeAllergens({ allergens: ['MILK'], mine })).toBe('Allergènes repérés : lait')
  expect(describeAllergens({ allergens: [], mine })).toBe('Aucun allergène repéré')
})
