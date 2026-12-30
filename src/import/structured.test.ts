import { describe, expect, test } from 'vitest'
import { readIngredients, readPage } from './structured'

const URL = 'https://exemple.fr/gateau'
const page = (...blocks: unknown[]) =>
  blocks.map((block) => `<script type="application/ld+json">${JSON.stringify(block)}</script>`).join('\n')

const RECIPE = {
  '@context': 'https://schema.org',
  '@type': 'Recipe',
  name: 'Gâteau au yaourt',
  recipeCategory: 'Dessert',
  recipeYield: '6 personnes',
  prepTime: 'PT10M',
  cookTime: 'PT32M',
  nutrition: { '@type': 'NutritionInformation', calories: '312.4 kcal' },
  image: ['/photos/gateau.jpg'],
  recipeIngredient: ['1 pot de yaourt', '3 Œuf(s)', 'Sel, poivre'],
  recipeInstructions: [
    { '@type': 'HowToStep', text: 'Mélanger le yaourt et les œufs' },
    { '@type': 'HowToStep', text: 'Cuire 30 min à 180°C.' },
  ],
}

test('une recette complète', () => {
  expect(readPage(page({ '@type': 'WebSite' }, RECIPE), URL)).toEqual({
    image: 'https://exemple.fr/photos/gateau.jpg',
    draft: {
      title: 'Gâteau au yaourt',
      type: 'DESSERT',
      servings: 6,
      minutes: 45,
      cooking: 35,
      calories: 312,
      ingredients: ['1 pot de yaourt', '3 œufs', 'sel', 'poivre'].map((text) => ({ text, exact: true })),
      steps: [{ text: 'Mélanger le yaourt et les œufs.' }, { text: 'Cuire 30 min à 180 °C.' }],
      source: URL,
    },
  })
})

test('des ingrédients numérotés', () => {
  const numbered = { ...RECIPE, recipeIngredient: [{ 0: '1 pot de yaourt', 1: '3 œufs' }] }
  expect(readPage(page(numbered), URL)?.draft.ingredients.map(({ text }) => text)).toEqual([
    '1 pot de yaourt',
    '3 œufs',
  ])
})

describe('formes rencontrées sur les sites', () => {
  const read = (changes: object) => readPage(page({ ...RECIPE, ...changes }), URL)?.draft

  test('la recette rangée dans un graphe, ou dans sa page', () => {
    expect(readPage(page({ '@graph': [{ '@type': 'WebPage' }, RECIPE] }), URL)).toBeDefined()
    expect(readPage(page([{ '@type': 'WebPage', mainEntity: RECIPE }]), URL)).toBeDefined()
    expect(readPage(page({ ...RECIPE, '@type': ['Recipe', 'NewsArticle'] }), URL)).toBeDefined()
  })

  test('les étapes : un texte, une liste de textes, ou des parties', () => {
    const steps = [{ text: 'Mélanger.' }, { text: 'Cuire.' }]
    expect(read({ recipeInstructions: 'Mélanger.\nCuire.' })?.steps).toEqual(steps)
    expect(read({ recipeInstructions: ['1. Mélanger', '2. Cuire'] })?.steps).toEqual(steps)
    const section = {
      '@type': 'HowToSection',
      name: 'La pâte',
      itemListElement: [{ text: 'Mélanger' }, { text: 'Cuire' }],
    }
    expect(read({ recipeInstructions: [section] })?.steps).toEqual(steps)
  })

  test('les portions : un nombre, un texte ou une liste', () => {
    expect(read({ recipeYield: 8 })?.servings).toBe(8)
    expect(read({ recipeYield: ['4', '4 parts'] })?.servings).toBe(4)
    expect(read({ recipeYield: 'un moule' })?.servings).toBeUndefined()
  })

  test("les durées : le total l'emporte, une durée nulle est inconnue", () => {
    expect(read({ totalTime: 'P0Y0M0DT1H15M0S' })?.minutes).toBe(75)
    expect(read({ totalTime: 'PT0M' })?.minutes).toBe(45)
    // Une cuisson aussi longue que le tout n'en est pas une.
    expect(read({ totalTime: 'PT30M', cookTime: 'PT30M' })?.cooking).toBeUndefined()
    expect(read({ cookTime: undefined })?.cooking).toBeUndefined()
    expect(read({ prepTime: undefined, cookTime: 'PT0S' })?.minutes).toBeUndefined()
    expect(read({ totalTime: 'PT1.5H' })?.minutes).toBe(90)
    expect(read({ totalTime: 'P1DT2H' })?.minutes).toBe(1560)
    expect(
      read({ totalTime: 'PT une heure', prepTime: undefined, cookTime: undefined })?.minutes,
    ).toBeUndefined()
  })

  test('les calories : milliers compris, jamais en kilojoules', () => {
    expect(read({ nutrition: { calories: '1 250 kcal' } })?.calories).toBe(1250)
    expect(read({ nutrition: { calories: '1,234 calories' } })?.calories).toBe(1234)
    expect(read({ nutrition: { calories: '240,5 kcal' } })?.calories).toBe(241)
    expect(read({ nutrition: { calories: '1200 kJ' } })?.calories).toBeUndefined()
    expect(read({ nutrition: undefined })?.calories).toBeUndefined()
  })

  test('le type : la catégorie, sinon un mot-clé "dessert"', () => {
    expect(read({ recipeCategory: ['Plats', 'Sauce'] })?.type).toBe('MAIN_COURSE')
    expect(read({ recipeCategory: 'Entrées' })?.type).toBe('STARTER')
    expect(read({ recipeCategory: 'Chocolat', keywords: 'hiver, dessert de Noël' })?.type).toBe('DESSERT')
    // Le site n'en dit rien : le titre et les ingrédients.
    expect(read({ recipeCategory: 'Chocolat', keywords: 'hiver' })?.type).toBe('DESSERT')
  })

  test('le titre, sans les mots pour les moteurs de recherche', () => {
    expect(read({ name: 'Tarte à l’oignon : la meilleure recette' })?.title).toBe("Tarte à l'oignon")
  })

  test('la photo : une adresse, ou un objet', () => {
    const image = { '@type': 'ImageObject', url: 'http://exemple.fr/a.jpg' }
    expect(readPage(page({ ...RECIPE, image }), URL)?.image).toBe('https://exemple.fr/a.jpg')
    expect(readPage(page({ ...RECIPE, image: undefined }), URL)?.image).toBeUndefined()
    expect(readPage(page({ ...RECIPE, image: 'https://' }), URL)).toMatchObject({ image: undefined })
  })

  test('la même photo en plusieurs tailles : la plus large', () => {
    const read = (...image: string[]) => readPage(page({ ...RECIPE, image }), URL)?.image
    expect(read('/a-225x225.webp', '/a-320x180.webp', '/a.webp')).toBe('https://exemple.fr/a.webp')
    expect(read('/a.jpg?resize=768,700', '/a.jpg?resize=1366,1246')).toMatch('1366')
    expect(read('/1200x900/a.jpg', '/1200x675/a.jpg')).toMatch('1200x900')
    // Un numéro, pas une taille.
    expect(read('/900x600/a.jpg', '/12345x678/a.jpg')).toMatch('12345x678')
    // Deux photos différentes : le site a mis la meilleure en premier.
    expect(read('/1739872138577.webp', '/1739872170738.webp')).toMatch('1739872138577')
  })

  test('sans photo dans la recette, celle du partage', () => {
    const shared = '<meta property="og:image" content="/partage.jpg">'
    const read = (image?: string) => readPage(shared + page({ ...RECIPE, image }), URL)?.image
    expect(read()).toBe('https://exemple.fr/partage.jpg')
    expect(read('/a.jpg')).toBe('https://exemple.fr/a.jpg')
  })
})

test('sans recette complète, rien', () => {
  expect(readPage('<p>Bonjour</p>', URL)).toBeUndefined()
  expect(readPage(page({ ...RECIPE, recipeIngredient: [] }), URL)).toBeUndefined()
  expect(readPage(page({ ...RECIPE, recipeInstructions: undefined }), URL)).toBeUndefined()
  expect(readPage('<script type="application/ld+json">{ "@type": </script>', URL)).toBeUndefined()
})

test('un titre de partie précise les ingrédients qui le suivent', () => {
  const lines = [
    'Pour la pâte :',
    '200 g de farine',
    '100 g de beurre (froid)',
    'Pour le glaçage',
    '1 citron',
  ]
  expect(readIngredients(lines).map(({ text }) => text)).toEqual([
    '200 g de farine, pour la pâte',
    '100 g de beurre, froid, pour la pâte',
    '1 citron, pour le glaçage',
  ])
})
