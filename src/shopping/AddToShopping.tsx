import { useRef } from 'react'
import { Link } from 'react-router'
import type { Recipe } from '../api/types'
import { formatServings } from '../recipe/servings'
import { addRecipe, findServings, type Item, removeRecipe } from './shopping'
import { shop, shopping } from './state'

const FILLED = 'rounded-full bg-panel-title font-bold text-panel'

/** Sous les portions de la fiche : les ingrédients partent dans la liste aux quantités affichées. */
export function AddToShopping({ recipe, servings }: { recipe: Recipe; servings: number }) {
  const listed = findServings(shopping.use().items, recipe.id)
  const group = useRef<HTMLFieldSetElement>(null)

  // Le bouton touché disparaît : le focus reste ici.
  function act(change: (items: Item[]) => Item[]) {
    shop(change)
    group.current?.focus({ preventScroll: true })
  }
  const add = () => act((items) => addRecipe(items, recipe, servings))

  return (
    <fieldset
      ref={group}
      aria-label="Liste de courses"
      tabIndex={-1}
      className="flex min-h-13 min-w-0 max-w-lg flex-wrap items-center gap-2 print:hidden"
    >
      {/* Toujours présent : un lecteur d'écran n'annonce que ce qui change dans une zone déjà là. */}
      <p aria-live="polite" className="sr-only">
        {listed === undefined
          ? 'Recette absente de la liste'
          : `Recette dans la liste : ${formatServings(listed)}`}
      </p>
      {listed === undefined ? (
        <button
          type="button"
          onClick={add}
          className={`${FILLED} flex min-h-13 grow items-center justify-center gap-2.5 px-5 py-2 text-[1.0625rem]`}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-6 shrink-0"
          >
            <path d="M3.5 10h17l-1.7 9.2a1 1 0 0 1-1 .8H6.2a1 1 0 0 1-1-.8zM8 10l3-6M16 10l-3-6" />
          </svg>
          Ajouter aux courses
        </button>
      ) : (
        <>
          <p className="flex-[1_1_8rem] font-bold text-[1.0625rem] leading-tight">
            {listed === servings ? '✓ Dans les courses' : `${formatServings(listed)} dans les courses`}
          </p>
          {listed === servings ? (
            <>
              <button
                type="button"
                onClick={() => act((items) => removeRecipe(items, recipe.id))}
                className="min-h-11 rounded-full border-[1.5px] border-current px-3.5 font-semibold"
              >
                Retirer<span className="sr-only"> des courses</span>
              </button>
              <Link to="/shopping" className={`${FILLED} flex min-h-11 items-center px-4.5`}>
                Voir<span className="sr-only"> la liste de courses</span>
              </Link>
            </>
          ) : (
            <button type="button" onClick={add} className={`${FILLED} min-h-11 px-4.5`}>
              Passer à {servings}
              <span className="sr-only"> {servings > 1 ? 'portions' : 'portion'}</span>
            </button>
          )}
        </>
      )}
    </fieldset>
  )
}
