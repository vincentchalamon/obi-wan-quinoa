import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { isSure, openDictionary, writeDictionary } from './dictionary'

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

test.each([
  ["Mélangez la farine et l'huile d'olive à la spatule.", true],
  ['Laissez cuire 20 minutes, puis baissez le feu.', true],
  ['Pelez et hachez les écha-', true],
  // Un mot inconnu, une lettre seule.
  ['Mélangez auec une spatule', false],
  ['Ajoutez l pincée de sel', false],
  // Une quantité, une fraction.
  ['4 citrons verts', false],
  ['Incorporez délicatement 1/4 de la meringue avec une spatule', false],
  // Un espace, un point ou un numéro perdus.
  ['Pelez les pommes ou6 poires bien mûres et juteuses', false],
  ['Versez dans un bol, Puis mélangez', false],
  ['2 Dans un saladier, versez la farine et la levure', false],
])('le petit modèle suffit pour "%s" : %s', (text, expected) => {
  const isWord = openDictionary(readFileSync('src/import/models/words.bin'))
  expect(isSure({ text, score: 0.97 }, isWord)).toBe(expected)
  expect(isSure({ text, score: 0.9 }, isWord)).toBe(false)
})
