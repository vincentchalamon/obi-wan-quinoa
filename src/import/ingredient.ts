import type { Ingredient, Quantity, Unit } from '../api/types'
import { formatQuantity } from '../recipe/quantity'

/*
 * Un ingrédient écrit librement, "50g beurre" ou "3 càs d'huile", vers sa forme dans une recette. Rien ne se perd :
 * ce qui n'est pas compris reste dans le nom.
 */

const SPOON = String.raw`(?:cuill?(?:ere?e?s?|\.)?|c\.?)`

/** Lues dans une copie sans accents ni majuscules. Le facteur ramène à l'unité des recettes. */
const UNITS: [RegExp, Unit, number][] = (
  [
    ['kg|kilos?|kilogrammes?|kilograms?', 'GRAM', 1000],
    ['mg', 'GRAM', 0.001],
    ['g|grs?|grammes?|grams?', 'GRAM', 1],
    ['oz|onces?|ounces?', 'GRAM', 28.35],
    ['lbs?|pounds?', 'GRAM', 453.6],
    ['livres?', 'GRAM', 500],
    ['ml|millilitres?|milliliters?', 'MILLILITER', 1],
    ['cl|centilitres?', 'MILLILITER', 10],
    ['dl|decilitres?', 'MILLILITER', 100],
    ['l|litres?|liters?', 'MILLILITER', 1000],
    ['tasses?|cups?', 'MILLILITER', 236.6],
    [
      `${SPOON}(?: rases?| bombees?)?\\s*(?:a\\.?\\s*)?soupe|${SPOON}\\s*a\\.?\\s*s\\.?|ca?s|c\\.s\\.?|tbsps?|tablespoons?`,
      'TABLESPOON',
      1,
    ],
    [
      `${SPOON}(?: rases?| bombees?)?\\s*(?:a\\.?\\s*)?(?:cafe|the)|${SPOON}\\s*a\\.?\\s*c\\.?|ca?c|c\\.c\\.?|tsps?|teaspoons?`,
      'TEASPOON',
      1,
    ],
    ['pincees?|pinch(?:es)?', 'PINCH', 1],
    ['gousses?(?! de vanille)|cloves?', 'CLOVE', 1],
    ['brins?|sprigs?', 'SPRIG', 1],
    ['branches?', 'BRANCH', 1],
    ['feuilles?', 'LEAF', 1],
    ['tranches?|slices?', 'SLICE', 1],
    ['(?:botte|bouquet)s?(?! garni)|bunch(?:es)?', 'BUNCH', 1],
    ['sachets?', 'SACHET', 1],
    ['pots?', 'JAR', 1],
    ['pieces?|unites?', 'PIECE', 1],
  ] satisfies [string, Unit, number][]
).map(([pattern, unit, factor]) => [new RegExp(`^(?:${pattern})(?![a-zœ\\d])\\.?`), unit, factor])

const NUMBERS: Record<string, number> = {
  demi: 0.5,
  un: 1,
  deux: 2,
  trois: 3,
  quatre: 4,
  cinq: 5,
  six: 6,
  sept: 7,
  huit: 8,
  neuf: 9,
  dix: 10,
  dizaine: 10,
  douze: 12,
  douzaine: 12,
}
const FRACTIONS: Record<string, string> = {
  '½': '1/2',
  '⅓': '1/3',
  '⅔': '2/3',
  '¼': '1/4',
  '¾': '3/4',
  '⅛': '1/8',
}

const NUMBER = String.raw`(?:\d{1,3}(?: \d{3})+(?!\d)|\d+(?:[.,]\d+)?)`
const ABOUT = /^(?:environ|env\.?|approx\.?|[~≈±])\s*/
const SIZE = /^(?:petite?|grosse?|gros|grande?|bonne?|belle|beau|beaux)s?\s+(?=[a-zœ])/
const FILLING = /^(?:ras(?! el)e?|bombee?|pleine?|genereu(?:x|se))s?(?![a-zœ])\s*/
const LINK = /^(?:de la |de l'|de |d'|du |des |of )/

/** Sans accents ni majuscules, mais de la même longueur : une position trouvée ici vaut dans le texte. */
function simplify(text: string): string {
  return text.replace(/./gsu, (character) => {
    const simple = character.normalize('NFD').charAt(0).toLowerCase()
    return simple.length === character.length ? simple : character
  })
}

function clean(line: string): string {
  const text = line
    .normalize('NFC')
    .replace(/[’‘´]/g, "'")
    .replace(/\u00ad/g, '')
    .replace(/[½⅓⅔¼¾⅛]/g, (character) => ` ${FRACTIONS[character]}`)
    .replace(/\s+/g, ' ')
    // Une longueur n'est pas un nombre de pièces.
    .replace(/^(\d+(?:[.,]\d+)? cm) (?:de |d')(.+)/i, '1 $2, morceau de $1')
    .replace(/^[\s\-•*–·●]+|[\s.;,]+$/g, '')
  // "3 œuf(s)" : au pluriel à partir de deux.
  const isPlural = (readNumber(simplify(text))?.value ?? 0) >= 2
  return text.replace(/\((s|x|es)\)/g, isPlural ? '$1' : '')
}

/** Le nombre au début du texte, et sa longueur. */
function readNumber(text: string): { value: number; length: number } | undefined {
  const fraction = /^(?:(\d+) (?:et )?)?(\d+) ?\/ ?(\d+)(?!\d)/.exec(text)
  if (fraction) {
    const [found, whole = 0, top, bottom] = fraction
    // "15/20 olives" est un intervalle.
    if (Number(top) < Number(bottom) && Number(bottom) <= 8)
      return { value: Number(whole) + Number(top) / Number(bottom), length: found.length }
  }
  const digits = new RegExp(`^(${NUMBER})( et demie?(?![a-zœ]))?`).exec(text)
  if (digits) {
    const [found, number = '', half] = digits
    const value = Number(number.replace(/ /g, '').replace(',', '.'))
    return { value: value + (half ? 0.5 : 0), length: found.length }
  }
  const word = new RegExp(`^(?:une? )?(${Object.keys(NUMBERS).join('|')}|une|demie)(?![a-zœ])[ -]*`).exec(
    text,
  )
  if (!word) return undefined
  const [found, name = ''] = word
  const half = name.startsWith('un') && /^et demie? /.exec(text.slice(found.length))
  return {
    value: (NUMBERS[name] ?? NUMBERS[name.slice(0, -1)] ?? 1) + (half ? 0.5 : 0),
    length: found.length + (half ? half[0].length : 0),
  }
}

type Start = { quantity?: Quantity; rest: string; notes: string[] }

/** "3 grosses c. à soupe rases d'huile" : la quantité, le reste, et ce qui la nuance. */
function readQuantity(text: string): Start | undefined {
  const some = /^un (petit )?peu (?=d)/i.exec(text)?.[0]
  if (some) return { rest: text.slice(some.length), notes: ['un peu'] }
  const start = ABOUT.exec(simplify(text))?.[0].length ?? 0
  const number = readNumber(simplify(text.slice(start)))
  if (!number?.value) return undefined
  let { value } = number
  // "3 à 4 tomates" : la première valeur. "2 x 125 g" : le produit des deux.
  const afterNumber = text.slice(start + number.length)
  const range = new RegExp(`^ ?(?:a|-|–|ou|/) ?${NUMBER}(?= |[a-zœ]|$)`).exec(simplify(afterNumber))
  let rest = afterNumber.slice(range?.[0].length ?? 0).trimStart()
  const times = new RegExp(`^(?:x|×|\\*) ?(${NUMBER})(?= ?(?:k?g|[mcd]?l)(?![a-zœ]))`).exec(simplify(rest))
  if (times) {
    value *= readNumber(times[1] ?? '')?.value ?? 1
    rest = rest.slice(times[0].length).trimStart()
  }
  const size = SIZE.exec(simplify(rest))?.[0] ?? ''
  const afterSize = rest.slice(size.length).replace(/^de (?=c)/, '')
  const plain = simplify(afterSize)
  for (const [pattern, unit, factor] of UNITS) {
    const found = pattern.exec(plain)?.[0]
    if (found === undefined) continue
    let afterUnit = afterSize.slice(found.length).trimStart()
    // "1 cuillère à café et demie"
    const half = /^et demie? /.exec(simplify(afterUnit))?.[0]
    if (half) {
      value += 0.5
      afterUnit = afterUnit.slice(half.length)
    }
    const filling = FILLING.exec(simplify(afterUnit))?.[0] ?? ''
    return {
      quantity: { value: Number((value * factor).toFixed(3)), unit },
      rest: afterUnit.slice(filling.length),
      notes: [rest.slice(0, size.length), afterUnit.slice(0, filling.length)].flatMap(
        (note) => note.trim() || [],
      ),
    }
  }
  return { quantity: { value: Number(value.toFixed(3)), unit: 'PIECE' }, rest, notes: [] }
}

/** "Beurre : 10 g", "beurre (15 g)", "tomates x2". Sans unité, seuls ":" et "x" annoncent une quantité. */
function readEnd(text: string): Start | undefined {
  const times = /^(.*\p{L})(?: [x×] ?|×)(\d+)$/iu.exec(text)
  if (times?.[1]) return { quantity: { value: Number(times[2]), unit: 'PIECE' }, rest: times[1], notes: [] }
  const end = /^(.*?\p{L}.*?) ?([:,(=–-]| ) ?((?:environ |env\.? |[≈~] ?)?\d[^()]*?)\)?$/iu.exec(text)
  const [, name = '', separator, amount = ''] = end ?? []
  const found = end && readQuantity(amount)
  if (!found || found.rest || (found.quantity?.unit === 'PIECE' && separator !== ':')) return undefined
  return { ...found, rest: name }
}

export function parseIngredient(line: string): Ingredient {
  const text = clean(line)
  const start: Start = readQuantity(text) ?? readEnd(text) ?? { rest: text, notes: [] }
  const { quantity, rest, notes } = start
  // "1 c. à soupe (15 g) de beurre"
  const aside = /^\(([^()]*)\) ?(?=.)/.exec(rest)
  if (aside?.[1]) notes.unshift(aside[1])
  let name = rest.slice(aside?.[0].length ?? 0)
  name = name.slice(LINK.exec(simplify(name))?.[0].length ?? 0)
  const comma = /, ?(?!\d)(?![^(]*\))/.exec(name)
  const parenthesis = / ?\(((?:[^()]|\([^()]*\))*)\)$/.exec(name)
  const end = comma && !(parenthesis && parenthesis.index < comma.index) ? comma : parenthesis
  if (end && end.index > 0) {
    notes.push(end === comma ? name.slice(end.index + end[0].length) : (end[1] ?? ''))
    name = name.slice(0, end.index)
  }
  const precision = notes
    .map((note) => note.replace(/^\s+|[\s.]+$/g, ''))
    .filter(Boolean)
    .join(', ')
  return {
    // Une majuscule de début de ligne, mais pas un sigle.
    name: name.trim().replace(/^\p{Lu}(?!\p{Lu})/u, (letter) => letter.toLowerCase()),
    ...(precision && { precision }),
    ...(quantity && { quantity }),
  }
}

/** Le texte à corriger. Relu, il donne exactement le même ingrédient. */
export function writeIngredient({ name, precision, quantity }: Ingredient): string {
  const text = precision ? `${name}, ${precision}` : name
  if (!quantity) return text
  const { unit, value } = quantity
  const isLarge = (unit === 'GRAM' || unit === 'MILLILITER') && value >= 1000
  // Le nom de l'unité vient de la fiche, mais pas la valeur : elle l'arrondit.
  const sample = formatQuantity({ unit, value: isLarge ? 1000 : value >= 2 ? 2 : 1 }, 'metric')
  const label = sample.replace(/^\d\s?/, '')
  const amount = `${writeNumber(isLarge ? value / 1000 : value)} ${label}`.trim()
  if (!label || !name) return `${amount} ${text}`.trim()
  return `${amount} ${isElided(name) ? "d'" : 'de '}${text}`
}

/** "d'huile", mais "de haricots" et "de yaourt". */
export const isElided = (name: string) => /^(?:[aeiouœæ]|h(?:erb|ibis|uil|uit))/.test(simplify(name))

function writeNumber(value: number): string {
  const whole = Math.floor(value)
  const symbol = Object.entries(FRACTIONS).find(
    ([, fraction]) => readNumber(fraction)?.value.toFixed(3) === (value - whole).toFixed(3),
  )?.[0]
  return symbol ? `${whole || ''} ${symbol}`.trim() : String(value).replace('.', ',')
}
