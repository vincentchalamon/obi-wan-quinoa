import { useLocation, useNavigate } from 'react-router'
import { hints, isPwa } from '../app/pwa'
import { TimerIcon } from '../recipe/TimerIcon'
import { addMinute, type Cooking, isEnding, removeTimer, secondsLeft, type Timer } from './cooking'
import { formatClock } from './formatClock'
import { permission } from './notifications'
import { openStep } from './openStep'
import { cook, useTimers } from './state'

type Props = {
  /** Recette à l'écran en mode cuisine : inutile de répéter son nom. */
  recipeId?: string
  /** Étape à l'écran : son minuteur y est déjà affiché en grand. */
  step?: number
}

/** Minuteurs terminés, puis en cours, le plus proche de la fin en premier. */
export function TimerDock({ recipeId, step }: Props) {
  const { timers, now } = useTimers()
  const denied = permission.use() === 'denied'
  const { timerRead } = hints.use()
  const navigate = useNavigate()
  const location = useLocation()
  const open = (timer: Timer) => openStep(navigate, location, timer.recipeId, timer.step)
  if (timers.length === 0) return null

  const all = timers.map((timer) => ({ timer, left: secondsLeft(timer, now) }))
  const finished = all.filter(({ left }) => left === 0)
  const running = all
    .filter(({ timer, left }) => left > 0 && (timer.recipeId !== recipeId || timer.step !== step))
    .sort((a, b) => a.left - b.left)
  const describe = (timer: Timer) => (timer.recipeId === recipeId ? timer.text : timer.recipeTitle)

  return (
    <section
      aria-label="Minuteurs"
      className={`max-h-[40dvh] overflow-y-auto bg-brand-deep pr-(--safe-right) text-white split:max-h-none ${recipeId ? '' : 'pl-(--safe-left) md:pb-(--safe-bottom)'}`}
    >
      {finished.map(({ timer }) => (
        <FinishedTimer
          key={timer.id}
          timer={timer}
          description={describe(timer)}
          onOpen={() => open(timer)}
        />
      ))}
      {denied && (
        <p className="px-4 pt-3 text-brand-muted">
          Notifications refusées : gardez l'application ouverte pour entendre la sonnerie.
        </p>
      )}
      {isPwa && !timerRead && (
        <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 px-4 pt-2 text-brand-muted">
          <p className="flex-[1_1_14rem]">
            Pour entendre la sonnerie, gardez l'application ouverte à l'écran.
          </p>
          <button
            type="button"
            onClick={() => hints.set({ timerRead: true })}
            className="min-h-11 rounded-full px-3 font-bold text-white"
          >
            Compris
          </button>
        </div>
      )}
      {running.length > 0 && (
        <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(20rem,100%),1fr))] gap-1.5 p-2">
          {running.map(({ timer, left }) => (
            <li key={timer.id} className="max-w-xl">
              <RunningTimer
                timer={timer}
                left={left}
                ending={isEnding(timer, now)}
                description={describe(timer)}
                onOpen={() => open(timer)}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

type FinishedProps = { timer: Timer; description: string; onOpen: () => void }

function FinishedTimer({ timer: { id, step }, description, onOpen }: FinishedProps) {
  const name = `Étape ${step + 1}`
  // Le bandeau disparaît avec le bouton touché : le focus va au titre de la page.
  const act = (change: (state: Cooking, now: number) => Cooking) => {
    cook(change)
    document.querySelector('h1')?.focus({ preventScroll: true })
  }

  return (
    <div
      role="alert"
      className="flex animate-call flex-wrap items-center justify-end gap-2.5 bg-sun px-[min(1rem,4vw)] py-3.5 text-ink"
    >
      <button
        type="button"
        onClick={onOpen}
        className="flex min-h-12 min-w-0 flex-[1_1_9rem] flex-col justify-center gap-0.5 text-left leading-tight"
      >
        <span className="font-bold text-lg leading-tight">{name} terminée</span>
        <span className="w-full truncate text-[0.9375rem]">{description}</span>
      </button>
      <button
        type="button"
        onClick={() => act((state, now) => addMinute(state, id, now))}
        className="min-h-12 shrink-0 rounded-full border-2 border-ink px-3.5 font-bold"
      >
        +1 min
        <span className="sr-only"> pour l'{name.toLowerCase()}</span>
      </button>
      <button
        type="button"
        onClick={() => act((state) => removeTimer(state, id))}
        className="min-h-12 shrink-0 rounded-full bg-ink px-5 font-bold text-[1.0625rem] text-white"
      >
        OK
        <span className="sr-only">, arrêter le minuteur de l'{name.toLowerCase()}</span>
      </button>
    </div>
  )
}

type RunningProps = { timer: Timer; left: number; ending: boolean; description: string; onOpen: () => void }

function RunningTimer({ timer, left, ending, description, onOpen }: RunningProps) {
  const note = timer.pausedAt !== undefined ? ', en pause' : ending ? ', bientôt fini' : ''

  return (
    <button
      type="button"
      onClick={onOpen}
      className={`relative flex min-h-15 w-full flex-wrap items-center gap-x-3 overflow-hidden rounded-2xl px-3.5 py-2 text-left ${ending ? 'animate-call bg-sun-soft text-ink' : 'bg-brand-raised'}`}
    >
      <TimerIcon />
      <span className="min-w-0 flex-[1_1_5.5rem]">
        <span className="block font-bold leading-tight">
          Étape {timer.step + 1}
          {note}
        </span>
        <span className="block truncate text-[0.9375rem] leading-snug">{description}</span>
      </span>
      <span className="ml-auto font-extrabold font-title text-[1.625rem] tabular-nums">
        {formatClock(left)}
      </span>
      <span
        aria-hidden="true"
        className={`absolute inset-x-0 bottom-0 h-1.25 ${ending ? 'bg-sun-track' : 'bg-brand'}`}
      >
        <span
          className={`block h-full ${ending ? 'bg-brand' : 'bg-mint'}`}
          style={{ width: `${(100 * left) / timer.total}%` }}
        />
      </span>
    </button>
  )
}
