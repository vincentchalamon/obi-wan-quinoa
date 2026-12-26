import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { data, Link } from 'react-router'
import { recipes } from '../api/recipes'
import type { Recipe } from '../api/types'
import { IconButton } from '../app/IconButton'
import { PageHeader } from '../app/PageHeader'
import { formatQuantity } from '../recipe/quantity'
import { RecipePhoto } from '../recipe/RecipePhoto'
import { formatServings } from '../recipe/servings'
import { settings } from '../settings/settings'
import { AISLE_LABELS } from './aisles'
import { describeCount } from './ShoppingCount'
import {
  addArticle,
  aisleOf,
  check,
  clear,
  findRecipes,
  type Row,
  removeRecipe,
  toAisles,
  toRows,
} from './shopping'
import { shop, shopping, undo } from './state'

/** Désactivée dans les réglages, la page n'existe pas. */
export function shoppingLoader() {
  if (!settings.get().shopping) throw data(null, { status: 404 })
  return null
}

export function ShoppingPage() {
  const { items } = shopping.use()
  // Coché avant d'ouvrir la page : rangé à part. Coché depuis : barré sur place, rien ne bouge sous le doigt.
  const [putAway, setPutAway] = useState(() => items.filter(({ checked }) => checked).map(({ id }) => id))
  const isPutAway = ({ id, checked }: { id: string; checked: boolean }) => checked && putAway.includes(id)
  const aisles = toAisles(items.filter((item) => !isPutAway(item)))
  const checkedBefore = toRows(items.filter(isPutAway))
  const left = toRows(items.filter(({ checked }) => !checked)).length

  useEffect(() => () => undo.set(undefined), [])

  function toggle({ ids, checked }: Row) {
    shop((current) => check(current, ids, !checked))
    // Décoché, un article revient dans son rayon, et y reste s'il est coché de nouveau.
    setPutAway(putAway.filter((id) => !ids.includes(id)))
  }

  return (
    <>
      <PageHeader title="Courses">
        {items.length > 0 && (
          <p className="text-brand-muted text-lg">{left > 0 ? describeCount(left) : 'Tout est pris'}</p>
        )}
        <AddArticle />
      </PageHeader>
      <main className="mx-auto max-w-7xl px-4 py-5 md:px-16 lg:py-10">
        {items.length === 0 ? (
          <div className="flex flex-col items-start gap-5 text-lg">
            <p>Votre liste est vide. Ouvrez une recette, puis touchez "Ajouter aux courses".</p>
            <Link to="/" className="flex min-h-12 items-center rounded-full bg-sun px-6 font-bold text-ink">
              Voir les recettes
            </Link>
          </div>
        ) : (
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-14">
            <div>
              <div className="lg:columns-2 lg:gap-14">
                {aisles.map(({ aisle, rows }) => (
                  <section key={aisle} className="break-inside-avoid pb-7">
                    <div className="flex min-h-13 flex-wrap items-center justify-between gap-x-3">
                      <Title>{AISLE_LABELS[aisle]}</Title>
                      {aisle === 'CUPBOARD' && <CheckAll rows={rows} />}
                    </div>
                    <Rows rows={rows} onToggle={toggle} />
                  </section>
                ))}
              </div>
              {checkedBefore.length > 0 && (
                <details className="group mb-7 border-line border-y">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 font-bold text-lg [&::-webkit-details-marker]:hidden">
                    {describeChecked(checkedBefore.length)}
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="size-5.5 shrink-0 group-open:rotate-180"
                    >
                      <path d="M6 9l6 6 6-6" />
                    </svg>
                  </summary>
                  <Rows rows={checkedBefore} onToggle={toggle} />
                </details>
              )}
            </div>
            <div className="flex flex-col gap-7">
              <ShoppingRecipes />
              <Clear done={left === 0} />
            </div>
          </div>
        )}
      </main>
    </>
  )
}

function describeChecked(count: number): string {
  return `${count} ${count > 1 ? 'articles cochés' : 'article coché'}`
}

/** Le bouton touché disparaît, ou la page change sous lui : le focus va au titre. */
function focusTitle() {
  document.querySelector('h1')?.focus({ preventScroll: true })
}

/** Le champ garde le focus : on ajoute souvent plusieurs articles à la suite. */
function AddArticle() {
  const input = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState('')

  function add(event: FormEvent) {
    event.preventDefault()
    if (!input.current) return
    const name = input.current.value.trim()
    input.current.value = ''
    input.current.focus()
    if (!name) return
    shop((items) => addArticle(items, name))
    setMessage(`Ajouté dans ${AISLE_LABELS[aisleOf({ name })]} : ${name}`)
  }

  return (
    <form onSubmit={add} className="flex w-full flex-col gap-2 md:max-w-125">
      <div className="flex min-h-13 items-center gap-2 rounded-full bg-field pr-1 pl-4.5 text-text has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-sun has-[input:focus-visible]:outline-offset-2">
        <input
          ref={input}
          aria-label="Ajouter un article"
          placeholder="Ajouter un article"
          autoComplete="off"
          enterKeyHint="enter"
          className="min-h-11 min-w-0 grow bg-transparent font-medium placeholder:text-muted placeholder:opacity-100 focus-visible:shadow-none focus-visible:outline-none"
        />
        <button
          type="submit"
          aria-label="Ajouter"
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-ground"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            className="size-6"
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      </div>
      <p role="status" className="text-brand-muted empty:hidden">
        {message}
      </p>
    </form>
  )
}

function Title({ children }: { children: ReactNode }) {
  return <h2 className="font-extrabold font-title text-[1.625rem] leading-tight">{children}</h2>
}

/** Sel, huile, farine... : d'un seul geste, avant de partir. */
function CheckAll({ rows }: { rows: Row[] }) {
  const left = rows.filter(({ checked }) => !checked)
  const ids = left.flatMap((row) => row.ids)

  return (
    <button
      type="button"
      aria-disabled={left.length === 0}
      onClick={
        left.length === 0
          ? undefined
          : () => shop((items) => check(items, ids, true), `${describeChecked(left.length)}.`)
      }
      className="min-h-11 rounded-full border-[1.5px] border-control px-4 font-semibold aria-disabled:opacity-40"
    >
      J'ai tout
    </button>
  )
}

function Rows({ rows, onToggle }: { rows: Row[]; onToggle: (row: Row) => void }) {
  const { units } = settings.use()

  return (
    <ul>
      {rows.map((row) => (
        <li key={row.key} className="border-line border-t">
          <label className="flex min-h-14 items-center gap-3.5 py-2 has-checked:text-muted has-checked:line-through">
            <input
              type="checkbox"
              checked={row.checked}
              onChange={() => onToggle(row)}
              className="size-7 shrink-0 accent-accent"
            />
            <span className="flex min-w-0 grow flex-wrap items-center justify-end gap-x-4">
              <span className="min-w-0 flex-[1_1_8rem] leading-snug">
                <span className="block font-semibold text-lg leading-snug first-letter:uppercase">
                  {row.name}
                </span>
                {row.note && <span className="block text-[0.9375rem] text-muted">{row.note}</span>}
              </span>
              <span className="text-right font-bold text-[1.0625rem]">
                {row.quantities.map((quantity) => formatQuantity(quantity, units)).join(' + ')}
              </span>
            </span>
          </label>
        </li>
      ))}
    </ul>
  )
}

/** Une recette supprimée depuis n'apparaît plus, mais ses articles restent. */
function ShoppingRecipes() {
  const listed = findRecipes(shopping.use().items).flatMap(({ id, servings }) => {
    const recipe = recipes.find((other) => other.id === id)
    return recipe ? [{ recipe, servings }] : []
  })
  if (listed.length === 0) return null

  return (
    <section className="flex flex-col gap-4 lg:pt-2.5">
      <Title>Pour {listed.length > 1 ? 'ces recettes' : 'cette recette'}</Title>
      <ul className="flex flex-col gap-4">
        {listed.map(({ recipe, servings }) => (
          <ShoppingRecipe key={recipe.id} recipe={recipe} servings={servings} />
        ))}
      </ul>
    </section>
  )
}

function ShoppingRecipe({ recipe, servings }: { recipe: Recipe; servings: number }) {
  const { id, title } = recipe

  return (
    <li className="flex flex-wrap items-center justify-end gap-x-3.5 gap-y-2">
      <Link
        to={`/recipes/${id}?servings=${servings}`}
        state={{ fromParent: true, fromShopping: true }}
        className="group flex min-w-0 flex-[1_1_12rem] items-center gap-3.5"
      >
        <span className="relative size-16 shrink-0 overflow-hidden rounded-xl">
          <RecipePhoto recipe={recipe} small />
        </span>
        <span className="min-w-0">
          <span className="block font-bold text-lg leading-tight group-hover:underline">{title}</span>
          <span className="block text-[0.9375rem] text-muted">{formatServings(servings)}</span>
        </span>
      </Link>
      <IconButton
        label={`Retirer ${title} des courses`}
        path="M6 6l12 12M18 6L6 18"
        onClick={() => {
          shop((items) => removeRecipe(items, id), `${title} : ingrédients retirés.`)
          focusTitle()
        }}
      />
    </li>
  )
}

/** Un seul bouton : retire ce qui est coché, ou vide la liste s'il ne reste rien d'autre à faire. */
function Clear({ done }: { done: boolean }) {
  const count = toRows(shopping.use().items.filter(({ checked }) => checked)).length
  const partial = count > 0 && !done
  const label = partial
    ? `Retirer ${count > 1 ? `les ${describeChecked(count)}` : "l'article coché"}`
    : 'Vider la liste'

  return (
    <button
      type="button"
      onClick={() => {
        shop(
          clear,
          partial ? `${count} ${count > 1 ? 'articles retirés' : 'article retiré'}.` : 'Liste vidée.',
        )
        focusTitle()
      }}
      className={`min-h-13 rounded-full px-5 py-2 font-bold text-[1.0625rem] ${done ? 'bg-sun text-ink' : 'border-[1.5px] border-control'}`}
    >
      {label}
    </button>
  )
}
