import { type FormEvent, type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { countRecipes } from '../api/recipes'
import { ALLERGENS, DIETS, RECIPE_TYPES, type RecipeQuery, SEASONS } from '../api/types'
import { Segmented } from '../app/Segmented'
import { formatDuration } from './duration'
import { ALLERGEN_LABELS, DIET_LABELS, SEASON_LABELS, TYPE_LABELS } from './labels'
import { CALORIES, DURATIONS, describeMaxDuration, parseQuery, toggle } from './query'
import { Scale } from './Scale'

type Props = { query: RecipeQuery; onApply: (query: RecipeQuery) => void; onClose: () => void }

/** Les choix ne s'appliquent qu'avec "Voir les recettes". */
export function FilterPanel({ query, onApply, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState(query)
  const { recommended, types, diets, excludedAllergens, seasons, maxDuration, restExcluded, maxCalories } =
    draft
  const change = (next: Partial<RecipeQuery>) => setDraft({ ...draft, ...next })
  const count = countRecipes(draft)
  const result = count === 0 ? 'Aucune recette' : `Voir ${count} recette${count > 1 ? 's' : ''}`

  // Ouvert avant les effets des enfants : l'échelle a besoin de sa largeur pour se placer.
  useLayoutEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
  }, [])

  function apply(event: FormEvent) {
    event.preventDefault()
    if (count === 0) return
    onApply(draft)
    dialog.current?.close()
  }

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      closedby="any"
      aria-labelledby="filters-title"
      className="m-0 size-full max-h-none max-w-none bg-ground text-text backdrop:bg-ink/60 md:ml-auto md:max-w-md"
    >
      <form onSubmit={apply} className="flex min-h-full flex-col">
        <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-y-2 bg-brand px-4 pt-[calc(var(--safe-top)+0.625rem)] pb-2.5 text-white">
          <h2 id="filters-title" className="font-extrabold font-title text-[1.75rem] leading-none">
            Filtres
          </h2>
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="min-h-11 rounded-full border-[1.5px] border-brand-line px-4 font-semibold"
          >
            Fermer
          </button>
        </div>
        <div className="flex grow flex-col gap-6.5 px-4 py-5.5">
          <Group title="Sélection">
            <Choice checked={recommended} onChange={() => change({ recommended: !recommended })}>
              Recommandées
            </Choice>
          </Group>
          <Group title="Type de repas">
            {RECIPE_TYPES.map((type) => (
              <Choice
                key={type}
                checked={types.includes(type)}
                onChange={() => change({ types: toggle(types, type) })}
              >
                {TYPE_LABELS[type]}
              </Choice>
            ))}
          </Group>
          <Group title="Régime">
            {DIETS.map((diet) => (
              <Choice
                key={diet}
                checked={diets.includes(diet)}
                onChange={() => change({ diets: toggle(diets, diet) })}
              >
                {DIET_LABELS[diet]}
              </Choice>
            ))}
          </Group>
          <Group title="Allergènes à éviter">
            {ALLERGENS.map((allergen) => (
              <Choice
                key={allergen}
                checked={excludedAllergens.includes(allergen)}
                onChange={() => change({ excludedAllergens: toggle(excludedAllergens, allergen) })}
              >
                {ALLERGEN_LABELS[allergen]}
              </Choice>
            ))}
            <p className="w-full text-[0.9375rem] text-muted">
              D'après les ingrédients. Des traces restent possibles : vérifiez les étiquettes.
            </p>
          </Group>
          <Group title="Saison">
            {SEASONS.map((season) => (
              <Choice
                key={season}
                checked={seasons.includes(season)}
                onChange={() => change({ seasons: toggle(seasons, season) })}
              >
                {SEASON_LABELS[season]}
              </Choice>
            ))}
          </Group>
          <Group title="Durée" value={describeMaxDuration(draft)}>
            <Scale
              name="duration"
              stops={DURATIONS}
              value={maxDuration}
              // L'unité sous le nombre : "20 min", "30 min" et "45 min" se toucheraient.
              format={(minutes) => formatDuration(minutes * 60).replace('\u00a0min', '\nmin')}
              onChange={(duration) => change({ maxDuration: duration })}
            />
            {maxDuration && (
              <div className="w-full pt-1">
                <Segmented
                  name="rest"
                  options={[
                    { value: 'included', label: 'Repos compris' },
                    { value: 'excluded', label: 'Repos exclu' },
                  ]}
                  value={restExcluded ? 'excluded' : 'included'}
                  onChange={(rest) => change({ restExcluded: rest === 'excluded' })}
                />
              </div>
            )}
          </Group>
          <Group title="Calories par portion" value={maxCalories && `${maxCalories} kcal max`}>
            <Scale
              name="calories"
              stops={CALORIES}
              value={maxCalories}
              format={String}
              onChange={(calories) => change({ maxCalories: calories })}
            />
          </Group>
        </div>
        <div className="sticky bottom-0 flex flex-wrap gap-3 border-line border-t bg-surface px-4 pt-3 pb-[calc(var(--safe-bottom)+1rem)]">
          <button
            type="button"
            onClick={() => setDraft({ ...parseQuery(new URLSearchParams()), search: query.search })}
            className="min-h-14 rounded-full border-[1.5px] border-control px-5 font-semibold text-[1.0625rem]"
          >
            Effacer
          </button>
          <button
            type="submit"
            aria-disabled={count === 0}
            className="min-h-14 grow rounded-full bg-accent px-5 font-bold text-ground text-lg aria-disabled:opacity-40"
          >
            {result}
          </button>
          <p role="status" className="sr-only">
            {result}
          </p>
        </div>
      </form>
    </dialog>
  )
}

/** `value` : la limite choisie, en toutes lettres. */
function Group({ title, value, children }: { title: string; value?: ReactNode; children: ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-3 flex w-full flex-wrap justify-between gap-x-3 font-bold text-lg">
        {title} {value && <span className="font-semibold text-accent">{value}</span>}
      </legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  )
}

type ChoiceProps = { checked: boolean; onChange: () => void; children: ReactNode }

function Choice({ checked, onChange, children }: ChoiceProps) {
  return (
    <label className="relative flex min-h-11 max-w-full items-center rounded-full border-[1.5px] border-control bg-field px-4 font-semibold has-checked:border-accent has-checked:bg-accent has-checked:text-ground has-focus-visible:outline-3 has-focus-visible:outline-sun has-focus-visible:outline-offset-2">
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        className="absolute inset-0 cursor-pointer opacity-0"
      />
      {checked && (
        <span aria-hidden="true" className="mr-1.5">
          ✓
        </span>
      )}
      <span className="min-w-0 hyphens-auto">{children}</span>
    </label>
  )
}
