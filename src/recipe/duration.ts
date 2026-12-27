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

type Durations = Pick<Recipe, 'duration' | 'restDuration'>

/** En secondes, repos final compris. Inconnue : infinie, pour sortir du filtre. */
export function totalDuration({ duration, restDuration }: Durations): number {
  if (!duration) return Number.POSITIVE_INFINITY
  return parseDuration(duration) + (restDuration ? parseDuration(restDuration) : 0)
}

/** "45 min", ou "2 h + 1 h 30 de repos = 3 h 30". */
export function describeDuration(recipe: Durations): string | undefined {
  if (!recipe.duration) return undefined
  const duration = formatDuration(parseDuration(recipe.duration))
  if (!recipe.restDuration) return duration
  const rest = formatDuration(parseDuration(recipe.restDuration))
  return `${duration} + ${rest} de repos = ${formatDuration(totalDuration(recipe))}`
}
