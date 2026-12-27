import type { Step } from '../api/types'
import { toIso } from '../recipe/duration'

/* Le texte d'une préparation, d'une page ou de l'utilisateur, vers les étapes d'une recette. */

/** Au-delà, une étape se lit mal en mode cuisine. */
const LONG = 160

const FRACTIONS: Record<string, number> = {
  'un quart': 15,
  'trois quarts': 45,
  'une demi': 30,
  'une demie': 30,
  '1/2': 30,
  '½': 30,
  une: 60,
}

/** La première durée d'un texte, en secondes. "20 à 25 min" : 20, il vaut mieux vérifier trop tôt. */
function findDurations(text: string): number[] {
  const pattern =
    /(\d+)(?: ?(?:à|a|-|ou) ?\d+)? ?(?:h(?:eures?)?(?: ?(\d{1,2})(?! ?°)(?: ?(?:minutes?|mins?|mn))?| et (demie))?|(minutes?|mins?|mn)|(secondes?|secs?|s))(?![\p{L}\d])|(un quart|trois quarts|une demie?|1\/2|½|une)[ -](?:d')?heures?(?![\p{L}\d])/giu
  return [...text.matchAll(pattern)].map(([, value, minutes, half, isMinutes, isSeconds, words]) => {
    if (words) return (FRACTIONS[words.toLowerCase()] ?? 0) * 60
    if (isSeconds) return Number(value)
    if (isMinutes) return Number(value) * 60
    return Number(value) * 3600 + Number(minutes ?? 0) * 60 + (half ? 1800 : 0)
  })
}

/** "Cuire 25 min." : le minuteur de l'étape suit son texte. */
export function readStep(line: string): Step {
  const text = line.trim()
  const seconds = findDurations(text).find((duration) => duration > 0)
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

/** Ponctuation simple, températures en "180 °C", sans numéro d'étape. */
export function tidy(line: string): string {
  const text = tidyText(line)
    .replace(/^(?:étape|etape) ?\d+ ?[:.)–-]* ?|^\d+ ?[.)] ?(?=\p{L})/iu, '')
    .replace(/(\d{2,3}) ?(?:[°º] ?F|degrés? fahrenheit)(?!\p{L})/giu, (_, value) => {
      return `${Math.round((Number(value) - 32) / 18) * 10} °C`
    })
    .replace(/(\d{2,3}) ?(?:[°º] ?C?|degrés?(?: celsius)?)(?!\p{L})/giu, '$1 °C')
    .replace(/ ?\((?:th\.?|thermostat) ?\d[^)]*\)/giu, '')
    .replace(/(?:th\.?|thermostat) ?\d+(?: ?[-/] ?\d+)? ?\(?(\d+ °C)\)?/giu, '$1')
    .replace(/(?:th\.?|thermostat) ?(\d+)(?: ?[-/] ?\d+)?/giu, (_, value) => `${Number(value) * 30} °C`)
    .trim()
  const sentence = text.charAt(0).toUpperCase() + text.slice(1)
  return /[.!?:]$/.test(sentence) || !sentence ? sentence : `${sentence}.`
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
