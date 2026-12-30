import type { SavedRecipe } from '../api/mine'
import { normalize } from '../api/text'
import { ALLERGENS, type Ingredient, type PhotoCredit, RECIPE_TYPES, type Step, UNITS } from '../api/types'
import { isFree } from '../import/commons'
import type { Answers, Content } from '../recipe/allergens'
import type { UnitSystem } from '../recipe/quantity'
import type { Engine, Theme } from '../settings/settings'
import { unzip, zip } from './zip'

/*
 * La sauvegarde est un zip : `sauvegarde.json`, et les photos à côté. Une sauvegarde faite un jour doit toujours se
 * relire : changer sa forme, c'est augmenter `FORMAT` et savoir relire l'ancienne. 2 : `tips`, `cookingDuration`, `pauseDuration`.
 * 3 : `credit`.
 */

const FORMAT = 3
const CONTENT = 'sauvegarde.json'

export type Backup = {
  /** En millisecondes. */
  createdAt: number
  recipes: SavedRecipe[]
  /** Ce que l'utilisateur a dit des produits inconnus de ces recettes : sans cela, elles seraient à vérifier. */
  answers: Answers
  /** Identifiants, ceux du catalogue compris. */
  favorites: string[]
  units: UnitSystem
  theme: Theme
  engine: Engine
}

/** `NOT_BACKUP` : un autre fichier. `DAMAGED` : incomplet, ou modifié. `TOO_RECENT` : écrit par une version suivante. */
export type BackupFailure = 'NOT_BACKUP' | 'DAMAGED' | 'TOO_RECENT'

/** "obi-wan-quinoa-2026-12-29.zip", à la date du téléphone. */
export function nameBackup(date: Date): string {
  const parts = [date.getFullYear(), date.getMonth() + 1, date.getDate()]
  return `obi-wan-quinoa-${parts.map((part) => String(part).padStart(2, '0')).join('-')}.zip`
}

export function writeBackup({ recipes, answers, ...backup }: Backup): Promise<Blob> {
  const names = new Set(recipes.flatMap(({ ingredients }) => ingredients.map(({ name }) => normalize(name))))
  const files = new Map<string, Blob>()
  const content = {
    format: FORMAT,
    ...backup,
    answers: Object.fromEntries(Object.entries(answers).filter(([name]) => names.has(name))),
    recipes: recipes.map(({ photo, ...recipe }) => {
      if (!photo) return recipe
      const path = `photos/${recipe.id}.${photo.type.split('/')[1] ?? 'webp'}`
      files.set(path, photo)
      return { ...recipe, photo: path }
    }),
  }
  return zip(new Map([[CONTENT, new Blob([JSON.stringify(content, null, 2)])], ...files]))
}

/** Tout est contrôlé avant de répondre : le fichier a pu être modifié, ou venir de quelqu'un d'autre. */
export async function readBackup(file: Blob): Promise<Backup | { failure: BackupFailure }> {
  let files: Map<string, Blob>
  try {
    files = await unzip(file)
  } catch (error) {
    console.error(error)
    const start = new Uint8Array(await file.slice(0, 2).arrayBuffer())
    // "PK" : un zip, mais incomplet ou refait par un autre logiciel.
    return { failure: start[0] === 0x50 && start[1] === 0x4b ? 'DAMAGED' : 'NOT_BACKUP' }
  }
  const text = await files.get(CONTENT)?.text()
  if (text === undefined) return { failure: 'NOT_BACKUP' }
  try {
    const content = JSON.parse(text)
    if (check(content.format, isPositive) > FORMAT) return { failure: 'TOO_RECENT' }
    return {
      createdAt: check(content.createdAt, isPositive),
      recipes: await Promise.all(checkList(content.recipes).map((recipe) => readRecipe(recipe, files))),
      answers: Object.fromEntries(
        Object.entries(check(content.answers, isObject)).map(([name, contents]) => [
          name,
          checkList(contents).map((value) => check(value, isContent)),
        ]),
      ),
      favorites: checkList(content.favorites).map((id) => check(id, isText)),
      units: check(content.units, isOneOf<UnitSystem>('metric', 'us')),
      theme: check(content.theme, isOneOf<Theme>('system', 'light', 'dark')),
      engine: check(content.engine, isOneOf<Engine>('google', 'duckduckgo')),
    }
  } catch (error) {
    console.error(error)
    return { failure: 'DAMAGED' }
  }
}

/** Seuls les champs connus sont gardés. */
async function readRecipe(value: unknown, files: Map<string, Blob>): Promise<SavedRecipe> {
  const recipe = check(value, isObject)
  return {
    id: check(recipe.id, isText),
    title: check(recipe.title, isText),
    type: check(recipe.type, isOneOf(...RECIPE_TYPES)),
    servings: check(recipe.servings, isPositive),
    calories: checkOptional(recipe.calories, isPositive),
    duration: checkOptional(recipe.duration, isDuration),
    cookingDuration: checkOptional(recipe.cookingDuration, isDuration),
    pauseDuration: checkOptional(recipe.pauseDuration, isDuration),
    ingredients: checkList(recipe.ingredients).map(readIngredient),
    steps: checkList(recipe.steps).map(readStep),
    tips: checkOptional(recipe.tips, isText),
    source: checkOptional(recipe.source, isLink),
    addedAt: check(recipe.addedAt, isPositive),
    photo: recipe.photo === undefined ? undefined : await readPhoto(files.get(check(recipe.photo, isText))),
    credit: recipe.credit === undefined ? undefined : readCredit(recipe.credit),
  }
}

function readCredit(value: unknown): PhotoCredit {
  const { author, license, source } = check(value, isObject)
  return {
    author: checkOptional(author, isText),
    license: check(license, isLicense),
    source: check(source, isLink),
  }
}

function readIngredient(value: unknown): Ingredient {
  const { name, precision, quantity } = check(value, isObject)
  const ingredient: Ingredient = { name: check(name, isText) }
  if (precision !== undefined) ingredient.precision = check(precision, isText)
  if (quantity !== undefined) {
    const { value, unit } = check(quantity, isObject)
    ingredient.quantity = { value: check(value, isPositive), unit: check(unit, isOneOf(...UNITS)) }
  }
  return ingredient
}

function readStep(value: unknown): Step {
  const { text, duration } = check(value, isObject)
  const step: Step = { text: check(text, isText) }
  if (duration !== undefined) step.duration = check(duration, isDuration)
  return step
}

/** Les premiers octets disent ce qu'est une image. L'ouvrir serait bien plus long. */
async function readPhoto(file: Blob | undefined): Promise<Blob> {
  if (!file) throw new Error('Photo absente')
  const start = new TextDecoder('latin1').decode(await file.slice(0, 12).arrayBuffer())
  const type = /^RIFF.{4}WEBP/s.test(start)
    ? 'image/webp'
    : start.startsWith('\u00ff\u00d8\u00ff')
      ? 'image/jpeg'
      : start.startsWith('\u0089PNG')
        ? 'image/png'
        : undefined
  if (!type) throw new Error('Pas une photo')
  // Une copie : le fichier choisi peut disparaître avant l'enregistrement.
  return new Blob([await file.arrayBuffer()], { type })
}

function check<T>(value: unknown, isValid: (value: unknown) => value is T): T {
  if (!isValid(value)) throw new Error(`Valeur refusée : ${JSON.stringify(value)?.slice(0, 80)}`)
  return value
}

const checkOptional = <T>(value: unknown, isValid: (value: unknown) => value is T): T | undefined =>
  value === undefined ? undefined : check(value, isValid)

const checkList = (value: unknown): unknown[] =>
  check(value, Array.isArray as (value: unknown) => value is unknown[])

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''
const isPositive = (value: unknown): value is number => Number.isFinite(value) && (value as number) > 0
const isDuration = (value: unknown): value is string =>
  isText(value) && /^PT(?=\d)(\d+H)?(\d+M)?(\d+S)?$/.test(value)
const isLink = (value: unknown): value is string =>
  isText(value) && /^https:/.test(value) && URL.canParse(value)
const isLicense = (value: unknown): value is string => isText(value) && isFree(value)
const isOneOf =
  <T extends string>(...values: T[]) =>
  (value: unknown): value is T =>
    values.includes(value as T)
const isContent = isOneOf<Content>(...ALLERGENS, 'MEAT', 'HONEY')

export type Plan = {
  missing: SavedRecipe[]
  /** Déjà sur le téléphone, telles quelles ou modifiées depuis. */
  known: number
  /** Titres ajoutés alors qu'une autre recette le porte : dans le doute, les deux sont gardées. */
  homonyms: string[]
  /** Absents du téléphone, avec l'identifiant que leur recette y a. */
  favorites: string[]
}

/** Restaurer ajoute ce qui manque, sans rien remplacer ni effacer. */
export function planRestore(
  backup: Pick<Backup, 'recipes' | 'favorites'>,
  present: SavedRecipe[],
  favorites: string[],
  isInCatalog: (id: string) => boolean,
): Plan {
  /** Identifiant dans la sauvegarde, puis sur le téléphone. */
  const ids = new Map<string, string>()
  const missing: SavedRecipe[] = []
  for (const recipe of backup.recipes) {
    const same = present.find((other) => isSame(recipe, other))
    ids.set(recipe.id, same?.id ?? recipe.id)
    if (!same) missing.push(recipe)
  }
  const titles = new Set(present.map(({ title }) => normalize(title)))
  return {
    missing,
    known: backup.recipes.length - missing.length,
    homonyms: missing.map(({ title }) => title).filter((title) => titles.has(normalize(title))),
    favorites: [
      ...new Set(backup.favorites.flatMap((id) => ids.get(id) ?? (isInCatalog(id) ? id : []))),
    ].filter((id) => !favorites.includes(id)),
  }
}

/** Supprimée puis importée à nouveau, une recette change d'identifiant. */
function isSame(recipe: SavedRecipe, other: SavedRecipe): boolean {
  return (
    recipe.id === other.id ||
    (recipe.source !== undefined && recipe.source === other.source) ||
    describe(recipe) === describe(other)
  )
}

const describe = ({ title, ingredients }: SavedRecipe) =>
  normalize(
    JSON.stringify([
      title,
      ingredients.map(({ name, precision, quantity }) => [name, precision, quantity?.value, quantity?.unit]),
    ]),
  )
