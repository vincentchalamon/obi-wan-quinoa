import { expect, test } from 'vitest'
import { recipes } from '../api/recipes'
import { createId, type Draft, findProblem, toDraft, toMyRecipe } from './draft'

const draft: Draft = {
  title: ' Crêpes ',
  type: 'DESSERT',
  ingredients: [{ text: 'sel, poivre', exact: false }],
  steps: [{ text: 'Cuire 2 min.' }],
}

test("rien n'est inventé, sauf quatre portions", () => {
  expect(toMyRecipe(draft, 'x-1')).toEqual({
    id: 'x-1',
    title: 'Crêpes',
    type: 'DESSERT',
    servings: 4,
    ingredients: [{ name: 'sel' }, { name: 'poivre' }],
    steps: [{ text: 'Cuire 2 min.', duration: 'PT2M' }],
  })
})

test('ouvrir puis enregistrer sans rien changer ne change rien', () => {
  for (const {
    id,
    title,
    type,
    servings,
    calories,
    duration,
    cookingDuration,
    pauseDuration,
    ingredients,
    steps,
    tips,
  } of recipes) {
    const recipe = {
      id,
      title,
      type,
      servings,
      calories,
      duration,
      cookingDuration,
      pauseDuration,
      ingredients,
      steps,
      tips,
    }
    const saved = toMyRecipe(toDraft(recipe), id)
    expect({ ...saved, steps: saved.steps.map(({ text }) => text) }, id).toEqual({
      ...recipe,
      steps: steps.map(({ text }) => text),
    })
  }
})

test('les conseils : un paragraphe par ligne, ou rien', () => {
  expect(toMyRecipe({ ...draft, tips: ' Servir  tiède.\n\nSe congèle.\n' }, 'x-1').tips).toBe(
    'Servir tiède.\nSe congèle.',
  )
  expect(toMyRecipe({ ...draft, tips: ' \n' }, 'x-1').tips).toBeUndefined()
})

test("ce qui empêche d'enregistrer, dans l'ordre de l'écran", () => {
  expect(findProblem(draft)).toBeUndefined()
  expect(findProblem({ ...draft, title: ' ' })).toBe('TITLE')
  expect(findProblem({ ...draft, ingredients: [] })).toBe('INGREDIENTS')
  expect(findProblem({ ...draft, steps: [] })).toBe('STEPS')
  const line = { text: 'lorem ipsum', exact: false }
  expect(findProblem({ ...draft, ingredients: [...draft.ingredients, line] })).toBe(1)
  const lost = { text: '', heard: { from: 0, to: 1 } }
  expect(findProblem({ ...draft, steps: [...draft.steps, lost] })).toEqual({ lost: 1 })
  // Lu dans une page : un doute, pas une faute de frappe.
  expect(findProblem({ ...draft, ingredients: [{ ...line, exact: true }] })).toBeUndefined()
})

test("l'identifiant contient toujours un chiffre : jamais celui du catalogue", () => {
  expect(createId("Crème brûlée à l'orange", 1800000000000)).toBe('creme-brulee-a-l-orange-1800000000000')
  expect(createId('...', 1800000000000)).toBe('1800000000000')
})
