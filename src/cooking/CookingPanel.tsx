import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { recipes } from '../api/recipes'
import { TimerIcon } from '../recipe/TimerIcon'
import { isEnding, secondsLeft, type Timer } from './cooking'
import { formatClock } from './formatClock'
import { cookLink, keepOpenRecipe, openStep } from './openStep'
import { abandoned, abandonRecipe, cooking, undoAbandon } from './state'
import { UndoDelay } from './UndoDelay'

/** Photos dans le panneau réduit. S'il y a plus de recettes, la dernière case devient "+N". */
const SLOTS = 3
/** Déplacement du doigt, en pixels, qui ouvre ou réduit le panneau. */
const SWIPE = 24

type Props = {
  /** Recette à l'écran, fiche ou mode cuisine : jamais dans la liste. */
  recipeId?: string
  /** Minuteurs en cours, le plus proche de la fin en premier. */
  running: Timer[]
  now: number
}

/**
 * Recettes et minuteurs en cours. Réduit, il garde la même hauteur quel que soit leur nombre : le minuteur le
 * plus proche de la fin, et une photo par recette. Ouvert, tous les minuteurs de la recette à l'écran, puis une
 * ligne par autre recette, avec son prochain minuteur.
 */
export function CookingPanel({ recipeId, running, now }: Props) {
  const { sessions } = cooking.use()
  const location = useLocation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  /** Abandonnée depuis le panneau : sa ligne reste tant que cela s'annule. */
  const [dropped, setDropped] = useState<string>()
  const last = abandoned.use()
  const drag = useRef<{ y: number; done: boolean }>(undefined)

  function toggle(next: boolean) {
    setOpen(next)
    if (!next) setDropped(undefined)
  }

  // Choisir une recette ou un minuteur réduit le panneau.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` change à chaque navigation
  useEffect(() => toggle(false), [location.key])

  const undoable = dropped !== undefined && last?.recipeId === dropped ? last : undefined
  const ids = new Set([
    ...Object.keys(undoable?.before.sessions ?? {}).filter((id) => id === dropped || sessions[id]),
    ...Object.keys(sessions),
    ...running.map((timer) => timer.recipeId),
    ...(undoable ? [undoable.recipeId] : []),
  ])
  const others = [...ids].filter(
    (id) => id !== recipeId && (describe(id).title || running.some((timer) => timer.recipeId === id)),
  )
  const started = others.filter((id) => sessions[id])
  const own = running.filter((timer) => timer.recipeId === recipeId)
  if (others.length === 0 && own.length === 0) return null

  const keepCurrent = () => keepOpenRecipe(location)
  const openTimer = (timer: Timer) => openStep(navigate, location, timer.recipeId, timer.step)

  /** Sur grand écran, le mode cuisine lui laisse une colonne : il y est toujours ouvert. */
  const docked = location.pathname.endsWith('/cook')
  const [first] = running
  const single = !first && started.length === 1
  const shown = started.length > SLOTS ? started.slice(0, SLOTS - 1) : started
  const hidden = started.length - shown.length

  return (
    <section aria-label="En cours" className="@container shrink-0 text-white">
      <div
        className={`touch-none select-none ${docked ? 'split:hidden' : ''}`}
        onPointerDown={({ clientY }) => {
          drag.current = { y: clientY, done: false }
        }}
        onPointerMove={({ clientY }) => {
          if (!drag.current || drag.current.done) return
          const distance = clientY - drag.current.y
          if (Math.abs(distance) < SWIPE) return
          drag.current.done = true
          toggle(distance < 0)
        }}
        onPointerUp={() => {
          if (!drag.current?.done) drag.current = undefined
        }}
        // Un glissement ne touche pas ce qui se trouve sous le doigt.
        onClickCapture={(event) => {
          if (!drag.current?.done) return
          drag.current = undefined
          event.preventDefault()
          event.stopPropagation()
        }}
      >
        {/* Ouvert, la zone tactile dépasse un peu au-dessus : 44 px sans prendre leur place. */}
        <button
          type="button"
          aria-expanded={open}
          aria-label="Recettes et minuteurs en cours"
          onClick={() => toggle(!open)}
          className={`relative flex w-full items-center justify-center before:absolute before:inset-x-0 before:bottom-0 ${open ? 'h-7 before:-top-4' : 'h-4 before:top-0'}`}
        >
          <span className="h-1 w-10 rounded-full bg-brand-line" />
        </button>
        {!open && (
          <div className="flex items-center gap-1.5 px-2 pb-2">
            {first && (
              <NextTimer
                timer={first}
                count={running.length}
                own={own.includes(first)}
                now={now}
                onOpen={openTimer}
              />
            )}
            {!first && !single && (
              <span className="min-w-0 grow px-2 font-bold leading-tight">Recettes en cours</span>
            )}
            {shown.map((id) => {
              const { title, image } = describe(id)
              const step = `Étape ${(sessions[id]?.step ?? 0) + 1}`
              return single ? (
                <Link
                  key={id}
                  {...cookLink(location, id)}
                  onClick={keepCurrent}
                  draggable={false}
                  className="flex min-h-13 min-w-0 flex-1 items-center gap-1 rounded-2xl bg-brand-raised p-1.5 leading-tight"
                >
                  <Thumbnail image={image} title={title} className="size-10" />
                  <span className="min-w-0 px-1.5">
                    <span className="block truncate font-bold">{title}</span>{' '}
                    <span className="block truncate text-[0.9375rem]">{step}</span>
                  </span>
                </Link>
              ) : (
                <Link
                  key={id}
                  {...cookLink(location, id)}
                  onClick={keepCurrent}
                  draggable={false}
                  aria-label={`${title}, ${step.toLowerCase()}`}
                  // Police très agrandie : la place va au minuteur, les recettes sont dans le panneau ouvert.
                  className="hidden shrink-0 rounded-xl @xs:block"
                >
                  <Thumbnail image={image} title={title} className="size-13" />
                </Link>
              )
            })}
            {hidden > 0 && (
              <button
                type="button"
                onClick={() => toggle(true)}
                aria-label={`${hidden} autres recettes en cours`}
                className="hidden size-13 shrink-0 items-center justify-center rounded-xl bg-brand-raised font-bold @xs:flex"
              >
                +{hidden}
              </button>
            )}
            {/* Le même geste que la barre, en plus visible. */}
            <button
              type="button"
              aria-hidden="true"
              tabIndex={-1}
              onClick={() => toggle(true)}
              className="flex h-13 w-11 shrink-0 items-center justify-center"
            >
              <Icon path="M6 15l6-6 6 6" />
            </button>
          </div>
        )}
      </div>
      <div
        className={`grid transition-[grid-template-rows,visibility] duration-200 ${docked ? 'split:visible split:grid-rows-[1fr]' : ''} ${open ? 'grid-rows-[1fr]' : 'invisible grid-rows-[0fr]'}`}
      >
        <ul
          className={`flex max-h-[50dvh] min-h-0 flex-col gap-1.5 overflow-y-auto px-2 ${docked ? 'split:max-h-none split:py-2' : ''}`}
        >
          {own.map((timer) => (
            <OwnTimer key={timer.id} timer={timer} now={now} onOpen={openTimer} />
          ))}
          {own.length > 0 && others.length > 0 && (
            <li className="flex shrink-0 items-center gap-3 px-2 py-0.5 text-brand-muted text-sm">
              Recettes en cours
              <span aria-hidden="true" className="h-px grow bg-brand-track" />
            </li>
          )}
          {others.map((id) => (
            <Recipe
              key={id}
              id={id}
              timers={running.filter((timer) => timer.recipeId === id)}
              now={now}
              droppedAt={undoable?.recipeId === id ? undoable.at : undefined}
              onLeave={keepCurrent}
              onOpen={openTimer}
              onDrop={() => {
                setDropped(id)
                abandonRecipe(id)
              }}
            />
          ))}
          <li aria-hidden="true" className="h-0.5 shrink-0" />
        </ul>
      </div>
      <p aria-live="polite" className="sr-only">
        {undoable && 'Recette abandonnée, minuteurs arrêtés.'}
      </p>
    </section>
  )
}

const paused = ({ pausedAt }: Timer) => pausedAt !== undefined

/** `title` vide : recette retirée de l'application depuis. */
function describe(id: string) {
  const { title = '', image, steps = [] } = recipes.find((recipe) => recipe.id === id) ?? {}
  return { title, image, steps }
}

type ThumbnailProps = { image?: string; title: string; className: string }

function Thumbnail({ image, title, className }: ThumbnailProps) {
  const shape = `shrink-0 rounded-xl ${className}`
  if (image) return <img src={image} alt="" draggable={false} className={`${shape} object-cover`} />
  return (
    <span
      aria-hidden="true"
      className={`${shape} flex items-center justify-center bg-sun font-extrabold font-title text-ink text-xl`}
    >
      {title[0]}
    </span>
  )
}

/** Nombre de minuteurs, dans le coin de celui qui est affiché. */
function Count({ value, className }: { value: number; className: string }) {
  if (value < 2) return null
  return (
    <span
      className={`absolute flex size-5 items-center justify-center rounded-full bg-sun font-bold text-ink text-xs ${className}`}
    >
      {value}
      <span className="sr-only"> minuteurs, le prochain :</span>
    </span>
  )
}

type TimerProps = { timer: Timer; now: number; onOpen: (timer: Timer) => void }

/** Le minuteur le plus proche de la fin, toutes recettes confondues. */
function NextTimer({ timer, count, own, now, onOpen }: TimerProps & { count: number; own: boolean }) {
  const ending = isEnding(timer, now)

  return (
    <button
      type="button"
      onClick={() => onOpen(timer)}
      className={`flex min-h-13 min-w-0 flex-1 items-center gap-3.5 rounded-2xl px-3 text-left ${ending ? 'animate-call bg-sun-soft text-ink' : 'bg-brand-raised'}`}
    >
      <span className="relative shrink-0">
        <TimerIcon className="size-6" />
        <Count value={count} className="-top-2 -right-2.5" />
      </span>
      <span className="min-w-0 leading-tight">
        <span className="block whitespace-nowrap font-extrabold font-title text-[min(1.25rem,7vw)] tabular-nums leading-none">
          {formatClock(secondsLeft(timer, now))}
        </span>{' '}
        <span className="block truncate text-sm">
          {paused(timer) && 'En pause, '}
          {own ? `Étape ${timer.step + 1}` : timer.recipeTitle}
        </span>
      </span>
    </button>
  )
}

/** Minuteur de la recette à l'écran. */
function OwnTimer({ timer, now, onOpen }: TimerProps) {
  return (
    <li className="shrink-0">
      <button
        type="button"
        onClick={() => onOpen(timer)}
        className={`flex min-h-13 w-full flex-wrap items-center gap-x-3 rounded-2xl px-3.5 text-left leading-tight ${isEnding(timer, now) ? 'bg-sun-soft text-ink' : 'bg-brand-raised'}`}
      >
        <TimerIcon />
        <span className="min-w-0 flex-[1_1_5.5rem]">
          <span className="block font-bold">
            Étape {timer.step + 1}
            {paused(timer) ? ', en pause' : isEnding(timer, now) && ', bientôt fini'}
          </span>{' '}
          <span className="block truncate text-[0.9375rem]">{timer.text}</span>
        </span>
        <span className="ml-auto font-extrabold font-title text-2xl tabular-nums">
          {formatClock(secondsLeft(timer, now))}
        </span>
      </button>
    </li>
  )
}

type RecipeProps = {
  id: string
  timers: Timer[]
  now: number
  /** Heure de l'abandon, tant qu'il s'annule. */
  droppedAt?: number
  onLeave: () => void
  onOpen: (timer: Timer) => void
  onDrop: () => void
}

/** Une autre recette, avec son prochain minuteur. */
function Recipe({ id, timers, now, droppedAt, onLeave, onOpen, onDrop }: RecipeProps) {
  const session = cooking.use().sessions[id]
  const location = useLocation()
  const recipe = describe(id)
  const [timer] = timers
  const title = recipe.title || timer?.recipeTitle || ''
  const content = (
    <>
      <Thumbnail image={recipe.image} title={title} className="size-13" />
      <span className="min-w-0">
        <span className="line-clamp-2 font-bold">{title}</span>{' '}
        <span className="block text-[0.9375rem] text-brand-muted">
          {droppedAt
            ? 'Abandonnée'
            : session
              ? `Étape ${session.step + 1} sur ${recipe.steps.length}`
              : 'Terminée'}
        </span>
      </span>
    </>
  )
  const layout = 'flex min-h-13 min-w-0 flex-[1_1_9rem] items-center gap-3 leading-tight'

  return (
    <li className="flex shrink-0 flex-wrap items-center justify-end gap-1 rounded-2xl bg-brand-raised p-1.5">
      {droppedAt ? (
        <span className={layout}>{content}</span>
      ) : (
        <Link {...cookLink(location, id)} onClick={onLeave} className={layout}>
          {content}
        </Link>
      )}
      {timer && (
        <button
          type="button"
          onClick={() => onOpen(timer)}
          className={`relative flex min-h-13 flex-col items-end justify-center rounded-xl pr-3 pl-4 leading-tight ${isEnding(timer, now) ? 'bg-sun-soft text-ink' : 'bg-brand-deep'}`}
        >
          <Count value={timers.length} className="-top-1.5 -left-1.5" />
          <span className="flex items-center gap-1 text-sm">
            <TimerIcon className="size-4" />
            {paused(timer) ? 'En pause' : `Étape ${timer.step + 1}`}
          </span>{' '}
          <span className="font-extrabold font-title text-xl tabular-nums leading-none">
            {formatClock(secondsLeft(timer, now))}
          </span>
        </button>
      )}
      {/* Le même bouton abandonne et annule : le focus n'est pas perdu. */}
      <button
        type="button"
        aria-label={droppedAt ? `Annuler l'abandon : ${title}` : `Abandonner : ${title}`}
        onClick={droppedAt ? undoAbandon : onDrop}
        data-undo={droppedAt || undefined}
        className={`relative flex h-13 min-w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl font-bold ${droppedAt ? 'bg-brand-deep' : ''}`}
      >
        {droppedAt ? (
          <>
            <UndoDelay at={droppedAt} className="bg-brand" />
            <span className="relative px-4 text-sun">Annuler</span>
          </>
        ) : (
          <Icon path="M7 7l10 10M17 7L7 17" />
        )}
      </button>
    </li>
  )
}

function Icon({ path }: { path: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-6"
    >
      <path d={path} />
    </svg>
  )
}
