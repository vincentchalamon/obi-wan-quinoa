import { expect, test } from 'vitest'
import { parseQuery } from './query'
import { toWebLink, toWebSearch } from './webSearch'

const search = (params: string) => toWebSearch(parseQuery(new URLSearchParams(params)))

test('la recherche reste végétarienne', () => {
  expect(search('q=Ramen')).toBe('recette végétarienne ramen')
  expect(search('q=ramen&diet=VEGETARIAN')).toBe('recette végétarienne ramen')
  expect(search('q=ramen&diet=VEGAN')).toBe('recette vegan ramen')
})

test('les filtres qui se cherchent suivent', () => {
  expect(search('q=courgette&type=DESSERT&diet=GLUTEN_FREE&without=NUTS')).toBe(
    'recette végétarienne courgette dessert sans gluten sans fruits à coque',
  )
})

test('trois produits du frigo au plus', () => {
  expect(search('with=papaye&with=kiwi&with=melon&with=beurre&diet=VEGAN')).toBe(
    'recette vegan papaye kiwi melon',
  )
})

test('un choix entre deux types, une saison ou une durée ne se cherchent pas', () => {
  expect(search('q=riz&type=DESSERT&type=SNACK&season=WINTER&maxDuration=30&maxCalories=300')).toBe(
    'recette végétarienne riz',
  )
})

test('le lien garde les accents et les signes', () => {
  const query = parseQuery(new URLSearchParams({ q: 'pâtes & chou' }))
  for (const [engine, host] of [
    ['google', 'www.google.com'],
    ['duckduckgo', 'duckduckgo.com'],
  ] as const) {
    const link = new URL(toWebLink(query, engine))
    expect(link.host).toBe(host)
    expect(link.searchParams.get('q')).toBe('recette végétarienne pâtes & chou')
  }
})
