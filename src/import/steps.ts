import type { Step } from '../api/types'
import { formatDuration, toIso } from '../recipe/duration'

/* Le texte d'une préparation, d'une page ou de l'utilisateur, vers les étapes d'une recette. */

/** Au-delà, une étape se lit mal en mode cuisine. */
const LONG = 160

const NUMBERS = ['une', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix']

/** "Une heure et demie", "1h1/2", "un quart d'heure" : les durées en toutes lettres deviennent des chiffres. */
function writeDurations(text: string): string {
  return text
    .replace(/trois quarts d'heure/gi, '45 min')
    .replace(/(?:un|1) quart d'heure|1\/4 d'heure/gi, '15 min')
    .replace(/(\d+) ?(?:1\/2|½) ?h(?:eures?)?(?!\p{L})/giu, '$1 h 30')
    .replace(/(?:une demie?|1\/2|½)[ -](?:d')?heures?(?!\p{L})/giu, '30 min')
    .replace(new RegExp(`\\b(?:${NUMBERS.join('|')})(?= (?:heure|minute)s?(?!\\p{L}))`, 'giu'), (word) =>
      String(NUMBERS.indexOf(word.toLowerCase()) + 1),
    )
    .replace(/(\d ?h(?:eures?)?) ?(?:et demie?|1\/2|½|trente)(?!\p{L})/giu, '$1 30')
    .replace(/(\d ?h(?:eures?)?) ?(?:et quart|1\/4|¼)(?!\p{L})/giu, '$1 15')
}

/** Les durées d'un texte, en secondes. "20 à 25 min" : 20, il vaut mieux vérifier trop tôt. */
function findDurations(text: string): number[] {
  const pattern =
    /(\d+)(?: ?(?:à|a|-|ou) ?\d+)? ?(?:h(?:eures?)?(?: ?(\d{1,2})(?! ?°)(?: ?(?:minutes?|mins?|mn))?)?|(minutes?|mins?|mn)(?: ?(\d{1,2}) ?(?:secondes?|secs?|s)?(?= ?(?:[.),;]|$|(?:au|à|dans|en|et|puis|sur)(?!\p{L}))))?|(secondes?|secs?|s))(?![\p{L}\d])/giu
  return [...writeDurations(text).matchAll(pattern)].map(
    ([, value, minutes, isMinutes, seconds = 0, isSeconds]) => {
      if (isSeconds) return Number(value)
      if (isMinutes) return Number(value) * 60 + Number(seconds)
      return Number(value) * 3600 + Number(minutes ?? 0) * 60
    },
  )
}

/** "(1min 30s)" ou "1 h 15" après la dernière phrase : la durée de l'étape, et le texte qui la précède. */
function readEnd(text: string): { text: string; seconds: number } | undefined {
  const [, body = '', amount = ''] =
    /^(.*?\S) ?\(([^()]+)\)\.?$/.exec(text) ?? /^(.*[.!?]) (\d[^.!?]*)$/.exec(text) ?? []
  if (
    !/^(?:\d+ ?h(?:eures?)?)? ?(?:\d+ ?(?:min(?:ute)?s?|mn)?)? ?(?:\d+ ?(?:s|sec|secondes?)?)?$/i.test(amount)
  )
    return undefined
  const [seconds = 0] = findDurations(amount)
  return seconds > 0 ? { text: body, seconds } : undefined
}

/** "Cuire 25 min." : le minuteur de l'étape suit son texte. */
export function readStep(line: string): Step {
  const text = line.trim()
  const seconds = readEnd(text)?.seconds ?? findDurations(text).find((duration) => duration > 0)
  return seconds ? { text, duration: toIso(seconds) } : { text }
}

/** "Ajouter 200 g de sucre" : ce nombre ne suivra pas les portions. */
export function mentionsQuantity(text: string): boolean {
  return /\d ?(?:kg|g|mg|ml|cl|dl|l|cuill\p{L}*|c\.|pinc\p{L}*|gousses?|sachets?|\p{L}*grammes?|litres?)(?![\p{L}\d])/iu.test(
    text,
  )
}

/** Une étape par action, avec une seule durée : le minuteur doit être le bon. */
export function splitSteps(texts: string[]): string[] {
  return texts
    .flatMap((text) => text.split('\n'))
    .map(tidy)
    .filter((text) => /\p{L}{2}/u.test(text))
    .flatMap((text) => {
      // Sa durée vaut pour toute l'étape.
      if (readEnd(text)) return text
      const steps: string[] = []
      for (const sentence of text.replace(/([.!?]) +(?=\p{Lu})/gu, '$1\n').split('\n')) {
        const last = steps.at(-1)
        const together = `${last} ${sentence}`
        if (last && together.length <= LONG && findDurations(together).length <= 1)
          steps.splice(-1, 1, together)
        else steps.push(sentence)
      }
      return steps
    })
}

/** Une étape coupée en deux : la phrase reprend si l'une des deux moitiés ne tient pas seule. */
export function joinSteps(before: string, after: string): string {
  const start = before.trim().replace(/\.$/, '')
  const isCut =
    /[ '](?:et|ou|à|au|aux|de|du|des|d'|la|les?|l'|une?|avec|dans|sur|pour|par|puis|en|pendant|sans)$/i.test(
      start,
    ) ||
    // "Pendant ce temps, peler la courge" est une phrase entière.
    /^(?!pendant ce temps|(?:à|pendant) [^,.]*, )(?:doi(?:ven)?t|est|sont|et|ou|à|de|du|des|pendant|jusqu\S*)(?!\p{L})/iu.test(
      after,
    )
  return isCut
    ? `${start} ${after.charAt(0).toLowerCase()}${after.slice(1)}`
    : `${/[.!?:]$/.test(before.trim()) ? before.trim() : `${start}.`} ${after}`
}

/** Ponctuation simple, températures en "180 °C", sans numéro d'étape. */
export function tidy(line: string): string {
  const text = toCelsius(tidyEnd(tidyText(line)))
    .replace(/^(?:étape|etape) ?\d+ ?[:.)–-]* ?|^\d+ ?[.)] ?(?=\p{L})|^\d{1,2}[.)] (?=\d)/iu, '')
    .replace(/(\d{2,3}) ?(?:[°º] ?C?|degrés?(?: celsius)?)(?!\p{L})/giu, '$1 °C')
    .replace(/ ?\((?:th(?:erm)?\.?|thermostat) ?\d[^)]*\)/giu, '')
    .replace(
      /\b(?:th(?:erm)?\.?|thermostat) ?(?:\d{1,2}(?!\d)(?: ?[-/] ?\d{1,2}(?!\d))? ?)?\(?(\d{2,3} °C)\)?/giu,
      '$1',
    )
    .replace(/\b(?:th(?:erm)?\.?|thermostat) ?(\d{1,3})(?: ?[-/] ?\d{1,2})?(?!\d)/giu, (_, value) => {
      // Un thermostat va de 1 à 10 : au-delà, ce sont déjà des degrés.
      return `${Number(value) <= 10 ? Number(value) * 30 : value} °C`
    })
    .trim()
  const sentence = text.charAt(0).toUpperCase() + text.slice(1).replace(/,\.?$/, '')
  return /[.!?:]$/.test(sentence) || !sentence ? sentence : `${sentence}.`
}

export const toCelsius = (text: string) =>
  text.replace(
    /(\d{2,3}) ?(?:[°º] ?F|degrés? fahrenheit)(?!\p{L})/giu,
    (_, value) => `${Math.round((Number(value) - 32) / 18) * 10} °C`,
  )

/** La durée finale ne se répète pas si le texte la donne déjà. */
function tidyEnd(text: string): string {
  const end = readEnd(text)
  if (!end) return text
  if (findDurations(end.text)[0] === end.seconds) return end.text
  return `${end.text.replace(/\.$/, '')} (${tidyText(formatDuration(end.seconds))}).`
}

/** Guillemets, tirets et espaces simples, comme dans le catalogue. */
export function tidyText(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[’‘´]/g, "'")
    .replace(/[“”«»]\s?|\s?»/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/\u00ad|\u200b/g, '')
    .replace(/[^\S\n]+/g, ' ')
    .trim()
}
