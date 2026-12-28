import { normalize } from '../api/text'
import { FOODS } from './foods'

/* Ce que l'application répond, à partir d'une ou plusieurs photos d'un même produit. */

/** Un produit sur une photo, tel qu'Android le décrit (`Vision.java`). */
export type View = {
  /** L'image, à comparer à celles de `vectors.json`. */
  vector: number[]
  /** Ce qui est écrit dessus. `height` : en part de la hauteur du produit. */
  lines: { text: string; height: number }[]
  /** Codes-barres lus. `hasBadCode` : il y en a un, illisible. */
  codes: string[]
  hasBadCode: boolean
  /** Les autres produits de la même photo. */
  others: number
  /** De 0 à 1. */
  light: number
  sharpness: number
}

/** Pourquoi la photo ne suffit pas : ce qu'il faut changer. */
export type Advice = 'DARK' | 'BLURRED' | 'BAD_CODE' | 'CROWDED' | 'HIDDEN'

export type Answer = {
  status: 'SURE' | 'CHOICE' | 'UNKNOWN'
  /** Du plus au moins probable, trois au plus. Sûr : le premier, les autres servent à corriger. */
  names: string[]
  advice: Advice
  /** "À consommer jusqu'au", si la date est écrite : elle n'est jamais devinée. */
  useBy?: string
}

export type Knowledge = { vectors: Map<string, number[]>; codes: Map<number, string> }

/** Réglé sur 130 emballages photographiés de face : 95 % des réponses sûres sont justes. */
const LABEL_BONUS = 0.06
const LOWEST = 0.1
const CLEAR_LEAD = 0.032
const NEAR = 0.045

export const MIN_LIGHT = 0.12
export const MIN_SHARPNESS = 25

export function decide(views: View[], { vectors, codes }: Knowledge, today = new Date()): Answer {
  const lines = views.flatMap((view) => view.lines)
  const code = views.flatMap((view) => readCodes(view)).find((code) => codes.has(code))
  const common = { advice: findAdvice(views.at(-1) as View), useBy: readUseBy(lines, today) }
  if (code !== undefined) return { status: 'SURE', names: [codes.get(code) as string], ...common }

  const ranking = rank(views, vectors)
  const [first, second] = ranking
  if (!first || !second || first.score < LOWEST) return { status: 'UNKNOWN', names: [], ...common }
  const known = ranking.filter(({ name }) => !FOODS[name]?.isVague)
  const isSure = first === known[0] && first.score - second.score >= CLEAR_LEAD
  const choices = isSure ? known : known.filter(({ score }) => score >= LOWEST && score >= first.score - NEAR)
  const names = choices.slice(0, 3).map(({ name }) => name)
  return { status: isSure ? 'SURE' : names.length > 0 ? 'CHOICE' : 'UNKNOWN', names, ...common }
}

/** L'image décide, l'étiquette départage. Plusieurs photos : la moyenne. */
function rank(views: View[], vectors: Knowledge['vectors']) {
  const label = readLabel(views)
  return [...vectors]
    .map(([name, vector]) => {
      const likeness = views.reduce((sum, view) => sum + dot(view.vector, vector), 0) / views.length
      return { name, score: likeness + LABEL_BONUS * (label.get(name) ?? 0) }
    })
    .sort((a, b) => b.score - a.score)
}

const dot = (a: number[], b: number[]) => a.reduce((sum, value, index) => sum + value * (b[index] ?? 0), 0)

/** Le nom du produit est écrit en grand. Le reste, comme une recette au dos, ne compte pas. De 0 à 1. */
function readLabel(views: View[]): Map<string, number> {
  const found = new Map<string, number>()
  for (const { lines } of views) {
    const words = lines.filter(({ text }) => /\p{L}{3}/u.test(text))
    const highest = Math.max(...words.map(({ height }) => height))
    const large = words
      .filter(({ height }) => height >= 0.4 * highest)
      .map(({ text, height }) => ({ text: normalize(text), weight: Math.min(1, height / (0.6 * highest)) }))
    const all = large.map(({ text }) => text).join(' ')
    for (const [name, { label }] of Object.entries(FOODS)) {
      if (!label) continue
      const weights = large.filter(({ text }) => label.test(text)).map(({ weight }) => weight)
      // Un nom sur deux lignes : "huile" puis "d'olive".
      const weight = Math.max(found.get(name) ?? 0, label.test(all) ? 0.5 : 0, ...weights)
      if (weight > 0) found.set(name, weight)
    }
  }
  return found
}

/** Le code-barres, sinon les chiffres imprimés dessous. Le premier, à part, manque souvent : on essaie les dix. */
function readCodes({ codes, lines }: View): number[] {
  const printed = lines
    .map(({ text }) => text.replace(/[\s"'<>]/g, ''))
    .filter((digits) => /^\d{12,13}$/.test(digits))
    .flatMap((digits) => (digits.length === 13 ? [digits] : [...'0123456789'].map((first) => first + digits)))
    .filter(hasValidKey)
  return [...codes, ...printed].map(Number)
}

function hasValidKey(code: string): boolean {
  const sum = [...code.slice(0, 12)].reduce(
    (sum, digit, index) => sum + Number(digit) * (index % 2 ? 3 : 1),
    0,
  )
  return (10 - (sum % 10)) % 10 === Number(code[12])
}

function findAdvice({ light, sharpness, hasBadCode, others }: View): Advice {
  if (light < MIN_LIGHT) return 'DARK'
  if (sharpness < MIN_SHARPNESS) return 'BLURRED'
  if (hasBadCode) return 'BAD_CODE'
  return others > 0 ? 'CROWDED' : 'HIDDEN'
}

const DAY = 24 * 60 * 60 * 1000

/** Une autre date que la limite : lot, fabrication, emballage. */
const OTHER_DATE = /\blot\b|fabri|emball|condition|produit le|congel/

/**
 * "À consommer jusqu'au 29/12/26", ou "29/12" : un produit frais n'écrit pas toujours l'année. "De préférence avant"
 * n'est pas une limite. Écrite sur une autre ligne, la date doit être la seule, et à venir. Répond "2026-12-29".
 */
export function readUseBy(lines: View['lines'], today: Date): string | undefined {
  const texts = lines.map(({ text }) => normalize(text))
  const text = texts.join(' ; ')
  if (!/jusqu.{0,2}au\b/.test(text) || /preference/.test(text)) return undefined
  const distance = (date: Date) => Math.abs(date.getTime() - today.getTime())
  const isNear = (date?: Date) => !!date && distance(date) < 90 * DAY

  const limit = /jusqu.{0,2}au[^\da-z]{0,6}(\d{2})[/. -](\d{2})(?:[/. -](?:20)?(\d{2}))?(?![\d/])/
  const next = texts.map((text) => limit.exec(text)).find(Boolean)
  if (next) {
    const [, day, month, year] = next
    // Fin décembre, "02/01" est dans quelques jours, pas il y a un an.
    const years = year ? [2000 + Number(year)] : [-1, 0, 1].map((shift) => today.getFullYear() + shift)
    const date = years.map((year) => toDate(year, Number(month), Number(day))).find(isNear)
    return date && toIso(date)
  }
  const dates = texts
    .filter((text) => !OTHER_DATE.test(text))
    .flatMap((text) => [...text.matchAll(/(?:^|\D)(\d{2})[/. -](\d{2})[/. -](?:20)?(\d{2})(?!\d)/g)])
    .map(([, day, month, year]) => toDate(2000 + Number(year), Number(month), Number(day)))
  const found = new Set(dates.flatMap((date) => (date ? [toIso(date)] : [])))
  const [date] = dates
  return found.size === 1 && date && isNear(date) && toIso(date) >= toIso(today) ? toIso(date) : undefined
}

/** Rien pour un 31 février. */
function toDate(year: number, month: number, day: number): Date | undefined {
  const date = new Date(year, month - 1, day)
  return date.getMonth() === month - 1 && date.getDate() === day ? date : undefined
}

const toIso = (date: Date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => `${part}`.padStart(2, '0'))
    .join('-')

/** À trois jours ou moins, une suggestion. Pas une alerte. */
export function describeUseBy(useBy: string | undefined, today = new Date()): string | undefined {
  if (!useBy) return undefined
  const date = new Date(`${useBy}T00:00`)
  const days = Math.ceil((date.getTime() - today.getTime()) / DAY)
  if (days > 3) return undefined
  const label = date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })
  return days < 0
    ? `Date dépassée : ${label}. À vérifier sur l'emballage.`
    : `À consommer vite : jusqu'au ${label}.`
}
