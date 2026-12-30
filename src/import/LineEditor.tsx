import { type SubmitEvent, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { IconButton } from '../app/IconButton'
import { closeSheet, Sheet, SheetButton } from '../app/Sheet'
import { type Content, readContents } from '../recipe/allergens'
import { formatDuration, parseDuration } from '../recipe/duration'
import { answer, products } from '../recipe/products'
import { formatQuantity } from '../recipe/quantity'
import { settings } from '../settings/settings'
import { ContentsQuestion } from './ContentsQuestion'
import type { Draft, DraftLine } from './draft'
import type { Heard } from './heard'
import { parseIngredient } from './ingredient'
import { findError, splitLine, suggest } from './line'
import { ScannedLine } from './ScannedPages'
import type { Excerpt } from './scan'
import { joinSteps, readStep, tidy, tidyText } from './steps'

const FIELD =
  'field-sizing-content w-full resize-none rounded-2xl border-[1.5px] border-control bg-field px-4 py-3 text-lg aria-invalid:border-2 aria-invalid:border-danger'
export const BIN = 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5'

type Props<T> = {
  /** Absente : nouvelle ligne. */
  line?: T
  /** Une saisie peut donner plusieurs lignes, ou aucune : la ligne est supprimée. */
  onSave: (lines: T[]) => void
  onClose: () => void
  scans?: Draft['scans']
}

/** Un ingrédient, écrit librement. Ce que l'application en comprend s'affiche pendant la frappe. */
export function IngredientEditor({ line, onSave, onClose, scans }: Props<DraftLine>) {
  const { units } = settings.use()
  const { answers } = products.use()
  const field = useRef<HTMLTextAreaElement>(null)
  const [text, setText] = useState(line?.text ?? '')
  // Un mot à moitié écrit n'est pas une erreur : elle attend la fin de la saisie.
  const [checked, setChecked] = useState(false)
  const isExact = !!line?.exact && text === line.text
  const error = text.trim() ? findError(text, answers) : undefined
  // Un passage perdu tenait souvent plusieurs ingrédients.
  const split = (text: string) =>
    text
      .split(line?.heard ? /[,;]\s*(?=(?:\d|une?|deux|trois|quatre|cinq|six)(?!\p{L}))/iu : '\n')
      .flatMap((text) => splitLine(text, answers))
  // Un produit que la table ne connaît pas : la réponse déjà donnée peut changer.
  const [product] = split(text).map(parseIngredient)
  const isStrange = !!product?.name && error !== 'MISSING' && !readContents(product)
  const [contents, setContents] = useState<Content[] | undefined>(
    () => product && readContents(product, answers),
  )
  const isAsking = isStrange && (isExact || checked || error === undefined)
  const isWrong = checked && !isExact && (error === 'MISSING' || (error === 'UNKNOWN' && !contents))
  const suggestions = suggest(text, answers)

  // À l'ouverture seulement. Sur un produit inconnu, le clavier cacherait la question.
  // biome-ignore lint/correctness/useExhaustiveDependencies: la suite de la saisie garde le focus où il est
  useLayoutEffect(() => {
    if (!isAsking) focusEnd(field.current)
  }, [])

  function change(next: string) {
    setText(next)
    setChecked(false)
    const [ingredient] = split(next).map(parseIngredient)
    setContents(ingredient && readContents(ingredient, answers))
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isStrange && contents) answer(product.name, contents)
    else if (error && !isExact) return setChecked(true)
    closeSheet(event)
    if (!text.trim()) onSave([])
    else if (!isExact) onSave(split(text).map((line) => ({ text: tidyText(line), exact: false })))
  }

  return (
    <Sheet title="Ingrédient" onClose={onClose} actions={line && <Delete onDelete={() => onSave([])} />}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <ScannedLine scans={scans} excerpt={line?.excerpt} />
        <textarea
          ref={field}
          rows={1}
          value={text}
          onChange={(event) => change(event.target.value.replace(/\n/g, ' '))}
          // Vers un bouton du panneau, rien : l'erreur le déplacerait sous le doigt.
          onBlur={({ relatedTarget }) => !relatedTarget && text.trim() && setChecked(true)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            event.preventDefault()
            event.currentTarget.form?.requestSubmit()
          }}
          enterKeyHint="done"
          autoCapitalize="none"
          aria-label="Ingrédient"
          aria-invalid={isWrong}
          aria-describedby="error"
          placeholder="200 g de farine"
          className={FIELD}
        />
        {text.trim() && (
          <div>
            <p className="mb-1 text-[0.9375rem] text-muted">Compris comme :</p>
            <ul className="text-lg leading-snug">
              {split(text)
                .map(parseIngredient)
                .map(({ name, precision, quantity }) => (
                  <li key={name} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 py-1">
                    <span className="font-bold">
                      {quantity ? formatQuantity(quantity, units) : 'sans quantité'}
                    </span>
                    <span>
                      {name || '?'}
                      {precision && <span className="text-muted">, {precision}</span>}
                    </span>
                  </li>
                ))}
            </ul>
          </div>
        )}
        <div id="error" role="alert">
          {isWrong && (
            <p className="flex items-center gap-2.5 font-bold text-danger">
              <ErrorMark />
              {error === 'MISSING'
                ? 'Il manque le produit.'
                : "Produit inconnu. Corrigez-le, ou dites ce qu'il contient."}
            </p>
          )}
        </div>
        {suggestions.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {suggestions.map(({ label, lines }) => (
              <button
                key={label}
                type="button"
                onClick={(event) => {
                  const [only = '', ...others] = lines
                  if (others.length > 0) {
                    closeSheet(event)
                    return onSave(lines.map((line) => ({ text: line, exact: isExact })))
                  }
                  change(only)
                  // Le bouton touché disparaît.
                  focusEnd(field.current)
                }}
                className="min-h-11 rounded-full bg-tint px-4 font-bold text-accent"
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {isAsking && <ContentsQuestion product={product.name} value={contents} onChange={setContents} />}
        <SheetButton type="submit">Valider</SheetButton>
      </form>
    </Sheet>
  )
}

type StepProps = Omit<Props<string>, 'onSave'> & {
  excerpt?: Excerpt
  heard?: Heard
  /** L'étape d'avant, à laquelle celle-ci peut se joindre. */
  previous?: { number: number; text: string }
  /** `isJoined` : remplace aussi l'étape d'avant. */
  onSave: (lines: string[], isJoined: boolean) => void
}

/** Une étape. Sa durée est relue avec son texte. */
export function StepEditor({ line, onSave, onClose, scans, excerpt, heard, previous }: StepProps) {
  const field = useRef<HTMLTextAreaElement>(null)
  const [text, setText] = useState(line ?? '')
  const [isJoined, setJoined] = useState(false)
  const steps = text
    .split('\n')
    .map(tidy)
    .filter((step) => step.trim())

  useLayoutEffect(() => focusEnd(field.current), [])

  function join(before: string) {
    const joined = joinSteps(before, text.trim())
    flushSync(() => {
      setText(joined)
      setJoined(true)
    })
    // À la jonction : c'est là qu'il reste à corriger.
    const at = joined.length - text.trim().length
    field.current?.focus()
    field.current?.setSelectionRange(at, at)
  }

  return (
    <Sheet
      title="Étape"
      onClose={onClose}
      actions={!isJoined && (line || heard) && <Delete onDelete={() => onSave([], false)} />}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          closeSheet(event)
          onSave(steps, isJoined)
        }}
        className="flex flex-col gap-4"
      >
        <ScannedLine scans={scans} excerpt={excerpt} />
        <textarea
          ref={field}
          rows={3}
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-label="Étape"
          aria-describedby="timers"
          placeholder="Cuire 25 min à 180 °C."
          className={`${FIELD} max-h-[40dvh]`}
        />
        <div id="timers" className="text-[0.9375rem] text-muted">
          {steps.length > 1 && <p>{steps.length} étapes : une par ligne.</p>}
          {steps.map(readStep).map(({ duration }, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: découpage d'un texte
            <p key={index} className="font-bold text-text">
              {duration && `Minuteur : ${formatDuration(parseDuration(duration))}`}
            </p>
          ))}
          {steps.length === 1 && <p>Un retour à la ligne commence une autre étape.</p>}
        </div>
        {previous && !isJoined && text.trim() && (
          <button
            type="button"
            onClick={() => join(previous.text)}
            className="min-h-11 self-start rounded-full bg-tint px-4 font-bold text-accent"
          >
            Joindre à l'étape {previous.number}
          </button>
        )}
        <SheetButton type="submit">Valider</SheetButton>
      </form>
    </Sheet>
  )
}

function Delete({ onDelete }: { onDelete: () => void }) {
  return (
    <IconButton
      label="Supprimer"
      path={BIN}
      onClick={(event) => {
        closeSheet(event)
        onDelete()
      }}
    />
  )
}

export function ErrorMark() {
  return (
    <span
      aria-hidden="true"
      className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-danger font-extrabold text-ground"
    >
      !
    </span>
  )
}

function focusEnd(field: HTMLTextAreaElement | null) {
  field?.focus()
  field?.setSelectionRange(field.value.length, field.value.length)
}
