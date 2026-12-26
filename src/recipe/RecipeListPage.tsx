import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import type { RecipeQuery } from '../api/types'
import { PageHeader } from '../app/PageHeader'
import { type Block, toBlocks } from './blocks'
import { FilterPanel } from './FilterPanel'
import { ALLERGEN_LABELS, DIET_LABELS, SEASON_LABELS, TYPE_LABELS } from './labels'
import { useRecipeList } from './list'
import { describeMaxDuration, toggle, toSearchParams } from './query'
import { RecipeCard } from './RecipeCard'
import { SearchField } from './SearchField'

export function RecipeListPage() {
  const { query, recipes, hasNext, loadMore } = useRecipeList()
  const [filtering, setFiltering] = useState(false)
  const navigate = useNavigate()

  const change = (next: Partial<RecipeQuery>) =>
    navigate({ search: toSearchParams({ ...query, ...next }).toString() }, { replace: true })

  return (
    <>
      <PageHeader title="On cuisine quoi ?" documentTitle="Recettes">
        <div className="flex flex-wrap gap-2 md:gap-3">
          <SearchField value={query.search} onSearch={(search) => change({ search })} />
          <Chip pressed={query.recommended} onClick={() => change({ recommended: !query.recommended })}>
            Recommandées
          </Chip>
          <Chip onClick={() => setFiltering(true)}>Filtres</Chip>
          {query.types.map((type) => (
            <ActiveFilter key={type} onRemove={() => change({ types: toggle(query.types, type) })}>
              {TYPE_LABELS[type]}
            </ActiveFilter>
          ))}
          {query.diets.map((diet) => (
            <ActiveFilter key={diet} onRemove={() => change({ diets: toggle(query.diets, diet) })}>
              {DIET_LABELS[diet]}
            </ActiveFilter>
          ))}
          {query.excludedAllergens.map((allergen) => (
            <ActiveFilter
              key={allergen}
              onRemove={() => change({ excludedAllergens: toggle(query.excludedAllergens, allergen) })}
            >
              Sans {ALLERGEN_LABELS[allergen].toLowerCase()}
            </ActiveFilter>
          ))}
          {query.seasons.map((season) => (
            <ActiveFilter key={season} onRemove={() => change({ seasons: toggle(query.seasons, season) })}>
              {SEASON_LABELS[season]}
            </ActiveFilter>
          ))}
          {query.maxDuration && (
            <ActiveFilter onRemove={() => change({ maxDuration: undefined })}>
              {describeMaxDuration(query)}
            </ActiveFilter>
          )}
          {query.maxCalories && (
            <ActiveFilter onRemove={() => change({ maxCalories: undefined })}>
              {query.maxCalories} kcal max
            </ActiveFilter>
          )}
        </div>
      </PageHeader>
      {filtering && (
        <FilterPanel query={query} onApply={(next) => change(next)} onClose={() => setFiltering(false)} />
      )}
      <main className="mx-auto flex max-w-7xl flex-col gap-6.5 px-4 pt-5 pb-9 md:px-16 lg:gap-10 lg:pt-10">
        {toBlocks(recipes).map((block) => (
          <BlockGrid key={block.featured.id} block={block} />
        ))}
        {recipes.length === 0 && (
          <div className="flex flex-col items-start gap-5 py-6 text-lg">
            <p>Aucune recette ne correspond à votre recherche.</p>
            <button
              type="button"
              onClick={() => navigate({ search: '' }, { replace: true })}
              className="min-h-12 rounded-full bg-sun px-6 font-bold text-ink"
            >
              Effacer les filtres
            </button>
          </div>
        )}
        <p role="status" className="sr-only">
          {recipes.length} recettes affichées
        </p>
        {hasNext && <LoadMore count={recipes.length} onLoad={loadMore} />}
      </main>
    </>
  )
}

/** Deux colonnes sur un téléphone, une seule si le texte est agrandi. */
function BlockGrid({ block: { before, featured, after } }: { block: Block }) {
  return (
    <ul
      className={`grid grid-cols-[repeat(auto-fit,minmax(min(100%,max(8rem,40%)),1fr))] gap-x-4 gap-y-6.5 lg:gap-x-6 lg:gap-y-8 ${
        before.length > 0 ? 'lg:grid-cols-[1fr_1fr_2fr]' : 'lg:grid-cols-[2fr_1fr_1fr]'
      }`}
    >
      {before.map((recipe) => (
        <li key={recipe.id} className="min-w-0">
          <RecipeCard recipe={recipe} />
        </li>
      ))}
      <li
        className={`col-span-full min-w-0 lg:col-span-1 lg:row-span-2 lg:min-h-125 ${
          before.length > 0 ? 'lg:col-start-3 lg:row-start-1' : ''
        }`}
      >
        <RecipeCard recipe={featured} featured />
      </li>
      {after.map((recipe) => (
        <li key={recipe.id} className="min-w-0">
          <RecipeCard recipe={recipe} />
        </li>
      ))}
    </ul>
  )
}

type LoadMoreProps = { count: number; onLoad: () => void }

/** Charge la suite un peu avant d'arriver en bas. Le bouton sert de repli. */
function LoadMore({ count, onLoad }: LoadMoreProps) {
  const button = useRef<HTMLButtonElement>(null)
  const load = useEffectEvent(onLoad)

  // biome-ignore lint/correctness/useExhaustiveDependencies: après chaque page, vérifier si le bas est encore visible
  useEffect(() => {
    if (!button.current) return
    const observer = new IntersectionObserver(([entry]) => entry?.isIntersecting && load(), {
      rootMargin: '600px',
    })
    observer.observe(button.current)
    return () => observer.disconnect()
  }, [count])

  return (
    <button
      ref={button}
      type="button"
      onClick={onLoad}
      className="min-h-12 self-center rounded-full border-[1.5px] border-control px-6 font-semibold"
    >
      Afficher plus
    </button>
  )
}

type ChipProps = { pressed?: boolean; onClick: () => void; children: ReactNode }

function Chip({ pressed, onClick, children }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className="min-h-11 rounded-full border-[1.5px] border-brand-line px-3.5 font-semibold text-[0.9375rem] aria-pressed:border-sun aria-pressed:bg-sun aria-pressed:text-ink md:min-h-12 md:px-5 md:text-base"
    >
      {children}
    </button>
  )
}

function ActiveFilter({ onRemove, children }: { onRemove: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onRemove}
      className="min-h-11 rounded-full border-[1.5px] border-sun bg-sun px-3.5 font-semibold text-[0.9375rem] text-ink md:min-h-12 md:px-5 md:text-base"
    >
      {children} <span aria-hidden="true">×</span>
      <span className="sr-only">, retirer ce filtre</span>
    </button>
  )
}
