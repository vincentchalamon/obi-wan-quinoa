import { describe, expect, test } from 'vitest'
import { parseQuery } from '../recipe/query'
import { countRecipes, matches, normalize, recipes } from './recipes'
import { SEASONS } from './types'

const find = (search: string) =>
  recipes.filter((recipe) => matches(recipe, parseQuery(new URLSearchParams(search)))).map(({ id }) => id)

describe('recherche et filtres', () => {
  test('sans filtre, tout correspond', () => {
    expect(find('')).toHaveLength(recipes.length)
  })

  test('la recherche ignore accents, majuscules et ligatures', () => {
    expect(normalize('Crème aux Œufs')).toBe('creme aux oeufs')
    expect(find('q=TABOULE')).toEqual(['taboule'])
    expect(find('q=oeufs')).toContain('mousse-au-chocolat')
  })

  test('la recherche porte sur le titre, les ingrédients et le contenant', () => {
    expect(find('q=risotto')).toEqual(['risotto-aux-champignons'])
    expect(find('q=muscade')).toEqual(['tarte-aux-poireaux'])
    expect(find('q=cocotte')).toEqual(['ratatouille'])
  })

  test('un pluriel trouve le singulier, sans trouver un autre mot', () => {
    expect(find('q=courgettes')).toEqual(find('q=courgette'))
    expect(find('q=courgettes')).toContain('bowl-de-legumes-croquants')
    expect(find('q=poivrons')).toEqual(['gaspacho', 'ratatouille', 'salade-de-quinoa'])
    expect(find('q=choux')).toEqual(['bowl-de-legumes-croquants', 'curry-de-legumes'])
    expect(find('q=noix')).not.toContain('mousse-au-chocolat')
    expect(find('q=pois')).toEqual(['curry-de-legumes', 'houmous'])
  })

  test('sans accents, "pâtes" trouve aussi "pâte brisée" : accepté', () => {
    expect(find('q=pâtes')).toEqual(['curry-de-legumes', 'tarte-aux-poireaux', 'tarte-aux-pommes'])
  })

  test('tous les mots cherchés sont présents', () => {
    expect(find('q=chocolat+framboise')).toEqual(['verrine-chocolat-framboise'])
    expect(find('q=chocolat+poireau')).toEqual([])
  })

  test("plusieurs types : l'un ou l'autre", () => {
    expect(find('type=SAUCE&type=DRINK')).toEqual([
      'citronnade-a-la-menthe',
      'pesto',
      'sauce-tomate',
      'smoothie-aux-fruits-rouges',
    ])
  })

  test('plusieurs régimes : tous à la fois', () => {
    expect(find('diet=VEGAN&diet=LOW_FAT&type=STARTER')).toEqual(['gaspacho'])
  })

  test("plusieurs allergènes à éviter : ni l'un ni l'autre", () => {
    expect(find('type=DESSERT&without=GLUTEN')).toEqual([
      'mousse-au-chocolat',
      'riz-au-lait',
      'verrine-chocolat-framboise',
    ])
    expect(find('type=DESSERT&without=GLUTEN&without=NUTS')).toEqual(['mousse-au-chocolat', 'riz-au-lait'])
  })

  test('le maximum de calories est inclus', () => {
    const query = { ...parseQuery(new URLSearchParams()), maxCalories: 290 }
    const found = recipes.filter((recipe) => matches(recipe, query)).map(({ calories = 0 }) => calories)
    expect(Math.max(...found)).toBe(290)
    expect(countRecipes(query)).toBe(found.length)
  })

  test("plusieurs saisons : l'une ou l'autre, et toujours les recettes de toute l'année", () => {
    expect(find('q=tarte&season=SUMMER')).toEqual([])
    expect(find('q=tarte&season=SUMMER&season=WINTER')).toEqual(['tarte-aux-poireaux', 'tarte-aux-pommes'])
    for (const season of SEASONS) expect(find(`season=${season}`)).toContain('crepes')
  })

  test('la durée maximale est incluse, avec ou sans le repos final', () => {
    // Gaspacho : 25 min et 2 h de repos. Houmous : 15 min et 30 min de repos.
    expect(find('type=STARTER&maxDuration=30')).not.toContain('gaspacho')
    expect(find('type=STARTER&maxDuration=30&rest=excluded')).toContain('gaspacho')
    expect(find('q=houmous&maxDuration=30')).toEqual([])
    expect(find('q=houmous&maxDuration=45')).toEqual(['houmous'])
  })

  test('recommandées seulement', () => {
    const recommended = recipes.filter((recipe) => recipe.recommended).map(({ id }) => id)
    expect(find('recommended=true')).toEqual(recommended)
    expect(recommended).toContain('salade-de-quinoa')
  })
})
