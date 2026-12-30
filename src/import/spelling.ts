import { normalize, recipes } from '../api/recipes'
import { VOCABULARY } from '../recipe/allergens'
import type { Dictionary } from './dictionary'

/* Les fautes de lecture d'une photo. Un mot du dictionnaire n'est jamais touché. */

/** Les lettres que le modèle prend l'une pour l'autre. */
const ALIKE = ['ft', 'gq', 'ce', 'vy', 'uv', 'il', 'lt', 'nu']

const findWords = (text: string) => text.toLowerCase().match(/\p{L}+/gu) ?? []

export const WORDS = new Set([
  ...recipes.flatMap(({ ingredients, steps }) => [
    ...steps.flatMap(({ text }) => findWords(text)),
    ...ingredients.flatMap(({ name }) => findWords(name)),
  ]),
  ...VOCABULARY,
])

/** "auec" et "pouuoir" : dans certaines polices, un "v" se lit "u". */
export const fixLetters = (text: string, isWord: Dictionary) =>
  text.replace(/\p{L}*u\p{L}*/giu, (word) => {
    const lower = word.toLowerCase()
    if (word.slice(1) !== lower.slice(1) || isWord(lower) || WORDS.has(lower)) return word
    const fixed = replaceEach(lower).find((other) => other !== lower && !UNSOUND.test(other) && isWord(other))
    return fixed ? (word === lower ? fixed : fixed.charAt(0).toUpperCase() + fixed.slice(1)) : word
  })

/** Un "v" français touche une voyelle ou un "r". */
const UNSOUND = /[^aeiouyàâéèêëîïôûrlnsdb]v|v[^aeiouyàâéèêëîïôûr]|v$/

/** Toutes les façons de changer des "u" en "v". */
const replaceEach = (word: string): string[] => {
  const index = word.indexOf('u')
  if (index < 0) return [word]
  const before = word.slice(0, index)
  return replaceEach(word.slice(index + 1)).flatMap((after) => [`${before}u${after}`, `${before}v${after}`])
}

/** "lamoitié", "marronà" : l'espace s'est perdu. */
function splitWord(word: string, isWord: Dictionary): string | undefined {
  const [, first = '', rest = ''] =
    /^(les?|la|des?|du|une?|et|au|en|sur|dans|pour|avec|à)(\p{L}{4,})$/u.exec(word) ?? []
  if (rest && isWord(rest)) return `${first} ${rest}`
  // "Préchauffezlefour"
  const [, verb = '', article = '', noun = ''] = /^(\p{L}{3,}ez)(les?|la)(\p{L}{3,})$/u.exec(word) ?? []
  if (noun && isWord(verb) && isWord(noun)) return `${verb} ${article} ${noun}`
  const [, start = '', last = ''] = /^(\p{L}{4,}?)(les?|la|des?|du|et|en|à)$/u.exec(word) ?? []
  return start && isWord(start) ? `${start} ${last}` : undefined
}

/** `texts` : toute la recette. Un mot écrit deux fois pareil est juste, même s'il est rare. */
export function fixSpelling(texts: string[], isWord: Dictionary): string[] {
  const words = texts.flatMap(findWords)
  const repeated = new Set(words.filter((word, index) => words.indexOf(word) < index))
  const isKnown = (word: string) =>
    isWord(word) ||
    repeated.has(word) ||
    [word, `${word}s`, word.replace(/s$/, '')].some((form) => WORDS.has(form))
  const known = [...new Set([...WORDS, ...repeated])]
  const own = [...new Set(words)].filter(isKnown)
  return texts.map((text) =>
    text.replace(/\p{L}{5,}/gu, (word) => {
      const lower = word.toLowerCase()
      if (word.slice(1) !== lower.slice(1)) return word
      // Même écrit plusieurs fois : "pour lamarinade" vient d'un titre, repris à chaque ingrédient.
      const split = !isWord(lower) && !WORDS.has(lower) && splitWord(lower, isWord)
      if (split) return word.charAt(0) + split.slice(1)
      if (word !== lower || isKnown(word)) return word
      const near = new Set([
        ...known.filter((other) => isMisread(word, other)),
        ...own.filter((other) => isIncomplete(word, other)),
        // "chimiqu", coupé par des pointillés.
        ...known.filter((other) => other === `${word}e`),
      ])
      // Entre deux mots possibles, on ne choisit pas.
      const [fixed = word] = near
      return near.size === 1 ? fixed : word
    }),
  )
}

/** Un accent, ou une lettre prise pour une autre. */
function isMisread(word: string, known: string): boolean {
  if (word.length !== known.length) return false
  if (normalize(word) === normalize(known)) return true
  const wrong = [...word].map((letter, index) => letter + known[index]).filter(([a, b]) => a !== b)
  const [[read = '', real = ''] = ''] = wrong
  return wrong.length === 1 && ALIKE.some((pair) => pair.includes(read) && pair.includes(real))
}

/** Une lettre perdue, dans un mot écrit ailleurs dans la recette. Pas à la fin : "coupés" et "coupées" sont justes. */
function isIncomplete(word: string, known: string): boolean {
  if (known.length - word.length !== 1) return false
  const index = [...known].findIndex((letter, index) => letter !== word[index])
  return index > 0 && index < known.length - 2 && known.slice(index + 1) === word.slice(index)
}
