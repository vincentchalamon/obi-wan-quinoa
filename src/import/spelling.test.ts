import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { openDictionary } from './dictionary'
import { fixLetters, fixSpelling } from './spelling'

const isWord = openDictionary(readFileSync('src/import/models/words.bin'))

test.each([
  ['une lettre prise pour une autre', ['Versez la tarine'], ['Versez la farine']],
  ['une lettre perdue, le mot est ailleurs', ['Le biscit', 'un biscuit'], ['Le biscuit', 'un biscuit']],
  ['un accent mal lu', ['le mêlange', 'un mélange'], ['le mélange', 'un mélange']],
  ['un accord juste', ['noix hachées', 'ail haché'], ['noix hachées', 'ail haché']],
  ['un accent qui change le mot', ['un moule à manqué'], ['un moule à manqué']],
  ['un mot rare, écrit deux fois', ['une tarine', 'la tarine'], ['une tarine', 'la tarine']],
  ['une dernière lettre perdue', ['levure chimiqu'], ['levure chimique']],
  ['un nom propre', ['Tarine'], ['Tarine']],
  ['un espace perdu', ['ajoutez lamoitié du beurre'], ['ajoutez la moitié du beurre']],
  [
    'un espace perdu dans un titre',
    ['ail, pour lamarinade', 'miel, pour lamarinade'],
    ['ail, pour la marinade', 'miel, pour la marinade'],
  ],
  ['un verbe collé', ['Préchauffezlefour'], ['Préchauffez le four']],
  ['un mot qui commence comme un article', ['la laitue et une dessert'], ['la laitue et une dessert']],
])('%s', (_, texts, expected) => {
  expect(fixSpelling(texts, isWord)).toEqual(expected)
})

test.each([
  ['Uersez le poiure auec un couuercle', 'Versez le poivre avec un couvercle'],
  ['uous pouuez suiure', 'vous pouvez suivre'],
  ['la uolaille, ouale', 'la volaille, ovale'],
  ['une cuillère de sucre roux', 'une cuillère de sucre roux'],
  ['Baba Yaga et un udon', 'Baba Yaga et un udon'],
])('"%s" devient "%s"', (text, expected) => {
  expect(fixLetters(text, isWord)).toBe(expected)
})
