import { normalize } from '../api/recipes'
import type { RecipeType } from '../api/types'
import type { Draft } from './draft'
import { parseIngredient, writeIngredient } from './ingredient'
import { splitLine } from './line'
import { splitSteps, tidyText } from './steps'

/* La recette qu'un site décrit pour les moteurs de recherche : https://schema.org/Recipe, en JSON-LD. */

type Json = null | boolean | number | string | Json[] | { [key: string]: Json }
type Node = { [key: string]: Json }

const TYPES: [RecipeType, RegExp][] = [
  ['MAIN_COURSE', /\b(plats?|main)\b/],
  ['SAUCE', /\bsauces?\b/],
  ['DRINK', /\b(boissons?|cocktails?|drinks?|smoothies?)\b/],
  ['BREAKFAST', /\b(petit[- ]dejeuner|breakfast|brunch)\b/],
  ['SNACK', /\b(gouters?|snacks?|en-cas)\b/],
  ['DESSERT', /\b(desserts?|gateaux?|patisseries?|biscuits?|cakes?|confiserie|douceurs?)\b/],
  ['SIDE_DISH', /\b(accompagnements?|side dish)\b/],
  ['STARTER', /\b(entrees?|aperitifs?|amuse|starters?|appetizers?|soupes?)\b/],
]

/** `image` : adresse de la photo du plat. */
export type Page = { draft: Draft; image?: string }

/** Rien si la page ne décrit pas de recette complète. */
export function readPage(html: string, url: string): Page | undefined {
  const blocks = html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)
  const recipes = [...blocks].flatMap(([, json = '']) => findRecipes(parseJson(json)))
  for (const recipe of recipes) {
    const draft = readRecipe(recipe, url)
    if (draft.ingredients.length > 0 && draft.steps.length > 0)
      return { draft, image: readImage(recipe.image, url) ?? readSharedImage(html, url) }
  }
  return undefined
}

function parseJson(json: string): Json {
  try {
    // Un retour à la ligne dans un texte est interdit en JSON, mais fréquent.
    return JSON.parse(json.replace(/\s+/g, ' '))
  } catch {
    return null
  }
}

const isNode = (json: Json | undefined): json is Node =>
  typeof json === 'object' && json !== null && !Array.isArray(json)
const toList = (json: Json | undefined): Json[] => (Array.isArray(json) ? json : json == null ? [] : [json])
const isA = (node: Node, type: string) => toList(node['@type']).includes(type)

/** Souvent rangée dans `@graph`, ou dans la page qui la contient. */
function findRecipes(json: Json): Node[] {
  if (Array.isArray(json)) return json.flatMap(findRecipes)
  if (!isNode(json)) return []
  return isA(json, 'Recipe') ? [json] : Object.values(json).flatMap(findRecipes)
}

function readRecipe(recipe: Node, source: string): Draft {
  const yields = toList(recipe.recipeYield).map(toText).join(' ')
  const servings = Number(/\d+/.exec(yields)?.[0])
  const total = readMinutes(recipe.totalTime)
  const nutrition = isNode(recipe.nutrition) ? toText(recipe.nutrition.calories) : ''
  // "1 250 kcal", "1,234 calories" : trois chiffres après un séparateur sont des milliers.
  const [found = ''] = /\d{1,3}(?:[\s.,]\d{3})+(?!\d)|\d+(?:[.,]\d+)?/.exec(nutrition) ?? []
  const calories = Math.round(
    Number(/^\d+[.,]\d{1,2}$/.test(found) ? found.replace(',', '.') : found.replace(/\D/g, '')),
  )
  return {
    title: tidyTitle(toText(recipe.name)),
    type: readType(readWords(recipe.recipeCategory), readWords(recipe.keywords)),
    servings: servings >= 1 && servings <= 50 ? servings : undefined,
    minutes: total || readMinutes(recipe.prepTime) + readMinutes(recipe.cookTime) || undefined,
    calories: calories > 0 && !/kj/i.test(nutrition) ? calories : undefined,
    ingredients: readIngredients(readLines(recipe.recipeIngredient ?? recipe.ingredients)),
    steps: splitSteps(readInstructions(recipe.recipeInstructions)).map((text) => ({ text })),
    source,
  }
}

/** Certains sites ajoutent ces mots pour les moteurs de recherche. */
export const tidyTitle = (title: string) => tidyText(title).replace(/ ?: la meilleure(?: recette.*)?$/i, '')

/** Certains sites rangent la liste dans un objet : { "0": ..., "1": ... } */
const readLines = (json: Json | undefined): string[] =>
  toList(json).flatMap((item) => (isNode(item) ? Object.values(item).map(toText) : toText(item)))

const readWords = (json: Json | undefined) => normalize(toList(json).map(toText).join(' '))

/** Une catégorie peut ne rien dire ("Bio et veggie") : les mots-clés distinguent au moins un dessert. */
export function readType(category: string, keywords = ''): RecipeType {
  const type = TYPES.find(([, words]) => words.test(category))?.[0]
  return type ?? (/\bdesserts?\b/.test(keywords) ? 'DESSERT' : 'MAIN_COURSE')
}

/** "Pour la pâte :" devient la précision des lignes suivantes. */
export function readIngredients(texts: string[]): Draft['ingredients'] {
  let use = ''
  return texts
    .flatMap((text) => text.split('\n'))
    .map(tidyText)
    .flatMap((line) => {
      const title =
        /^(pour (?:la |le |les |l'|un |une )?[^\d:]+)(:?)$/i.exec(line) ?? /^([^\d:]{3,40})(:)$/.exec(line)
      if (title?.[1] && (title[2] || !parseIngredient(line).quantity)) {
        use = title[1].trim().toLowerCase()
        return []
      }
      return splitLine(line).flatMap((part) => {
        const ingredient = parseIngredient(part)
        if (!/\p{L}/u.test(ingredient.name)) return []
        const { name, precision = '' } = ingredient
        const precise = use && !/\bpour /i.test(`${name} ${precision}`)
        return writeIngredient(
          precise ? { ...ingredient, precision: [precision, use].filter(Boolean).join(', ') } : ingredient,
        )
      })
    })
    .map((text) => ({ text, exact: true }))
}

/** Texte, liste de textes, d'étapes, ou de parties qui contiennent des étapes. */
function readInstructions(json: Json | undefined): string[] {
  return toList(json).flatMap((step) => {
    if (!isNode(step)) return toText(step)
    if (step.itemListElement) return readInstructions(step.itemListElement)
    return toText(step.text ?? step.name)
  })
}

/** Arrondies à 5 min. */
function readMinutes(json: Json | undefined): number {
  const [, days = 0, hours = 0, minutes = 0] =
    /^P(?:0Y)?(?:0M)?(?:0W)?(?:(\d+)D)?(?:T(?:([\d.]+)H)?(?:([\d.]+)M)?(?:[\d.]+S)?)?$/.exec(
      toText(json).trim(),
    ) ?? []
  return Math.ceil((Number(days) * 1440 + Number(hours) * 60 + Number(minutes)) / 5) * 5
}

/** Souvent la même photo en plusieurs tailles, parfois la vignette d'abord : la plus large. */
function readImage(json: Json | undefined, url: string): string | undefined {
  const [largest] = toList(json)
    .map((image) => toAddress(isNode(image) ? (image.url ?? image.contentUrl) : image, url))
    .filter((address) => address !== undefined)
    .sort((a, b) => readWidth(b) - readWidth(a))
  return largest
}

/** "plat-225x225.webp", "?resize=768,700". Sans taille dans l'adresse, c'est presque toujours l'original. */
function readWidth(address: string): number {
  const [, width] = /(?:^|\D)(\d{2,4})[x,]\d{2,4}(?!\d)/.exec(address) ?? []
  return width ? Number(width) : 10_000
}

/** Sans photo dans la recette : celle que la page montre une fois partagée. */
function readSharedImage(html: string, url: string): string | undefined {
  const [tag = ''] = /<meta[^>]+["']og:image["'][^>]*>/i.exec(html) ?? []
  return toAddress(toText(/content=(["'])(.*?)\1/i.exec(tag)?.[2]), url)
}

function toAddress(address: Json | undefined, url: string): string | undefined {
  if (typeof address !== 'string' || !address || !URL.canParse(address, url)) return undefined
  return new URL(address, url).href.replace(/^http:/, 'https:')
}

/** Balises et entités HTML s'y glissent souvent. */
function toText(json: Json | undefined): string {
  const text = typeof json === 'string' ? json : typeof json === 'number' ? String(json) : ''
  if (!/[<&]/.test(text)) return text
  const lines = text.replace(/<(br|\/p|\/li|\/div)\b[^>]*>/gi, '\n')
  return new DOMParser().parseFromString(lines, 'text/html').body.textContent ?? ''
}
