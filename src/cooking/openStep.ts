import type { NavigateOptions, To } from 'react-router'
import { jump } from './cooking'
import { cook } from './state'

type Location = { pathname: string; search: string; state: unknown }
type Navigate = (to: To, options: NavigateOptions) => void

/** Mode cuisine d'une recette, depuis n'importe quel écran. */
export function cookLink(from: Location, recipeId: string) {
  const recipe = `/recipes/${recipeId}`
  const cooking = `${recipe}/cook`
  const isCooking = from.pathname === cooking
  const isRecipe = from.pathname === recipe

  return {
    // Même recette : les portions choisies, dans l'URL, sont gardées.
    to: { pathname: cooking, search: isCooking || isRecipe ? from.search : '' },
    // Passer d'une recette à l'autre ne s'empile pas : le bouton retour quitte le mode cuisine.
    replace: from.pathname.endsWith('/cook'),
    state: isCooking ? from.state : { fromParent: isRecipe },
  }
}

/** Ouvre une étape en mode cuisine, depuis un minuteur ou une notification. */
export function openStep(navigate: Navigate, from: Location, recipeId: string, step: number) {
  const { to, ...options } = cookLink(from, recipeId)
  cook((state, now) => jump(state, recipeId, step, now))
  navigate(to, options)
}
