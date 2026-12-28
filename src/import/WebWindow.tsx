import { type SyntheticEvent, useEffect, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useDarkPage } from '../app/native'
import { TimerDock } from '../cooking/TimerDock'
import { UndoDelay } from '../cooking/UndoDelay'
import { describeAddress } from './link'
import { givenUp, importFound, undoGiveUp } from './state'
import { closeWeb, type Web, WebPage, web } from './web'

/** Même durée que `.drawer` : la page web part avec sa barre. */
const DURATION = 240
/** Changement de page : voir `::view-transition-group` dans `styles.css`. */
const SLIDE = 280

/** Posée sur la liste. Pendant un import, elle attend cachée : l'abandonner ramène à la page qu'on lisait. */
export function WebWindow() {
  const current = web.use()
  const { pathname } = useLocation()
  const isWaiting = useRef(false)

  useEffect(() => {
    isWaiting.current = pathname === '/import' && !!web.get()
    if (pathname === '/' || pathname === '/import') return
    closeWeb()
    web.set(undefined)
  }, [pathname])

  if (!current || pathname !== '/') return null
  return <Window current={current} isStill={isWaiting.current} />
}

/** `isStill` : la page glisse déjà avec le retour de l'import. */
function Window({ current, isStill }: { current: Web; isStill: boolean }) {
  const { url, status, found, picture } = current
  const dialog = useRef<HTMLDialogElement>(null)
  const place = useRef<HTMLDivElement>(null)
  const cross = useRef<HTMLButtonElement>(null)
  const navigate = useNavigate()
  const first = useRef(url)
  const isTaking = useRef(false)
  const last = givenUp.use()
  useDarkPage()

  useLayoutEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
    // Pas sur les minuteurs, qui viennent avant.
    cross.current?.focus()
  }, [])

  // La page web suit la place laissée par la barre, les minuteurs et le clavier.
  useEffect(() => {
    const element = place.current
    if (!element) return
    const observer = new ResizeObserver(() => {
      const { offsetLeft: x, offsetTop: y, offsetWidth: width, offsetHeight: height } = element
      WebPage.show({ x, y, width, height, url: first.current })
    })
    // Au retour d'un import, son image glisse à sa place.
    const timer = window.setTimeout(() => observer.observe(element), isStill ? SLIDE : 0)
    return () => {
      window.clearTimeout(timer)
      observer.disconnect()
      WebPage.hide()
    }
  }, [isStill])

  function close() {
    closeWeb(DURATION)
    dialog.current?.close()
  }

  /** Fermée, la barre reste affichée le temps de sortir de l'écran. */
  async function leave() {
    const animations = dialog.current?.getAnimations() ?? []
    await Promise.allSettled(animations.map(({ finished }) => finished))
    web.set(undefined)
    // Revenue d'un import, la fenêtre n'a plus de bouton à qui rendre le focus.
    if (document.activeElement === document.body) document.querySelector('h1')?.focus({ preventScroll: true })
  }

  /** Retour du téléphone : la page précédente, ou la liste. */
  async function goBack(event: SyntheticEvent) {
    event.preventDefault()
    const { done } = await WebPage.back()
    if (!done) close()
  }

  async function take() {
    if (isTaking.current) return
    isTaking.current = true
    if (last) undoGiveUp()
    else if (found) importFound(found)
    const { image } = await WebPage.capture()
    web.set({ ...current, picture: image })
    navigate('/import', { state: { fromParent: true }, viewTransition: true })
  }

  return (
    <dialog
      ref={dialog}
      onClose={leave}
      onCancel={goBack}
      aria-label="Recherche sur Internet"
      className={`${isStill ? '' : 'drawer'} fixed inset-0 m-0 size-full max-h-none max-w-none flex-col bg-brand pt-(--safe-top) text-white open:flex [--away:100%]`}
    >
      <div
        ref={place}
        style={picture ? { background: `url(${picture}) top / 100%` } : undefined}
        className="flex min-h-0 grow flex-col items-start justify-center gap-5 bg-ground px-6 text-lg text-text"
      >
        {status === 'FAILED' && (
          <>
            <p role="alert">La page ne répond pas. Vérifiez la connexion, puis réessayez.</p>
            <button
              type="button"
              onClick={() => WebPage.reload()}
              className="min-h-13 rounded-full bg-sun px-6.5 font-bold text-[1.0625rem] text-ink"
            >
              Réessayer
            </button>
          </>
        )}
      </div>
      <div className="shrink-0 bg-brand-deep pr-(--safe-right) pl-(--safe-left) not-empty:[view-transition-name:dock]">
        <TimerDock />
      </div>
      <div className="flex shrink-0 items-center gap-1 pt-2 pr-[calc(var(--safe-right)+0.75rem)] pb-[calc(var(--safe-bottom)+0.5rem)] pl-[calc(var(--safe-left)+0.375rem)]">
        <button
          ref={cross}
          type="button"
          aria-label="Fermer et revenir aux recettes"
          onClick={close}
          className="flex size-12 shrink-0 items-center justify-center"
        >
          <Icon path="M6 6l12 12M18 6L6 18" />
        </button>
        <p className="min-w-0 flex-1 truncate">{describeAddress(url)}</p>
        {/* Le même bouton importe et annule : le focus n'est pas perdu. */}
        <button
          type="button"
          aria-label={last ? undefined : 'Importer la recette'}
          disabled={!last && !found}
          onClick={take}
          className={`relative ml-2 flex min-h-12 min-w-12 items-center justify-center overflow-hidden rounded-full ${last ? 'max-w-3/5 bg-brand-deep px-4 font-bold text-sun leading-tight' : 'shrink-0 bg-sun text-ink disabled:cursor-default disabled:bg-brand-track disabled:text-brand-line'}`}
        >
          {last ? (
            <>
              <UndoDelay at={last.at} className="bg-brand-raised" />
              <span className="relative">Annuler l'abandon</span>
            </>
          ) : (
            <>
              <Icon path="M12 4v11M7 10.5l5 5 5-5M5 20h14" />
              <span
                aria-hidden="true"
                className={`absolute inset-0 rounded-full ${RINGS[found ? 'FOUND' : status]}`}
              />
            </>
          )}
        </button>
        <p role="status" className="sr-only">
          {last ? 'Import abandonné.' : found ? "Recette trouvée, vous pouvez l'importer." : STATUS[status]}
        </p>
      </div>
    </dialog>
  )
}

const STATUS = {
  READING: 'Lecture de la page',
  READ: 'Aucune recette à importer dans cette page.',
  FAILED: '',
}

const RINGS = {
  READING: 'animate-spin border-3 border-transparent border-t-sun border-r-sun',
  READ: 'border border-brand-line',
  FAILED: 'border border-brand-line',
  FOUND: '',
}

function Icon({ path }: { path: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-6"
    >
      <path d={path} />
    </svg>
  )
}
