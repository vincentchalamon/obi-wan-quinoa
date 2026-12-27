import { useLocation, useNavigate } from 'react-router'
import { hints, isPwa } from '../app/pwa'
import { CookingPanel } from './CookingPanel'
import { addMinute, type Cooking, removeTimer, secondsLeft, type Timer } from './cooking'
import { permission } from './notifications'
import { openStep } from './openStep'
import { cook, useTimers } from './state'

type Props = {
  /** Recette à l'écran, fiche ou mode cuisine : inutile de répéter son nom. */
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

  const all = timers.map((timer) => ({ timer, left: secondsLeft(timer, now) }))
  const finished = all.filter(({ left }) => left === 0)
  const running = all
    .filter(({ timer, left }) => left > 0 && (timer.recipeId !== recipeId || timer.step !== step))
    .sort((a, b) => a.left - b.left)
  const describe = (timer: Timer) => (timer.recipeId === recipeId ? timer.text : timer.recipeTitle)

  const panel = <CookingPanel recipeId={recipeId} running={running.map(({ timer }) => timer)} now={now} />
  const hinted = timers.length > 0 && (denied || (isPwa && !timerRead))
  if (finished.length === 0 && !hinted) return panel

  return (
    <>
      <section
        aria-label="Minuteurs"
        className="max-h-[40dvh] shrink-0 overflow-y-auto rounded-t-[inherit] text-white split:max-h-none"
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
      </section>
      {panel}
    </>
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
