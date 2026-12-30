import { expect, test } from 'vitest'
import { findError, splitLine, suggest } from './line'

test.each([
  ['Sel, poivre', ['Sel', 'poivre']],
  ['sel poivre', ['sel', 'poivre']],
  ['ail, persil et basilic', ['ail', 'persil', 'basilic']],
  ['beurre, fondu', ['beurre, fondu']],
  ['100 g de fromage, comté', ['100 g de fromage, comté']],
  ['huile ou beurre', ['huile ou beurre']],
  ['herbes, au choix : persil', ['herbes, au choix : persil']],
  ['épices (sel, poivre, paprika)', ['épices (sel, poivre, paprika)']],
])('"%s" : %j', (line, lines) => {
  expect(splitLine(line)).toEqual(lines)
})

test.each([
  ['50 g', 'MISSING'],
  ['', 'MISSING'],
  ['lorem ipsum', 'UNKNOWN'],
  ['1 sauce', 'UNKNOWN'],
  ['50 g de beurre', undefined],
  ['sel', undefined],
  ['1 verre de vin', undefined],
])('"%s" : %s', (line, error) => {
  expect(findError(line)).toBe(error)
})

test.each([
  ['50 beurre', ['50 g de beurre']],
  ['50 garmmes de beurre', ['50 g de beurre']],
  ['2 cuillères de sucre', ['2 c. à soupe de sucre', '2 c. à café de sucre']],
  ['50 g de buerre', ['50 g de beurre']],
  ['3 oipnons', ['3 oignons']],
  ['framage râpé', ['fromage râpé']],
  ['21 bouillon de légumes', ['2 l de bouillon de légumes']],
  ['20 œufs', ['2 œufs']],
  ['œuf', ['1 œuf']],
  ['20 beurre', ['20 g de beurre']],
  ['12 courgette', ['½ courgette']],
  ['34 citron', ['¾ citron']],
  ['12 courgettes', []],
  ['3 œufs', []],
  ['12 œufs', []],
  ['50 g de beurre', []],
  ['lorem ipsum', []],
])('"%s" propose %j', (line, lines) => {
  expect(suggest(line).map((suggestion) => suggestion.lines.join())).toEqual(lines)
})

test.each([
  ['210 g de beurre + 10 g pour le moule', ['210 g de beurre', '10 g de beurre, pour le moule']],
  ['4 c. à soupe + 1 c. à café de sucre', ['4 c. à soupe de sucre', '1 c. à café de sucre']],
])('"%s" propose deux lignes : le second nombre suit alors les portions', (line, lines) => {
  expect(suggest(line)).toEqual([{ label: 'En faire deux lignes ?', lines }])
})

test('une somme entre parenthèses reste une précision', () => {
  expect(suggest('200 g de pâte (100 g + 100 g)')).toEqual([])
})
