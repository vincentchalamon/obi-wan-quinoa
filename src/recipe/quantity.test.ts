import { describe, expect, test } from 'vitest'
import type { Unit } from '../api/types'
import {
  formatQuantity,
  formatTemperature,
  formatText,
  scale,
  splitDurations,
  type UnitSystem,
} from './quantity'

/** Espaces insécables remplacés, pour des attendus lisibles. */
const format = (value: number, unit: Unit, system: UnitSystem = 'metric') =>
  formatQuantity({ value, unit }, system).replaceAll(/\s/g, ' ')

test('scale adapte aux portions sans toucher à la recette', () => {
  const flour = { value: 250, unit: 'GRAM' } as const
  expect(scale(flour, 6, 4)).toEqual({ value: 375, unit: 'GRAM' })
  expect(scale(flour, 4, 4)).toEqual(flour)
  expect(flour.value).toBe(250)
})

describe('métrique', () => {
  test.each([
    [250, 'GRAM', '250 g'],
    [187.5, 'GRAM', '188 g'],
    [2.5, 'GRAM', '2,5 g'],
    [999.6, 'GRAM', '1 kg'],
    [1250, 'GRAM', '1,25 kg'],
    [300, 'MILLILITER', '300 ml'],
    [1200, 'MILLILITER', '1,2 l'],
  ] as const)('%d %s : %s', (value, unit, expected) => {
    expect(format(value, unit)).toBe(expected)
  })
})

describe('unités comptées', () => {
  test.each([
    [0.5, 'PIECE', '½'],
    [1.5, 'PIECE', '1 ½'],
    [2, 'PIECE', '2'],
    [0.375, 'PIECE', '⅓'],
    [2.97, 'PIECE', '3'],
    [0.05, 'PIECE', '⅛'],
    [1.5, 'CLOVE', '1 ½ gousse'],
    [1.9, 'CLOVE', '2 gousses'],
    [2, 'CLOVE', '2 gousses'],
    [0.75, 'TEASPOON', '¾ c. à café'],
    [2, 'TABLESPOON', '2 c. à soupe'],
    [0.25, 'PINCH', '1 pincée'],
    [1.5, 'PINCH', '2 pincées'],
    [2.4, 'LEAF', '2 feuilles'],
  ] as const)('%d %s : %s', (value, unit, expected) => {
    expect(format(value, unit)).toBe(expected)
    expect(format(value, unit, 'us')).toBe(expected)
  })
})

describe('US', () => {
  test.each([
    [250, 'GRAM', '8 ¾ oz'],
    [5, 'GRAM', '5 g'],
    [448, 'GRAM', '1 lb'],
    [500, 'GRAM', '1 lb 2 oz'],
    [1000, 'GRAM', '2 lb 3 oz'],
    [300, 'MILLILITER', '1 ¼ cup'],
    [450, 'MILLILITER', '2 cups'],
    [1000, 'MILLILITER', '4 ¼ cups'],
    [60, 'MILLILITER', '¼ cup'],
    [45, 'MILLILITER', '3 c. à soupe'],
    [5, 'MILLILITER', '1 c. à café'],
  ] as const)('%d %s : %s', (value, unit, expected) => {
    expect(format(value, unit, 'us')).toBe(expected)
  })
})

test("températures dans le texte d'une étape", () => {
  const text = 'Cuire à 200 °C, puis baisser à 160 °C.'
  expect(formatText(text, 'metric')).toBe('Cuire à 200\u00a0°C, puis baisser à 160\u00a0°C.')
  expect(formatText(text, 'us')).toBe('Cuire à 400\u00a0°F, puis baisser à 325\u00a0°F.')
})

test.each([
  ['Ajouter les œufs.', ['Ajouter les œufs.']],
  ['Cuire 20 à 25 min, en remuant.', ['Cuire ', '20 à 25 min', ', en remuant.']],
  ['Laisser 1 h 30 au frais.', ['Laisser ', '1 h 30', ' au frais.']],
  ['Mixer 30 s, attendre 1 h.', ['Mixer ', '30 s', ', attendre ', '1 h', '.']],
  ['Couper en 2 haricots de 3 cm.', ['Couper en 2 haricots de 3 cm.']],
])('durées repérées dans "%s"', (text, parts) => {
  expect(splitDurations(text)).toEqual(parts)
})

test('température du four', () => {
  expect(formatTemperature(180, 'metric')).toBe('180\u00a0°C')
  expect([150, 180, 190, 200].map((celsius) => formatTemperature(celsius, 'us'))).toEqual(
    [300, 350, 375, 400].map((fahrenheit) => `${fahrenheit}\u00a0°F`),
  )
})
