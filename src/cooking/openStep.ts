import type { NavigateOptions, To } from 'react-router'
import { jump } from './cooking'
import { cook, cooking } from './state'

type Location = { pathname: string; search: string; state: unknown }
type Navigate = (to: To, options: NavigateOptions) => void

/** Mode cuisine d'une recette, depuis n'importe quel écran. */
export function cookLink(from: Location, recipeId: string) {
  const recipe = `/recipes/${recipeId}`
  const page = `${recipe}/cook`
  const isCooking = from.pathname === page
  const isRecipe = from.pathname === recipe

  return {
    // Même recette : les portions choisies, dans l'URL, sont gardées.
    to: { pathname: page, search: isCooking || isRecipe ? from.search : '' },
    // Passer d'une recette à l'autre ne s'empile pas : le bouton retour quitte le mode cuisine.
    replace: from.pathname.endsWith('/cook'),
    // D'une recette à l'autre en mode cuisine, rien ne glisse : ce geste veut déjà dire "étape suivante".
    viewTransition: !from.pathname.endsWith('/cook'),
    state: isCooking ? from.state : { fromParent: isRecipe },
  }
}

/** Quitter le mode cuisine d'une recette pour une autre la garde en cours, même à sa première étape. */
export function keepOpenRecipe({ pathname }: Location) {
  const id = /^\/recipes\/([^/]+)\/cook$/.exec(pathname)?.[1]
  if (id && !cooking.get().sessions[id]) cook((state, now) => jump(state, id, 0, now))
}

/** Ouvre une étape en mode cuisine, depuis un minuteur ou une notification. */
export function openStep(navigate: Navigate, from: Location, recipeId: string, step: number) {
  const { to, ...options } = cookLink(from, recipeId)
  keepOpenRecipe(from)
  cook((state, now) => jump(state, recipeId, step, now))
  navigate(to, options)
}
