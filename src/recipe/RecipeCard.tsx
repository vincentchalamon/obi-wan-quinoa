import { Link } from 'react-router'
import type { RecipeSummary } from '../api/types'
import { findUsed } from '../fridge/foods'
import { describeSummary } from './labels'
import { RecipePhoto } from './RecipePhoto'

type Props = {
  recipe: RecipeSummary
  featured?: boolean
  /** Produits du frigo, quand il y en a plusieurs : lesquels servent ici. */
  foods?: string[]
}

export function RecipeCard({ recipe, featured = false, foods = [] }: Props) {
  const { id, title, calories, recommended, mine } = recipe

  return (
    <Link
      to={`/recipes/${id}`}
      viewTransition
      state={{ fromParent: true }}
      className={`group flex h-full flex-col ${featured ? 'gap-3' : 'gap-2'} hover:text-accent`}
    >
      <div
        className={
          featured
            ? 'relative aspect-[12/11] grow overflow-hidden rounded-[1.25rem] sm:aspect-video lg:aspect-auto lg:rounded-3xl'
            : 'relative aspect-square overflow-hidden rounded-2xl sm:aspect-[4/3] lg:aspect-[7/6] lg:rounded-[1.125rem]'
        }
      >
        <RecipePhoto recipe={recipe} />
      </div>
      <div
        className={
          featured ? 'flex flex-wrap items-center gap-x-3 gap-y-2' : 'flex flex-col items-start gap-2'
        }
      >
        <h2
          className={
            featured
              ? 'font-extrabold font-title text-[1.75rem] leading-[1.05] tracking-tight lg:text-[2.5rem]'
              : 'font-bold text-[1.0625rem] leading-tight lg:text-xl'
          }
        >
          {title}
        </h2>
        {recommended && (
          <span className="rounded-full bg-sun px-3 py-1 font-bold text-ink text-sm">Recommandée</span>
        )}
        {mine && <MineBadge />}
      </div>
      <p
        className={`text-muted ${featured ? 'text-[0.9375rem] lg:text-[1.0625rem]' : 'text-sm lg:text-base'}`}
      >
        {describeSummary(recipe)}
        {featured && calories && ' par portion'}
      </p>
      {foods.length > 1 && (
        <p className={`font-semibold ${featured ? '' : 'text-sm lg:text-base'}`}>
          Avec {findUsed(recipe, foods).join(', ')}
        </p>
      )}
    </Link>
  )
}

export function MineBadge() {
  return <span className="rounded-full bg-sun px-3 py-1 font-bold text-ink text-sm">Mes recettes</span>
}
