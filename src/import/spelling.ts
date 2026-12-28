import { recipes } from '../api/recipes'
import { VOCABULARY } from '../recipe/allergens'

/* Les fautes de lecture d'une photo : un mot inconnu, à une lettre d'un mot connu. */

/** Les lettres que le modèle prend l'une pour l'autre. */
const ALIKE = ['ft', 'gq', 'ce', 'vy', 'uv', 'il', 'lt', 'nu']

const findWords = (text: string) => text.toLowerCase().match(/\p{L}+/gu) ?? []

const WORDS = new Set([
  ...recipes.flatMap(({ ingredients, steps }) => [
    ...steps.flatMap(({ text }) => findWords(text)),
    ...ingredients.flatMap(({ name }) => findWords(name)),
  ]),
  ...VOCABULARY,
])

/** `texts` : toute la recette. Un mot écrit deux fois pareil est juste, même s'il est rare. */
export function fixSpelling(texts: string[]): string[] {
  const words = texts.flatMap(findWords)
  const repeated = new Set(words.filter((word, index) => words.indexOf(word) < index))
  const isKnown = (word: string) =>
    repeated.has(word) || [word, `${word}s`, word.replace(/s$/, '')].some((form) => WORDS.has(form))
  const known = [...new Set([...WORDS, ...repeated])]
  const own = [...new Set(words)].filter(isKnown)
  return texts.map((text) =>
    text.replace(/\p{L}{5,}/gu, (word) => {
      if (/\p{Lu}/u.test(word) || isKnown(word)) return word
      const near = [
        ...known.filter((other) => isMisread(word, other)),
        ...own.filter((other) => isIncomplete(word, other)),
      ]
      // Entre deux mots possibles, on ne choisit pas.
      return near.length === 1 ? (near[0] ?? word) : word
    }),
  )
}

/** Une lettre prise pour une autre. */
function isMisread(word: string, known: string): boolean {
  if (word.length !== known.length) return false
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
