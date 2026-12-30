import type { Recipe } from '../api/types'

/** Durée ISO-8601 ("PT1H15M") en secondes. */
export function parseDuration(iso: string): number {
  const [, hours = 0, minutes = 0, seconds = 0] =
    /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)(?:\.\d+)?S)?$/.exec(iso) ?? []
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds)
}

/** L'inverse de `parseDuration` : 4500 donne "PT1H15M". */
export function toIso(total: number): string {
  const parts = [
    [Math.floor(total / 3600), 'H'],
    [Math.floor((total % 3600) / 60), 'M'],
    [total % 60, 'S'],
  ] as const
  return `PT${parts.map(([value, unit]) => (value ? `${value}${unit}` : '')).join('')}`
}

/** "45 s", "2 min", "1 min 30", "3 h", "1 h 15". */
export function formatDuration(total: number): string {
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const parts = hours > 0 ? [hours, 'h', minutes] : minutes > 0 ? [minutes, 'min', seconds] : [seconds, 's']
  return parts.filter((part) => part !== 0).join('\u00a0')
}

type Durations = Pick<
  Recipe,
  'duration' | 'cookingDuration' | 'cookingEstimated' | 'pauseDuration' | 'restDuration'
>

const toSeconds = (iso?: string) => (iso ? parseDuration(iso) : 0)

/** En secondes, repos final compris. Inconnue : infinie, pour sortir du filtre. */
export function totalDuration({ duration, restDuration }: Pick<Recipe, 'duration' | 'restDuration'>): number {
  return duration ? parseDuration(duration) + toSeconds(restDuration) : Number.POSITIVE_INFINITY
}

/** "~20 min" : estimée. */
const describeCooking = ({ cookingDuration, cookingEstimated }: Durations) =>
  cookingDuration && `${cookingEstimated ? '~' : ''}${formatDuration(parseDuration(cookingDuration))}`

/** Préparation, cuisson, repos : ce que la recette permet de dire. Une cuisson incertaine reste en préparation. */
export function describeParts(recipe: Durations): { name: string; value: string }[] {
  const pause = toSeconds(recipe.pauseDuration)
  const preparation = toSeconds(recipe.duration) - toSeconds(recipe.cookingDuration) - pause
  const rest = pause + toSeconds(recipe.restDuration)
  return [
    { name: 'Préparation', value: preparation > 0 && formatDuration(preparation) },
    { name: 'Cuisson', value: describeCooking(recipe) },
    { name: 'Repos', value: rest > 0 && formatDuration(rest) },
  ].flatMap(({ name, value }) => (value ? { name, value } : []))
}

/** Sur papier, une ligne chacune : "Durée : 2 h + 1 h 30 de repos = 3 h 30", "Dont cuisson : 40 min". */
export function describeDuration(recipe: Durations): string[] {
  if (!recipe.duration) return []
  const duration = formatDuration(parseDuration(recipe.duration))
  const rest = recipe.restDuration && formatDuration(parseDuration(recipe.restDuration))
  const cooking = describeCooking(recipe)
  return [
    `Durée : ${rest ? `${duration} + ${rest} de repos = ${formatDuration(totalDuration(recipe))}` : duration}`,
    cooking ? `Dont cuisson : ${cooking}` : '',
    recipe.pauseDuration ? `Dont repos : ${formatDuration(parseDuration(recipe.pauseDuration))}` : '',
  ].filter(Boolean)
}
