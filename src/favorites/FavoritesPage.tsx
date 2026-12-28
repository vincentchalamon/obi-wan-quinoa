import { Link, useLoaderData } from 'react-router'
import { getRecipe } from '../api/recipes'
import type { Recipe } from '../api/types'
import { PageHeader } from '../app/PageHeader'
import { TYPE_LABELS } from '../recipe/labels'
import { RecipePhoto } from '../recipe/RecipePhoto'
import { FavoriteButton } from './FavoriteButton'
import { favorites } from './favorites'

/** Une recette supprimée depuis est ignorée. */
export async function favoritesLoader(): Promise<Recipe[]> {
  const found = await Promise.all(favorites.get().recipes.map(getRecipe))
  return found.filter((recipe) => recipe !== undefined)
}

export function FavoritesPage() {
  // Liste figée à l'ouverture : une recette retirée par erreur reste là, son étoile permet de la remettre.
  const recipes = useLoaderData<typeof favoritesLoader>()

  return (
    <>
      <PageHeader title="Favoris" />
      <main className="mx-auto max-w-7xl px-4 py-6 md:px-16 lg:py-10">
        {recipes.length > 0 ? (
          <ul className="grid gap-5 lg:grid-cols-2 lg:gap-x-12">
            {recipes.map((recipe) => (
              <FavoriteRow key={recipe.id} recipe={recipe} />
            ))}
          </ul>
        ) : (
          <div className="flex flex-col items-start gap-5 text-lg">
            <p>Aucun favori pour l'instant. Touchez l'étoile d'une recette pour la garder ici.</p>
            <Link
              to="/"
              viewTransition
              className="flex min-h-12 items-center rounded-full bg-sun px-6 font-bold text-ink"
            >
              Voir les recettes
            </Link>
          </div>
        )}
      </main>
    </>
  )
}

function FavoriteRow({ recipe }: { recipe: Recipe }) {
  const { id, title, type, calories } = recipe

  return (
    <li className="flex flex-wrap items-center gap-3.5">
      <Link
        to={`/recipes/${id}`}
        viewTransition
        state={{ fromParent: true, fromFavorites: true }}
        className="group flex min-w-0 flex-1 items-center gap-3.5"
      >
        <span className="relative size-24 shrink-0 overflow-hidden rounded-2xl">
          <RecipePhoto recipe={recipe} small />
        </span>
        <span className="min-w-0">
          <span className="block font-bold text-[1.1875rem] leading-tight group-hover:underline">
            {title}
          </span>
          <span className="block text-[0.9375rem] text-muted">
            {TYPE_LABELS[type]}, {calories}&nbsp;kcal
          </span>
        </span>
      </Link>
      <FavoriteButton recipe={recipe} />
    </li>
  )
}
