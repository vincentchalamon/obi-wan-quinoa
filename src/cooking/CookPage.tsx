import { type ReactNode, type Ref, useEffect, useMemo, useRef, useState } from 'react'
import { useLoaderData, useLocation, useNavigate } from 'react-router'
import type { Ingredient, Recipe } from '../api/types'
import { BackLink } from '../app/BackLink'
import { useBackButton, useDarkPage } from '../app/native'
import { PageTitle } from '../app/PageTitle'
import { formatDuration, parseDuration } from '../recipe/duration'
import { formatQuantity, formatText, scale } from '../recipe/quantity'
import type { recipeLoader } from '../recipe/RecipePage'
import { formatServings, useServings } from '../recipe/servings'
import { TimerIcon } from '../recipe/TimerIcon'
import { settings } from '../settings/settings'
import {
  type Cooking,
  finish,
  jump,
  move,
  next,
  removeTimer,
  restoreTimer,
  type Session,
  setServings,
  type Timer,
  togglePause,
} from './cooking'
import { formatClock } from './formatClock'
import { matchIngredients } from './matching'
import { abandoned, abandonRecipe, cook, cooking, launchTimer, useStepTimer } from './state'
import { TimerDock } from './TimerDock'
import { useSwipe } from './useSwipe'
import { useWakeLock } from './useWakeLock'

type View = 'step' | 'list' | 'ingredients'

export function CookPage() {
  const recipe = useLoaderData<typeof recipeLoader>()
  return <Cook key={recipe.id} recipe={recipe} />
}

function Cook({ recipe }: { recipe: Recipe }) {
  const { id, title, steps, ingredients } = recipe
  const { sessions } = cooking.use()
  // Progression effacée par "Terminer" : la dernière étape reste affichée jusqu'à l'arrivée sur la fiche.
  const [finished, setFinished] = useState<Session>()
  const session = finished ?? sessions[id]
  const { servings } = useServings(recipe)
  const step = Math.min(session?.step ?? 0, steps.length - 1)
  const back = session?.back
  const following = steps[step + 1]
  const stepIngredients = useMemo(() => matchIngredients(ingredients, steps), [ingredients, steps])
  const [view, setView] = useState<View>('step')
  const heading = useRef<HTMLHeadingElement>(null)
  const navigate = useNavigate()
  const { key, state } = useLocation()

  const toggle = (other: View) => setView(view === other ? 'step' : other)
  const act = (change: (state: Cooking, now: number) => Cooking) =>
    cook((current, now) => setServings(change(current, now), id, servings, now))

  // La recette recommence : il n'y a plus d'abandon à annuler.
  useEffect(() => {
    if (abandoned.get()?.recipeId === id) abandoned.set(undefined)
  }, [id])

  useWakeLock()
  useDarkPage()
  useBackButton(() => {
    if (view !== 'step') setView('step')
    else if (back !== undefined) act((current, now) => jump(current, id, back, now))
    else return false
    return true
  })

  // Un minuteur ou une notification ramène ici : `key` change à chaque navigation, même vers cette page.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` déclenche l'effet
  useEffect(() => setView('step'), [key])

  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` déclenche l'effet
  useEffect(() => {
    if (view === 'step') heading.current?.focus({ preventScroll: true })
  }, [view, key])

  // biome-ignore lint/correctness/useExhaustiveDependencies: changer d'étape ou de vue ramène en haut
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [view, step])

  function goNext() {
    if (following) return act((current, now) => next(current, id, now))
    setFinished(session)
    cook((current) => finish(current, id))
    leave()
  }

  function leave() {
    if (state?.fromParent) navigate(-1)
    else navigate(`/recipes/${id}`, { replace: true })
  }

  const previous = () => act((current, now) => move(current, id, step - 1, now))
  // Jamais "Terminer" en glissant : la progression serait effacée par mégarde.
  const { swiping, handlers } = useSwipe({
    onPrevious: step > 0 ? previous : undefined,
    onNext: following && goNext,
  })
  const stepProps = { recipe, servings, stepIngredients }

  return (
    <main className="flex min-h-dvh flex-col bg-brand text-white split:grid split:grid-cols-[minmax(0,1fr)_clamp(20rem,33vw,26rem)]">
      <PageTitle>{`Mode cuisine : ${title}`}</PageTitle>
      <div className="flex grow flex-col overflow-x-clip pt-(--safe-top) pr-(--page-x) pb-4 pl-[max(var(--page-x),var(--safe-left))] [--page-x:1rem] lg:[--page-x:2.5rem]">
        <header className="flex flex-wrap items-center justify-end gap-x-3 py-2">
          <div className="min-w-0 flex-[1_1_8rem]">
            <BackLink to={`/recipes/${id}`}>{title}</BackLink>
          </div>
          <button
            type="button"
            aria-pressed={view === 'ingredients'}
            onClick={() => toggle('ingredients')}
            className="min-h-11 shrink-0 rounded-full border-[1.5px] border-brand-line px-4 font-semibold aria-pressed:bg-white aria-pressed:text-brand"
          >
            Ingrédients
          </button>
        </header>
        <button
          type="button"
          aria-expanded={view === 'list'}
          onClick={() => toggle('list')}
          className="mt-1 flex w-full flex-col gap-2 py-1.5 text-left font-semibold text-[1.0625rem] text-sun"
        >
          <ProgressBar recipe={recipe} step={step} />
          <span className="flex min-h-7 items-center gap-1.5">
            {view === 'step' && `Étape ${step + 1} sur ${steps.length}`}
            {view === 'list' && 'Toutes les étapes'}
            {view === 'ingredients' && `Ingrédients, ${formatServings(servings)}`}
            <Icon path="M6 9l6 6 6-6" className={`size-4.5 ${view === 'list' ? 'rotate-180' : ''}`} />
          </span>
        </button>
        {view === 'step' && (
          <div {...handlers} className="relative mt-4 flex grow touch-pan-y flex-col short:mt-2">
            <StepView {...stepProps} step={step} heading={heading} />
            {swiping &&
              [step - 1, step + 1].map((index) => (
                <div
                  key={index}
                  inert
                  className={`absolute inset-y-0 flex w-full flex-col ${index < step ? 'right-[calc(100%+2*var(--page-x))]' : 'left-[calc(100%+2*var(--page-x))]'}`}
                >
                  {steps[index] && <StepView {...stepProps} step={index} />}
                </div>
              ))}
          </div>
        )}
        {view !== 'step' && (
          <h1 tabIndex={-1} className="sr-only">
            {view === 'list' ? 'Toutes les étapes' : 'Ingrédients'}
          </h1>
        )}
        {view === 'list' && (
          <>
            <StepList
              recipe={recipe}
              step={step}
              onSelect={(index) => {
                act((current, now) => jump(current, id, index, now))
                setView('step')
              }}
            />
            {session && (
              <button
                type="button"
                onClick={() => {
                  setFinished(session)
                  abandonRecipe(id)
                  leave()
                }}
                className="mt-6 min-h-12 self-start rounded-full border-[1.5px] border-brand-line px-5 font-semibold"
              >
                Abandonner la recette
              </button>
            )}
          </>
        )}
        {view === 'ingredients' && (
          <Quantities
            label="Ingrédients"
            ingredients={ingredients.map((ingredient) => ({ ingredient, partial: false }))}
            ratio={[servings, recipe.servings]}
          />
        )}
      </div>
      <div className="sticky bottom-0 z-10 flex flex-col split:top-0 split:h-dvh split:bg-brand-deep split:pt-(--safe-top)">
        <div className="flex min-h-0 grow flex-col justify-between rounded-t-3xl bg-brand-deep not-empty:shadow-panel pr-(--safe-right) split:rounded-none split:not-empty:shadow-none">
          <TimerDock recipeId={id} step={view === 'step' ? step : undefined} />
        </div>
        <div className="flex shrink-0 gap-3 bg-brand pt-3 pr-[max(1rem,var(--safe-right))] pb-[max(1rem,var(--safe-bottom))] pl-4 split:bg-brand-deep">
          {view === 'step' ? (
            <StepButtons
              step={step}
              back={back}
              isLast={!following}
              onPrevious={previous}
              onNext={goNext}
              onBack={(index) => {
                act((current, now) => jump(current, id, index, now))
                // Le bouton touché disparaît.
                heading.current?.focus({ preventScroll: true })
              }}
            />
          ) : (
            <button
              type="button"
              onClick={() => setView('step')}
              className={`${FOOTER_BUTTON} flex-1 bg-white text-brand`}
            >
              Fermer
            </button>
          )}
        </div>
      </div>
    </main>
  )
}

type StepViewProps = {
  recipe: Recipe
  step: number
  servings: number
  stepIngredients: ReturnType<typeof matchIngredients>
  /** Absent pour une étape voisine, visible le temps d'un glissement. */
  heading?: Ref<HTMLHeadingElement>
}

function StepView({ recipe, step, servings, stepIngredients, heading }: StepViewProps) {
  const { units } = settings.use()
  const following = recipe.steps[step + 1]
  const Title = heading ? 'h1' : 'p'

  return (
    <div className="flex grow flex-col gap-4.5 short:gap-3.5">
      <Title
        ref={heading}
        tabIndex={-1}
        aria-live={heading ? 'polite' : undefined}
        className="font-bold font-title text-[2rem] leading-[1.18] tracking-tight outline-none short:text-[1.625rem] split:text-[clamp(1.75rem,6vw-1.3rem,3.5rem)]"
      >
        <span className="sr-only">Étape {step + 1} : </span>
        {formatText(recipe.steps[step]?.text ?? '', units)}
      </Title>
      {/* Une autre étape oublie le minuteur arrêté. */}
      <StepTimer key={step} recipe={recipe} step={step} servings={servings} />
      <Quantities
        label="Quantités de cette étape"
        ingredients={(stepIngredients[step] ?? []).filter(({ ingredient }) => ingredient.quantity)}
        ratio={[servings, recipe.servings]}
      />
      {following && (
        <p className="mt-auto text-[1.0625rem] text-brand-muted leading-snug">
          <strong className="text-white">Ensuite :</strong> {formatText(following.text, units)}
        </p>
      )}
    </div>
  )
}

const FOOTER_BUTTON =
  'flex min-h-[min(3.75rem,18vw)] items-center justify-center rounded-full font-bold text-[min(1.1875rem,6.2vw)]'

type StepButtonsProps = {
  step: number
  back: number | undefined
  isLast: boolean
  onPrevious: () => void
  onNext: () => void
  onBack: (step: number) => void
}

/** Après un détour, les flèches gardent leur place et leur élément : le focus n'est pas perdu. */
function StepButtons({ step, back, isLast, onPrevious, onNext, onBack }: StepButtonsProps) {
  const away = back !== undefined
  const arrow = away ? 'w-[min(3.375rem,15vw)] shrink-0' : 'flex-1'

  return (
    <>
      <button
        type="button"
        aria-disabled={step === 0}
        aria-label="Précédente"
        onClick={step === 0 ? undefined : onPrevious}
        className={`${FOOTER_BUTTON} ${arrow} border-[1.5px] border-brand-line aria-disabled:opacity-40`}
      >
        {away ? <Icon path="M15 5l-7 7 7 7" className="size-6.5" /> : 'Précédente'}
      </button>
      {away && (
        <button
          type="button"
          onClick={() => onBack(back)}
          className={`${FOOTER_BUTTON} min-w-0 flex-1 bg-sun px-2 text-[min(1.0625rem,6vw)] text-ink leading-tight`}
        >
          Revenir à l'étape {back + 1}
        </button>
      )}
      <button
        type="button"
        aria-label={isLast ? 'Terminer' : 'Suivante'}
        onClick={onNext}
        className={`${FOOTER_BUTTON} ${arrow} bg-white text-brand`}
      >
        {away ? <Icon path="M9 5l7 7-7 7" className="size-6.5" /> : isLast ? 'Terminer' : 'Suivante'}
      </button>
    </>
  )
}

function useStepStatus({ id }: Recipe) {
  const { sessions, timers } = cooking.use()
  return (step: number) => {
    const hasTimer = timers.some((timer) => timer.recipeId === id && timer.step === step)
    return { hasTimer, done: !hasTimer && !!sessions[id]?.done.includes(step) }
  }
}

function ProgressBar({ recipe, step }: { recipe: Recipe; step: number }) {
  const status = useStepStatus(recipe)

  return (
    <span aria-hidden="true" className="flex w-full gap-1.5">
      {recipe.steps.map((_, index) => {
        const { hasTimer, done } = status(index)
        const color = index === step ? 'bg-white' : done ? 'bg-sun' : 'bg-brand-track'
        return (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: les étapes ne changent pas d'ordre
            key={index}
            className={`h-1.5 grow rounded-full ${color} ${hasTimer && index !== step ? 'inset-ring-[1.5px] inset-ring-sun' : ''}`}
          />
        )
      })}
    </span>
  )
}

const TIMER_BUTTON = 'flex size-14 items-center justify-center rounded-full border-[1.5px] border-brand-line'

function StepTimer({ recipe, step, servings }: { recipe: Recipe; step: number; servings: number }) {
  const running = useStepTimer(recipe.id, step)
  const focusNext = useRef(false)
  const [stopped, setStopped] = useState<Timer>()
  const duration = recipe.steps[step]?.duration
  if (!duration) return null

  /** Le bouton touché disparaît : celui qui le remplace reprend le focus. */
  const takeFocus = (button: HTMLButtonElement | null) => {
    if (!button || !focusNext.current) return
    focusNext.current = false
    button.focus({ preventScroll: true })
  }

  if (!running) {
    const label = formatDuration(parseDuration(duration))
    return (
      <div className="flex max-w-120 flex-col gap-2">
        <button
          type="button"
          aria-label={`Lancer un minuteur de ${label}`}
          onClick={() => {
            focusNext.current = true
            setStopped(undefined)
            launchTimer(recipe, step, servings)
          }}
          className="flex min-h-17 w-full items-center justify-center gap-3 rounded-full bg-sun font-bold text-2xl text-ink short:min-h-15"
        >
          <TimerIcon className="size-7.5" />
          {label}
        </button>
        {stopped && (
          <p
            role="status"
            className="flex items-center justify-center gap-2 text-[1.0625rem] text-brand-muted"
          >
            Minuteur arrêté.
            <button
              type="button"
              ref={takeFocus}
              onClick={() => {
                focusNext.current = true
                setStopped(undefined)
                cook((state) => restoreTimer(state, stopped))
              }}
              className="min-h-11 px-2 font-bold text-white underline"
            >
              Annuler<span className="sr-only"> l'arrêt du minuteur</span>
            </button>
          </p>
        )}
      </div>
    )
  }

  const { timer, left } = running
  return (
    <div className="flex max-w-120 flex-col gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <span
          role="timer"
          className="whitespace-nowrap font-extrabold font-title text-[4.25rem] text-sun tabular-nums leading-none tracking-tight short:text-[3.5rem] lg:text-[6.5rem]"
        >
          {formatClock(left)}
        </span>
        <div className="flex gap-2.5">
          <button
            type="button"
            ref={takeFocus}
            aria-label={timer.pausedAt === undefined ? 'Pause' : 'Reprendre'}
            onClick={() => cook((state, now) => togglePause(state, timer.id, now))}
            className={TIMER_BUTTON}
          >
            <Icon
              path={timer.pausedAt === undefined ? 'M8 5v14M16 5v14' : 'M8 5l11 7-11 7z'}
              className="size-6.5"
            />
          </button>
          <button
            type="button"
            aria-label="Arrêter le minuteur"
            onClick={() => {
              focusNext.current = true
              setStopped(timer)
              cook((state) => removeTimer(state, timer.id))
            }}
            className={TIMER_BUTTON}
          >
            <Icon path="M6.5 6.5h11v11h-11z" className="size-6.5" />
          </button>
        </div>
      </div>
      <span aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-brand-track">
        <span className="block h-full bg-sun" style={{ width: `${(100 * left) / timer.total}%` }} />
      </span>
    </div>
  )
}

type QuantitiesProps = {
  label: string
  ingredients: { ingredient: Ingredient; partial: boolean }[]
  /** Portions voulues, portions de la recette. */
  ratio: [number, number]
}

function Quantities({ label, ingredients, ratio }: QuantitiesProps) {
  const { units } = settings.use()
  if (ingredients.length === 0) return null

  return (
    <ul aria-label={label} className="max-w-120 text-xl leading-tight">
      {ingredients.map(({ ingredient: { name, precision, quantity }, partial }) => (
        <li
          key={`${name} ${precision}`}
          className="flex items-baseline gap-3.5 border-brand-track border-t py-2.5 first:border-0"
        >
          <strong className="min-w-[min(7rem,40%)] max-w-[55%] shrink-0">
            {quantity && formatQuantity(scale(quantity, ...ratio), units)}
          </strong>
          <span className="min-w-0 text-brand-muted">
            {[name, precision, partial && quantity && 'au total'].filter(Boolean).join(', ')}
          </span>
        </li>
      ))}
    </ul>
  )
}

type StepListProps = { recipe: Recipe; step: number; onSelect: (step: number) => void }

function StepList({ recipe, step, onSelect }: StepListProps) {
  const { units } = settings.use()
  const status = useStepStatus(recipe)

  return (
    <ol className="mt-3 flex max-w-160 flex-col gap-1">
      {recipe.steps.map(({ text, duration }, index) => {
        const { hasTimer, done } = status(index)
        const current = index === step
        const dot = current
          ? 'bg-sun text-ink'
          : hasTimer
            ? 'inset-ring-2 inset-ring-sun text-sun'
            : done
              ? 'bg-brand-track'
              : 'inset-ring-[1.5px] inset-ring-brand-line'
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: les étapes ne changent pas d'ordre
          <li key={index}>
            <button
              type="button"
              aria-current={current ? 'step' : undefined}
              onClick={() => onSelect(index)}
              className={`flex min-h-13 w-full scroll-mb-64 items-center gap-3 rounded-2xl px-2.5 py-2 text-left font-medium leading-tight ${current ? 'bg-brand-raised' : ''}`}
            >
              <span
                className={`flex size-7.5 shrink-0 items-center justify-center rounded-full font-bold ${dot}`}
              >
                {done && !current ? '✓' : index + 1}
              </span>
              <span className="min-w-0 grow">
                {done && <span className="sr-only">Faite : </span>}
                {formatText(text, units)}
              </span>
              {duration && <StepListTime recipeId={recipe.id} step={index} duration={duration} />}
            </button>
          </li>
        )
      })}
    </ol>
  )
}

function StepListTime({ recipeId, step, duration }: { recipeId: string; step: number; duration: string }) {
  const running = useStepTimer(recipeId, step)

  return running ? (
    <span className="shrink-0 font-extrabold text-[1.1875rem] text-sun tabular-nums">
      {formatClock(running.left)}
    </span>
  ) : (
    <span className="shrink-0 font-semibold text-brand-muted">{formatDuration(parseDuration(duration))}</span>
  )
}

function Icon({ path, className }: { path: string; className: string }): ReactNode {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
    >
      <path d={path} />
    </svg>
  )
}
