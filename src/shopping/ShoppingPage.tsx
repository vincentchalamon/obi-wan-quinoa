import { type FormEvent, type ReactNode, useRef, useState } from 'react'
import { data, Link } from 'react-router'
import { recipes } from '../api/recipes'
import type { Recipe } from '../api/types'
import { PageHeader } from '../app/PageHeader'
import { UndoDelay } from '../cooking/UndoDelay'
import { formatQuantity } from '../recipe/quantity'
import { RecipePhoto } from '../recipe/RecipePhoto'
import { formatServings } from '../recipe/servings'
import { settings } from '../settings/settings'
import { AISLE_LABELS, findAisle } from './aisles'
import {
  addArticle,
  check,
  describeRow,
  findLastDrop,
  findRecipes,
  type Item,
  type Row,
  toAisles,
  toRows,
} from './shopping'
import { drop, shop, shopping, undoDrop } from './state'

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
  const lastDrop = findLastDrop(items)
  const checkedBefore = toRows(items.filter(isPutAway))

  function toggle({ ids, checked }: Row) {
    shop((current) => check(current, ids, !checked))
    // Décoché, un article revient dans son rayon, et y reste s'il est coché de nouveau.
    setPutAway(putAway.filter((id) => !ids.includes(id)))
  }

  return (
    <>
      <PageHeader title="Courses">
        <AddArticle />
      </PageHeader>
      <p role="status" className="sr-only">
        {lastDrop && `Retiré : ${lastDrop.label}. Le bouton permet encore d'annuler.`}
      </p>
      <main className="mx-auto max-w-7xl px-4 pt-5 pb-5 md:px-16 lg:pt-10">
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
                    <div className="flex min-h-13 items-center">
                      <Title>{AISLE_LABELS[aisle]}</Title>
                    </div>
                    <Rows rows={rows} onToggle={toggle} />
                  </section>
                ))}
              </div>
              {checkedBefore.length > 0 && (
                <details className="group mb-7 border-line border-y">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 font-bold text-lg [&::-webkit-details-marker]:hidden">
                    {describeChecked(checkedBefore.filter(({ dropped }) => !dropped).length)}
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
              <DropButtons />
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
    setMessage(`Ajouté dans ${AISLE_LABELS[findAisle(name)]} : ${name}`)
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

function Rows({ rows, onToggle }: { rows: Row[]; onToggle: (row: Row) => void }) {
  const { units } = settings.use()

  return (
    <ul>
      {rows.map((row) => {
        const by = `row/${row.key}`
        const name = describeRow(row)
        return (
          <li key={row.key} className="flex items-center border-line border-t">
            <label
              className={`flex min-h-14 min-w-0 grow items-center gap-3.5 py-2 has-checked:text-muted has-checked:line-through ${row.dropped ? 'opacity-45' : ''}`}
            >
              <input
                type="checkbox"
                checked={row.checked}
                disabled={!!row.dropped}
                onChange={() => onToggle(row)}
                className="size-7 shrink-0 accent-accent"
              />
              <span className="flex min-w-0 grow flex-wrap items-center justify-end gap-x-4">
                <span className="min-w-0 flex-[1_1_8rem] leading-snug">
                  <span className="block font-semibold text-lg leading-snug first-letter:uppercase">
                    {name}
                  </span>
                </span>
                {row.dropped?.by !== by && (
                  <span className="text-right font-bold text-[1.0625rem]">
                    {row.quantities.map((quantity) => formatQuantity(quantity, units)).join(' + ')}
                  </span>
                )}
              </span>
            </label>
            {(!row.dropped || row.dropped.by === by) && (
              <Remove
                label={name}
                at={row.dropped?.at}
                onDrop={() => drop(by, name, ({ id }) => row.ids.includes(id))}
                onUndo={() => undoDrop(by)}
              />
            )}
          </li>
        )
      })}
    </ul>
  )
}

type RemoveProps = { label: string; at?: number; onDrop: () => void; onUndo: () => void }

/** Une croix, puis "Annuler" qui se vide : le même bouton, le focus n'est pas perdu. */
function Remove({ label, at, onDrop, onUndo }: RemoveProps) {
  return (
    <button
      type="button"
      aria-label={at ? `Annuler : ${label}` : `Retirer : ${label}`}
      onClick={at ? onUndo : onDrop}
      data-undo={at ? 'shopping' : undefined}
      className={`relative flex h-11 min-w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl font-bold ${at ? 'bg-surface text-accent' : '-mr-2.5 text-muted'}`}
    >
      {at ? (
        <>
          <UndoDelay at={at} className="bg-line" />
          <span className="relative px-4">Annuler</span>
        </>
      ) : (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          className="size-5.5"
        >
          <path d="M7 7l10 10M17 7L7 17" />
        </svg>
      )}
    </button>
  )
}

/** Retirer ce qui est coché, s'il reste autre chose, et vider toute la liste. */
function DropButtons() {
  const { items } = shopping.use()
  const isDropping = items.some(({ dropped }) => dropped?.by === 'checked')
  const left = items.filter(({ dropped }) => !dropped)
  const partial = left.some(({ checked }) => checked) && left.some(({ checked }) => !checked)

  return (
    <div className="flex flex-col gap-3">
      {(partial || isDropping) && (
        <DropButton
          by="checked"
          label="articles cochés"
          match={({ checked }) => checked}
          className="bg-accent text-ground"
        >
          Retirer les articles cochés
        </DropButton>
      )}
      <DropButton by="all" label="toute la liste" match={() => true} className="bg-danger text-ground">
        Vider la liste
      </DropButton>
    </div>
  )
}

type DropButtonProps = {
  by: string
  label: string
  match: (item: Item) => boolean
  className: string
  children: string
}

function DropButton({ by, label, match, className, children }: DropButtonProps) {
  const at = shopping.use().items.find(({ dropped }) => dropped?.by === by)?.dropped?.at

  return (
    <button
      type="button"
      onClick={() => (at ? undoDrop(by) : drop(by, label, match))}
      data-undo={at ? 'shopping' : undefined}
      className={`relative min-h-13 overflow-hidden rounded-full px-5 py-2 font-bold text-[1.0625rem] ${at ? 'bg-tint text-accent' : className}`}
    >
      {at && <UndoDelay at={at} className="bg-line" />}
      <span className="relative">{at ? 'Annuler' : children}</span>
    </button>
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
  const by = `recipe/${id}`
  const isOwn = (item: Item) => item.recipe?.id === id
  const items = shopping.use().items.filter(isOwn)
  const own = items.find(({ dropped }) => dropped?.by === by)?.dropped
  const gone = items.every(({ dropped }) => dropped)

  return (
    <li className="flex flex-wrap items-center justify-end gap-x-3.5 gap-y-2">
      <Link
        to={`/recipes/${id}?servings=${servings}`}
        state={{ fromParent: true, fromShopping: true }}
        className={`group flex min-w-0 flex-[1_1_12rem] items-center gap-3.5 ${gone ? 'text-muted' : ''}`}
      >
        <span className={`relative size-16 shrink-0 overflow-hidden rounded-xl ${gone ? 'opacity-45' : ''}`}>
          <RecipePhoto recipe={recipe} small />
        </span>
        <span className="min-w-0">
          <span className="block font-bold text-lg leading-tight group-hover:underline">{title}</span>
          <span className="block text-[0.9375rem] text-muted">{formatServings(servings)}</span>
        </span>
      </Link>
      {(!gone || own) && (
        <Remove
          label={title}
          at={own?.at}
          onDrop={() => drop(by, title, isOwn)}
          onUndo={() => undoDrop(by)}
        />
      )}
    </li>
  )
}
