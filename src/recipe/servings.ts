import { useSearchParams } from 'react-router'
import type { Recipe } from '../api/types'
import { cooking } from '../cooking/state'

export const MAX_SERVINGS = 50

/** Portions de l'URL, sinon de la recette en cours de cuisson, sinon prévues par la recette. */
export function useServings({ id, servings }: Recipe) {
  const [params] = useSearchParams()
  const session = cooking.use().sessions[id]
  const initial = session?.servings ?? servings
  return { servings: parseServings(params.get('servings')) ?? initial, initial }
}

export function parseServings(value: string | null): number | undefined {
  const servings = Number(value)
  return Number.isInteger(servings) && servings >= 1 && servings <= MAX_SERVINGS ? servings : undefined
}

export function formatServings(servings: number): string {
  return `${servings} ${servings > 1 ? 'portions' : 'portion'}`
}
