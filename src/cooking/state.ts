import type { Recipe } from '../api/types'
import { createStore, createValue } from '../app/store'
import { parseDuration } from '../recipe/duration'
import { formatText } from '../recipe/quantity'
import { settings } from '../settings/settings'
import { useNow } from './clock'
import {
  abandon,
  type Cooking,
  findTimer,
  jump,
  restore,
  secondsLeft,
  setServings,
  startTimer,
} from './cooking'

/** Progression et minuteurs, gardés sur l'appareil. */
export const cooking = createStore<Cooking>('cooking', { sessions: {}, timers: [] })

export function cook(change: (state: Cooking, now: number) => Cooking) {
  cooking.set(change(cooking.get(), Date.now()))
}

/** Dernière recette abandonnée, et l'état d'avant pour l'annuler. */
export const abandoned = createValue<{ recipeId: string; before: Cooking } | undefined>(undefined)

export function abandonRecipe(recipeId: string) {
  abandoned.set({ recipeId, before: cooking.get() })
  cook((state) => abandon(state, recipeId))
}

export function undoAbandon() {
  const last = abandoned.get()
  if (last) cook((state) => restore(state, last.recipeId, last.before))
  abandoned.set(undefined)
}

/** Lancé depuis la fiche, un minuteur commence la recette à cette étape. */
export function launchTimer({ id, title, steps }: Recipe, step: number, servings: number) {
  const { text = '', duration = '' } = steps[step] ?? {}
  cook((state, now) => {
    const started = state.sessions[id] ? state : jump(state, id, step, now)
    const timer = {
      recipeId: id,
      recipeTitle: title,
      step,
      text: formatText(text, settings.get().units),
      total: parseDuration(duration),
    }
    return startTimer(setServings(started, id, servings, now), timer, now)
  })
}

export function useTimers() {
  const { timers } = cooking.use()
  const now = useNow(timers.some(({ pausedAt }) => pausedAt === undefined))
  return { timers, now }
}

/** Minuteur de l'étape, sauf s'il est terminé : elle peut alors être relancée. */
export function useStepTimer(recipeId: string, step: number) {
  const { now } = useTimers()
  const timer = findTimer(cooking.use(), recipeId, step)
  const left = timer ? secondsLeft(timer, now) : 0
  return timer && left > 0 ? { timer, left } : undefined
}
