import { normalize, recipes } from '../api/recipes'
import type { Draft } from './draft'
import { isElided, parseIngredient } from './ingredient'
import { type Fragment, readLayout } from './layout'
import { splitSteps, toCelsius } from './steps'
import { readIngredients, tidyTitle } from './structured'
import { guessType, readType } from './type'

const RECIPE_OF = /^recette (?:des? |d')?/i

/**
 * Les recettes d'un document. `name` : le titre qu'il se donne. Les lignes laissées de côté restent dans le brouillon,
 * à remettre si besoin.
 */
export function readDocument(fragments: Fragment[], name = ''): Draft[] {
  // "Recette de Gratin - Un site - Un groupe"
  const [clean = ''] = name.replace(RECIPE_OF, '').split(/ [-|_] /)
  return readLayout(fragments, clean).map(({ title, subtitle, ingredients, steps, tips, ...others }) => ({
    ...others,
    title: tidyTitle(title.replace(RECIPE_OF, '').replace(/ ?:$/, '')).replace(/^\p{Ll}/u, (letter) =>
      letter.toUpperCase(),
    ),
    type: readType(normalize(subtitle).slice(0, 40)) ?? guessType(title, ingredients),
    ingredients: readIngredients(ingredients),
    steps: splitSteps(steps.map((step) => dropQuantities(step, ingredients))).map((text) => ({ text })),
    tips: tips && toCelsius(tips),
  }))
}

/**
 * Un ingrédient recopié tel quel dans une étape perd sa quantité : elle ne suivrait pas les portions, et le mode cuisine
 * l'affiche déjà. "Hache l'2 gousses d'ail" devient "Hache l'ail".
 */
export function dropQuantities(step: string, lines: string[]): string {
  const ingredients = lines
    .map((line) => ({ line, ...parseIngredient(line) }))
    .filter(({ quantity }) => quantity)
    .sort((a, b) => b.line.length - a.line.length)
  const findFirst = (name: string) => normalize(name).split(' ')[0]

  return ingredients.reduce((text, { line, quantity, ...ingredient }) => {
    // Deux beurres : "fondu, pour la pâte" dit lequel.
    const isTwice =
      ingredients.filter(({ name }) => findFirst(name) === findFirst(ingredient.name)).length > 1
    // Introuvable si la lecture l'a réécrit : apostrophe, espaces.
    const start = line.toLowerCase().indexOf(ingredient.name.toLowerCase())
    const name = isTwice && start >= 0 ? line.slice(start) : ingredient.name
    const copy = new RegExp(
      `(\\bde |\\b(?:le|la|les) |\\bl')?${line.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`,
      'giu',
    )
    return text.replace(copy, (found, link: string | undefined, offset: number) => {
      const before = text.slice(0, offset)
      // "1450 g de farine" ne contient pas "450 g de farine".
      if (/[\p{L}\d,.]$/u.test(before)) return found
      if (link?.toLowerCase() === 'de ') return `${isElided(name) ? "d'" : 'de '}${name}`
      if (!link && /(?:^|\s)(?:d'un|de|du|des|une?|demie?|autre) (?:demie? )?$/i.test(before)) return name
      return `${findArticle(ingredient.name, (quantity?.value ?? 0) >= 2) ?? link ?? ''}${name}`
    })
  }, step)
}

/** D'après les étapes du catalogue : "la cassonade", "le beurre". */
function findArticle(name: string, isPlural: boolean): string | undefined {
  const [word = ''] = name.split(' ')
  const [, article] =
    new RegExp(`(?:^| )(la|le|les) ${word.replace(/[^\p{L}-]/gu, '')}(?![\\p{L}-])`, 'iu').exec(STEPS) ?? []
  if (article === 'les' || (!article && isPlural && /[sx]$/.test(word))) return 'les '
  if (isElided(name)) return "l'"
  return article && `${article.toLowerCase()} `
}

const STEPS = recipes.flatMap(({ steps }) => steps.map(({ text }) => text)).join(' ')
