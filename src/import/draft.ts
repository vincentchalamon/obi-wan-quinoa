import type { MyRecipe } from '../api/mine'
import type { PhotoCredit, RecipeType } from '../api/types'
import type { Answers } from '../recipe/allergens'
import { parseDuration, toIso } from '../recipe/duration'
import type { Heard } from './heard'
import { parseIngredient, writeIngredient } from './ingredient'
import { findError, splitLine } from './line'
import type { Excerpt } from './scan'
import { readStep, tidyText } from './steps'

/** Recette lue, pas encore enregistrée. Les textes restent libres jusqu'à l'enregistrement. */
export type Draft = {
  title: string
  type: RecipeType
  /** Absentes : la page ne le dit pas. */
  servings?: number
  minutes?: number
  /** En minutes, dans `minutes`. */
  cooking?: number
  pause?: number
  calories?: number
  ingredients: DraftLine[]
  steps: DraftStep[]
  tips?: string
  source?: string
  photo?: Blob
  /** Photo trouvée sur Internet. */
  credit?: PhotoCredit
  /** Document ou dictée : ce que la lecture n'a pas su ranger. */
  ignored?: string[]
  /** La voix n'est pas gardée : perdre ce brouillon oblige à tout redire. */
  isDictated?: boolean
  /** Photo : une partie seulement a été lue. */
  isPartial?: boolean
  /** Photos : les pages, à l'endroit, pour comparer. `ratio` : leur hauteur pour une largeur de 1. */
  scans?: { image: Blob; ratio: number }[]
}

/**
 * `BROKEN` : pas un PDF, ou protégé. `NO_TEXT` : un PDF d'images. `UNREADABLE` : aucune recette reconnue. `CRASHED` : la
 * lecture elle-même. `BLURRED` : une photo bougée. `HANDWRITTEN` : écrite à la main. `MIXED` : un PDF avec d'autres fichiers.
 */
export type ReadingFailure =
  'BROKEN' | 'NO_TEXT' | 'UNREADABLE' | 'UNREADABLE_PHOTO' | 'BLURRED' | 'HANDWRITTEN' | 'CRASHED' | 'MIXED'

/** `from` : sa place dans la recette modifiée. Une recette en cours suit ses étapes. */
export type DraftStep = { text: string; from?: number; excerpt?: Excerpt; heard?: Heard }

/**
 * `exact` : texte du site, jamais retouché. Un produit inconnu n'y est qu'un doute, pas une faute de frappe.
 * `excerpt` : où la photo le dit. `heard` : où la dictée le dit. `isUnsaid` : cité par une étape, jamais dit avant.
 */
export type DraftLine = {
  text: string
  exact: boolean
  excerpt?: Excerpt
  heard?: Heard
  isUnsaid?: boolean
}

export const DEFAULT_SERVINGS = 4

export function toMyRecipe(draft: Draft, id: string): MyRecipe {
  const { title, type, servings = DEFAULT_SERVINGS, minutes, calories, tips, source, photo, credit } = draft
  // Sans durée, la fiche n'en dit rien.
  const { cooking = 0, pause = 0 } = minutes ? draft : {}
  return {
    id,
    title: title.trim(),
    type,
    servings,
    calories,
    // Trop courte pour ce qu'elle contient : c'est elle qui se trompe.
    duration: minutes ? toIso(Math.max(minutes, cooking + pause) * 60) : undefined,
    cookingDuration: cooking ? toIso(cooking * 60) : undefined,
    pauseDuration: pause ? toIso(pause * 60) : undefined,
    ingredients: draft.ingredients.flatMap(({ text }) => splitLine(text).map(parseIngredient)),
    steps: draft.steps.filter(({ text }) => text.trim()).map(({ text }) => readStep(text)),
    tips: tips && tidyTips(tips),
    source,
    photo,
    credit,
  }
}

/** Un paragraphe par ligne, sans ligne vide. */
const tidyTips = (tips: string) => tips.split('\n').map(tidyText).filter(Boolean).join('\n') || undefined

/** L'inverse de `toMyRecipe`. Les textes ont déjà été acceptés : aucun ne bloque tant qu'il ne change pas. */
export function toDraft({
  duration,
  cookingDuration,
  pauseDuration,
  ingredients,
  steps,
  ...recipe
}: MyRecipe): Draft {
  const toMinutes = (iso?: string) => (iso ? parseDuration(iso) / 60 : undefined)
  return {
    ...recipe,
    minutes: toMinutes(duration),
    cooking: toMinutes(cookingDuration),
    pause: toMinutes(pauseDuration),
    ingredients: ingredients.map((ingredient) => ({ text: writeIngredient(ingredient), exact: true })),
    steps: steps.map(({ text }, from) => ({ text, from })),
  }
}

/**
 * Ce qui empêche d'enregistrer, dans l'ordre de l'écran. Un numéro : la ligne d'ingrédient en erreur. `lost` : l'étape
 * dictée qui n'a pas été comprise.
 */
export function findProblem(
  { title, ingredients, steps }: Draft,
  answers?: Answers,
): 'TITLE' | 'INGREDIENTS' | 'STEPS' | number | { lost: number } | undefined {
  if (!title.trim()) return 'TITLE'
  if (ingredients.length === 0) return 'INGREDIENTS'
  const wrong = ingredients.findIndex(({ text, exact }) => !exact && findError(text, answers))
  if (wrong >= 0) return wrong
  const lost = steps.findIndex(({ text, heard }) => heard && !text.trim())
  if (lost >= 0) return { lost }
  return steps.length === 0 ? 'STEPS' : undefined
}

/** Contient un chiffre : aucun conflit possible avec le catalogue. */
export function createId(title: string, now: number): string {
  const words =
    title
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .match(/[a-z0-9]+/g) ?? []
  return [...words.slice(0, 6), now].join('-')
}
