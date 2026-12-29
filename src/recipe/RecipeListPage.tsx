import { type ReactNode, useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { unreadable } from '../api/mine'
import { mine } from '../api/recipes'
import type { RecipeQuery } from '../api/types'
import { MenuButton } from '../app/Nav'
import { PageHeader } from '../app/PageHeader'
import { BackupReminder } from '../backup/BackupReminder'
import { CameraIcon } from '../fridge/CameraIcon'
import { PendingImport } from '../import/PendingImport'
import { settings } from '../settings/settings'
import { type Block, toBlocks } from './blocks'
import { FilterPanel } from './FilterPanel'
import { ALLERGEN_LABELS, DIET_LABELS, SEASON_LABELS, TYPE_LABELS } from './labels'
import { useRecipeList } from './list'
import { NoRecipe } from './NoRecipe'
import { describeMaxDuration, toggle, toSearchParams } from './query'
import { RecipeCard } from './RecipeCard'
import { SearchField } from './SearchField'

export function RecipeListPage() {
  const { query, recipes, hasNext, loadMore } = useRecipeList()
  const [filtering, setFiltering] = useState(false)
  const navigate = useNavigate()
  const hasMine = mine.use().length > 0

  const { header, bar, stuck, scrollToResults } = useStickyBar()

  function change(next: Partial<RecipeQuery>) {
    scrollToResults()
    navigate(
      { search: toSearchParams({ ...query, ...next }).toString() },
      { replace: true, preventScrollReset: true },
    )
  }
  const { foods, recommended, types, diets, excludedAllergens, seasons, maxDuration, maxCalories } = query
  const count =
    [types, diets, excludedAllergens, seasons].flat().length +
    [recommended, query.mine, maxDuration, maxCalories].filter(Boolean).length

  return (
    <>
      {/* Sorti de l'écran, il laisse son menu à la barre : un seul bouton pour le clavier et les lecteurs d'écran. */}
      <div ref={header}>
        <PageHeader title="On cuisine quoi ?" documentTitle="Recettes" home hideMenu={stuck} />
      </div>
      {/* La barre reste sous l'heure et la batterie : ce qui défile n'apparaît pas derrière elles. */}
      <div className="fixed inset-x-0 top-0 z-10 h-(--safe-top) bg-brand" />
      <div
        ref={bar}
        className="sticky top-(--safe-top) z-10 bg-brand text-white shadow-[0_1px_0_var(--color-brand),0_-1px_0_var(--color-brand)]"
      >
        <div className="mx-auto flex max-w-7xl items-start gap-2 px-4 py-2 md:px-16">
          <div className="relative min-w-0 grow md:max-w-125">
            {stuck && (
              <MenuButton className="absolute top-0.5 -left-0.5 z-1 pl-2 text-accent [&_svg]:size-5.5" />
            )}
            <SearchField value={query.search} onSearch={(search) => change({ search })} hasMenu={stuck} />
          </div>
          <FilterButton count={count} onClick={() => setFiltering(true)} />
        </div>
      </div>
      <section aria-label="Filtres" className="bg-brand text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap gap-2 px-4 pt-1 pb-5 md:gap-3 md:px-16 md:pb-8">
          <Chip pressed={recommended} onClick={() => change({ recommended: !recommended })}>
            Recommandées
          </Chip>
          {hasMine && (
            <Chip pressed={query.mine} onClick={() => change({ mine: !query.mine })}>
              Mes recettes
            </Chip>
          )}
          {settings.use().fridge && (
            <Link to="/fridge" viewTransition state={{ fromParent: true }} className={CHIP}>
              <CameraIcon className="size-5" />
              Dans mon frigo
            </Link>
          )}
          {foods.length > 0 && (
            <ActiveFilter onRemove={() => change({ foods: [] })}>
              Avec {foods.length > 2 ? `${foods.length} produits` : foods.join(' ou ')}
            </ActiveFilter>
          )}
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
      </section>
      {filtering && <FilterPanel query={query} onApply={change} onClose={() => setFiltering(false)} />}
      <main className="mx-auto flex max-w-7xl flex-col gap-6.5 px-4 pt-5 pb-24 md:px-16 lg:gap-10 lg:pt-10">
        <PendingImport />
        <BackupReminder />
        {unreadable.use() && (
          <p className="text-lg">
            Vos recettes importées n'ont pas pu être lues. Fermez l'application, puis rouvrez-la.
          </p>
        )}
        {toBlocks(recipes, foods.length > 0).map((block) => (
          <BlockGrid key={block.featured.id} block={block} foods={foods} />
        ))}
        {recipes.length === 0 && <NoRecipe query={query} onChange={change} />}
        <p role="status" className="sr-only">
          {recipes.length} recettes affichées
        </p>
        {hasNext && <LoadMore count={recipes.length} onLoad={loadMore} />}
      </main>
    </>
  )
}

/** La recherche et les filtres restent en haut quand le titre est sorti de l'écran. */
function useStickyBar() {
  const header = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const [stuck, setStuck] = useState(false)

  /** Négatif une fois la barre collée : ce qui a défilé dessous. */
  const measure = useCallback(() => {
    if (!bar.current || !header.current) return 0
    return (
      header.current.getBoundingClientRect().bottom - Number.parseFloat(getComputedStyle(bar.current).top)
    )
  }, [])

  useEffect(() => {
    const update = () => setStuck(measure() <= 0)
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [measure])

  /** Les nouveaux résultats commencent juste sous la barre, qui ne bouge pas sous le doigt. */
  function scrollToResults() {
    const offset = measure()
    if (offset < 0) window.scrollBy({ top: offset, behavior: 'instant' })
  }

  return { header, bar, stuck, scrollToResults }
}

function FilterButton({ count, onClick }: { count: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="Filtres"
      className="relative flex size-12 shrink-0 items-center justify-center rounded-full border-[1.5px] border-brand-line"
    >
      <span className="sr-only">Filtres</span>
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        className="size-6"
      >
        <path d="M4 7h8M18 7h2M4 17h2M12 17h8" />
        <circle cx="15" cy="7" r="2.6" />
        <circle cx="9" cy="17" r="2.6" />
      </svg>
      {count > 0 && (
        <span className="absolute -top-1.5 -right-1 min-w-[1.6em] rounded-full bg-sun px-[0.35em] text-center font-bold text-ink text-sm leading-[1.6]">
          {count}
          <span className="sr-only"> {count > 1 ? 'actifs' : 'actif'}</span>
        </span>
      )}
    </button>
  )
}

/** Deux colonnes sur un téléphone, une seule si le texte est agrandi. */
function BlockGrid({ block: { before, featured, after }, foods }: { block: Block; foods: string[] }) {
  return (
    <ul
      className={`grid grid-cols-[repeat(auto-fit,minmax(min(100%,max(8rem,40%)),1fr))] gap-x-4 gap-y-6.5 lg:gap-x-6 lg:gap-y-8 ${
        before.length > 0 ? 'lg:grid-cols-[1fr_1fr_2fr]' : 'lg:grid-cols-[2fr_1fr_1fr]'
      }`}
    >
      {before.map((recipe) => (
        <li key={recipe.id} className="min-w-0">
          <RecipeCard recipe={recipe} foods={foods} />
        </li>
      ))}
      <li
        className={`col-span-full min-w-0 lg:col-span-1 lg:row-span-2 lg:min-h-125 ${
          before.length > 0 ? 'lg:col-start-3 lg:row-start-1' : ''
        }`}
      >
        <RecipeCard recipe={featured} featured foods={foods} />
      </li>
      {after.map((recipe) => (
        <li key={recipe.id} className="min-w-0">
          <RecipeCard recipe={recipe} foods={foods} />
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

const CHIP =
  'flex min-h-11 items-center gap-2 rounded-full border-[1.5px] border-brand-line px-3.5 font-semibold text-[0.9375rem] aria-pressed:border-sun aria-pressed:bg-sun aria-pressed:text-ink md:min-h-12 md:px-5 md:text-base'

type ChipProps = { pressed?: boolean; onClick: () => void; children: ReactNode }

function Chip({ pressed, onClick, children }: ChipProps) {
  return (
    <button type="button" aria-pressed={pressed} onClick={onClick} className={CHIP}>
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
