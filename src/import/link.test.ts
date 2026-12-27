import { describe, expect, test } from 'vitest'
import { describeSite, findLink } from './link'

describe("le lien d'un texte", () => {
  test.each([
    ['https://exemple.fr/gateau', 'https://exemple.fr/gateau'],
    ['http://exemple.fr/gateau', 'https://exemple.fr/gateau'],
    ['HTTPS://Exemple.fr/Gateau', 'https://exemple.fr/Gateau'],
    ['www.exemple.fr/gateau', 'https://www.exemple.fr/gateau'],
    [' exemple.fr/gateau ', 'https://exemple.fr/gateau'],
    ['Gâteau au yaourt https://exemple.fr/gateau', 'https://exemple.fr/gateau'],
    ['Regarde (https://exemple.fr/gateau).', 'https://exemple.fr/gateau'],
    ['https://exemple.fr/gateau?id=3&utm_source=x&fbclid=y#avis', 'https://exemple.fr/gateau?id=3'],
  ])('%s', (text, link) => {
    expect(findLink(text)).toBe(link)
  })

  test.each(['', 'gâteau au yaourt', '1.5 kg/personne', 'https://', 'javascript:alert(1)'])(
    'aucun : %s',
    (text) => {
      expect(findLink(text)).toBeUndefined()
    },
  )
})

test('le nom du site', () => {
  expect(describeSite('https://www.exemple.fr/gateau')).toBe('exemple.fr')
})
