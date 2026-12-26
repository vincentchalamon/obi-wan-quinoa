import type { Quantity, Unit } from '../api/types'

export type UnitSystem = 'metric' | 'us'

const GRAMS_PER_OUNCE = 28.35
const OUNCES_PER_POUND = 16
const MILLILITERS_PER_CUP = 236.6
const MILLILITERS_PER_TABLESPOON = 15
const MILLILITERS_PER_TEASPOON = 5

/** Abrégé : en toutes lettres, la quantité prendrait deux lignes sur un téléphone. */
const TEASPOON = 'c. à café'
const TABLESPOON = 'c. à soupe'

const QUARTERS: [number, string][] = [
  [0.25, '¼'],
  [0.5, '½'],
  [0.75, '¾'],
]
const QUARTERS_AND_THIRDS: [number, string][] = [...QUARTERS, [1 / 3, '⅓'], [2 / 3, '⅔']]

/** Singulier et pluriel. Une pièce n'a pas de nom : "2 œufs". */
const COUNTED: Partial<Record<Unit, [string, string]>> = {
  PIECE: ['', ''],
  CLOVE: ['gousse', 'gousses'],
  BRANCH: ['branche', 'branches'],
  SLICE: ['tranche', 'tranches'],
  BUNCH: ['botte', 'bottes'],
  SACHET: ['sachet', 'sachets'],
  JAR: ['pot', 'pots'],
}

/** Trop petits pour être coupés : toujours un nombre entier. */
const WHOLE: Partial<Record<Unit, [string, string]>> = {
  PINCH: ['pincée', 'pincées'],
  SPRIG: ['brin', 'brins'],
  LEAF: ['feuille', 'feuilles'],
}

export function scale(quantity: Quantity, servings: number, recipeServings: number): Quantity {
  return { ...quantity, value: (quantity.value * servings) / recipeServings }
}

export function formatQuantity({ value, unit }: Quantity, system: UnitSystem): string {
  switch (unit) {
    case 'GRAM':
      return system === 'us' ? formatOunces(value) : formatMetric(value, 'g', 'kg')
    case 'MILLILITER':
      return system === 'us' ? formatCups(value) : formatMetric(value, 'ml', 'l')
    case 'TEASPOON':
      return join(formatFraction(value).text, TEASPOON)
    case 'TABLESPOON':
      return join(formatFraction(value).text, TABLESPOON)
    default: {
      const whole = WHOLE[unit]
      const { integer, text } = formatFraction(whole ? Math.max(1, Math.round(value)) : value)
      const [singular, plural] = whole ?? COUNTED[unit] ?? ['', '']
      return join(text, integer >= 2 ? plural : singular)
    }
  }
}

/** Les fours américains se règlent de 25 en 25 °F. */
export function formatTemperature(celsius: number, system: UnitSystem): string {
  return system === 'us'
    ? join(String(Math.round((celsius * 1.8 + 32) / 25) * 25), '°F')
    : join(celsius, '°C')
}

/** Convertit les températures écrites dans un texte : "Baisser le four à 160 °C." */
export function formatText(text: string, system: UnitSystem): string {
  return text.replace(/(\d+) °C/g, (_, celsius) => formatTemperature(Number(celsius), system))
}

/** Découpe un texte autour de ses durées, "30 s", "20 à 25 min" ou "1 h 30" : une partie sur deux en est une. */
export function splitDurations(text: string): string[] {
  return text.split(/(\d+(?: à \d+)? (?:h(?: \d+)?|min|s)\b)/)
}

function formatMetric(value: number, unit: string, thousands: string): string {
  if (Math.round(value) >= 1000) return join(formatDecimal(value / 1000, 2), thousands)
  return join(formatDecimal(value, value < 10 ? 1 : 0), unit)
}

function formatOunces(grams: number): string {
  const ounces = grams / GRAMS_PER_OUNCE
  // Sous un quart d'once, l'arrondi fausserait la recette : mieux vaut des grammes.
  if (ounces < 0.25) return formatMetric(grams, 'g', 'kg')
  if (Math.round(ounces) < OUNCES_PER_POUND) return join(formatFraction(ounces, QUARTERS).text, 'oz')
  const total = Math.round(ounces)
  const rest = total % OUNCES_PER_POUND
  return [join(Math.floor(total / OUNCES_PER_POUND), 'lb'), rest > 0 && join(rest, 'oz')]
    .filter(Boolean)
    .join(' ')
}

function formatCups(milliliters: number): string {
  const cups = milliliters / MILLILITERS_PER_CUP
  if (cups >= 0.23) {
    const { integer, text } = formatFraction(cups)
    return join(text, integer >= 2 ? 'cups' : 'cup')
  }
  if (milliliters >= 0.9 * MILLILITERS_PER_TABLESPOON)
    return join(formatFraction(milliliters / MILLILITERS_PER_TABLESPOON).text, TABLESPOON)
  return join(formatFraction(milliliters / MILLILITERS_PER_TEASPOON).text, TEASPOON)
}

/**
 * "1 ½" : la fraction la plus proche, au moins "⅛" pour ne jamais afficher zéro.
 * `integer` est l'entier affiché : le pluriel en dépend, pas de la valeur exacte.
 */
function formatFraction(value: number, fractions = QUARTERS_AND_THIRDS): { integer: number; text: string } {
  const whole = Math.floor(value)
  const rest = value - whole
  const [rounded, symbol] = ([[0, ''], ...fractions, [1, '']] as [number, string][]).reduce(
    (best, candidate) => (Math.abs(candidate[0] - rest) < Math.abs(best[0] - rest) ? candidate : best),
  )
  const integer = rounded === 1 ? whole + 1 : whole
  return { integer, text: integer === 0 ? symbol || '⅛' : join(formatDecimal(integer, 0), symbol) }
}

function formatDecimal(value: number, digits: number): string {
  return value.toLocaleString('fr-FR', { maximumFractionDigits: digits })
}

/** Espace insécable : un nombre ne se sépare jamais de son unité. */
function join(value: string | number, unit: string): string {
  return unit ? `${value}\u00a0${unit}` : String(value)
}
