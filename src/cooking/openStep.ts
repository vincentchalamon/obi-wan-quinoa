import type { NavigateOptions, To } from 'react-router'
import { jump } from './cooking'
import { cook } from './state'

type Location = { pathname: string; search: string; state: unknown }
type Navigate = (to: To, options: NavigateOptions) => void

/** Ouvre une étape en mode cuisine, depuis un minuteur ou une notification. */
export function openStep(navigate: Navigate, from: Location, recipeId: string, step: number) {
  const recipe = `/recipes/${recipeId}`
  const cooking = `${recipe}/cook`
  const isCooking = from.pathname === cooking
  const isRecipe = from.pathname === recipe

  cook((state, now) => jump(state, recipeId, step, now))
  navigate(
    // Même recette : les portions choisies, dans l'URL, sont gardées.
    { pathname: cooking, search: isCooking || isRecipe ? from.search : '' },
    { replace: isCooking, state: isCooking ? from.state : { fromParent: isRecipe } },
  )
}
