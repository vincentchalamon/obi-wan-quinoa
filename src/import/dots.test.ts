import { expect, test } from 'vitest'
import { addMissing, dropDots, findMissing, type ReadLine } from './dots'

/** Une liste bien droite : les produits à gauche, leurs quantités au bout des pointillés. */
const line = (left: number, right: number, start: number, text: string): ReadLine => ({
  text,
  score: 0.97,
  left,
  right,
  height: 0.03,
  start,
  end: start,
})
const LIST = [
  line(0.1, 0.6, 0.2, 'Farine ........ 200 g'),
  line(0.1, 0.6, 0.25, 'Sucre ......... 80 g'),
  line(0.1, 0.45, 0.3, 'Œufs ...........'),
  line(0.1, 0.6, 0.35, 'Lait ......... 20 cl'),
]

test('une quantité pas lue se cherche au bout des pointillés, à la hauteur de son produit', () => {
  const [place, ...others] = findMissing(LIST)
  expect(others).toEqual([])
  expect(place?.start).toBeCloseTo(0.3)
  expect(place?.left).toBeGreaterThanOrEqual(0.45)
  expect(place?.right).toBeGreaterThan(0.6)
})

test('rien à chercher sans pointillés, ou si chaque produit a sa quantité', () => {
  expect(findMissing(LIST.map((line) => ({ ...line, text: line.text.replace(/\.+/, '') })))).toEqual([])
  expect(findMissing(LIST.filter(({ text }) => /\d/.test(text)))).toEqual([])
})

test('ce qui est relu remplace ce qui était lu à moitié', () => {
  const half = line(0.52, 0.6, 0.3, 'gousse')
  const whole = line(0.45, 0.62, 0.3, '... 1 gousse')
  expect(addMissing([...LIST, half], [whole])).toEqual([...LIST, whole])
  // Rien trouvé : rien ne change.
  expect(addMissing([...LIST, half], [{ ...whole, text: '....' }])).toEqual([...LIST, half])
})

test('un chiffre seul, retrouvé au bout des pointillés, rejoint son produit', () => {
  const [place] = findMissing(LIST)
  const found = place && { ...place, text: '3', score: 0.9 }
  const lines = dropDots(addMissing(LIST, found ? [found] : []))
  expect(lines.map(({ text }) => text)).toContain('Œufs : 3')
  // Pas plus large que le chiffre : un filet qui traverse la colonne est ignoré.
  const [digit] = addMissing([], found ? [found] : [])
  expect((digit?.right ?? 1) - (digit?.left ?? 0)).toBeLessThan((digit?.height ?? 0) * 1.5)
})
