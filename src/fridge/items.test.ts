import { expect, test } from 'vitest'
import { type Item, merge } from './items'

const item = (id: string, name?: string, useBy?: string): Item => ({
  id,
  photo: '1',
  name,
  names: [],
  advice: 'HIDDEN',
  useBy,
})

test('le même produit une seule fois, avec la date la plus proche', () => {
  const items = [item('1', 'yaourt', '2027-01-05'), item('2'), item('3', 'yaourt', '2026-12-30'), item('4')]
  expect(merge(items).map(({ id, useBy }) => [id, useBy])).toEqual([
    ['1', '2026-12-30'],
    ['2', undefined],
    ['4', undefined],
  ])
})
