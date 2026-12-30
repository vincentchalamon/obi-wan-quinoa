import { type ReactNode, useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import { RECIPE_TYPES, type RecipeType } from '../api/types'
import { ActionBar } from '../app/ActionBar'
import { IconButton } from '../app/IconButton'
import { PageTitle } from '../app/PageTitle'
import { type Answers, readContents } from '../recipe/allergens'
import { formatDuration, parseDuration } from '../recipe/duration'
import { TYPE_LABELS } from '../recipe/labels'
import { products } from '../recipe/products'
import { formatQuantity } from '../recipe/quantity'
import { MAX_SERVINGS } from '../recipe/servings'
import { TimerIcon } from '../recipe/TimerIcon'
import { settings } from '../settings/settings'
import { DEFAULT_SERVINGS, type Draft, type DraftLine, type DraftStep, findProblem } from './draft'
import { parseIngredient } from './ingredient'
import { ErrorMark, IngredientEditor, StepEditor } from './LineEditor'
import { findError, isUnderstood, splitSum, suggest } from './line'
import { PhotoField, type PhotoStatus } from './PhotoField'
import { ScannedPages } from './ScannedPages'
import { readStep, tidy } from './steps'

type Props = {
  heading: string
  draft: Draft
  onChange: (changes: Partial<Draft>) => void
  close: { label: string; act: () => void }
  onSave: () => void
  /** En haut de la page. */
  notice?: string
  /** L'enregistrement a échoué. */
  failure?: ReactNode
  /** En bas de la page. */
  children?: ReactNode
}

/** Tous les textes d'une recette, à corriger. Toucher une ligne ouvre son éditeur. */
export function DraftEditor(props: Props) {
  const { heading, draft, onChange, close, onSave, notice, failure, children } = props
  const { answers } = products.use()
  const page = useRef<HTMLElement>(null)
  const [editing, setEditing] = useState<{ list: 'ingredients' | 'steps'; index: number }>()
  const { title, type, servings, minutes, cooking, pause, calories, ingredients, steps, tips } = draft
  const problem = findProblem(draft, answers)

  const [photoStatus, setPhotoStatus] = useState<PhotoStatus>('READY')
  /** "Enregistrer" touché avant que la photo soit prête : elle manquerait. */
  const [isWaiting, setWaiting] = useState(false)
  const endWait = useEffectEvent(() => {
    if (!isWaiting) return
    setWaiting(false)
    if (photoStatus === 'READY') save()
  })
  useEffect(() => {
    if (photoStatus !== 'REDUCING') endWait()
  }, [photoStatus])

  function save() {
    if (problem === undefined && photoStatus === 'REDUCING') setWaiting(true)
    else if (problem === undefined) onSave()
    else if (typeof problem === 'number') setEditing({ list: 'ingredients', index: problem })
    else if (typeof problem === 'object') setEditing({ list: 'steps', index: problem.lost })
    else page.current?.querySelector<HTMLElement>('[data-problem]')?.focus()
  }

  const edited = editing?.list === 'steps' ? steps[editing.index] : undefined
  const before = editing?.list === 'steps' ? steps[editing.index - 1] : undefined
  const isTimed = (step?: DraftStep) => !!step && !!readStep(step.text).duration
  // Une étape n'a qu'un minuteur : deux ne se joignent pas.
  const previous = edited && before?.text && !(isTimed(edited) && isTimed(before)) ? before : undefined
  const stopEditing = () => setEditing(undefined)

  return (
    <>
      <main ref={page} className="min-h-dvh pb-8">
        <PageTitle>{heading}</PageTitle>
        <header className="bg-brand pt-(--safe-top) text-white">
          <div className="mx-auto flex max-w-3xl flex-col gap-3 px-4 pt-3 pb-6">
            <h1 tabIndex={-1} className="font-semibold text-lg text-sun outline-none">
              {heading}
            </h1>
            <textarea
              value={title}
              onChange={(event) => onChange({ title: event.target.value.replace(/\n/g, ' ') })}
              rows={1}
              aria-label="Titre"
              aria-invalid={problem === 'TITLE'}
              data-problem={problem === 'TITLE' || undefined}
              placeholder="Titre de la recette"
              className="field-sizing-content w-full resize-none rounded-2xl bg-field px-4 py-3 font-bold font-title text-2xl text-text leading-tight"
            />
            {problem === 'TITLE' && <p className="font-semibold">Donnez un titre à la recette.</p>}
          </div>
        </header>
        {notice && (
          <p className="mx-auto mt-6 max-w-3xl px-4">
            <span className="block rounded-2xl bg-tint px-4 py-3">{notice}</span>
          </p>
        )}
        {draft.scans && <ScannedPages scans={draft.scans} />}
        <PhotoField
          photo={draft.photo}
          type={type}
          title={title}
          status={photoStatus}
          onStatus={setPhotoStatus}
          onChange={(photo, credit) => onChange({ photo, credit })}
        />
        <div className="mx-auto grid max-w-3xl grid-cols-[repeat(auto-fit,minmax(min(100%,9.5rem),1fr))] gap-4 px-4 pt-5 pb-6">
          <Field label="Type">
            {(id) => (
              <select
                id={id}
                value={type}
                onChange={(event) => onChange({ type: event.target.value as RecipeType })}
                className={INPUT}
              >
                {RECIPE_TYPES.map((value) => (
                  <option key={value} value={value}>
                    {TYPE_LABELS[value]}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <NumberField
            label="Portions"
            value={servings}
            max={MAX_SERVINGS}
            placeholder={`${DEFAULT_SERVINGS}, à vérifier`}
            onChange={(value) => onChange({ servings: value })}
          />
          <NumberField
            label="Durée, en minutes"
            value={minutes}
            max={9999}
            placeholder="Inconnue"
            onChange={(value) => onChange({ minutes: value })}
          />
          {!!minutes && (
            <>
              <NumberField
                label="Dont cuisson"
                value={cooking}
                max={9999}
                placeholder="Inconnue"
                onChange={(value) => onChange({ cooking: value })}
              />
              <NumberField
                label="Dont repos"
                value={pause}
                max={9999}
                placeholder="Aucun"
                onChange={(value) => onChange({ pause: value })}
              />
            </>
          )}
          <NumberField
            label="Calories par portion"
            value={calories}
            max={9999}
            placeholder="Inconnues"
            onChange={(value) => onChange({ calories: value })}
          />
        </div>
        <section aria-labelledby="ingredients" className="bg-panel">
          <div className="mx-auto max-w-3xl px-4 py-7">
            <h2 id="ingredients" className={`${TITLE} text-panel-title`}>
              Ingrédients
            </h2>
            <ul className="text-lg">
              {ingredients.map((line, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: le focus revient à la ligne qui prend la place
                <li key={index} className="border-panel-line border-t">
                  <IngredientRow
                    line={line}
                    answers={answers}
                    onOpen={() => setEditing({ list: 'ingredients', index })}
                  />
                </li>
              ))}
            </ul>
            <AddButton
              isMissing={problem === 'INGREDIENTS'}
              onClick={() => setEditing({ list: 'ingredients', index: ingredients.length })}
            >
              Ajouter un ingrédient
            </AddButton>
          </div>
        </section>
        <section aria-labelledby="steps" className="mx-auto max-w-3xl px-4 py-7">
          <h2 id="steps" className={TITLE}>
            Préparation
          </h2>
          <ol className="text-lg">
            {steps.map((step, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: le focus revient à l'étape qui prend la place
              <li key={index} className="border-line border-t">
                {step.heard && !step.text ? (
                  <LostRow onOpen={() => setEditing({ list: 'steps', index })} />
                ) : (
                  <StepRow
                    text={step.text}
                    index={index}
                    onOpen={() => setEditing({ list: 'steps', index })}
                  />
                )}
              </li>
            ))}
          </ol>
          <AddButton
            isMissing={problem === 'STEPS'}
            onClick={() => setEditing({ list: 'steps', index: steps.length })}
          >
            Ajouter une étape
          </AddButton>
        </section>
        <section className="mx-auto max-w-3xl px-4 pb-7">
          <h2 id="tips" className={TITLE}>
            Conseils
          </h2>
          <textarea
            aria-labelledby="tips"
            value={tips ?? ''}
            onChange={(event) => onChange({ tips: event.target.value || undefined })}
            placeholder="Conservation, variante, accompagnement..."
            className="field-sizing-content min-h-26 w-full resize-none rounded-2xl border-[1.5px] border-control bg-field px-4 py-3 text-lg placeholder:text-muted placeholder:opacity-100"
          />
        </section>
        {draft.ignored && <Ignored draft={draft} onChange={onChange} />}
        {children && <div className="mx-auto max-w-3xl px-4 pt-3">{children}</div>}
      </main>
      <ActionBar>
        {failure}
        <IconButton label={close.label} path="M6 6l12 12M18 6L6 18" onClick={close.act} />
        <button
          type="button"
          onClick={save}
          aria-busy={isWaiting}
          className="min-h-14 grow rounded-full bg-accent px-7 font-bold text-ground text-lg aria-busy:opacity-60 md:grow-0"
        >
          Enregistrer
        </button>
      </ActionBar>
      {editing?.list === 'ingredients' && (
        <IngredientEditor
          onClose={stopEditing}
          line={ingredients[editing.index]}
          scans={draft.scans}
          onSave={(lines) => {
            const { excerpt, heard } = ingredients[editing.index] ?? {}
            const changed = lines.map((line) => ({ ...line, excerpt, heard }))
            onChange({ ingredients: ingredients.toSpliced(editing.index, 1, ...changed) })
          }}
        />
      )}
      {editing?.list === 'steps' && (
        <StepEditor
          onClose={stopEditing}
          line={steps[editing.index]?.text}
          excerpt={steps[editing.index]?.excerpt}
          scans={draft.scans}
          heard={steps[editing.index]?.heard}
          previous={previous && { number: editing.index, text: previous.text }}
          onSave={([first, ...others], isJoined) => {
            const index = isJoined ? editing.index - 1 : editing.index
            // La première garde sa place dans une recette en cours, les autres sont nouvelles.
            // Jointe à une autre, celle qui a le minuteur : il tourne peut-être.
            const from = isJoined && isTimed(edited) ? edited?.from : steps[index]?.from
            const lines = first ? [{ ...steps[index], from, text: first }] : []
            const added = others.map((text) => ({ text }))
            onChange({ steps: steps.toSpliced(index, isJoined ? 2 : 1, ...lines, ...added) })
          }}
        />
      )}
    </>
  )
}

const TITLE = 'pb-4 font-extrabold font-title text-[2.125rem] leading-none'
const INPUT =
  'min-h-13 w-full min-w-0 rounded-2xl border-[1.5px] border-control bg-field px-3.5 font-semibold text-[1.0625rem] placeholder:font-normal placeholder:text-muted placeholder:opacity-100'
const ROW = 'grid min-h-13 w-full gap-x-4 py-3 text-left leading-snug'

function Field({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div className="flex flex-col justify-end gap-1.5">
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      {children(id)}
    </div>
  )
}

type NumberFieldProps = {
  label: string
  value: number | undefined
  max: number
  placeholder: string
  onChange: (value: number | undefined) => void
}

function NumberField({ label, value, max, placeholder, onChange }: NumberFieldProps) {
  return (
    <Field label={label}>
      {(id) => (
        <input
          id={id}
          inputMode="numeric"
          enterKeyHint="done"
          value={value ?? ''}
          placeholder={placeholder}
          onChange={(event) => {
            const number = Number(event.target.value.replace(/\D/g, ''))
            onChange(Math.min(number, max) || undefined)
          }}
          onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
          className={INPUT}
        />
      )}
    </Field>
  )
}

type IngredientRowProps = { line: DraftLine; answers: Answers; onOpen: () => void }

function IngredientRow({
  line: { text, exact, excerpt, heard, isUnsaid },
  answers,
  onOpen,
}: IngredientRowProps) {
  const { units } = settings.use()
  const ingredient = parseIngredient(text)
  const { name, precision, quantity } = ingredient
  if (heard && !text) return <LostRow onOpen={onOpen} />
  const isWrong = !exact && findError(text, answers)
  const isDoubtful =
    excerpt || heard
      ? !isWrong && (isUnsaid || suggest(text, answers).length > 0)
      : exact && (!readContents(ingredient, answers) || splitSum(text).length > 1)

  return (
    <button type="button" onClick={onOpen} className={`${ROW} grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto]`}>
      <span className="font-bold">{quantity && formatQuantity(quantity, units)}</span>
      <span>
        {name}
        {precision && <span className="text-panel-muted">, {precision}</span>}
      </span>
      <span className="flex items-start gap-3">
        {isWrong && (
          <>
            <ErrorMark />
            <span className="sr-only">Erreur</span>
          </>
        )}
        {isDoubtful && (
          <>
            <span
              aria-hidden="true"
              className="flex size-7 items-center justify-center rounded-full border-2 border-current font-extrabold"
            >
              ?
            </span>
            <span className="sr-only">À vérifier</span>
          </>
        )}
        <Pencil />
      </span>
    </button>
  )
}

/** Dictée : de la voix, mais aucun mot. */
function LostRow({ onOpen }: { onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className={`${ROW} grid-cols-[minmax(0,1fr)_auto]`}>
      <span className="font-bold">Un passage n'a pas été compris. Complétez-le.</span>
      <span className="flex gap-3">
        <ErrorMark />
        <Pencil />
      </span>
    </button>
  )
}

function StepRow({ text, index, onOpen }: { text: string; index: number; onOpen: () => void }) {
  const { duration } = readStep(text)

  return (
    <button type="button" onClick={onOpen} className={`${ROW} grid-cols-[2rem_minmax(0,1fr)_auto]`}>
      <span aria-hidden="true" className="font-extrabold font-title text-accent text-3xl leading-7">
        {index + 1}
      </span>
      <span>
        {text}
        {duration && (
          <span className="mt-1.5 flex items-center gap-2 font-semibold text-base text-muted">
            <TimerIcon />
            <span>
              <span className="sr-only">Minuteur : </span>
              {formatDuration(parseDuration(duration))}
            </span>
          </span>
        )}
      </span>
      <Pencil />
    </button>
  )
}

/** La ligne se touche pour se corriger. */
function Pencil() {
  return (
    <svg
      aria-hidden="true"
      data-pencil
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="mt-1 size-5 shrink-0 opacity-40"
    >
      <path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z" />
    </svg>
  )
}

/** Document ou dictée : ce que la lecture a laissé de côté. Une ligne se remet d'un geste, à la fin de sa liste. */
function Ignored({ draft, onChange }: Pick<Props, 'draft' | 'onChange'>) {
  const [message, setMessage] = useState('')
  const { ignored = [], ingredients, steps } = draft

  function restore(text: string, index: number) {
    const others = { ignored: ignored.toSpliced(index, 1) }
    const isIngredient =
      isUnderstood(text) && (!!parseIngredient(text).quantity || text.split(' ').length <= 3)
    if (isIngredient) onChange({ ...others, ingredients: [...ingredients, { text, exact: true }] })
    else onChange({ ...others, steps: [...steps, { text: tidy(text) }] })
    setMessage(isIngredient ? 'Remise à la fin des ingrédients.' : 'Remise à la fin de la préparation.')
  }

  // La dernière ligne remise, le message reste.
  if (ignored.length === 0 && !message) return null

  return (
    <details open={draft.isDictated} className="mx-auto max-w-3xl px-4 pb-4">
      <summary className="flex min-h-12 cursor-pointer items-center gap-2 font-semibold text-lg">
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-5 shrink-0 in-open:rotate-90"
        >
          <path d="M9 5l7 7-7 7" />
        </svg>
        Lignes laissées de côté ({ignored.length})
      </summary>
      {ignored.length > 0 && (
        <p className="py-2 text-muted">Touchez une ligne pour la remettre dans la recette.</p>
      )}
      <p role="status" className="pb-3 font-semibold empty:hidden">
        {message}
      </p>
      <ul>
        {ignored.map((text, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: le focus revient à la ligne qui prend la place
          <li key={index} className="border-line border-t">
            <button type="button" onClick={() => restore(text, index)} className={`${ROW} break-words`}>
              {text}
            </button>
          </li>
        ))}
      </ul>
    </details>
  )
}

type AddButtonProps = { isMissing: boolean; onClick: () => void; children: ReactNode }

function AddButton({ isMissing, onClick, children }: AddButtonProps) {
  return (
    <>
      {isMissing && <p className="pt-2 pb-3 font-semibold">Il en faut au moins un pour enregistrer.</p>}
      <button
        type="button"
        onClick={onClick}
        data-problem={isMissing || undefined}
        className="mt-3 min-h-12 rounded-full border-[1.5px] border-current/60 px-5 font-semibold"
      >
        {children}
      </button>
    </>
  )
}
