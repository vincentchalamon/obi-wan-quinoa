import { expect, test } from 'vitest'
import { fixSpelling } from './spelling'

test.each([
  ['une lettre prise pour une autre', ['Versez la tarine'], ['Versez la farine']],
  ['une lettre perdue, le mot est ailleurs', ['Le biscit', 'un biscuit'], ['Le biscuit', 'un biscuit']],
  ['un accord juste', ['noix hachées', 'ail haché'], ['noix hachées', 'ail haché']],
  ['un accent qui change le mot', ['un moule à manqué'], ['un moule à manqué']],
  ['un mot rare, écrit deux fois', ['une tarine', 'la tarine'], ['une tarine', 'la tarine']],
  ['un nom propre', ['Tarine'], ['Tarine']],
])('%s', (_, texts, expected) => {
  expect(fixSpelling(texts)).toEqual(expected)
})
