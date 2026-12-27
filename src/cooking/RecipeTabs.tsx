import { Link, useLocation } from 'react-router'
import { recipes } from '../api/recipes'
import { cookLink } from './openStep'
import { cooking } from './state'

/**
 * Recettes en cours, pour y revenir ou passer de l'une à l'autre. En mode cuisine, celle à l'écran
 * (`recipeId`) n'y est pas. Toujours dans l'ordre où elles ont commencé : rien ne bouge sous le doigt.
 */
export function RecipeTabs({ recipeId }: { recipeId?: string }) {
  const { sessions } = cooking.use()
  const location = useLocation()
  const started = Object.entries(sessions).flatMap(([id, session]) => {
    const recipe = id !== recipeId && recipes.find((other) => other.id === id)
    return recipe ? { recipe, step: Math.min(session.step + 1, recipe.steps.length) } : []
  })
  if (started.length === 0) return null

  return (
    <nav aria-label="Recettes en cours" className="shrink-0 overflow-x-auto bg-brand-deep text-white">
      <ul className="flex gap-1.5 p-2">
        {started.map(({ recipe: { id, title, image }, step }) => (
          <li key={id} className="min-w-36 max-w-xl flex-1">
            <Link
              {...cookLink(location, id)}
              className="flex min-h-13 items-center gap-1 rounded-2xl bg-brand-raised p-1.5 leading-tight"
            >
              {image && <img src={image} alt="" className="size-10 shrink-0 rounded-xl object-cover" />}
              <span className="min-w-0 px-1.5">
                <span className="block truncate font-bold">{title}</span>{' '}
                <span className="block truncate text-[0.9375rem]">Étape {step}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
