import { normalize } from '../api/recipes'
import type { Ingredient } from '../api/types'
import { type Answers, readContents, VOCABULARY } from '../recipe/allergens'
import { parseIngredient, writeIngredient } from './ingredient'

/* Ligne d'ingrédient en cours de saisie ou de relecture : ce qui empêche de l'enregistrer, ce qu'on propose. */

const isKnown = (ingredient: Ingredient, answers?: Answers) => !!readContents(ingredient, answers)

/** "sel, poivre" : deux ingrédients, si chacun est un produit connu. "beurre, fondu" n'en est qu'un. */
export function splitLine(line: string, answers?: Answers): string[] {
  const parts = line
    .replace(/^(sel) (?=poivre)/i, '$1, ')
    .split(/, | et | & /i)
    .map((part) => part.trim())
  // "épices (sel, poivre)" : la parenthèse précise un seul produit.
  // De même pour "herbes, au choix : persil".
  return !/[\d(]|, .* ?:/.test(line) && parts.every((part) => isKnown(parseIngredient(part), answers))
    ? parts
    : [line]
}

/** `MISSING` : une quantité seule. `UNKNOWN` : l'application ne sait pas ce que contient le produit. */
export function findError(line: string, answers?: Answers): 'MISSING' | 'UNKNOWN' | undefined {
  const ingredient = parseIngredient(line)
  if (!/\p{L}/u.test(ingredient.name)) return 'MISSING'
  return isKnown(ingredient, answers) ? undefined : 'UNKNOWN'
}

/** Se lit comme un ingrédient : un produit connu, ou une quantité et son unité. */
export function isUnderstood(text: string): boolean {
  const ingredient = parseIngredient(text)
  if (ingredient.name.length > 60 || !/\p{L}/u.test(ingredient.name)) return false
  const { quantity } = ingredient
  return isKnown(ingredient) || (!!quantity && quantity.unit !== 'PIECE')
}

export type Suggestion = { label: string; lines: string[] }

/** Un doute, qui ne bloque rien : chaque proposition se prend d'un geste. */
export function suggest(line: string, answers?: Answers): Suggestion[] {
  const ingredient = parseIngredient(line)
  const { name, quantity } = ingredient
  const several = splitSum(line)
  if (several.length > 1) return [{ label: 'En faire deux lignes ?', lines: several }]
  if (!name) return []
  if (!quantity && /^œuf$/i.test(name)) return [{ label: '1 œuf ?', lines: ['1 œuf'] }]

  const [, spoon, product = ''] = /^(cuill\p{L}*\.?|c\.) (?:de |d')?(.+)/iu.exec(name) ?? []
  if (quantity && spoon)
    return (['TABLESPOON', 'TEASPOON'] as const).map((unit) => ({
      label: unit === 'TABLESPOON' ? 'à soupe ?' : 'à café ?',
      lines: [writeIngredient({ ...ingredient, name: product, quantity: { ...quantity, unit } })],
    }))

  if (quantity?.unit === 'PIECE') {
    // "50 garmmes de beurre"
    const [unit = '', ...rest] = name.split(' ')
    const spelled = findClosest(unit, UNIT_WORDS, 1)
    if (spelled && !isWord(unit)) {
      const fixed = writeIngredient(
        parseIngredient(writeIngredient({ ...ingredient, name: [spelled, ...rest].join(' ') })),
      )
      return [{ label: `${fixed} ?`, lines: [fixed] }]
    }
    const misread = String(quantity.value)
    // "1/2 courgette" sans sa barre : douze seraient au pluriel.
    if (/^(?:1[2-4]|23|34)$/.test(misread) && /^\p{L}+[^\P{L}sxz](?!\p{L})/iu.test(name)) {
      const line = writeIngredient(parseIngredient(`${misread.replace(/^./, '$&/')} ${name}`))
      return [{ label: `${line} ?`, lines: [line] }]
    }
    // Une lettre lue comme un chiffre : "21 de lait" pour 2 l, "20 œufs" pour 2.
    if (/^[1-9][01]$/.test(misread) && quantity.value >= 20) {
      const value = Number(misread.charAt(0))
      const fixed =
        misread.endsWith('1') && LIQUID.test(name)
          ? { value: value * 1000, unit: 'MILLILITER' as const }
          : /^œufs/.test(name) && { value, unit: 'PIECE' as const }
      if (fixed) {
        const line = writeIngredient({ ...ingredient, quantity: fixed })
        return [{ label: `${line} ?`, lines: [line] }]
      }
    }
    if (quantity.value >= 20 && isKnown(ingredient, answers)) {
      const grams = { ...quantity, unit: 'GRAM' as const }
      return [
        { label: `${quantity.value} g ?`, lines: [writeIngredient({ ...ingredient, quantity: grams })] },
      ]
    }
  }

  if (isKnown(ingredient, answers)) return []
  // Un seul mot corrigé, celui qui rend le produit reconnaissable.
  const fixed = [...name.matchAll(/\p{L}{4,}/gu)]
    .map(([word]) => name.replace(word, findClosest(word) ?? word))
    .find((candidate) => candidate !== name && isKnown({ name: candidate }))
  return fixed ? [{ label: `${fixed} ?`, lines: [writeIngredient({ ...ingredient, name: fixed })] }] : []
}

/** "210 g de beurre + 10 g pour le moule" : le produit peut n'être écrit qu'une fois. */
export function splitSum(line: string): string[] {
  const parts = line.split(/ \+ (?=\d)(?![^(]*\))/).map(parseIngredient)
  const product = parts.find(({ name }) => name && !name.startsWith('pour '))?.name ?? ''
  return parts.map((part) => {
    if (!part.name) return writeIngredient({ ...part, name: product })
    if (part.name.startsWith('pour '))
      return writeIngredient({ ...part, name: product, precision: part.name })
    return writeIngredient(part)
  })
}

const LIQUID = /^(?:eau|lait|bouillon|vin|cidre|bière|jus|crème|huile)(?!\p{L})/iu

const UNIT_WORDS = ['gramme', 'cuillère', 'litre', 'gousse', 'tranche', 'pincée', 'sachet']

/** Sans accents ni pluriel. */
const simplify = (word: string) => normalize(word).replace(/[sx]$/, '')
const WORDS = new Set(VOCABULARY.map(simplify))
const isWord = (word: string) => WORDS.has(simplify(word))

/** Deux fautes au plus, une seule dans un mot court. Un pluriel le reste. */
function findClosest(
  word: string,
  candidates = VOCABULARY,
  most = word.length < 6 ? 1 : 2,
): string | undefined {
  const [closest, errors] = candidates
    .map((candidate): [string, number] => [candidate, countErrors(simplify(word), simplify(candidate))])
    .reduce((best, other) => (other[1] < best[1] ? other : best))
  if (errors > most || simplify(word) === simplify(closest)) return undefined
  return /s$/.test(word) && !/[sxz]$/.test(closest) ? `${closest}s` : closest
}

/** Lettres à ajouter, retirer, changer, ou deux voisines à échanger (distance de Damerau-Levenshtein). */
export function countErrors(from: string, to: string): number {
  const rows = [Array.from({ length: to.length + 1 }, (_, column) => column)]
  const at = (row: number, column: number) => rows[row]?.[column] ?? Number.POSITIVE_INFINITY
  for (let row = 1; row <= from.length; row++) {
    rows.push([row])
    for (let column = 1; column <= to.length; column++) {
      const same = from[row - 1] === to[column - 1]
      const swapped = from[row - 1] === to[column - 2] && from[row - 2] === to[column - 1]
      rows[row]?.push(
        Math.min(
          at(row - 1, column) + 1,
          at(row, column - 1) + 1,
          at(row - 1, column - 1) + (same ? 0 : 1),
          swapped ? at(row - 2, column - 2) + 1 : Number.POSITIVE_INFINITY,
        ),
      )
    }
  }
  return at(from.length, to.length)
}
