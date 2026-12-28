import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { openDictionary, writeDictionary } from './dictionary'

test('un mot écrit se retrouve, un autre non', () => {
  const isWord = openDictionary(writeDictionary(['farine', 'œuf']))
  expect(['farine', 'œuf', 'd', 'farina'].map(isWord)).toEqual([true, true, true, false])
})

test("le dictionnaire connaît les formes d'une recette", () => {
  const isWord = openDictionary(readFileSync('src/import/models/words.bin'))
  for (const word of ['écrasez', 'hachées', 'manqué', 'avec', 'bœuf', 'jusqu', 'œufs'])
    expect(isWord(word)).toBe(true)
  for (const word of ['auec', 'poiure', 'farinne']) expect(isWord(word)).toBe(false)
})
